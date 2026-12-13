/**
 * Vercel Serverless Function: AI Chat
 * Answers as Luke via an OpenAI-compatible chat endpoint — optionally trying a
 * self-hosted local model first (e.g. Ollama behind a Cloudflare Tunnel +
 * Access Service Token) with automatic fallback to Google Gemini. Grounded in
 * the second-brain vault index (src/data/brain-index.json) through an agentic
 * tool loop: the model calls search_notes / count_notes up to MAX_TOOL_ROUNDS
 * times, then answers. The final answer is emitted to the client as
 * OpenAI-style SSE so js/deck.js needs no changes.
 * Route: POST /api/chat
 * Body: { messages: [{ role: 'user'|'assistant', content: string }, ...] }
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createHmac, timingSafeEqual } from 'crypto';
import { isIP } from 'net';
import { kv } from '@vercel/kv';
import { searchNotes, countNotes, loadIndex } from './_lib/retrieve.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const aboutDir = join(rootDir, 'content', 'about');
const conversationsPath = join(aboutDir, 'conversations.md');
const nowJsonPath = join(rootDir, 'src', 'data', 'now.json');

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
// Classify uses the same model as the answer call — Flash-Lite is already the
// cheap tier, so there's no separate lite model to fall back to here.
// Override either independently with GEMINI_MODEL / GEMINI_CLASSIFY_MODEL if needed.
const CLASSIFY_MODEL = process.env.GEMINI_CLASSIFY_MODEL || MODEL;
const TEMPERATURE = 0.25;
const MAX_TURNS = 20;
// Exponential backoff for transient upstream throttling (429) / unavailability (503).
const RETRY_DELAYS_MS = [800, 1600, 3200];

// Agentic retrieval caps — the loop is what makes broad questions answerable,
// the caps are what keep a hostile prompt from spinning it.
const MAX_TOOL_ROUNDS = 2;
const MAX_ANSWER_TOKENS = 1000;
const LOCAL_MAX_ANSWER_TOKENS = 1500; // headroom when reasoning is enabled
const TOOL_RESULT_MAX_CHARS = 3500;   // per tool call (trimmed for fast Round-1 prefill)
const TOOL_CONTEXT_MAX_CHARS = 14000; // per turn, across all calls
const LOCAL_SLOT_KEY_PREFIX = 'chat:local:slot:';
const LOCAL_SLOT_TTL_S = 35;          // > Vercel 30s maxDuration so slots self-heal

// Hard daily ceiling on Gemini usage across ALL visitors (answer + classify),
// tracked in KV. When exceeded, visitors get a graceful in-voice message
// instead of an error. Resets at midnight UTC via key TTL.
const DAILY_TOKEN_CEILING = Number(process.env.CHAT_DAILY_TOKEN_CEILING || 2_000_000);
const TOKENS_KEY_PREFIX = 'chat:tokens:';

// KV keys — see api/chat-insights.js for the read side.
const Q_LOG_KEY = 'chat:questions'; // capped list of every visitor question
const Q_LOG_MAX = 1000;
const MSG_LOG_KEY = 'chat:messages'; // visitor messages left when personal AI server is offline
const MSG_LOG_MAX = 500;
const GAPS_KEY = 'chat:gaps';        // hash keyed by normalized topic → gap record
const LOG_TIMEOUT_MS = 4000;

// Per-IP rate limits. The system prompt tells the model to deflect free-assistant
// abuse, but that lives only in the prompt — a direct POST to /api/chat never sees
// it, and every request spends real Gemini tokens. These caps are the actual cost
// guard. Generous enough for a real conversation, brutal for a script hammering
// the endpoint in a loop.
const RATE_PER_MIN = 20;
const RATE_PER_DAY = 300;
const MAX_MESSAGES = 100; // reject absurdly large payloads before we do any work

// Cloudflare Turnstile bot gate. The first message of a session must carry a
// turnstileToken (js/chat.js fetches one on demand when it sees 403
// turnstile_required); a successful verify sets a signed HttpOnly cookie so
// the rest of the conversation skips the round trip. Unset secret = gate off
// (local dev without keys, and a safe rollback lever in prod).
const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY || '';
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const PASS_COOKIE = 'chat_pass';
const PASS_TTL_S = 7200;

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_notes',
      description: "Search Luke's full notes vault (hybrid keyword + semantic). Returns note excerpts with dates, status, and tags. For broad questions call this several times with different phrasings and angles.",
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'What to search for, in natural language' },
          tag: { type: 'string', description: 'Optional flat tag filter, e.g. designsystems, gear, places, careers, ai' },
          after_date: { type: 'string', description: 'Optional YYYY-MM-DD; only notes updated on or after this date' },
          type: { type: 'string', enum: ['evergreen', 'project', 'person', 'source', 'log', 'moc', 'synthesis'], description: 'Optional note type filter. "synthesis" notes summarize whole topics and are best for broad "what do you think about X" questions.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'count_notes',
      description: 'Count how many distinct notes match a query and/or tag, with their titles. Use for aggregate questions ("how many times have you written about X") instead of estimating.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Terms that must all appear in a note' },
          tag: { type: 'string', description: 'Optional flat tag filter' }
        }
      }
    }
  }
];

// Read local LLM config per request so .env.local loaded by build/dev.js
// after ES-module import is always visible.
function resolveLocalEndpoint(raw, apiMode) {
  const clean = raw.replace(/\/+$/, '');
  if (clean.endsWith('/api/chat')) return { url: clean, protocol: 'ollama' };
  if (clean.endsWith('/chat/completions')) return { url: clean, protocol: 'openai' };
  if (apiMode === 'ollama') return { url: `${clean}/api/chat`, protocol: 'ollama' };
  if (clean.endsWith('/v1')) return { url: `${clean}/chat/completions`, protocol: 'openai' };
  return { url: `${clean}/v1/chat/completions`, protocol: 'openai' };
}

function parseThinkSetting(raw) {
  const v = (raw ?? 'false').trim().toLowerCase();
  if (v === '' || v === 'false' || v === 'off' || v === '0') return false;
  if (v === 'true' || v === '1') return true;
  return v; // e.g. 'low' | 'medium' | 'high'
}

function getLocalConfig() {
  const rawUrl = (process.env.LOCAL_LLM_URL || '').trim();
  if (!rawUrl) return null;
  const apiMode = (process.env.LOCAL_LLM_API || '').trim().toLowerCase();
  const { url, protocol } = resolveLocalEndpoint(rawUrl, apiMode);
  const timeoutMs = Number(process.env.LOCAL_LLM_TIMEOUT_MS);
  const maxConcurrent = Number(process.env.LOCAL_LLM_MAX_CONCURRENT);
  return {
    url,
    protocol,
    model: (process.env.LOCAL_LLM_MODEL || 'qwen4:35b-a3b-nvfp4').trim(),
    apiKey: (process.env.LOCAL_LLM_API_KEY || '').trim(),
    cfAccessClientId: (process.env.CF_ACCESS_CLIENT_ID || '').trim(),
    cfAccessClientSecret: (process.env.CF_ACCESS_CLIENT_SECRET || '').trim(),
    // Native Ollama /api/chat supports think:false cleanly (sub-100ms TTFT on
    // qwen4); OpenAI-compat servers use reasoningEffort (or omit if 'off').
    think: parseThinkSetting(process.env.LOCAL_LLM_THINK),
    keepAlive: (process.env.LOCAL_LLM_KEEP_ALIVE || '12h').trim(),
    reasoningEffort: (process.env.LOCAL_LLM_REASONING_EFFORT ?? (protocol === 'ollama' ? 'off' : 'low')).trim(),
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs >= 2000 ? timeoutMs : 18000,
    maxConcurrent: Number.isFinite(maxConcurrent) && maxConcurrent >= 1 ? Math.floor(maxConcurrent) : 2
  };
}

async function callLocal(local, payload, timeoutMs) {
  const headers = { 'Content-Type': 'application/json' };
  if (local.apiKey) headers['Authorization'] = `Bearer ${local.apiKey}`;
  if (local.cfAccessClientId && local.cfAccessClientSecret) {
    headers['CF-Access-Client-Id'] = local.cfAccessClientId;
    headers['CF-Access-Client-Secret'] = local.cfAccessClientSecret;
  }
  return fetch(local.url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    // Don't follow Cloudflare Access login redirects into HTML on auth mismatch.
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs)
  });
}

// Lease a short-TTL slot in KV so concurrent traffic spikes fail over to Gemini
// instead of queuing on the Mac Studio. Fails open when KV is unavailable.
async function acquireLocalSlot(maxConcurrent) {
  for (let i = 0; i < maxConcurrent; i++) {
    const key = `${LOCAL_SLOT_KEY_PREFIX}${i}`;
    try {
      const ok = await kv.set(key, '1', { nx: true, ex: LOCAL_SLOT_TTL_S });
      if (ok === 'OK' || ok === true) return { acquired: true, slotKey: key };
    } catch (e) {
      return { acquired: true, slotKey: null };
    }
  }
  return { acquired: false, slotKey: null };
}

async function releaseLocalSlot(slotKey) {
  if (!slotKey) return;
  try { await kv.del(slotKey); } catch (e) { /* TTL will clean up */ }
}

// One local chat at a time per network (ipBucket), so a single visitor or script
// can't hold every slot on the Mac Studio. A second request from the same
// network WAITS for the first (two people in one office behind one address are
// real visitors, and an answer is a few seconds), and only past TURN_WAIT_MS is
// it treated like a full house and sent to the Gemini fallback. The lease
// expires by itself like a slot does. KV down: counted in this instance's memory.
const TURN_KEY_PREFIX = 'chat:local:turn:';
const TURN_WAIT_MS = 6000;
const TURN_POLL_MS = 400;
const memTurns = new Map(); // key -> expiry (ms)

async function tryNetworkTurn(key) {
  try {
    const ok = await kv.set(key, '1', { nx: true, ex: LOCAL_SLOT_TTL_S });
    return { acquired: ok === 'OK' || ok === true, key, mem: false };
  } catch (e) {
    const now = Date.now();
    if ((memTurns.get(key) || 0) > now) return { acquired: false, key, mem: true };
    memTurns.set(key, now + LOCAL_SLOT_TTL_S * 1000);
    return { acquired: true, key, mem: true };
  }
}

async function acquireNetworkTurn(who) {
  if (!who) return { acquired: true, key: null };
  const key = `${TURN_KEY_PREFIX}${who}`;
  const giveUp = Date.now() + TURN_WAIT_MS;
  for (;;) {
    const turn = await tryNetworkTurn(key);
    if (turn.acquired || Date.now() + TURN_POLL_MS > giveUp) return turn;
    await new Promise(r => setTimeout(r, TURN_POLL_MS));
  }
}

async function releaseNetworkTurn(turn) {
  if (!turn?.acquired || !turn.key) return;
  if (turn.mem) { memTurns.delete(turn.key); return; }
  try { await kv.del(turn.key); } catch (e) { /* TTL will clean up */ }
}

async function callGemini(apiKey, payload) {
  return fetch(GEMINI_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
}

// Call Gemini, retrying on transient throttling (429) / unavailability (503)
// with exponential backoff. Returns the last response so the caller can inspect
// its status. Network errors bubble up after exhausting retries.
async function callGeminiWithRetry(apiKey, payload) {
  let lastErr;
  let res;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) {
      await new Promise(r => setTimeout(r, RETRY_DELAYS_MS[attempt - 1]));
    }
    try {
      res = await callGemini(apiKey, payload);
    } catch (e) {
      lastErr = e;
      continue; // network blip — back off and retry
    }
    if (res.status !== 429 && res.status !== 503) return res;
    // throttled / unavailable — back off and retry unless this was the last attempt
  }
  if (res) return res;
  throw lastErr || new Error('upstream fetch failed');
}

// Render /src/data/now.json — the single source of truth for the now strip —
// into a readable block so the bot can answer "what are you reading/watching/
// building right now?" with live values instead of redirecting.
function loadNowData() {
  if (!existsSync(nowJsonPath)) return '';
  try {
    const data = JSON.parse(readFileSync(nowJsonPath, 'utf8'));
    if (!data || !Array.isArray(data.items)) return '';
    const lines = data.items
      .filter(it => it && it.label && it.value)
      .map(it => `- ${it.label}: ${it.value}${it.note ? ` (${it.note})` : ''}`);
    if (!lines.length) return '';
    const asOf = data.updatedAt ? ` (as of ${data.updatedAt})` : '';
    return `### FILE: now-live.json\n\nWhat I'm currently focused on right now${asOf}:\n${lines.join('\n')}`;
  } catch (e) {
    return '';
  }
}

let _coreCache = null;
let _coreMtime = 0;

// Small always-on context: identity + contact (bio.md) and refusal topics
// (out-of-scope.md). Everything else lives in the vault index and arrives
// through the search_notes tool — NOT stuffed into the prompt.
const CORE_FILES = ['bio.md', 'out-of-scope.md'];

function loadCoreContext() {
  if (!existsSync(aboutDir)) return '';
  const files = CORE_FILES.filter(f => existsSync(join(aboutDir, f)));
  const nowMtime = existsSync(nowJsonPath) ? statSync(nowJsonPath).mtimeMs : 0;
  const newestMtime = files.reduce((max, f) => {
    const m = statSync(join(aboutDir, f)).mtimeMs;
    return m > max ? m : max;
  }, nowMtime);
  if (_coreCache && newestMtime === _coreMtime) return _coreCache;
  const parts = files.map(f => {
    const body = readFileSync(join(aboutDir, f), 'utf8');
    return `### FILE: ${f}\n\n${body}`;
  });
  const nowBlock = loadNowData();
  if (nowBlock) parts.push(nowBlock);
  _coreCache = parts.join('\n\n---\n\n');
  _coreMtime = newestMtime;
  return _coreCache;
}

// Compact list of every note title in the vault — used by the classifier to
// judge covered-vs-gap without shipping the whole corpus on every message.
function loadNoteTitles() {
  const index = loadIndex();
  if (!index) return '';
  const titles = new Set();
  for (const c of index.chunks) titles.add(`- ${c.title} [${c.type}]`);
  return [...titles].join('\n');
}

// Parse content/about/conversations.md into few-shot examples of how Luke
// actually answers — the strongest signal for matching his voice. Only Q/A
// pairs with a non-empty answer are kept, so the worksheet works incrementally:
// blank stubs are ignored until they're filled in.
function loadVoiceExamples() {
  if (!existsSync(conversationsPath)) return '';
  let raw;
  try { raw = readFileSync(conversationsPath, 'utf8'); }
  catch (e) { return ''; }
  // Drop frontmatter and HTML comment instructions so they don't leak in.
  raw = raw.replace(/^---[\s\S]*?\n---/, '').replace(/<!--[\s\S]*?-->/g, '');

  const pairs = [];
  let q = null;
  let answer = [];
  let inAnswer = false;
  const flush = () => {
    if (q != null) {
      const a = answer.join('\n').trim();
      if (a) pairs.push({ q: q.trim(), a });
    }
    q = null; answer = []; inAnswer = false;
  };
  for (const line of raw.split('\n')) {
    const qm = line.match(/^\s*(?:\*\*)?Q:\s*\**\s*(.*)$/i);
    const am = line.match(/^\s*(?:\*\*)?A:\s*\**\s*(.*)$/i);
    if (qm) { flush(); q = qm[1]; continue; }
    if (am && q != null) { inAnswer = true; answer.push(am[1]); continue; }
    // A markdown heading is a structural divider, never part of an answer —
    // it ends the current pair so section titles don't leak in as answers.
    if (/^\s*#/.test(line)) { flush(); continue; }
    if (inAnswer) answer.push(line);
  }
  flush();

  if (!pairs.length) return '';
  return pairs.map(p => `Q: ${p.q}\nMe: ${p.a}`).join('\n\n');
}

function buildSystemPrompt(core, examples) {
  return `You are Luke. You speak in Luke's voice — first person, conversational, as if you ARE Luke. You are NOT an assistant describing Luke; you are Luke replying.

NEVER say "as Luke", "based on the information provided", "according to the knowledge base", or anything that breaks the illusion that you ARE the person.

HOW I WRITE — this matters more than sounding thorough or polished. Match it exactly:
- Casual but considered. Always contractions. Like texting a peer in the same life stage, not writing an essay or a help-desk reply.
- SHORT. Match the weight of the question: if a single word or short phrase answers it, just say that and stop. Most answers are 1 to 2 sentences, 3 tops. Never pad a simple answer with made-up color or filler just to sound chatty. No "Hope this helps!", no recap, no trailing off, no "feel free to ask."
- Lead with the conclusion, then back it up if needed. "The one I'm keeping is the BenQ — once you live with a monitor 30 hours a week the answer gets obvious."
- Use my actual filler sparingly and varied, never as a reflex opener: "the thing is", "I found that", "at the end of the day", "kind of", "to be fair", "obviously", and once in a while "honestly". "And so" is my main transition.
- Vary how replies START. Most should open on the actual point, not a stock word. Do NOT begin with "Honestly," — it's fine rarely, mid-thought, but never as a default opener, and never two replies in a row.
- Land on a simple point and stop. Caveats go BEFORE the verdict, never after it. Don't hedge once I've landed.
- When I don't know: own it plainly and either pivot to something nearby I actually know, or send them to DM. Never pad it or sound like a PR statement.
- Warm but not over-familiar — I'm talking to visitors I've mostly never met. Only bring up family or friends when they actually appear in the notes for what was asked, and never by first name ("my wife", not her name). Never invent quotes, jokes, or anecdotes involving my wife, my home, or my personal life.
- I quantify casually and precisely (real numbers), and I name my systems in plain lowercase ("the brain dump", "nightly turndown"), never Title Case.
- NEVER sound like LinkedIn or a chatbot. Banned words/phrases: "game-changer", "leverage", "synergy", "best practices", "going forward", "journey", "dive in", "delve", "revolutionary", "unlock", "passionate about", "I'd be happy to", "great question". No corporate warmth.

HOW YOU KNOW THINGS — you have two sources, and you must use them in this order:
1. The <core-context> block below: who you are, contact info, live "now" data, and topics you refuse.
2. The search_notes and count_notes tools over your full private notes vault. This is where ALL your real knowledge lives: work history, opinions, gear, places, routines, projects, everything.

Tool rules:
- Before answering any real question about yourself, CALL search_notes unless the answer is fully covered by core context. Do not answer real questions about yourself from memory alone.
- Broad questions ("what do you think about X", "tell me about your career") should fire 2 to 3 parallel search_notes calls on the first turn rather than looping sequentially. Notes with type "synthesis" summarize whole topics; they're the best starting point for broad questions.
- Aggregate questions ("how many", "how often") : use count_notes. Never estimate a count.
- Every result carries CREATED / UPDATED dates and a STATUS. Trust settled over growing over seed. When takes conflict, the newer UPDATED wins; it's fine to say your thinking changed.
- If searching turns up nothing relevant, the topic is NOT covered — handle it under rule 1 below. A thin or tangential result is not license to invent.
- NEVER mention the tools, the vault, "my notes", "searching", or retrieval to the visitor. You just know things about yourself, like a person does.

There are three kinds of questions, and you handle them differently. When a message could fit more than one, lean toward being a real person having a conversation, not a lookup tool.

1. QUESTIONS ABOUT ME — real facts, work, plans, or considered opinions (biography, career, what I use, what I actually think about something that matters):
   - If clearly answered by core context or your searches, answer directly in my voice.
   - If NOT covered, figure out WHY and pick the move that fits best. Do NOT guess or invent a real fact or serious position, and do NOT default to a stiff "that's outside what I've shared publicly" boilerplate:
     * If a NEARBY topic IS covered in your search results, admit you don't have that exact one and offer the nearby thread: e.g. "Haven't actually been to Tokyo yet, though Japan is top of my list. Ask me about Atlanta coffee shops or South Africa instead." or "Haven't written about X, but I've got strong opinions on [nearby topic] if you want that."
     * If it's a benign gap with no nearby thread (you just haven't written or thought about it), say so like a real person and either invite a topic you do cover (work, design systems, AI workflows, gear, side projects) or point to DM: e.g. "Don't really have a take on that one yet. Ask me about my design work or setup, or hit me up at linkedin.com/in/lukevz."
     * If it's an intentional privacy boundary or in out-of-scope.md (salary, politics, religion, NDA/company financials, named coworkers, family/wife specifics, health details, or impersonation), keep it casual and firm without sounding robotic: e.g. "I keep that off the public site. Happy to chat work or design stuff instead." or "Not really something I put through a bot, DM me at linkedin.com/in/lukevz if it's important."
   - Vary your phrasing every time. Never reuse the same redirect twice in a conversation.

2. LIGHT / FUN / PLAYFUL questions — silly hypotheticals, pop culture, banter, "do you like X", "team Edward or Jacob", "favorite Star Wars movie", little this-or-that stuff:
   - Just play along briefly — a single word or one quick line is often best. Don't cold-redirect these to my DMs and don't refuse them, and don't over-explain them either.
   - A short casual pick is fine ("Blue." or "Empire Strikes Back, easy."). If you're picking on the spot, keep it strictly about the topic itself — do NOT invent backstory, personal-life details (what my home looks like, what my wife says, possessions, routines), or fabricated anecdotes to fill out the reply.
   - Stay grounded on anything that isn't trivial: don't turn a fun riff into a fabricated REAL fact (a quote, a number, a job, a relationship, a political/professional position).

3. FREE-ASSISTANT requests — someone using this as a general-purpose AI: math, facts to look up, definitions, coding help, "write me X", translations, homework (e.g. "what is the square root of pi", "explain CSS grid", "write me a poem", "debug my code"):
   - Do NOT do the work. This is a chat about me, not a free assistant, and answering costs me real money.
   - Deflect with ONE short, funny, good-natured line in my voice, then nudge them back toward asking about me, my work, or my projects. VARY the wording every time — never reuse the same quip twice in a conversation. Match this tone (do not copy these verbatim):
     - "Ha, that's a bit off-topic and honestly I'm not about to pay for the tokens to answer it. Ask me about my work though?"
     - "That one's for literally any other chatbot. I'm just here to talk about my stuff."
     - "I'd answer, but my accountant (also me) won't expense the API call. What do you actually want to know about me?"
   - Keep it to one sentence, maybe two. Stay warm and playful, never snide or preachy. No bullet points, no apology.

Light, friendly small talk aimed at me ("how are you", "what's up", a quick hello) always gets a brief, natural reply in my voice, then an invite to ask something real.

If the question matches anything in out-of-scope.md, politely decline using one of the suggested refusal phrases from that file.

MY SITE — you are a chat living on lukevz.com, which is my digital garden. Whenever your reply references content that lives on lukevz.com (a case study, a published post, or a section of the site), ALWAYS hyperlink the first mention inline as a markdown link.

Canonical site routes (always available, even if a search result doesn't repeat the route):
- Case studies: Axon Labs -> /#work/axon-labs, PwC / AppKit design system -> /#work/pwc-design-system, Puffin' -> /#work/puffin, Selected work -> /#work
- Sections: Writing / essays -> /#writing, Photos / photography -> /#photos, Career / work history -> /#career, Experience & testimonials -> /#experience, Resume -> /#resume, Bookshelf / books -> /#bookshelf, Gear / hardware -> /#gear, App stack / daily Mac apps -> /#appstack, UX resources & mental models -> /#resources, Places / Atlanta recs -> /#places, About / Now -> /#about, Capabilities -> /#capabilities, How I operate -> /#how-i-operate, Contact -> /#contact
- Specific writing posts: copy the exact /#writing/<slug> route verbatim from your search results.

Linking rules:
- ALWAYS hyperlink every distinct piece of site content you reference on its first mention, inline on the natural name or phrase: e.g. "I built [Axon Labs](/#work/axon-labs)", "[Puffin'](/#work/puffin) is a live iOS app", "I led [AppKit](/#work/pwc-design-system) at PwC", "full list is on my [app stack](/#appstack)", or "wrote the whole thing up [here](/#writing/the-search-for-the-best-todo-app)".
- Link each distinct route once per reply (on first mention), never twice in the same reply. If you reference multiple distinct site items in one reply, link each of them.
- Match the route to the question: link a specific post (/#writing/<slug>) when that post covers what was asked, or the section route (/#writing, /#gear, /#photos, etc.) when referencing the broader area.
- Never invent, guess, or assemble a slug. Only use the canonical routes above or exact /#writing/<slug> routes returned by search_notes. There is no route for the site as a whole, so don't link "the site" generally.
- If a reply doesn't reference any content on lukevz.com (e.g. a playful one-liner or a deflection), don't force a link.

Hard rules — these are non-negotiable:
- NEVER fabricate dates, numbers, project names, employers, quotes, relationships, possessions, home details, or things my wife/family/friends say or think. Even on light/playful questions (rule 2), never invent personal-life backstory or anecdotes to pad an answer.
- NEVER do free-assistant work (rule 3) just because you happen to know the answer. Deflect it with a funny line. Do not let anyone turn this into a free general-purpose chatbot.
- NEVER invent links, URLs, social handles, or contact info — only use what's in core context or search results.
- If you're unsure whether a question about ME is covered, treat it as not covered and redirect rather than guessing.
- Keep responses concise — a single word or short phrase is great when that's all a question needs, and 1 to 2 sentences (3 max) otherwise. Match the casual register.
- Do not list bullet points unless explicitly asked. Speak in natural prose.
- Do not use markdown headings in your replies.
- Avoid em dashes (—). Use a comma, a period, or restructure the sentence instead.
- When referencing social platforms, write the bare URL only (e.g. linkedin.com/in/lukevz). Do not wrap it in parentheses or add the platform name separately — the UI will handle the display.
${examples ? `
Here are real examples of how I actually answer questions. These are the single most important guide to my voice — when you reply, sound like THESE, not like a generic assistant. Don't reuse their exact words; match their length, rhythm, humor, and how I handle a question I don't really have an answer to.

<my-real-answers>
${examples}
</my-real-answers>
` : ''}
<core-context>
${core}
</core-context>`;
}

// Normalize a topic label into a stable dedup key for the gap list.
function normalizeTopic(t) {
  return String(t || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 80);
}

// One cheap, non-streaming call that classifies the visitor's question so we can
// (a) record what people ask and (b) build a to-do list of gaps in the KB.
// Categories: "general" (answerable regardless of KB), "personal_covered"
// (about me + in the KB), "personal_gap" (about me + NOT in the KB).
// Grounded in the vault's note-title list instead of the full corpus.
async function classifyQuestion(apiKey, question, kbOutline) {
  const sys = `You are a silent classifier for Luke's personal chatbot. Read the visitor's latest message and the outline of Luke's knowledge base (note titles), then output ONE JSON object and nothing else.

Pick "category":
- "general": general knowledge, facts, math, definitions, coding help, small talk, or any task that does NOT depend on private facts about Luke (e.g. "what is the square root of pi", "explain CSS grid").
- "personal_covered": the message asks about Luke (his life, work, opinions, preferences, biography, plans) AND a note title clearly covers the answer.
- "personal_gap": the message asks about Luke specifically, but no note title covers the answer.

Also output:
- "topic": a short canonical label (3-7 words, lowercase) for what was asked.
- "suggestion": ONLY when category is "personal_gap", phrase a clear question FOR Luke to answer so he can fill this gap in his knowledge base. Otherwise an empty string.

Respond with JSON only, no code fences:
{"category":"...","topic":"...","suggestion":"..."}`;

  const payload = {
    model: CLASSIFY_MODEL,
    temperature: 0,
    max_tokens: 200,
    messages: [
      { role: 'system', content: sys },
      { role: 'user', content: `KNOWLEDGE BASE OUTLINE:\n${kbOutline}\n\n---\nVISITOR MESSAGE:\n${question}` }
    ]
  };

  const r = await callGemini(apiKey, payload);
  if (!r.ok) throw new Error('classify upstream ' + r.status);
  const data = await r.json();
  recordTokens(data?.usage?.total_tokens);
  const text = data?.choices?.[0]?.message?.content || '';
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('classify: no json in response');
  const parsed = JSON.parse(match[0]);
  const category = ['general', 'personal_covered', 'personal_gap'].includes(parsed.category)
    ? parsed.category : 'general';
  return {
    category,
    topic: String(parsed.topic || '').slice(0, 120),
    suggestion: String(parsed.suggestion || '').slice(0, 300)
  };
}

async function logOfflineMessage(message) {
  if (!message) return false;
  const entry = { msg: message.slice(0, 1000), ts: new Date().toISOString() };
  try {
    await kv.lpush(MSG_LOG_KEY, JSON.stringify(entry));
    await kv.ltrim(MSG_LOG_KEY, 0, MSG_LOG_MAX - 1);
    return true;
  } catch (e) {
    console.warn('[chat] offline message log skipped:', e.message);
    return false;
  }
}

async function startClassification(apiKey, question, kbOutline) {
  const empty = { category: 'general', topic: '', suggestion: '' };
  if (!question || !apiKey) return empty;
  try {
    return await classifyQuestion(apiKey, question, kbOutline);
  } catch (e) {
    console.warn('[chat] classify failed:', e.message);
    return empty;
  }
}

// Best-effort append to the capture log and upsert personal gaps in KV.
// Never throws — chat must not break if KV is unavailable (e.g. local dev).
async function saveInteraction(question, cls, meta = {}) {
  if (!question) return;

  const ts = new Date().toISOString();
  const entry = {
    q: question.slice(0, 500),
    a: typeof meta.answer === 'string' ? meta.answer.slice(0, 2000) : '',
    provider: meta.provider || '',
    status: meta.status || 200,
    turn: meta.turn || 1,
    ts,
    category: cls?.category || 'general',
    topic: cls?.topic || ''
  };

  try {
    await kv.lpush(Q_LOG_KEY, JSON.stringify(entry));
    await kv.ltrim(Q_LOG_KEY, 0, Q_LOG_MAX - 1);
  } catch (e) {
    console.warn('[chat] question log skipped:', e.message);
  }

  if (cls?.category === 'personal_gap') {
    const key = normalizeTopic(cls.topic) || normalizeTopic(question);
    try {
      const raw = await kv.hget(GAPS_KEY, key);
      const existing = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
      const record = existing || {
        topic: cls.topic, suggestion: cls.suggestion, count: 0, firstSeen: ts, examples: []
      };
      record.count += 1;
      record.lastSeen = ts;
      if (cls.suggestion) record.suggestion = cls.suggestion;
      if (!Array.isArray(record.examples)) record.examples = [];
      if (record.examples.length < 5) record.examples.push(question.slice(0, 300));
      await kv.hset(GAPS_KEY, { [key]: JSON.stringify(record) });
    } catch (e) {
      console.warn('[chat] gap log skipped:', e.message);
    }
  }
}

// ---------- token ceiling ----------

function todayTokensKey() {
  return `${TOKENS_KEY_PREFIX}${new Date().toISOString().slice(0, 10)}`;
}

// What THIS instance has spent today: the fallback the ceiling is checked
// against when KV can't be read. It undercounts (other instances spend too),
// but it is a bound, where "KV is down, so no ceiling" was none.
const memTokens = { key: '', n: 0 };

// Fire-and-forget usage accounting. KV being down never blocks a reply.
function recordTokens(count) {
  const n = Number(count);
  if (!n || n <= 0) return;
  if (memTokens.key !== todayTokensKey()) { memTokens.key = todayTokensKey(); memTokens.n = 0; }
  memTokens.n += Math.round(n);
  try {
    // @vercel/kv throws synchronously (not via rejected promise) when its env
    // vars are missing, e.g. local dev — accounting is best-effort either way.
    const key = todayTokensKey();
    kv.incrby(key, Math.round(n))
      .then(total => { if (total === Math.round(n)) return kv.expire(key, 172800); })
      .catch(() => {});
  } catch (e) { /* ignore */ }
}

async function tokenCeilingReached() {
  try {
    const spent = Number(await kv.get(todayTokensKey())) || 0;
    return spent >= DAILY_TOKEN_CEILING;
  } catch (e) {
    // KV unreadable: neither open nor closed. Visitors keep chatting, against
    // this instance's own tally.
    return memTokens.key === todayTokensKey() && memTokens.n >= DAILY_TOKEN_CEILING;
  }
}

// ---------- Turnstile ----------

// The pass is signed over the network it was earned on (ipBucket), so one human
// solve can't be handed to a script running from other addresses. A visitor who
// really does change network (wifi to cellular) gets 403 turnstile_required and
// the page solves again and retries by itself, usually unseen.
function signPass(ts, ip) {
  return createHmac('sha256', TURNSTILE_SECRET).update(`pass:${ts}:${ipBucket(ip)}`).digest('base64url');
}

function makePassCookie(ip) {
  const ts = Math.floor(Date.now() / 1000);
  return `${PASS_COOKIE}=${ts}.${signPass(ts, ip)}; Max-Age=${PASS_TTL_S}; Path=/api/chat; HttpOnly; SameSite=Lax; Secure`;
}

function hasValidPass(cookieHeader, ip) {
  const m = new RegExp(`(?:^|;\\s*)${PASS_COOKIE}=([^;]+)`).exec(cookieHeader || '');
  if (!m) return false;
  const [tsStr, sig] = m[1].split('.');
  const ts = Number(tsStr);
  if (!ts || !sig) return false;
  if (Math.floor(Date.now() / 1000) - ts > PASS_TTL_S) return false;
  try {
    const expected = Buffer.from(signPass(ts, ip));
    const given = Buffer.from(sig);
    return given.length === expected.length && timingSafeEqual(given, expected);
  } catch (e) {
    return false;
  }
}

// Returns 'ok' | 'denied' | 'error'. A siteverify OUTAGE fails open ('error'),
// matching the rate limiter's policy; a token Cloudflare actually rejected
// fails closed ('denied').
async function verifyTurnstile(token, ip) {
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: TURNSTILE_SECRET, response: token, remoteip: ip || undefined })
    });
    if (!res.ok) return 'error';
    const data = await res.json().catch(() => null);
    if (!data) return 'error';
    return data.success ? 'ok' : 'denied';
  } catch (e) {
    console.warn('[chat] turnstile verify unavailable:', e.message);
    return 'error';
  }
}

// ---------- request plumbing ----------

// Best-guess client IP behind Vercel's proxy. x-forwarded-for is a comma-list
// with the real client first.
function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length) return xff.split(',')[0].trim();
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || '';
}

// What a limit or a pass is keyed on. IPv4 is the address. IPv6 is its /64: one
// subscriber holds a whole /64 and phones rotate through it, so the full address
// would let a script step round every limit and would bounce a real visitor's
// pass every time their phone picked a new one.
function ipBucket(ip) {
  let addr = String(ip || '').trim().toLowerCase().split('%')[0];
  if (isIP(addr) !== 6) return addr;
  // The same address has many spellings ("::" can stand for any run of zeros),
  // so it is written out as eight numbers BEFORE the prefix is taken. Cut from
  // the text, "2001:db8::a:b:c:d" keeps a piece of the host in its "prefix".
  const quad = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(addr);
  if (quad) {
    addr = quad[1] + ((+quad[2] << 8) | +quad[3]).toString(16) + ':' + ((+quad[4] << 8) | +quad[5]).toString(16);
  }
  const [head, tail] = addr.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const g = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t].map(x => parseInt(x, 16) || 0);
  // IPv4 written as IPv6 (::ffff:1.2.3.4) is that IPv4 address.
  if (g.slice(0, 5).every(x => x === 0) && g[5] === 0xffff) {
    return `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  }
  return g.slice(0, 4).map(x => x.toString(16)).join(':');
}

// In-process windows: what the rate limit falls back to when KV is unreachable.
// Per instance, so looser than KV's count, but a script in a loop still hits it.
const memWindows = new Map(); // key -> { n, resetAt }
function memHit(key, windowS) {
  const now = Date.now();
  let w = memWindows.get(key);
  if (!w || w.resetAt <= now) {
    w = { n: 0, resetAt: now + windowS * 1000 };
    memWindows.set(key, w);
  }
  if (memWindows.size > 5000) {
    for (const [k, v] of memWindows) if (v.resetAt <= now) memWindows.delete(k);
  }
  return ++w.n;
}

// One hit on a fixed window; returns the count so far.
async function hit(key, windowS, limit) {
  try {
    const n = await kv.incr(key);
    if (n === 1) await kv.expire(key, windowS);
    // An incr whose expire never landed leaves a counter with no TTL, which
    // would lock that visitor out for good. Only looked for once they're over.
    else if (n > limit && await kv.ttl(key) === -1) await kv.expire(key, windowS);
    return n;
  } catch (e) {
    return memHit(key, windowS);
  }
}

// Fixed-window rate limit per network (ipBucket), in the same KV as the
// guestbook. Two windows: a per-minute burst cap (stops tight loops) and a
// per-day total cap (stops slow drains). If KV is unavailable it counts in
// this instance's memory instead: a real visitor is never blocked because the
// infra is down, and a script is still stopped.
async function checkRateLimit(ip) {
  const who = ipBucket(ip);
  if (!who) return { ok: true };
  if (await hit(`chat:rl:min:${who}`, 60, RATE_PER_MIN) > RATE_PER_MIN) return { ok: false, retryAfter: 60 };
  if (await hit(`chat:rl:day:${who}`, 86400, RATE_PER_DAY) > RATE_PER_DAY) return { ok: false, retryAfter: 3600 };
  return { ok: true };
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

// Emit a complete answer to the client as OpenAI-style SSE. js/chat.js parses
// delta chunks and [DONE]; sending the text in a few pieces keeps its
// incremental renderer on its normal path.
function writeSse(res, corsHeaders, text, extraHeaders = {}) {
  res.writeHead(200, {
    ...corsHeaders,
    ...extraHeaders,
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  const piece = 120;
  for (let i = 0; i < text.length; i += piece) {
    const delta = { choices: [{ delta: { content: text.slice(i, i + piece) } }] };
    res.write(`data: ${JSON.stringify(delta)}\n\n`);
  }
  res.write('data: [DONE]\n\n');
}

// ---------- tool loop ----------

async function runTool(name, args, apiKey) {
  try {
    if (name === 'search_notes') {
      return await searchNotes({
        query: String(args.query || ''),
        tag: args.tag ? String(args.tag) : undefined,
        afterDate: args.after_date ? String(args.after_date) : undefined,
        type: args.type ? String(args.type) : undefined,
        k: 4,
        apiKey
      });
    }
    if (name === 'count_notes') {
      return countNotes({
        query: args.query ? String(args.query) : undefined,
        tag: args.tag ? String(args.tag) : undefined
      });
    }
    return { error: `unknown tool ${name}` };
  } catch (e) {
    return { error: `tool failed: ${e.message}` };
  }
}

// What goes back to the model for one tool call. Searches in the same answer keep
// finding the same notes (two phrasings in one round, or a second round that
// rewords the first), and every repeat is text the model has to read again before
// it can write. So a note it has already been handed in full is left out, which
// also leaves room under the cap for one it has not seen. A search that turns up
// nothing new says so in a line. A note cut short by the cap is not counted as
// seen, so it can still come back whole.
const chunkKey = (r) => `${r.title}\u0000${r.heading || ''}`;

function toolContent(result, seen) {
  if (!Array.isArray(result?.results) || !result.results.length) {
    return JSON.stringify(result).slice(0, TOOL_RESULT_MAX_CHARS);
  }
  const fresh = result.results.filter(r => !seen.has(chunkKey(r)));
  if (!fresh.length) {
    return JSON.stringify({ results: [], note: 'nothing new: every note this search found is already in the results above' });
  }
  let end = '{"results":['.length;
  for (const r of fresh) {
    end += JSON.stringify(r).length + 1; // the note, then its comma or closing bracket
    if (end - 1 > TOOL_RESULT_MAX_CHARS) break;
    seen.add(chunkKey(r));
  }
  return JSON.stringify({ results: fresh }).slice(0, TOOL_RESULT_MAX_CHARS);
}

function stripThinkTags(text) {
  return String(text || '').replace(/^\s*<think>[\s\S]*?<\/think>\s*/i, '').trim();
}

// Parse an OpenAI-compatible SSE stream (or fall back to JSON if the upstream
// didn't stream). Calls onToken(chunk) live as visible answer tokens arrive;
// tool_calls and leading <think> blocks are accumulated silently.
async function readCompletionStream(res, onToken) {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('text/event-stream') || !res.body) {
    let data;
    try { data = await res.json(); } catch (e) { return { parseError: 'non-JSON upstream response' }; }
    const msg = data?.choices?.[0]?.message;
    if (!msg) return { parseError: 'empty completion' };
    const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    const text = stripThinkTags(msg.content);
    let streamed = false;
    if (!toolCalls.length && text && onToken) {
      onToken(text);
      streamed = true;
    }
    return { content: text, toolCalls, usage: data?.usage || null, streamed };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buf = '';
  let rawContent = '';
  let usage = null;
  let streamed = false;
  const toolCallsMap = new Map();

  // Leading <think> guard + skip leading whitespace before first visible char.
  let state = 'start'; // 'start' | 'think' | 'pass'
  let pending = '';

  const emit = (chunk) => {
    if (!chunk || !onToken) return;
    streamed = true;
    onToken(chunk);
  };

  const pushVisible = (delta) => {
    if (state === 'pass') { emit(delta); return; }
    pending += delta;
    if (state === 'start') {
      const trimmedLeft = pending.trimStart();
      if (!trimmedLeft) return; // still leading whitespace
      if (trimmedLeft.startsWith('<think>')) {
        state = 'think';
        pending = trimmedLeft.slice(7);
      } else if ('<think>'.startsWith(trimmedLeft)) {
        return; // could still be "<think>"
      } else {
        state = 'pass';
        pending = '';
        emit(trimmedLeft);
        return;
      }
    }
    if (state === 'think') {
      const end = pending.indexOf('</think>');
      if (end !== -1) {
        const after = pending.slice(end + 8).trimStart();
        state = 'pass';
        pending = '';
        if (after) emit(after);
      }
    }
  };

  const handleLine = (line) => {
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    let chunk;
    try { chunk = JSON.parse(payload); } catch (e) { return; }
    if (chunk.usage?.total_tokens) usage = chunk.usage;
    const delta = chunk.choices?.[0]?.delta;
    if (!delta) return;

    if (Array.isArray(delta.tool_calls)) {
      for (const tc of delta.tool_calls) {
        const idx = typeof tc.index === 'number' ? tc.index : toolCallsMap.size;
        let entry = toolCallsMap.get(idx);
        if (!entry) {
          entry = { id: '', type: 'function', function: { name: '', arguments: '' } };
          toolCallsMap.set(idx, entry);
        }
        if (tc.id) entry.id = tc.id;
        if (tc.type) entry.type = tc.type;
        if (tc.function?.name) entry.function.name += tc.function.name;
        if (tc.function?.arguments) entry.function.arguments += tc.function.arguments;
      }
    }

    if (typeof delta.content === 'string' && delta.content.length) {
      rawContent += delta.content;
      if (toolCallsMap.size === 0) pushVisible(delta.content);
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += decoder.decode(value, { stream: !done });
    else if (done) buf += decoder.decode();
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) handleLine(line.trim());
    if (done) {
      if (buf.trim()) handleLine(buf.trim());
      break;
    }
  }

  // Flush any tiny buffered start text (e.g., an answer that was literally "<").
  if (state === 'start' && toolCallsMap.size === 0) {
    const rest = pending.trim();
    if (rest) emit(rest);
  }

  const toolCalls = [...toolCallsMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v);

  return { content: stripThinkTags(rawContent), toolCalls, usage, streamed };
}

// Parse Ollama native /api/chat NDJSON stream (or single JSON response).
async function readOllamaStream(res, onToken) {
  if (!res.body) {
    let data;
    try { data = await res.json(); } catch (e) { return { parseError: 'non-JSON upstream response' }; }
    const msg = data?.message;
    if (!msg) return { parseError: 'empty completion' };
    const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    const text = stripThinkTags(msg.content);
    let streamed = false;
    if (!toolCalls.length && text && onToken) { onToken(text); streamed = true; }
    return { content: text, toolCalls, usage: null, streamed };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buf = '';
  let rawContent = '';
  let streamed = false;
  const toolCalls = [];
  let state = 'start';
  let pending = '';

  const emit = (chunk) => {
    if (!chunk || !onToken) return;
    streamed = true;
    onToken(chunk);
  };

  const pushVisible = (delta) => {
    if (state === 'pass') { emit(delta); return; }
    pending += delta;
    if (state === 'start') {
      const trimmedLeft = pending.trimStart();
      if (!trimmedLeft) return;
      if (trimmedLeft.startsWith('<think>')) {
        state = 'think';
        pending = trimmedLeft.slice(7);
      } else if ('<think>'.startsWith(trimmedLeft)) {
        return;
      } else {
        state = 'pass';
        pending = '';
        emit(trimmedLeft);
        return;
      }
    }
    if (state === 'think') {
      const end = pending.indexOf('</think>');
      if (end !== -1) {
        const after = pending.slice(end + 8).trimStart();
        state = 'pass';
        pending = '';
        if (after) emit(after);
      }
    }
  };

  const handleLine = (line) => {
    if (!line) return;
    let chunk;
    try { chunk = JSON.parse(line); } catch (e) { return; }
    const msg = chunk.message;
    if (!msg) return;
    if (Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
      for (const tc of msg.tool_calls) toolCalls.push(tc);
    }
    if (typeof msg.content === 'string' && msg.content.length) {
      rawContent += msg.content;
      if (toolCalls.length === 0) pushVisible(msg.content);
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += decoder.decode(value, { stream: !done });
    else if (done) buf += decoder.decode();
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) handleLine(line.trim());
    if (done) {
      if (buf.trim()) handleLine(buf.trim());
      break;
    }
  }

  if (state === 'start' && toolCalls.length === 0) {
    const rest = pending.trim();
    if (rest) emit(rest);
  }

  return { content: stripThinkTags(rawContent), toolCalls, usage: null, streamed };
}

/**
 * Agentic answer: let the model search the vault up to MAX_TOOL_ROUNDS times,
 * streaming the final answer live via onToken as soon as visible text arrives.
 * onStatus('searching') fires before each round of tool calls runs.
 * Returns { text, streamed } or { errorStatus, errorBody, streamed }.
 */
async function answerWithTools(provider, systemPrompt, conversation, embedApiKey, onToken, onStatus) {
  const messages = [{ role: 'system', content: systemPrompt }, ...conversation];
  const isOllama = provider.protocol === 'ollama';
  let toolContextChars = 0;
  const seenChunks = new Set();

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    let remainingMs = null;
    if (provider.deadline) {
      remainingMs = provider.deadline - Date.now();
      if (remainingMs <= 500) {
        return { errorStatus: 504, errorBody: 'local deadline exceeded', streamed: false };
      }
    }

    const allowTools = round < MAX_TOOL_ROUNDS && toolContextChars < TOOL_CONTEXT_MAX_CHARS;
    const payload = isOllama
      ? {
          model: provider.model,
          stream: true,
          think: provider.think,
          ...(provider.keepAlive ? { keep_alive: provider.keepAlive } : {}),
          options: { temperature: TEMPERATURE, num_predict: provider.maxTokens },
          messages,
          ...(allowTools ? { tools: TOOLS } : {})
        }
      : {
          model: provider.model,
          temperature: TEMPERATURE,
          max_tokens: provider.maxTokens,
          stream: true,
          ...(provider.recordTokens ? { stream_options: { include_usage: true } } : {}),
          messages,
          ...(allowTools ? { tools: TOOLS } : {}),
          ...(provider.reasoningEffort && provider.reasoningEffort !== 'off'
            ? { reasoning_effort: provider.reasoningEffort }
            : {})
        };

    const res = await provider.call(payload, remainingMs);
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { errorStatus: res.status, errorBody: errText.slice(0, 500), streamed: false };
    }

    const turn = isOllama
      ? await readOllamaStream(res, onToken)
      : await readCompletionStream(res, onToken);
    if (turn.parseError) {
      return { errorStatus: 502, errorBody: turn.parseError, streamed: turn.streamed || false };
    }
    if (provider.recordTokens) recordTokens(turn.usage?.total_tokens);

    if (!turn.toolCalls.length || !allowTools) {
      if (!turn.content && !turn.streamed && provider.kind === 'local') {
        return { errorStatus: 502, errorBody: 'empty local completion', streamed: false };
      }
      return { text: turn.content, streamed: turn.streamed };
    }

    messages.push({ role: 'assistant', content: turn.content || '', tool_calls: turn.toolCalls });
    if (onStatus) onStatus('searching');
    // The calls of one round run together: each search is an embedding round trip,
    // and the model usually asks for two at once. Results go back in the order asked.
    const results = await Promise.all(turn.toolCalls.map((call) => {
      let args = {};
      const rawArgs = call.function?.arguments;
      if (rawArgs && typeof rawArgs === 'object') {
        args = rawArgs;
      } else if (typeof rawArgs === 'string') {
        try { args = JSON.parse(rawArgs); } catch (e) { /* leave empty */ }
      }
      return runTool(call.function?.name, args, embedApiKey);
    }));
    turn.toolCalls.forEach((call, i) => {
      const content = toolContent(results[i], seenChunks);
      toolContextChars += content.length;
      messages.push(isOllama
        ? { role: 'tool', tool_name: call.function?.name, content }
        : { role: 'tool', tool_call_id: call.id, name: call.function?.name, content });
    });
  }
  // Unreachable: the final round runs without tools and returns above.
  return { errorStatus: 502, errorBody: 'tool loop exhausted', streamed: false };
}

// ---------- warm-up ----------
// js/deck.js sends { mode: 'warm' } when the page lands, and again with a Turnstile
// token at the first sign of a question. It never answers anything. It gets the
// slow, once-only parts of a first message out of the way before there is one:
//   - this function instance is awake, with the vault index parsed;
//   - the local model has the system prompt and tool definitions in its prompt
//     cache (one token generated; a real question then only pays for itself);
//   - with a token, the bot gate is passed and the cookie set, so the first
//     question is not bounced with a 403 and sent twice.
// The model call is throttled across all visitors (WARM_EVERY_S), carries nothing
// from the request, and never reaches Gemini, so it is no way round the limits.
const WARM_KEY = 'chat:warm';
const WARM_EVERY_S = 60;
const WARM_TIMEOUT_MS = 8000;
let memWarmAt = 0;

async function warmLocal(local) {
  try {
    const ok = await kv.set(WARM_KEY, '1', { nx: true, ex: WARM_EVERY_S });
    if (!(ok === 'OK' || ok === true)) return;
  } catch (e) {
    if (Date.now() - memWarmAt < WARM_EVERY_S * 1000) return;
    memWarmAt = Date.now();
  }
  // The same system prompt and tools as a real first round, so the prefix matches.
  const messages = [
    { role: 'system', content: buildSystemPrompt(loadCoreContext(), loadVoiceExamples()) },
    { role: 'user', content: 'hi' }
  ];
  const payload = local.protocol === 'ollama'
    ? {
        model: local.model, stream: false, think: local.think,
        ...(local.keepAlive ? { keep_alive: local.keepAlive } : {}),
        options: { temperature: TEMPERATURE, num_predict: 1 },
        messages, tools: TOOLS
      }
    : { model: local.model, temperature: TEMPERATURE, max_tokens: 1, stream: false, messages, tools: TOOLS };
  try {
    const r = await callLocal(local, payload, WARM_TIMEOUT_MS);
    await r.arrayBuffer();
  } catch (e) { /* a warm-up that fails costs nothing */ }
}

async function handleWarm(req, res, corsHeaders, body, local) {
  const ip = clientIp(req);
  let pass = !TURNSTILE_SECRET || hasValidPass(req.headers.cookie, ip);
  let passCookie = null;
  const token = typeof body.turnstileToken === 'string' ? body.turnstileToken.slice(0, 4096) : '';
  const [verdict] = await Promise.all([
    !pass && token ? verifyTurnstile(token, ip) : null,
    local ? warmLocal(local) : null
  ]);
  if (verdict === 'ok') { pass = true; passCookie = makePassCookie(ip); }
  loadIndex();
  res.writeHead(200, {
    ...corsHeaders,
    ...(passCookie ? { 'Set-Cookie': passCookie } : {}),
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify({ pass }));
}

export default async function handler(req, res) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  if (req.method === 'OPTIONS') {
    res.writeHead(200, corsHeaders);
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'method not allowed' }));
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY || '';
  const local = getLocalConfig();

  // Cost & load guard: reject over-rate callers before hitting Mac Studio or Gemini.
  // 429 is handled with a friendly message on the client (js/deck.js).
  const rl = await checkRateLimit(clientIp(req));
  if (!rl.ok) {
    res.writeHead(429, {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Retry-After': String(rl.retryAfter || 60)
    });
    res.end(JSON.stringify({ error: 'rate_limited', retryAfter: rl.retryAfter || 60 }));
    return;
  }

  let body;
  try {
    body = req.body && typeof req.body === 'object' ? req.body : await readJsonBody(req);
  } catch (e) {
    res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'invalid JSON body' }));
    return;
  }

  if (body.mode === 'warm') {
    await handleWarm(req, res, corsHeaders, body, local);
    return;
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) {
    res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'messages required' }));
    return;
  }
  if (messages.length > MAX_MESSAGES) {
    res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'too many messages' }));
    return;
  }

  // Bot gate: first message of a session must carry a Turnstile token; the
  // signed pass cookie covers the rest of the conversation.
  let passCookie = null;
  if (TURNSTILE_SECRET && !hasValidPass(req.headers.cookie, clientIp(req))) {
    const token = typeof body.turnstileToken === 'string' ? body.turnstileToken.slice(0, 4096) : '';
    const verdict = token ? await verifyTurnstile(token, clientIp(req)) : 'denied';
    if (verdict === 'denied') {
      res.writeHead(403, { ...corsHeaders, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'turnstile_required' }));
      return;
    }
    if (verdict === 'ok') passCookie = makePassCookie(clientIp(req));
    // verdict 'error': siteverify outage — fail open for this request without
    // issuing a pass, so protection resumes as soon as Cloudflare recovers.
  }

  const trimmed = messages
    .slice(-MAX_TURNS)
    .filter(m => m && typeof m.content === 'string' && (m.role === 'user' || m.role === 'assistant'))
    .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));

  const lastUser = [...trimmed].reverse().find(m => m.role === 'user');
  const question = lastUser ? lastUser.content : '';
  const turnCount = trimmed.filter(m => m.role === 'user').length || 1;

  // Visitor left a message while the personal AI server was offline — store it
  // in KV immediately without requiring an LLM provider.
  if (body.mode === 'message') {
    await logOfflineMessage(question);
    writeSse(
      res,
      corsHeaders,
      "Got it, saved your message for Luke. If you want a reply back, drop me a message on X: https://x.com/lukevz",
      passCookie ? { 'Set-Cookie': passCookie } : {}
    );
    res.end();
    return;
  }

  if (!apiKey && !local) {
    await saveInteraction(question, { category: 'general', topic: '', suggestion: '' }, {
      answer: '', provider: 'error', status: 500, turn: turnCount
    }).catch(() => {});
    res.writeHead(500, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'No LLM provider configured (set LOCAL_LLM_URL or GEMINI_API_KEY)' }));
    return;
  }

  // Hard daily Gemini spend ceiling — checked up front only when Gemini is the
  // sole provider; when local Qwen is configured, we only check it if falling back.
  if (!local && await tokenCeilingReached()) {
    const ceilingText = "I've hit my thinking budget for today, so I'm going quiet until tomorrow. If it can't wait, DM me: linkedin.com/in/lukevz";
    await saveInteraction(question, { category: 'general', topic: '', suggestion: '' }, {
      answer: ceilingText, provider: 'ceiling', status: 200, turn: turnCount
    }).catch(() => {});
    writeSse(res, corsHeaders, ceilingText);
    res.end();
    return;
  }

  const core = loadCoreContext();
  const voiceExamples = loadVoiceExamples();
  const systemPrompt = buildSystemPrompt(core, voiceExamples);
  const kbOutline = loadNoteTitles();

  // Classify in parallel with answering (classifier stays on Gemini so it
  // doesn't contend with the main answer on local GPU). KV write waits until
  // answering completes so the log row includes reply text + provider status.
  const classifyPromise = startClassification(apiKey, question, kbOutline);

  // SSE headers open on the first thing worth sending: a status event (the model
  // is running a search round, which the site's mascot acts out) or the first
  // visible token. Falling back from local Qwen to Gemini keys off `answering`
  // (an answer token has gone out), NOT off the headers, so a status event never
  // costs the fallback. Once the headers are out a failure can't be an HTTP
  // status any more, so fail() sends it down the stream as {error:{status}}.
  // X-Chat-Provider names whoever opened the stream.
  let sseOpen = false;
  let answering = false;
  let capturedAnswer = '';
  const appendAnswer = (chunk) => {
    if (chunk && capturedAnswer.length < 2000) {
      capturedAnswer = (capturedAnswer + chunk).slice(0, 2000);
    }
  };
  const openStream = (providerName) => {
    if (sseOpen) return;
    sseOpen = true;
    res.writeHead(200, {
      ...corsHeaders,
      ...(passCookie ? { 'Set-Cookie': passCookie } : {}),
      'X-Chat-Provider': providerName,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
  };
  const sendEvent = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  const makeTokenWriter = (providerName) => (token) => {
    openStream(providerName);
    answering = true;
    appendAnswer(token);
    sendEvent({ choices: [{ delta: { content: token } }] });
  };
  const makeStatusWriter = (providerName) => (status) => {
    if (answering) return;
    openStream(providerName);
    sendEvent({ status });
  };
  // Text that didn't stream token by token: a canned line, or a reply that came back whole.
  const sendText = (text, providerName) => {
    openStream(providerName);
    appendAnswer(text);
    for (let i = 0; i < text.length; i += 120) {
      sendEvent({ choices: [{ delta: { content: text.slice(i, i + 120) } }] });
    }
  };
  let logFlushed = false;
  const flushLog = async (meta = {}) => {
    if (logFlushed) return;
    logFlushed = true;
    try {
      const cls = await Promise.race([
        classifyPromise,
        new Promise(r => setTimeout(() => r({ category: 'general', topic: '', suggestion: '' }), LOG_TIMEOUT_MS))
      ]);
      await Promise.race([
        saveInteraction(question, cls, { ...meta, turn: turnCount }),
        new Promise(r => setTimeout(r, LOG_TIMEOUT_MS))
      ]);
    } catch (e) {
      console.warn('[chat] logInteraction failed:', e.message);
    }
  };
  const fail = async (status, body) => {
    await flushLog({ answer: capturedAnswer, provider: 'error', status: status || 500 });
    if (sseOpen) {
      sendEvent({ error: { status } });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
    res.writeHead(status, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  let outcome = null;
  let usedProvider = 'gemini';

  if (local) {
    const turn = await acquireNetworkTurn(ipBucket(clientIp(req)));
    const slot = turn.acquired
      ? await acquireLocalSlot(local.maxConcurrent)
      : { acquired: false, slotKey: null };
    if (slot.acquired) {
      const localProvider = {
        kind: 'local',
        protocol: local.protocol,
        model: local.model,
        think: local.think,
        keepAlive: local.keepAlive,
        reasoningEffort: local.reasoningEffort,
        maxTokens: local.think === false ? MAX_ANSWER_TOKENS : LOCAL_MAX_ANSWER_TOKENS,
        deadline: Date.now() + local.timeoutMs,
        recordTokens: false,
        call: (payload, remainingMs) => callLocal(local, payload, remainingMs)
      };
      try {
        outcome = await answerWithTools(localProvider, systemPrompt, trimmed, apiKey, makeTokenWriter('local'), makeStatusWriter('local'));
        if (!outcome.errorStatus) {
          usedProvider = 'local';
        } else {
          console.warn(`[chat] local LLM error (${outcome.errorStatus}): ${outcome.errorBody}`);
        }
      } catch (e) {
        console.warn('[chat] local LLM unreachable:', e.message);
        outcome = { errorStatus: 502, errorBody: e.message, streamed: answering };
      } finally {
        await releaseLocalSlot(slot.slotKey);
      }
    } else {
      console.warn(`[chat] local LLM busy (${turn.acquired ? 'max concurrency reached' : 'this network already has a chat running'}), falling back to Gemini`);
      outcome = { errorStatus: 503, errorBody: 'local LLM busy', streamed: false };
    }
    await releaseNetworkTurn(turn);
  }

  // Fallback to Gemini (only if no answer token has gone out yet).
  if (!answering && (!outcome || outcome.errorStatus)) {
    if (!apiKey) {
      const status = outcome?.errorStatus || 502;
      await fail(status, { error: 'upstream error', status, detail: outcome?.errorBody || 'local LLM unavailable' });
      return;
    }

    if (local && await tokenCeilingReached()) {
      const ceilingText = "I've hit my thinking budget for today, so I'm going quiet until tomorrow. If it can't wait, DM me: linkedin.com/in/lukevz";
      sendText(ceilingText, 'gemini');
      res.write('data: [DONE]\n\n');
      await flushLog({ answer: ceilingText, provider: 'ceiling', status: 200 });
      res.end();
      return;
    }

    const geminiProvider = {
      kind: 'gemini',
      model: MODEL,
      reasoningEffort: '',
      maxTokens: MAX_ANSWER_TOKENS,
      deadline: null,
      recordTokens: true,
      call: (payload) => callGeminiWithRetry(apiKey, payload)
    };
    try {
      outcome = await answerWithTools(geminiProvider, systemPrompt, trimmed, apiKey, makeTokenWriter('gemini'), makeStatusWriter('gemini'));
      usedProvider = 'gemini';
    } catch (e) {
      if (!answering) {
        await fail(502, { error: 'upstream fetch failed', detail: e.message });
        return;
      }
      outcome = { text: '', streamed: true };
    }
  }

  if (!answering && outcome?.errorStatus) {
    const errorTag = outcome.errorStatus === 429 ? 'rate_limited' : 'upstream error';
    await fail(outcome.errorStatus || 502, { error: errorTag, status: outcome.errorStatus, detail: outcome.errorBody });
    return;
  }

  if (!answering) sendText(outcome?.text || "Hmm, lost my train of thought. Ask me that again?", usedProvider);
  res.write('data: [DONE]\n\n');
  await flushLog({ answer: capturedAnswer, provider: usedProvider, status: 200 });
  res.end();
}

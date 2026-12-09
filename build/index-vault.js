/**
 * Vault indexer — builds the committed search index for the second-brain chat KB.
 *
 * Pipeline (all build time, request time never embeds or synthesizes):
 *   1. Walk content/second-brain, parse frontmatter, chunk by ## heading
 *      (whole note stays one chunk under ~300 words), prepend
 *      title/tags/dates/status into each chunk's text.
 *   2. Synthesis pass: group notes by MOC, by tag, and by year; Gemini
 *      Flash-Lite writes a first-person summary note per group, indexed as
 *      type: synthesis. Cached by group content hash — a rebuild only
 *      regenerates groups whose member notes changed.
 *   3. Embed every chunk with gemini-embedding-001 (cached by chunk hash).
 *   4. Build BM25 term stats over the same chunks in the same pass.
 *
 * Output: src/data/brain-index.json (committed).
 *
 * Without a Gemini key the index is still written (BM25 works; new/changed
 * chunks get embedding: null and changed synthesis groups are skipped) so the
 * script is safe to run anywhere, including CI.
 *
 * Key lookup order: GEMINI_API_KEY env var, then gemini-config.js at repo root
 * (gitignored, same pattern as music-config.js) exporting { apiKey }.
 * Tip: `set -a && source .env.local && set +a` before running locally.
 *
 * Usage: node build/index-vault.js   (or: npm run index)
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'fs';
import { join, dirname, relative } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';
import { loadApiKey } from './gemini-key.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const vaultDir = join(rootDir, 'content', 'second-brain');
const workJsonPath = join(rootDir, 'content', 'work.json');
const careerJsonPath = join(rootDir, 'content', 'career.json');
const heyWorldPath = join(rootDir, 'content', 'hey-world.json');
const moreDir = join(rootDir, 'content', 'more');
const writingDir = join(rootDir, 'content', 'writing');
const videosDir = join(rootDir, 'content', 'videos');
const indexHtmlPath = join(rootDir, 'index.html');
const outPath = join(rootDir, 'src', 'data', 'brain-index.json');

const EMBED_MODEL = 'gemini-embedding-001';
const EMBED_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/embeddings';
// gemini-embedding-001 defaults to 3072 dims; 1536 (MRL-truncated) halves the
// index size with negligible quality loss. Truncated vectors are NOT unit-length,
// so we re-normalize below — cosine at query time is then a plain dot product.
const EMBED_DIMS = 1536;

const CHAT_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const SYNTH_MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
// Part of every group's cache hash — bump to force full synthesis regeneration
// after changing the synthesis prompt.
const SYNTH_PROMPT_VERSION = 'v1';

const SINGLE_CHUNK_MAX_WORDS = 300;
const EXCLUDE_FILES = new Set(['AGENTS.md', 'CLAUDE.md']);

// ---------- vault walking ----------

function walkVault(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) files.push(...walkVault(full));
    else if (entry.endsWith('.md') && !EXCLUDE_FILES.has(entry)) files.push(full);
  }
  return files;
}

// ---------- parsing ----------

// Minimal YAML frontmatter parser: flat string values plus [a, b] inline lists.
// The vault schema (see content/second-brain/AGENTS.md) never nests deeper.
function parseFrontmatter(raw) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { meta: {}, body: raw };
  const meta = {};
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, valueRaw] = kv;
    const value = valueRaw.replace(/\s+#.*$/, '').trim();
    if (value.startsWith('[') && value.endsWith(']')) {
      meta[key] = value.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean);
    } else {
      meta[key] = value;
    }
  }
  return { meta, body: raw.slice(match[0].length) };
}

// [[Target|display]] -> display, [[Target]] -> Target. Chunks are read by the
// retriever and the model as plain text; link syntax is noise to both.
function stripWikilinks(text) {
  return text.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
             .replace(/\[\[([^\]]+)\]\]/g, '$1');
}

function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

function sha1(s) {
  return createHash('sha1').update(s).digest('hex');
}

// Load every note with its metadata, cleaned body, and outgoing wikilink
// targets (the link graph drives the MOC synthesis groups).
function loadNotes(files) {
  const notes = [];
  for (const file of files) {
    const rel = relative(vaultDir, file);
    const { meta, body } = parseFrontmatter(readFileSync(file, 'utf8'));
    const links = [...body.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map(m => m[1].trim());
    const clean = stripWikilinks(body).trim();
    if (!clean) continue;
    notes.push({
      rel,
      meta,
      clean,
      links,
      title: meta.title || rel.replace(/\.md$/, ''),
      tags: Array.isArray(meta.tags) ? meta.tags : []
    });
  }
  return notes;
}

// ---------- chunking ----------

// Split a note body into { heading, text } sections on ## headings.
function splitSections(body) {
  const lines = body.split('\n');
  const sections = [];
  let heading = '';
  let buf = [];
  const flush = () => {
    const text = buf.join('\n').trim();
    if (text) sections.push({ heading, text });
    buf = [];
  };
  for (const line of lines) {
    const h = line.match(/^##\s+(.+)$/);
    if (h) { flush(); heading = h[1].trim(); continue; }
    buf.push(line);
  }
  flush();
  return sections;
}

// The chunk header the model actually sees — dates and status ride inside the
// text so the model can reason about recency and trust, not just metadata.
function chunkHeader(meta) {
  const tags = Array.isArray(meta.tags) ? meta.tags.join(', ') : (meta.tags || '');
  return [
    `TITLE: ${meta.title || ''}`,
    `TAGS: ${tags}`,
    `TYPE: ${meta.type || ''} | STATUS: ${meta.status || ''}`,
    `CREATED: ${meta.created || ''} | UPDATED: ${meta.updated || ''}`
  ].join('\n');
}

function buildChunks(notes) {
  const chunks = [];
  for (const note of notes) {
    const whole = wordCount(note.clean) <= SINGLE_CHUNK_MAX_WORDS;
    const sections = whole ? [{ heading: '', text: note.clean }] : splitSections(note.clean);
    for (const section of sections) {
      const headingLine = section.heading ? `\n## ${section.heading}` : '';
      const text = `${chunkHeader(note.meta)}${headingLine}\n\n${section.text}`;
      chunks.push({
        id: sha1(`${note.rel}#${section.heading}`).slice(0, 12),
        file: note.rel,
        title: note.title,
        heading: section.heading || null,
        tags: note.tags,
        type: note.meta.type || 'evergreen',
        status: note.meta.status || 'seed',
        created: note.meta.created || null,
        updated: note.meta.updated || null,
        text,
        hash: sha1(text)
      });
    }
  }
  return chunks;
}

// Same slug function js/paper.js uses for /#writing/<slug> and /#videos/<slug>.
function filenameToSlug(name) {
  return name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

function decodeHtmlEntities(str = '') {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, ', ')
    .replace(/&ndash;/g, '-')
    .replace(/&rarr;/g, '->')
    .replace(/&middot;/g, '·')
    .replace(/&copy;/g, '(c)')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&amp;/g, '&');
}

function makeSiteChunk({ id, file, title, heading = null, tags = [], type = 'source', date, body }) {
  const cleanBody = body.trim();
  const tagLine = tags.join(', ');
  const headingLine = heading ? `\n## ${heading}` : '';
  const text = `TITLE: ${title}\nTYPE: ${type} | STATUS: settled | UPDATED: ${date}\nTAGS: ${tagLine}${headingLine}\n\n${cleanBody}`;
  return {
    id,
    file,
    title,
    heading,
    tags,
    type,
    status: 'settled',
    created: date,
    updated: date,
    text,
    hash: sha1(text)
  };
}

// Index ALL live site content (index.html cards, work.json, career.json,
// more/*.json, hey-world.json, writing/*.md, videos/*.md) so the chat never
// contradicts what is currently published on lukevz.com.
function buildPortfolioChunks() {
  const chunks = [];

  // 1. Live homepage cards (index.html)
  if (existsSync(indexHtmlPath)) {
    try {
      const html = readFileSync(indexHtmlPath, 'utf8');
      const mtime = statSync(indexHtmlPath).mtime.toISOString().slice(0, 10);
      const cardRe = /<section\s+class="card[^"]*"\s+data-card="([^"]+)"[^>]*>([\s\S]*?)<\/section>\s*(?=<section\s+class="card|<\/main>)/g;
      const cardTitles = {
        hero: 'Site card: Hero & intro',
        work: 'Site card: Selected work overview',
        about: 'Site card: About & Now',
        capabilities: 'Site card: Capabilities & core skills',
        'how-i-operate': 'Site card: How I operate',
        experience: 'Site card: Experience & colleague testimonials',
        contact: 'Site card: Contact'
      };
      for (const m of html.matchAll(cardRe)) {
        const card = m[1];
        if (card === 'contact') continue;
        let inner = m[2]
          .replace(/<div class="ask[\s\S]*?<\/form>\s*<\/div>/g, ' ')
          .replace(/<footer class="card-foot">[\s\S]*?<\/footer>/g, ' ')
          .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
          .replace(/<\/(p|h1|h2|h3|h4|li|tr|blockquote|figcaption|section|div)>/gi, '\n')
          .replace(/<t[hd][^>]*>/gi, ' | ')
          .replace(/<[^>]+>/g, ' ');
        inner = decodeHtmlEntities(inner)
          .replace(/[ \t]+/g, ' ')
          .replace(/\n[ \t]+/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        if (!inner) continue;
        const route = card === 'hero' ? '/' : `/#${card}`;
        chunks.push(makeSiteChunk({
          id: `site:card:${card}`,
          file: `index.html#${card}`,
          title: cardTitles[card] || `Site card: ${card}`,
          tags: ['site', card],
          date: mtime,
          body: `Route on site: ${route}\n\n${inner}`
        }));
      }
    } catch (e) {
      console.warn('  ⚠ failed to index index.html:', e.message);
    }
  }

  // 2. Case studies (content/work.json)
  if (existsSync(workJsonPath)) {
    try {
      const work = JSON.parse(readFileSync(workJsonPath, 'utf8'));
      const mtime = statSync(workJsonPath).mtime.toISOString().slice(0, 10);
      for (const [slug, c] of Object.entries(work)) {
        const rows = (c.rows || []).map(([k, v]) => `${k}: ${v}`).join('\n');
        const decisions = (c.decisions || [])
          .map(d => (typeof d === 'string' ? `- ${d}` : `- ${d.title}: ${d.body}`))
          .join('\n');
        const outcomes = (c.outcomes || []).map(o => `- ${o}`).join('\n');
        const routeNote = c.soon ? `Route on site: /#work (${c.eyebrow || slug}, case study coming soon)` : `Route on site: /#work/${slug}`;
        const body = [
          routeNote,
          rows,
          `Problem: ${c.problem}`,
          `Decisions:\n${decisions}`,
          `Metric: ${c.metric}\nOutcomes:\n${outcomes}`,
          `In hindsight: ${c.hind}`
        ].join('\n\n');
        chunks.push(makeSiteChunk({
          id: `work:${slug}`,
          file: `work.json#${slug}`,
          title: `Case study: ${c.headline}`,
          heading: c.eyebrow || null,
          tags: ['case-studies', 'work', slug],
          type: 'project',
          date: mtime,
          body
        }));
      }
    } catch (e) {
      console.warn('  ⚠ failed to index content/work.json:', e.message);
    }
  }

  // 3. Career timeline & core principles (content/career.json)
  if (existsSync(careerJsonPath)) {
    try {
      const career = JSON.parse(readFileSync(careerJsonPath, 'utf8'));
      const mtime = statSync(careerJsonPath).mtime.toISOString().slice(0, 10);
      const roles = (career.timeline || []).map(r => {
        const bullets = (r.highlights || []).map(b => `  - ${b}`).join('\n');
        return `${r.role} at ${r.company} (${r.period})\n${r.summary}\n${bullets}`;
      }).join('\n\n');
      const traits = (career.principles?.traits || []).map(t => `- ${t.title}: ${t.text}`).join('\n');
      const body = `Route on site: /#career\n\n## Timeline\n${roles}\n\n## ${career.principles?.headline || 'Core principles'}\n${career.principles?.intro || ''}\n${traits}`;
      chunks.push(makeSiteChunk({
        id: 'site:career',
        file: 'career.json',
        title: 'Career timeline and core principles',
        tags: ['careers', 'site', 'leadership'],
        date: mtime,
        body
      }));
    } catch (e) {
      console.warn('  ⚠ failed to index content/career.json:', e.message);
    }
  }

  // 4. More pages: gear, app stack, resources, bookshelf (content/more/*.json)
  const gearPath = join(moreDir, 'gear.json');
  if (existsSync(gearPath)) {
    try {
      const items = JSON.parse(readFileSync(gearPath, 'utf8'));
      const mtime = statSync(gearPath).mtime.toISOString().slice(0, 10);
      const lines = items.map(g => `- ${g.name}: ${g.detail}`).join('\n');
      chunks.push(makeSiteChunk({
        id: 'site:gear',
        file: 'more/gear.json',
        title: 'Current hardware and gear list',
        tags: ['gear', 'site'],
        date: mtime,
        body: `Route on site: /#gear\n\n${lines}`
      }));
    } catch (e) {
      console.warn('  ⚠ failed to index content/more/gear.json:', e.message);
    }
  }

  const appstackPath = join(moreDir, 'appstack.json');
  if (existsSync(appstackPath)) {
    try {
      const items = JSON.parse(readFileSync(appstackPath, 'utf8'));
      const mtime = statSync(appstackPath).mtime.toISOString().slice(0, 10);
      const lines = items.map(a => `- ${a.name}: ${a.detail}`).join('\n');
      chunks.push(makeSiteChunk({
        id: 'site:appstack',
        file: 'more/appstack.json',
        title: 'Current core app stack',
        tags: ['tools', 'productivity', 'site'],
        date: mtime,
        body: `Route on site: /#appstack\n\n${lines}`
      }));
    } catch (e) {
      console.warn('  ⚠ failed to index content/more/appstack.json:', e.message);
    }
  }

  const resourcesPath = join(moreDir, 'resources.json');
  if (existsSync(resourcesPath)) {
    try {
      const data = JSON.parse(readFileSync(resourcesPath, 'utf8'));
      const mtime = statSync(resourcesPath).mtime.toISOString().slice(0, 10);
      const sections = (data.categories || [])
        .filter(cat => Array.isArray(cat.items) && cat.items.length)
        .map(cat => `## ${cat.name}\n` + cat.items.map(it => `- ${it.name}${it.by ? ` (${it.by})` : ''}: ${it.note}`).join('\n'))
        .join('\n\n');
      if (sections) {
        chunks.push(makeSiteChunk({
          id: 'site:resources',
          file: 'more/resources.json',
          title: 'Curated UX resources and mental models',
          tags: ['design', 'resources', 'site'],
          date: mtime,
          body: `Route on site: /#resources\n\n${sections}`
        }));
      }
    } catch (e) {
      console.warn('  ⚠ failed to index content/more/resources.json:', e.message);
    }
  }

  const bookshelfPath = join(moreDir, 'bookshelf.json');
  if (existsSync(bookshelfPath)) {
    try {
      const books = JSON.parse(readFileSync(bookshelfPath, 'utf8'));
      const mtime = statSync(bookshelfPath).mtime.toISOString().slice(0, 10);
      const lines = books.map(b => {
        const meta = [
          b.series || null,
          b.rating ? `rated ${b.rating}/5` : null,
          b.read ? `${b.readSource === 'added' ? 'added' : 'read'} ${b.read}` : null
        ].filter(Boolean).join(', ');
        return `- ${b.title} by ${b.author}${meta ? ` (${meta})` : ''}: ${b.desc}`;
      });
      // Split into ~25-book chunks so each chunk fits comfortably inside tool-result caps.
      for (let i = 0; i < lines.length; i += 25) {
        const part = Math.floor(i / 25) + 1;
        chunks.push(makeSiteChunk({
          id: `site:bookshelf:${part}`,
          file: `more/bookshelf.json#${part}`,
          title: `Bookshelf reading list (part ${part})`,
          tags: ['books', 'reading', 'site'],
          date: mtime,
          body: `Route on site: /#bookshelf\n\n${lines.slice(i, i + 25).join('\n')}`
        }));
      }
    } catch (e) {
      console.warn('  ⚠ failed to index content/more/bookshelf.json:', e.message);
    }
  }

  // 5. HEY World feed summary (content/hey-world.json)
  if (existsSync(heyWorldPath)) {
    try {
      const posts = JSON.parse(readFileSync(heyWorldPath, 'utf8'));
      const mtime = statSync(heyWorldPath).mtime.toISOString().slice(0, 10);
      const lines = posts.map(p => `- ${p.title} (${p.date}): ${p.blurb} (${p.url})`);
      chunks.push(makeSiteChunk({
        id: 'writing:hey-world',
        file: 'hey-world.json',
        title: 'Published writing on HEY World',
        tags: ['writing', 'essays', 'hey-world'],
        date: mtime,
        body: `Published writing from my HEY World feed, listed at /#writing:\n${lines.join('\n')}`
      }));
    } catch (e) {
      console.warn('  ⚠ failed to index content/hey-world.json:', e.message);
    }
  }

  // 6. Full published writing posts (content/writing/*.md) and video notes (content/videos/*.md)
  for (const [kind, dir, routeBase] of [
    ['writing', writingDir, '/#writing'],
    ['videos', videosDir, '/#videos']
  ]) {
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      if (!entry.endsWith('.md')) continue;
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) continue;
      const raw = readFileSync(full, 'utf8');
      const { meta, body } = parseFrontmatter(raw);
      const name = entry.replace(/\.md$/, '');
      const slug = filenameToSlug(name);
      const route = `${routeBase}/${slug}`;
      const cleaned = body
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/^\s*#\s+.+\n+/, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (!cleaned) continue;
      const date = meta.date || statSync(full).mtime.toISOString().slice(0, 10);
      const whole = wordCount(cleaned) <= SINGLE_CHUNK_MAX_WORDS;
      const sections = whole ? [{ heading: '', text: cleaned }] : splitSections(cleaned);
      for (const section of sections) {
        chunks.push(makeSiteChunk({
          id: sha1(`${kind}:${entry}#${section.heading}`).slice(0, 12),
          file: `${kind}/${entry}`,
          title: name,
          heading: section.heading || null,
          tags: [kind, 'site'],
          date,
          body: `Route on site: ${route}\n\n${section.text}`
        }));
      }
    }
  }

  return chunks;
}

// ---------- synthesis pass ----------

// Most "understand me" questions aren't answered by any single note. These
// groups get a first-person summary written across their member notes.
function buildGroups(notes) {
  const byTitle = new Map(notes.map(n => [n.title, n]));
  const groups = [];
  const seenMemberSets = new Set();
  const memberKey = members => members.map(n => n.rel).sort().join('|');

  const push = (group) => {
    const key = memberKey(group.members);
    if (seenMemberSets.has(key)) return; // identical member set already grouped
    seenMemberSets.add(key);
    groups.push(group);
  };

  // By MOC: the MOC plus everything it links to plus everything linking to it.
  for (const moc of notes.filter(n => n.meta.type === 'moc')) {
    const members = new Set([moc]);
    for (const target of moc.links) {
      const linked = byTitle.get(target);
      if (linked) members.add(linked);
    }
    for (const note of notes) {
      if (note.links.includes(moc.title)) members.add(note);
    }
    if (members.size >= 3) {
      push({
        kind: 'moc',
        label: moc.title.replace(/\s*MOC$/i, ''),
        tags: moc.tags.filter(t => t !== 'mocs'),
        members: [...members]
      });
    }
  }

  // By tag: every tag carried by 3+ notes.
  const tagMap = new Map();
  for (const note of notes) {
    for (const tag of note.tags) {
      if (tag === 'mocs') continue;
      if (!tagMap.has(tag)) tagMap.set(tag, []);
      tagMap.get(tag).push(note);
    }
  }
  for (const [tag, members] of tagMap) {
    if (members.length >= 3) push({ kind: 'tag', label: tag, tags: [tag], members });
  }

  // By year created: what I was thinking about that year.
  const yearMap = new Map();
  for (const note of notes) {
    const year = String(note.meta.created || '').slice(0, 4);
    if (!/^\d{4}$/.test(year)) continue;
    if (!yearMap.has(year)) yearMap.set(year, []);
    yearMap.get(year).push(note);
  }
  for (const [year, members] of yearMap) {
    if (members.length >= 3) push({ kind: 'year', label: year, tags: [], members });
  }

  return groups;
}

function groupTitle(group) {
  if (group.kind === 'year') return `What I was thinking about in ${group.label}`;
  if (group.kind === 'tag') return `Across my notes on ${group.label}`;
  return `How I think about ${group.label}`;
}

// Reuse synthesis text from the previous index when the group's members are
// byte-identical — keyed by srcHash so any member edit regenerates the group.
function loadSynthCache() {
  if (!existsSync(outPath)) return new Map();
  try {
    const prev = JSON.parse(readFileSync(outPath, 'utf8'));
    return new Map((prev.chunks || [])
      .filter(c => c.type === 'synthesis' && c.srcHash && c.text)
      .map(c => [c.srcHash, c.text]));
  } catch (e) {
    return new Map();
  }
}

async function generateSynthesisBody(apiKey, group) {
  const label = group.kind === 'year'
    ? `what I was focused on and thinking about in ${group.label}`
    : group.kind === 'tag'
      ? `everything in my notes tagged "${group.label}"`
      : `${group.label}`;

  const system = `You are Luke, summarizing your own notes for your public knowledge base. Write ONE synthesis note in Luke's first person voice, drawing ONLY on the notes provided. Rules:
- 150 to 250 words, plain prose paragraphs. No markdown headings, no bullet lists.
- State positions plainly, the way the notes do. Keep Luke's contractions and directness.
- No em dashes anywhere. Use commas, periods, or colons instead.
- Never invent a fact, name, number, or date that is not in the notes.
- Spell out proper nouns so the note stands alone (say "Instinct, the veterinary software company", not "the company").
- Mention dates from the notes when they matter to how current a take is.
Return only the note text, nothing else.`;

  let corpus = group.members
    .map(n => `NOTE: ${n.title} (created ${n.meta.created || '?'}, updated ${n.meta.updated || '?'}, status ${n.meta.status || '?'})\n${n.clean}`)
    .join('\n\n---\n\n');
  if (corpus.length > 24000) corpus = corpus.slice(0, 24000);

  const res = await fetch(CHAT_URL, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: SYNTH_MODEL,
      temperature: 0.4,
      max_tokens: 600,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: `Topic: ${label}\n\nMy notes:\n\n${corpus}` }
      ]
    })
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`synthesis API ${res.status}: ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('synthesis: empty completion');
  return text;
}

async function buildSynthesisChunks(notes) {
  const groups = buildGroups(notes);
  const cache = loadSynthCache();
  const chunks = [];
  let generated = 0, reused = 0, skipped = 0;
  let apiKey;

  for (const group of groups) {
    const dates = group.members.map(n => n.meta.created).filter(Boolean).sort();
    const updates = group.members.map(n => n.meta.updated).filter(Boolean).sort();
    const meta = {
      title: groupTitle(group),
      tags: [...group.tags, 'synthesis'],
      type: 'synthesis',
      status: 'settled',
      created: dates[0] || null,
      updated: updates[updates.length - 1] || null
    };
    const srcHash = sha1([
      SYNTH_PROMPT_VERSION,
      group.kind,
      group.label,
      ...group.members.map(n => sha1(n.clean)).sort()
    ].join('|'));

    let text = cache.get(srcHash);
    if (text) {
      reused++;
    } else {
      apiKey = apiKey !== undefined ? apiKey : await loadApiKey();
      if (!apiKey) { skipped++; continue; }
      const body = await generateSynthesisBody(apiKey, group);
      text = `${chunkHeader(meta)}\nSYNTHESIS across ${group.members.length} notes\n\n${body}`;
      generated++;
    }

    chunks.push({
      id: sha1(`synthesis:${group.kind}:${group.label}`).slice(0, 12),
      file: `synthesis/${group.kind}/${group.label}`,
      title: meta.title,
      heading: null,
      tags: meta.tags,
      type: 'synthesis',
      status: 'settled',
      created: meta.created,
      updated: meta.updated,
      text,
      hash: sha1(text),
      srcHash
    });
  }

  if (skipped) console.warn(`  ⚠ synthesis: ${skipped} group(s) skipped (no Gemini key and not cached)`);
  console.log(`  synthesis: ${chunks.length} notes (${generated} generated, ${reused} cached) from ${groups.length} groups`);
  return chunks;
}

// ---------- BM25 ----------

function tokenize(text) {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length > 1);
}

function buildBm25(chunks) {
  const df = {};
  let totalLen = 0;
  for (const chunk of chunks) {
    const tokens = tokenize(chunk.text);
    const tf = {};
    for (const t of tokens) tf[t] = (tf[t] || 0) + 1;
    for (const t of Object.keys(tf)) df[t] = (df[t] || 0) + 1;
    chunk.tf = tf;
    chunk.dl = tokens.length;
    totalLen += tokens.length;
  }
  return { N: chunks.length, avgdl: chunks.length ? totalLen / chunks.length : 0, df };
}

// ---------- embeddings ----------

function loadEmbeddingCache() {
  if (!existsSync(outPath)) return new Map();
  try {
    const prev = JSON.parse(readFileSync(outPath, 'utf8'));
    return new Map((prev.chunks || [])
      .filter(c => c.hash && Array.isArray(c.embedding))
      .map(c => [c.hash, c.embedding]));
  } catch (e) {
    return new Map();
  }
}

function normalize(vec) {
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map(v => Number((v / norm).toFixed(5)));
}

async function embedBatch(apiKey, texts) {
  const res = await fetch(EMBED_URL, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: EMBED_MODEL, input: texts, dimensions: EMBED_DIMS })
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`embeddings API ${res.status}: ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  return data.data
    .sort((a, b) => a.index - b.index)
    .map(d => normalize(d.embedding));
}

async function addEmbeddings(chunks) {
  const cache = loadEmbeddingCache();
  let reused = 0;
  const pending = [];
  for (const chunk of chunks) {
    const cached = cache.get(chunk.hash);
    if (cached) { chunk.embedding = cached; reused++; }
    else pending.push(chunk);
  }

  if (!pending.length) {
    console.log(`  embeddings: all ${reused} reused from cache`);
    return true;
  }

  const apiKey = await loadApiKey();
  if (!apiKey) {
    for (const chunk of pending) chunk.embedding = null;
    console.warn(`  ⚠ no Gemini key (env GEMINI_API_KEY or gemini-config.js) — ${pending.length} chunk(s) written without embeddings (${reused} reused). BM25 still works; re-run with a key to fill vectors.`);
    return false;
  }

  // The Gemini embeddings endpoint caps batches at 100 inputs per request.
  for (let i = 0; i < pending.length; i += 100) {
    const batch = pending.slice(i, i + 100);
    const vectors = await embedBatch(apiKey, batch.map(c => c.text));
    batch.forEach((chunk, j) => { chunk.embedding = vectors[j]; });
  }
  console.log(`  embeddings: ${pending.length} embedded, ${reused} reused`);
  return true;
}

// ---------- change detection ----------

// A fingerprint of the index's *content*, ignoring `generatedAt` (which moves
// every run) and embedding vectors (which are a pure function of chunk text).
// Chunk hashes cover title/heading/body, so this changes exactly when a note or
// a regenerated synthesis note changes — which is the signal the gap re-check
// gates on.
function contentSignature(chunks) {
  const h = createHash('sha256');
  for (const hash of chunks.map(c => c.hash).sort()) h.update(hash + '\n');
  return h.digest('hex');
}

function previousSignature() {
  if (!existsSync(outPath)) return null;
  try {
    const prev = JSON.parse(readFileSync(outPath, 'utf8'));
    return contentSignature(prev.chunks || []);
  } catch {
    return null;
  }
}

// ---------- main ----------

// Returns { changed, noteCount, chunkCount }. `changed` is false only when the
// rebuilt index is byte-for-byte equivalent in content to the one on disk.
export async function indexVault() {
  if (!existsSync(vaultDir)) {
    console.warn('  ⚠ vault not found at content/second-brain — skipping index');
    return { changed: false, noteCount: 0, chunkCount: 0 };
  }
  const before = previousSignature();
  const files = walkVault(vaultDir);
  const notes = loadNotes(files);
  const chunks = buildChunks(notes);
  chunks.push(...buildPortfolioChunks());
  chunks.push(...await buildSynthesisChunks(notes));
  const bm25 = buildBm25(chunks);
  const complete = await addEmbeddings(chunks);

  const index = {
    generatedAt: new Date().toISOString(),
    embedModel: EMBED_MODEL,
    embedDims: EMBED_DIMS,
    embeddingsComplete: complete,
    bm25,
    chunks
  };
  writeFileSync(outPath, JSON.stringify(index));
  const kb = Math.round(statSync(outPath).size / 1024);
  const after = contentSignature(chunks);
  const changed = before !== after;
  console.log(`✓ brain-index.json: ${notes.length} notes → ${chunks.length} chunks (${kb} KB)${changed ? '' : ' — content unchanged'}`);
  return { changed, noteCount: notes.length, chunkCount: chunks.length };
}

// Run directly (not imported). The gap re-check runs against the index we just
// wrote, so it must be imported lazily — retrieve.js memoizes the file on first
// read and a static import here would be evaluated before writeFileSync.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  indexVault()
    .then(async ({ changed }) => {
      if (process.argv.includes('--no-gap-check')) return;
      const { resolveCoveredGaps } = await import('./check-gaps.js');
      await resolveCoveredGaps({
        indexChanged: changed,
        dryRun: process.argv.includes('--dry-run')
      });
    })
    .catch(e => { console.error('index-vault failed:', e); process.exit(1); });
}

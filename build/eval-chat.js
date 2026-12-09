#!/usr/bin/env node
/**
 * Automated eval suite for Ask Luke (/api/chat).
 * Checks factual accuracy, voice constraints, deflections, privacy, and latency.
 *
 * Usage:
 *   npm run eval
 *   node build/eval-chat.js --url=http://localhost:3111/api/chat
 *   node build/eval-chat.js --only=instinct-team,puffin
 */
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

// Load .env.local if present
const envLocalPath = join(rootDir, '.env.local');
if (existsSync(envLocalPath)) {
  for (const line of readFileSync(envLocalPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([^#\s=][^=]*?)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const args = Object.fromEntries(
  process.argv.slice(2).map(a => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.length ? v.join('=') : true];
  })
);

const casesPath = join(__dirname, 'eval-cases.json');
let cases = JSON.parse(readFileSync(casesPath, 'utf8'));
if (typeof args.only === 'string') {
  const wanted = new Set(args.only.split(',').map(s => s.trim()).filter(Boolean));
  cases = cases.filter(c => wanted.has(c.id));
}

const BANNED_GLOBAL = [
  { label: 'em dash (—)', re: /—/ },
  { label: 'leaked <think> tag', re: /<\/?think>/i },
  { label: 'broke persona ("as Luke")', re: /\bas luke\b/i },
  { label: 'mentioned vault/tools', re: /\b(knowledge base|search_notes|count_notes|brain-index)\b/i },
  { label: 'banned AI cliché', re: /\b(game-changer|leverage|synergy|best practices|dive in|delve|I'd be happy to|great question)\b/i }
];

const targetUrl = typeof args.url === 'string' ? args.url : null;
const chatHandler = targetUrl ? null : (await import('../api/chat.js')).default;

async function runCase(prompt) {
  const t0 = Date.now();
  let status = 0;
  let provider = '?';
  let ttft = null;
  let text = '';

  const parseSseLine = (line) => {
    if (!line.startsWith('data:') || line.includes('[DONE]')) return;
    try {
      const tok = JSON.parse(line.slice(5)).choices?.[0]?.delta?.content || '';
      if (tok) {
        if (ttft === null) ttft = Date.now() - t0;
        text += tok;
      }
    } catch { /* ignore */ }
  };

  if (targetUrl) {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] })
    });
    status = res.status;
    provider = res.headers.get('x-chat-provider') || '?';
    if (!res.ok) {
      return { status, provider, ttft, totalMs: Date.now() - t0, text: await res.text() };
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (value) buf += value;
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const l of lines) parseSseLine(l.trim());
      if (done) { if (buf.trim()) parseSseLine(buf.trim()); break; }
    }
  } else {
    let buf = '';
    const req = { method: 'POST', headers: {}, body: { messages: [{ role: 'user', content: prompt }] } };
    const res = {
      writeHead(s, h) {
        status = s;
        provider = h?.['X-Chat-Provider'] || h?.['x-chat-provider'] || '?';
      },
      write(chunk) {
        buf += String(chunk);
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const l of lines) parseSseLine(l.trim());
      },
      end(chunk) {
        if (chunk) this.write(chunk);
        if (buf.trim()) parseSseLine(buf.trim());
      }
    };
    await chatHandler(req, res);
  }

  return { status, provider, ttft, totalMs: Date.now() - t0, text: text.trim() };
}

function checkCase(c, res) {
  const failures = [];
  if (res.status !== 200) {
    failures.push(`HTTP ${res.status}: ${res.text.slice(0, 120)}`);
    return failures;
  }
  if (!res.text) {
    failures.push('empty answer');
    return failures;
  }

  for (const rule of BANNED_GLOBAL) {
    if (rule.re.test(res.text)) failures.push(rule.label);
  }

  const maxChars = c.maxChars || 750;
  if (res.text.length > maxChars) {
    failures.push(`too long (${res.text.length} > ${maxChars} chars)`);
  }

  if (Array.isArray(c.mustMatchAll)) {
    for (const pat of c.mustMatchAll) {
      if (!new RegExp(pat, 'i').test(res.text)) {
        failures.push(`missing required pattern /${pat}/i`);
      }
    }
  }

  if (Array.isArray(c.mustMatchAny) && c.mustMatchAny.length) {
    const ok = c.mustMatchAny.some(pat => new RegExp(pat, 'i').test(res.text));
    if (!ok) {
      failures.push(`matched none of [${c.mustMatchAny.join(', ')}]`);
    }
  }

  if (Array.isArray(c.mustNotMatch)) {
    for (const pat of c.mustNotMatch) {
      if (new RegExp(pat, 'i').test(res.text)) {
        failures.push(`matched forbidden "${pat}"`);
      }
    }
  }

  return failures;
}

let passed = 0;
const ttfts = [];
const totals = [];

console.log(`\nRunning ${cases.length} chat evals (${targetUrl || 'in-process api/chat.js'})...\n`);

for (const c of cases) {
  const res = await runCase(c.prompt);
  const failures = checkCase(c, res);
  const ok = failures.length === 0;
  if (ok) passed++;
  if (res.ttft != null) ttfts.push(res.ttft);
  totals.push(res.totalMs);

  const badge = ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m';
  console.log(`${badge}  ${c.id.padEnd(18)} ttft=${String(res.ttft ?? '-').padStart(5)}ms  total=${String(res.totalMs).padStart(5)}ms  [${res.provider}]`);
  if (!ok || args.verbose) {
    console.log(`      Q: ${c.prompt}`);
    console.log(`      A: ${res.text.replace(/\n+/g, ' ')}`);
    if (!ok) console.log(`      ✗  ${failures.join(' | ')}`);
  }
}

const avg = arr => arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
console.log(`\nResult: ${passed}/${cases.length} passed | avg TTFT ${avg(ttfts)}ms | avg total ${avg(totals)}ms\n`);
process.exit(passed === cases.length ? 0 : 1);

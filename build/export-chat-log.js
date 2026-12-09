/**
 * Chat audit exporter — pulls visitor questions, bot replies, offline
 * messages, and open KB gaps from /api/chat-insights and merges them into
 * lightweight local files you can open in Numbers/Excel or inspect as JSON:
 *
 *   logs/chat-audit.csv   (spreadsheet)
 *   logs/chat-audit.json  (structured JSON + open gaps)
 *
 * Merges incrementally with any previous logs/chat-audit.json so older entries
 * stay preserved locally even after KV rotates past its 1,000-entry cap.
 *
 * Usage:
 *   npm run chat-audit
 *   npm run chat-audit -- --limit=500
 *   npm run chat-audit -- --fresh
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const logsDir = join(rootDir, 'logs');
const csvPath = join(logsDir, 'chat-audit.csv');
const jsonPath = join(logsDir, 'chat-audit.json');

const CSV_COLUMNS = [
  'timestamp',
  'type',
  'turn',
  'visitor_text',
  'reply',
  'provider',
  'status',
  'category',
  'topic'
];

function loadEnvVar(name) {
  if (process.env[name]) return process.env[name];
  for (const file of ['.env.local', '.env']) {
    const p = join(rootDir, file);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m || m[1] !== name) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (val) return val;
    }
  }
  return '';
}

function parseArgs(argv) {
  const opts = { limit: 1000, fresh: false, url: '' };
  for (const arg of argv) {
    if (arg === '--fresh') opts.fresh = true;
    else if (arg.startsWith('--limit=')) {
      const n = parseInt(arg.slice('--limit='.length), 10);
      if (Number.isFinite(n) && n > 0) opts.limit = Math.min(n, 1000);
    } else if (arg.startsWith('--url=')) {
      opts.url = arg.slice('--url='.length).trim();
    }
  }
  return opts;
}

function entryKey(e) {
  return `${e.timestamp || ''}|${e.type || ''}|${e.visitor_text || ''}`;
}

function normalizeQuestion(q) {
  return {
    timestamp: q.ts || '',
    type: 'chat',
    turn: q.turn || 1,
    visitor_text: q.q || '',
    reply: q.a || '',
    provider: q.provider || '',
    status: q.status ?? '',
    category: q.category || 'general',
    topic: q.topic || ''
  };
}

function normalizeOfflineMessage(m) {
  return {
    timestamp: m.ts || '',
    type: 'offline_message',
    turn: 1,
    visitor_text: m.msg || '',
    reply: '',
    provider: 'offline',
    status: 200,
    category: 'offline_message',
    topic: ''
  };
}

function csvCell(value) {
  const s = String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildCsv(entries) {
  const header = CSV_COLUMNS.join(',');
  const rows = entries.map(e => CSV_COLUMNS.map(col => csvCell(e[col])).join(','));
  return '\uFEFF' + [header, ...rows].join('\n') + '\n';
}

export function mergeEntries(previous, incoming) {
  const map = new Map();
  for (const e of previous) map.set(entryKey(e), e);
  let added = 0;
  for (const e of incoming) {
    const k = entryKey(e);
    if (!map.has(k)) added += 1;
    const prev = map.get(k);
    map.set(k, prev ? { ...prev, ...e, reply: e.reply || prev.reply || '' } : e);
  }
  const merged = [...map.values()].sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  return { merged, added };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const key = loadEnvVar('CHAT_INSIGHTS_KEY');
  if (!key) {
    console.error('CHAT_INSIGHTS_KEY not found in env or .env.local.');
    console.error('Add CHAT_INSIGHTS_KEY=... from Vercel Project Settings -> Environment Variables to .env.local and re-run.');
    process.exit(1);
  }

  const baseUrl = (opts.url || loadEnvVar('CHAT_INSIGHTS_URL') || 'https://lukevz.com').replace(/\/$/, '');
  const endpoint = `${baseUrl}/api/chat-insights?key=${encodeURIComponent(key)}&limit=${opts.limit}`;
  const res = await fetch(endpoint);
  if (!res.ok) {
    console.error(`Failed to fetch chat insights (${res.status}): ${(await res.text()).slice(0, 200)}`);
    process.exit(1);
  }
  const data = await res.json();

  const incoming = [
    ...(Array.isArray(data.questions) ? data.questions.map(normalizeQuestion) : []),
    ...(Array.isArray(data.messages) ? data.messages.map(normalizeOfflineMessage) : [])
  ].filter(e => e.visitor_text);

  let previous = [];
  if (!opts.fresh && existsSync(jsonPath)) {
    try {
      const existing = JSON.parse(readFileSync(jsonPath, 'utf8'));
      if (Array.isArray(existing.entries)) previous = existing.entries;
    } catch {
      previous = [];
    }
  }

  const { merged, added } = mergeEntries(previous, incoming);
  const gaps = Array.isArray(data.gaps) ? data.gaps : [];

  mkdirSync(logsDir, { recursive: true });
  writeFileSync(csvPath, buildCsv(merged), 'utf8');
  writeFileSync(jsonPath, JSON.stringify({
    updatedAt: new Date().toISOString(),
    sourceUrl: baseUrl,
    totals: {
      entries: merged.length,
      chats: merged.filter(e => e.type === 'chat').length,
      offlineMessages: merged.filter(e => e.type === 'offline_message').length,
      openGaps: gaps.length
    },
    gaps,
    entries: merged
  }, null, 2) + '\n', 'utf8');

  console.log(`Saved ${csvPath}`);
  console.log(`Saved ${jsonPath}`);
  console.log(`Entries: ${merged.length} total (+${added} new) — ${merged.filter(e => e.type === 'chat').length} chats, ${merged.filter(e => e.type === 'offline_message').length} offline messages, ${gaps.length} open gaps.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

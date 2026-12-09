#!/usr/bin/env node
/**
 * Build an MLX LoRA training dataset (train.jsonl / valid.jsonl) for Luke's
 * voice & behavior from existing site content:
 *   - content/about/conversations.md (highest-signal Q/A pairs)
 *   - content/second-brain/ (settled first-person notes)
 *   - content/work.json (case studies with exact /#work/<slug> routes)
 *   - optional content/transcripts/*.vtt or *.txt (YouTube transcripts via yt-dlp)
 *
 * Output: build/lora/train.jsonl and build/lora/valid.jsonl (gitignored).
 * Usage:  npm run lora-data
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const outDir = join(rootDir, 'build', 'lora');
const conversationsPath = join(rootDir, 'content', 'about', 'conversations.md');
const vaultDir = join(rootDir, 'content', 'second-brain');
const workPath = join(rootDir, 'content', 'work.json');
const transcriptsDir = join(rootDir, 'content', 'transcripts');

// Compact system prompt used for LoRA training — the adapter learns voice and
// brevity in the weights instead of spending 3,000+ prompt tokens every turn.
const COMPACT_SYSTEM = "You are Luke van Zyl replying in first person on lukevz.com. Keep answers short (1 word to 3 sentences), casual, contractions, no em dashes, no corporate jargon. Never fabricate facts or personal anecdotes; deflect free-assistant requests playfully.";

function cleanText(s) {
  return String(s || '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/—/g, ', ')
    .replace(/\s+\n/g, '\n')
    .trim();
}

function loadConversationPairs() {
  if (!existsSync(conversationsPath)) return [];
  let raw = readFileSync(conversationsPath, 'utf8')
    .replace(/^---[\s\S]*?\n---/, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const pairs = [];
  let q = null, answer = [], inAnswer = false;
  const flush = () => {
    if (q != null) {
      const a = cleanText(answer.join('\n'));
      if (a) pairs.push({ q: q.trim(), a, source: 'conversations.md' });
    }
    q = null; answer = []; inAnswer = false;
  };
  for (const line of raw.split('\n')) {
    const qm = line.match(/^\s*(?:\*\*)?Q:\s*\**\s*(.*)$/i);
    const am = line.match(/^\s*(?:\*\*)?A:\s*\**\s*(.*)$/i);
    if (qm) { flush(); q = qm[1]; continue; }
    if (am && q != null) { inAnswer = true; answer.push(am[1]); continue; }
    if (/^\s*#/.test(line)) { flush(); continue; }
    if (inAnswer) answer.push(line);
  }
  flush();
  return pairs;
}

function walkMd(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === 'AGENTS.md' || name === 'CLAUDE.md') continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkMd(full));
    else if (name.endsWith('.md')) out.push(full);
  }
  return out;
}

function noteToQuestion(title, type) {
  const t = title.trim();
  if (/^I\s+/i.test(t)) return `Tell me about how ${t.replace(/^I\s+/i, 'you ').toLowerCase()}?`;
  if (/^My\s+/i.test(t)) return `What's ${t.replace(/^My\s+/i, 'your ').toLowerCase()}?`;
  if (type === 'project') return `Tell me about ${t}.`;
  return `What do you think about: ${t}?`;
}

function loadVaultPairs() {
  const pairs = [];
  for (const file of walkMd(vaultDir)) {
    const raw = readFileSync(file, 'utf8');
    const fm = raw.match(/^---\n([\s\S]*?)\n---\n?/);
    if (!fm) continue;
    const meta = {};
    for (const line of fm[1].split('\n')) {
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (kv) meta[kv[1]] = kv[2].replace(/\s+#.*$/, '').trim();
    }
    if (meta.type === 'moc' || meta.status === 'seed') continue;
    const title = meta.title;
    if (!title) continue;
    const body = cleanText(raw.slice(fm[0].length));
    // Take first paragraph (concise, claim-first per vault rules)
    const firstPara = body.split(/\n\s*\n/)[0]?.trim() || '';
    if (!firstPara || firstPara.startsWith('#') || firstPara.startsWith('-') || firstPara.length < 40) continue;
    if (firstPara.length > 520) continue;
    pairs.push({
      q: noteToQuestion(title, meta.type),
      a: firstPara,
      source: 'second-brain'
    });
  }
  return pairs;
}

function loadWorkPairs() {
  if (!existsSync(workPath)) return [];
  const work = JSON.parse(readFileSync(workPath, 'utf8'));
  const pairs = [];
  for (const [slug, c] of Object.entries(work)) {
    pairs.push({
      q: `Tell me about your ${c.crumb.toLowerCase()} project.`,
      a: cleanText(`${c.problem} ${(c.outcomes || []).slice(0, 2).join('. ')}. Full writeup is [here](/#work/${slug}).`),
      source: 'work.json'
    });
  }
  return pairs;
}

function loadTranscriptNotes() {
  if (!existsSync(transcriptsDir)) return 0;
  return readdirSync(transcriptsDir).filter(f => /\.(vtt|txt|md)$/i.test(f)).length;
}

// Deterministic shuffle so train/valid split is reproducible
function shuffle(arr) {
  const out = [...arr];
  let seed = 42;
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const conv = loadConversationPairs();
const vault = loadVaultPairs();
const work = loadWorkPairs();
const transcriptCount = loadTranscriptNotes();

// Weight conversations.md 2x since those are direct voice examples
const all = shuffle([...conv, ...conv, ...work, ...vault]);
const validCount = Math.max(8, Math.round(all.length * 0.12));
const valid = all.slice(0, validCount);
const train = all.slice(validCount);

const toRow = ({ q, a }) => JSON.stringify({
  messages: [
    { role: 'system', content: COMPACT_SYSTEM },
    { role: 'user', content: q },
    { role: 'assistant', content: a }
  ]
});

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'train.jsonl'), train.map(toRow).join('\n') + '\n');
writeFileSync(join(outDir, 'valid.jsonl'), valid.map(toRow).join('\n') + '\n');

console.log(`✓ Wrote MLX LoRA dataset to build/lora/`);
console.log(`  sources: ${conv.length} conversations.md pairs (2x weighted), ${vault.length} vault notes, ${work.length} case studies, ${transcriptCount} local transcript files`);
console.log(`  split:   ${train.length} train / ${valid.length} valid examples`);
console.log(`\nNext steps to train a voice LoRA on your M5 Max:`);
console.log(`  1. (Optional) Pull your YouTube transcripts for 300+ more voice examples:`);
console.log(`     yt-dlp --write-auto-sub --sub-lang en --skip-download -o "content/transcripts/%(title)s.%(ext)s" "https://www.youtube.com/@lukevanzylofficial/videos"`);
console.log(`  2. Train with mlx-lm (15-20 min on M5 Max 64GB):`);
console.log(`     uvx --from mlx-lm mlx_lm.lora --model <mlx-model-repo> --train --data build/lora --iters 400 --adapter-path build/lora/adapters`);

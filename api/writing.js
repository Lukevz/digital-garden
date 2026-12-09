/**
 * Vercel Serverless Function (and local dev handler): Writing API
 * Fetches Luke's HEY World Atom feed, cleans the Trix HTML for dark mode,
 * merges pinned/curated metadata from content/hey-world.json, and falls back
 * cleanly to content/hey-world.json if HEY World is unreachable.
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const FEED_URL = 'https://world.hey.com/ldvz/feed.atom';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function decodeEntities(str = '') {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(parseInt(num, 10)))
    .replace(/&amp;/g, '&');
}

export function slugFromUrl(url = '') {
  try {
    const seg = new URL(url).pathname.split('/').filter(Boolean).pop() || '';
    return seg.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
  } catch {
    return '';
  }
}

export function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function stripHtml(html = '') {
  return decodeEntities(
    html
      .replace(/<figcaption[\s\S]*?<\/figcaption>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export function readingMinutes(html = '') {
  const words = stripHtml(html).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function makeBlurb(html = '', maxLen = 175) {
  const text = stripHtml(html).replace(/^tl;dr\s*/i, '');
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen).replace(/\s+\S*$/, '');
  return cut + '…';
}

export function cleanTrixHtml(raw = '') {
  let html = raw.trim();

  // Strip outer trix-content wrapper if present
  const outer = html.match(/^<div\s+class="trix-content"[^>]*>([\s\S]*)<\/div>$/i);
  if (outer) html = outer[1];

  // Drop unsafe / noisy elements
  html = html
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<figcaption\b[^>]*>[\s\S]*?<\/figcaption>/gi, '');

  // Unwrap download-only links around images so clicking a photo doesn't trigger a file download
  html = html.replace(
    /<a\b[^>]*\bdownload\b[^>]*>\s*(<img\b[^>]*>)\s*<\/a>/gi,
    '$1'
  );

  // Strip inline styles, event handlers, and data-* attributes
  html = html
    .replace(/\s+style=(["'])[\s\S]*?\1/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(["'])[\s\S]*?\1/gi, '')
    .replace(/\s+data-[a-z0-9_-]+=(["'])[\s\S]*?\1/gi, '')
    .replace(/\s+href=(["'])\s*javascript:[\s\S]*?\1/gi, ' href="#"');

  // Ensure external links open safely in a new tab
  html = html.replace(/<a\b([^>]*)>/gi, (match, attrs) => {
    if (/\btarget=/i.test(attrs)) return match;
    return `<a${attrs} target="_blank" rel="noopener">`;
  });

  // Ensure images have lazy loading
  html = html.replace(/<img\b([^>]*)>/gi, (match, attrs) => {
    let next = attrs;
    if (!/\bloading=/i.test(next)) next += ' loading="lazy"';
    if (!/\bdecoding=/i.test(next)) next += ' decoding="async"';
    return `<img${next}>`;
  });

  // Collapse empty spacer divs and excessive <br> runs from Trix
  html = html
    .replace(/<div>\s*(?:<br\s*\/?>\s*|&nbsp;\s*)*<\/div>/gi, '')
    .replace(/(<br\s*\/?>\s*){3,}/gi, '<br><br>');

  return html.trim();
}

export function extractTrixFromPage(pageHtml = '') {
  const start = pageHtml.indexOf('<div class="trix-content">');
  if (start === -1) return '';
  let depth = 0;
  const tagRe = /<\/?div\b[^>]*>/gi;
  tagRe.lastIndex = start;
  let m;
  while ((m = tagRe.exec(pageHtml)) !== null) {
    if (m[0].startsWith('</')) depth--;
    else depth++;
    if (depth === 0) {
      return cleanTrixHtml(pageHtml.slice(start, m.index + m[0].length));
    }
  }
  return '';
}

export function parseAtomFeed(xml = '') {
  const entries = [];
  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  let m;
  while ((m = entryRe.exec(xml)) !== null) {
    const block = m[1];
    const title = decodeEntities(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
    const published = (block.match(/<published[^>]*>([\s\S]*?)<\/published>/i)?.[1] || '').trim();
    const url = (block.match(/<link[^>]+rel="alternate"[^>]+href="([^"]+)"/i)?.[1]
      || block.match(/<link[^>]+href="([^"]+)"/i)?.[1] || '').trim();
    const rawContent = decodeEntities(block.match(/<content[^>]*>([\s\S]*?)<\/content>/i)?.[1] || '');
    const html = cleanTrixHtml(rawContent);
    const slug = slugFromUrl(url);
    if (!title || !url || !slug) continue;
    entries.push({
      slug,
      title,
      date: formatDate(published),
      isoDate: published.slice(0, 10),
      url,
      blurb: makeBlurb(html),
      minutes: readingMinutes(html),
      html,
    });
  }
  return entries;
}

function readFallback() {
  const file = join(rootDir, 'content', 'hey-world.json');
  if (!existsSync(file)) return [];
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
}

export async function getWritingPosts() {
  const fallback = readFallback();
  const byUrl = new Map(fallback.map((p) => [p.url, p]));

  try {
    const res = await fetch(FEED_URL, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; lukevz-writing/1.0)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`HEY World feed ${res.status}`);
    const xml = await res.text();
    const live = parseAtomFeed(xml);

    const seen = new Set();
    const merged = live.map((post) => {
      seen.add(post.url);
      const cur = byUrl.get(post.url);
      return {
        ...post,
        blurb: cur?.blurb || post.blurb,
        ...(cur?.pinned ? { pinned: true } : {}),
      };
    });

    // HEY World omits pinned posts from feed.atom; keep any pinned/fallback entries
    // and fetch their page HTML if not already cached in hey-world.json.
    for (const cur of fallback) {
      if (seen.has(cur.url)) continue;
      let html = cur.html || '';
      if (!html && cur.url) {
        try {
          const pageRes = await fetch(cur.url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; lukevz-writing/1.0)' },
            signal: AbortSignal.timeout(6000),
          });
          if (pageRes.ok) html = extractTrixFromPage(await pageRes.text());
        } catch { /* keep fallback without html */ }
      }
      merged.push({
        slug: cur.slug || slugFromUrl(cur.url),
        title: cur.title,
        date: cur.date,
        isoDate: cur.isoDate || '',
        url: cur.url,
        blurb: cur.blurb || makeBlurb(html),
        minutes: cur.minutes || (html ? readingMinutes(html) : undefined),
        ...(cur.pinned ? { pinned: true } : {}),
        html,
      });
    }

    merged.sort((a, b) => {
      if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
      return (b.isoDate || '').localeCompare(a.isoDate || '');
    });

    return merged;
  } catch {
    return fallback.map((cur) => ({
      slug: cur.slug || slugFromUrl(cur.url),
      ...cur,
      minutes: cur.minutes || (cur.html ? readingMinutes(cur.html) : undefined),
    }));
  }
}

function sendJson(res, status, data, headers = {}) {
  res.writeHead(status, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8',
    ...headers,
  });
  res.end(JSON.stringify(data));
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    });
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const posts = await getWritingPosts();
    sendJson(res, 200, posts, {
      'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400',
    });
  } catch (err) {
    sendJson(res, 500, { error: 'Failed to load writing', message: err.message });
  }
}

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { get, put } = require('@vercel/blob');
const {
  FEED_URL,
  BLOB_PATHNAME,
  parseFeed,
  mergeArticles,
  parseSnapshotScript
} = require('../lib/substack');

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_PASSWORD_LENGTH = 1024;
const MAX_BODY_BYTES = 16 * 1024;

const attemptBuckets = new Map();

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(N) || N < 1024 || N > 1048576) return false;
  if (!Number.isInteger(r) || r < 1 || r > 32) return false;
  if (!Number.isInteger(p) || p < 1 || p > 16) return false;

  let salt;
  let expected;
  try {
    salt = Buffer.from(parts[4], 'base64url');
    expected = Buffer.from(parts[5], 'base64url');
  } catch (error) {
    return false;
  }

  if (salt.length < 16 || salt.length > 64) return false;
  if (expected.length < 32 || expected.length > 128) return false;

  let derived;
  try {
    derived = crypto.scryptSync(password, salt, expected.length, {
      N,
      r,
      p,
      maxmem: 128 * 1024 * 1024
    });
  } catch (error) {
    return false;
  }

  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function normalizedHost(value) {
  if (!value) return '';
  const first = String(value).split(',')[0].trim();
  if (!first) return '';
  try {
    return new URL('https://' + first).host.toLowerCase();
  } catch (error) {
    return '';
  }
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;

  let originHost;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch (error) {
    return false;
  }

  const hosts = [
    req.headers.host,
    req.headers['x-forwarded-host'],
    req.headers['x-vercel-forwarded-host']
  ];

  return hosts.some(host => normalizedHost(host) === originHost);
}

function clientKey(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const address = forwarded || (req.socket && req.socket.remoteAddress) || 'unknown';
  return 'notes:' + address;
}

function isRateLimited(key) {
  const bucket = attemptBuckets.get(key);
  if (!bucket) return false;
  if (Date.now() > bucket.resetAt) {
    attemptBuckets.delete(key);
    return false;
  }
  return bucket.count >= MAX_ATTEMPTS;
}

function recordFailure(key) {
  const now = Date.now();
  let bucket = attemptBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_WINDOW_MS };
    attemptBuckets.set(key, bucket);
  }
  bucket.count += 1;
}

function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return Promise.resolve(req.body);
    if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body.toString('utf8'));
    if (typeof req.body === 'object') return Promise.resolve(new URLSearchParams(req.body).toString());
  }

  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;

    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

async function getStoredArticles() {
  try {
    const result = await get(BLOB_PATHNAME, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200) return [];
    const text = await new Response(result.stream).text();
    const data = JSON.parse(text);
    if (Array.isArray(data)) return data;
    return Array.isArray(data && data.articles) ? data.articles : [];
  } catch (error) {
    return [];
  }
}

function readBundledArticles() {
  const candidates = [
    path.join(__dirname, '..', 'substack-articles.js'),
    path.join(process.cwd(), 'substack-articles.js'),
    path.join(__dirname, 'substack-articles.js')
  ];
  for (const file of candidates) {
    try {
      return parseSnapshotScript(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      /* try the next location */
    }
  }
  return [];
}

async function fetchFeedArticles() {
  const response = await fetch(FEED_URL, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; MindlinesSync/1.0)' },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    throw new Error('Feed request failed with status ' + response.status);
  }
  const xml = await response.text();
  const articles = parseFeed(xml);
  if (!articles.length) {
    throw new Error('No articles found in the feed.');
  }
  return articles;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }

  if (!isSameOrigin(req)) {
    sendJson(res, 403, { ok: false, error: 'This request could not be verified. Please try again.' });
    return;
  }

  const key = clientKey(req);
  if (isRateLimited(key)) {
    res.setHeader('Retry-After', String(Math.ceil(RATE_WINDOW_MS / 1000)));
    sendJson(res, 429, { ok: false, error: 'Too many attempts. Try again later.' });
    return;
  }

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    sendJson(res, 413, { ok: false, error: 'Request is too large.' });
    return;
  }

  const params = new URLSearchParams(body);
  const password = params.get('password') || '';
  if (!password || password.length > MAX_PASSWORD_LENGTH) {
    recordFailure(key);
    sendJson(res, 401, { ok: false, error: 'Incorrect password.' });
    return;
  }

  /* Deliberately separate from the case-study passwords, so sharing a case
     study with a reader never lets them update the site's Notes. */
  const storedHash = process.env.NOTES_REFRESH_PASSWORD_HASH || '';
  if (!storedHash) {
    sendJson(res, 503, { ok: false, error: 'Notes refresh is not configured yet.' });
    return;
  }

  if (!verifyPassword(password, storedHash)) {
    recordFailure(key);
    sendJson(res, 401, { ok: false, error: 'Incorrect password.' });
    return;
  }

  attemptBuckets.delete(key);

  try {
    const incoming = await fetchFeedArticles();
    const stored = await getStoredArticles();
    const existing = stored.length ? stored : readBundledArticles();
    const existingSlugs = new Set(existing.map(article => article && article.slug).filter(Boolean));
    const added = incoming.filter(article => !existingSlugs.has(article.slug)).length;
    const merged = mergeArticles(existing, incoming);

    if (!merged.length) {
      sendJson(res, 502, { ok: false, error: 'Substack returned no usable articles. Try again.' });
      return;
    }

    const changed = !stored.length || JSON.stringify(merged) !== JSON.stringify(stored);
    if (changed) {
      await put(BLOB_PATHNAME, JSON.stringify(merged), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
        cacheControlMaxAge: 60
      });
    }

    sendJson(res, 200, {
      ok: true,
      articles: merged,
      added,
      total: merged.length
    });
  } catch (error) {
    console.error('Notes refresh failed: ' + error.message);
    sendJson(res, 502, { ok: false, error: 'Could not refresh notes from Substack. Try again.' });
  }
};

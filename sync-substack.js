#!/usr/bin/env node
/*
 * Mindlines Substack sync
 * -----------------------
 * Fetches the public Substack RSS feed and writes a local snapshot to
 * substack-articles.js. The site then reads that snapshot, so the Notes
 * page works on static hosting without CORS issues or a backend.
 *
 * This is a manual command-line helper. The website's password-protected
 * "Refresh Notes" button performs the same refresh and stores the result
 * in Vercel Blob, so other visitors receive the updated articles.
 *
 *   node sync-substack.js
 *
 * Only published posts are stored; future-dated (scheduled) posts are
 * dropped. Existing articles are preserved and duplicates are removed.
 */

const fs = require('fs');
const path = require('path');
const {
  FEED_URL,
  parseFeed,
  mergeArticles,
  parseSnapshotScript,
  serializeSnapshot
} = require('./lib/substack');

const OUT_FILE = path.join(__dirname, 'substack-articles.js');

async function main() {
  console.log('Fetching ' + FEED_URL + ' ...');
  const response = await fetch(FEED_URL, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; MindlinesSync/1.0)' }
  });
  if (!response.ok) {
    throw new Error('Feed request failed with status ' + response.status);
  }

  const xml = await response.text();
  const articles = parseFeed(xml);
  if (!articles.length) {
    throw new Error('No articles found in the feed.');
  }

  const existing = fs.existsSync(OUT_FILE)
    ? parseSnapshotScript(fs.readFileSync(OUT_FILE, 'utf8'))
    : [];
  const merged = mergeArticles(existing, articles);
  const output = serializeSnapshot(merged);

  if (fs.existsSync(OUT_FILE) && fs.readFileSync(OUT_FILE, 'utf8') === output) {
    console.log('No changes; ' + path.basename(OUT_FILE) + ' is already up to date.');
    return;
  }
  fs.writeFileSync(OUT_FILE, output, 'utf8');
  console.log('Wrote ' + merged.length + ' articles to ' + path.basename(OUT_FILE));
}

main().catch(error => {
  console.error('Sync failed: ' + error.message);
  process.exitCode = 1;
});

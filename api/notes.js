'use strict';

const { get } = require('@vercel/blob');
const { BLOB_PATHNAME } = require('../lib/substack');

async function getStoredArticles() {
  const result = await get(BLOB_PATHNAME, { access: 'private', useCache: false });
  if (!result || result.statusCode !== 200) return [];
  const text = await new Response(result.stream).text();
  const data = JSON.parse(text);
  if (Array.isArray(data)) return data;
  return Array.isArray(data && data.articles) ? data.articles : [];
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Method not allowed.' }));
    return;
  }

  let articles = [];
  let failed = false;
  try {
    articles = await getStoredArticles();
  } catch (error) {
    failed = true;
    console.error('Notes snapshot read failed: ' + error.message);
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  /* Browsers revalidate every time; Vercel's edge cache serves repeat
     requests for a minute, so most visits don't touch Blob storage. A
     refresh returns the new articles directly to the person who ran it. */
  if (failed) {
    res.setHeader('Cache-Control', 'no-store');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify({ articles }));
};

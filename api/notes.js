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
  try {
    articles = await getStoredArticles();
  } catch (error) {
    console.error('Notes snapshot read failed: ' + error.message);
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify({ articles }));
};

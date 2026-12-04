import { mapNews } from '../../_lib/content.js';
import { clampInt, json } from '../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const limit = clampInt(url.searchParams.get('limit'), 1, 50, 20);
  const category = (url.searchParams.get('category') || '').trim();
  const where = ["status = 'published'"];
  const values = [];
  if (category) {
    where.push('category = ?');
    values.push(category);
  }

  const rows = await env.DB.prepare(
    `SELECT * FROM news_posts WHERE ${where.join(' AND ')} ORDER BY published_at DESC LIMIT ?`,
  )
    .bind(...values, limit)
    .all();

  return json(
    { ok: true, posts: (rows.results || []).map((row) => mapNews(row, false)) },
    200,
    { 'cache-control': 'public, max-age=60, s-maxage=300' },
  );
}

import { mapNews } from '../../_lib/content.js';
import { fail, json } from '../../_lib/utils.js';

export async function onRequestGet({ env, params }) {
  const row = await env.DB.prepare("SELECT * FROM news_posts WHERE slug = ? AND status = 'published' LIMIT 1")
    .bind(params.slug)
    .first();
  if (!row) return fail('Article not found.', 404, 'not_found');
  return json(
    { ok: true, post: mapNews(row, true) },
    200,
    { 'cache-control': 'public, max-age=60, s-maxage=300' },
  );
}

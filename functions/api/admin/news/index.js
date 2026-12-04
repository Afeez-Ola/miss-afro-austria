import { requireAdmin } from '../../../_lib/auth.js';
import { mapNews, newsPayload, uniqueSlug } from '../../../_lib/content.js';
import { csrfValid, fail, nowIso, ok, readJson, slugify, uid } from '../../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const rows = await env.DB.prepare(
    'SELECT * FROM news_posts ORDER BY COALESCE(published_at, created_at) DESC LIMIT 200',
  ).all();
  return ok({ posts: (rows.results || []).map((row) => mapNews(row, true)) });
}

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');
  const payload = newsPayload(body);
  const errors = {};
  if (payload.title.length < 3) errors.title = 'Please enter a title.';
  if (payload.body.length < 20) errors.body = 'Please write at least a short article.';
  if (Object.keys(errors).length) return fail('Please complete the highlighted fields.', 422, 'validation', errors);

  const slug = await uniqueSlug(env, 'news_posts', slugify(body.slug || payload.title));
  const id = uid();
  const timestamp = nowIso();

  await env.DB.prepare(
    `INSERT INTO news_posts
     (id, slug, title, excerpt, body, image_key, category, status, author, published_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      slug,
      payload.title,
      payload.excerpt,
      payload.body,
      payload.image_key,
      payload.category,
      payload.status,
      payload.author,
      payload.published_at,
      timestamp,
      timestamp,
    )
    .run();

  const row = await env.DB.prepare('SELECT * FROM news_posts WHERE id = ?').bind(id).first();
  return ok({ post: mapNews(row, true) }, 201);
}

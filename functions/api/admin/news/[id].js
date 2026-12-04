import { requireAdmin } from '../../../_lib/auth.js';
import { mapNews, newsPayload, uniqueSlug } from '../../../_lib/content.js';
import { csrfValid, fail, nowIso, ok, readJson, slugify } from '../../../_lib/utils.js';

export async function onRequestGet({ request, env, params }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const row = await env.DB.prepare('SELECT * FROM news_posts WHERE id = ? LIMIT 1').bind(params.id).first();
  if (!row) return fail('Article not found.', 404, 'not_found');
  return ok({ post: mapNews(row, true) });
}

export async function onRequestPatch({ request, env, params }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const existing = await env.DB.prepare('SELECT * FROM news_posts WHERE id = ? LIMIT 1').bind(params.id).first();
  if (!existing) return fail('Article not found.', 404, 'not_found');

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');
  const payload = newsPayload(body);
  const errors = {};
  if (payload.title.length < 3) errors.title = 'Please enter a title.';
  if (payload.body.length < 20) errors.body = 'Please write at least a short article.';
  if (Object.keys(errors).length) return fail('Please complete the highlighted fields.', 422, 'validation', errors);

  const slug = body.slug
    ? await uniqueSlug(env, 'news_posts', slugify(body.slug), existing.id)
    : existing.slug;

  await env.DB.prepare(
    `UPDATE news_posts SET slug = ?, title = ?, excerpt = ?, body = ?, image_key = ?, category = ?,
     status = ?, author = ?, published_at = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(
      slug,
      payload.title,
      payload.excerpt,
      payload.body,
      payload.image_key,
      payload.category,
      payload.status,
      payload.author,
      payload.published_at,
      nowIso(),
      existing.id,
    )
    .run();

  const row = await env.DB.prepare('SELECT * FROM news_posts WHERE id = ?').bind(existing.id).first();
  return ok({ post: mapNews(row, true) });
}

export async function onRequestDelete({ request, env, params }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const existing = await env.DB.prepare('SELECT * FROM news_posts WHERE id = ? LIMIT 1').bind(params.id).first();
  if (!existing) return fail('Article not found.', 404, 'not_found');
  await env.DB.prepare('DELETE FROM news_posts WHERE id = ?').bind(existing.id).run();
  if (existing.image_key) await env.MEDIA.delete(existing.image_key).catch(() => {});
  return ok({ deleted: true });
}

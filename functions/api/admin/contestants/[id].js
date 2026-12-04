import { requireAdmin } from '../../../_lib/auth.js';
import { contestantPayload, mapContestant, uniqueSlug } from '../../../_lib/content.js';
import { csrfValid, fail, nowIso, ok, readJson, slugify } from '../../../_lib/utils.js';

export async function onRequestGet({ request, env, params }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const row = await env.DB.prepare('SELECT * FROM contestants WHERE id = ? LIMIT 1').bind(params.id).first();
  if (!row) return fail('Contestant not found.', 404, 'not_found');
  return ok({ contestant: mapContestant(row) });
}

export async function onRequestPatch({ request, env, params }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const existing = await env.DB.prepare('SELECT * FROM contestants WHERE id = ? LIMIT 1').bind(params.id).first();
  if (!existing) return fail('Contestant not found.', 404, 'not_found');

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');
  const payload = contestantPayload(body);
  if (payload.name.length < 2) return fail('Please enter the contestant’s name.', 422, 'validation');

  const slug = body.slug
    ? await uniqueSlug(env, 'contestants', slugify(body.slug), existing.id)
    : existing.slug;

  await env.DB.prepare(
    `UPDATE contestants SET slug = ?, name = ?, heritage_country = ?, city = ?, bio = ?, quote = ?,
     image_key = ?, video_url = ?, year = ?, status = ?, published = ?, sort_order = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      slug,
      payload.name,
      payload.heritage_country,
      payload.city,
      payload.bio,
      payload.quote,
      payload.image_key,
      payload.video_url,
      payload.year,
      payload.status,
      payload.published,
      payload.sort_order,
      nowIso(),
      existing.id,
    )
    .run();

  const row = await env.DB.prepare('SELECT * FROM contestants WHERE id = ?').bind(existing.id).first();
  return ok({ contestant: mapContestant(row) });
}

export async function onRequestDelete({ request, env, params }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const existing = await env.DB.prepare('SELECT * FROM contestants WHERE id = ? LIMIT 1').bind(params.id).first();
  if (!existing) return fail('Contestant not found.', 404, 'not_found');

  await env.DB.prepare('DELETE FROM contestants WHERE id = ?').bind(existing.id).run();
  if (existing.image_key) await env.MEDIA.delete(existing.image_key).catch(() => {});
  return ok({ deleted: true });
}

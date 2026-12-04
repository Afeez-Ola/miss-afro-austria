import { requireAdmin } from '../../../_lib/auth.js';
import {
  contestantPayload,
  mapContestant,
  uniqueSlug,
} from '../../../_lib/content.js';
import { csrfValid, fail, nowIso, ok, readJson, slugify, uid } from '../../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const rows = await env.DB.prepare(
    'SELECT * FROM contestants ORDER BY year DESC, sort_order ASC, name ASC LIMIT 200',
  ).all();
  return ok({ contestants: (rows.results || []).map(mapContestant) });
}

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const { user, error } = await requireAdmin(request, env);
  if (error) return error;

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');

  const payload = contestantPayload(body);
  if (payload.name.length < 2) return fail('Please enter the contestant’s name.', 422, 'validation', { name: 'A name is required.' });

  const slug = await uniqueSlug(env, 'contestants', slugify(body.slug || payload.name));
  const id = uid();
  const timestamp = nowIso();

  await env.DB.prepare(
    `INSERT INTO contestants
     (id, slug, name, heritage_country, city, bio, quote, image_key, video_url, year, status, published, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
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
      timestamp,
      timestamp,
    )
    .run();

  const row = await env.DB.prepare('SELECT * FROM contestants WHERE id = ?').bind(id).first();
  return ok({ contestant: mapContestant(row) }, 201);
}

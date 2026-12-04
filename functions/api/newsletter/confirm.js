import { cleanText, csrfValid, fail, nowIso, ok, readJson } from '../../_lib/utils.js';

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) {
    return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  }

  const body = await readJson(request);
  const token = cleanText(body?.token, 120);
  if (!token) return fail('Missing confirmation token.', 400, 'missing_token');

  const row = await env.DB.prepare(
    'SELECT * FROM newsletter_subscribers WHERE confirm_token = ? LIMIT 1',
  )
    .bind(token)
    .first();

  if (!row) {
    return fail('This confirmation link has already been used or is invalid.', 404, 'invalid_token');
  }

  const timestamp = nowIso();
  await env.DB.prepare(
    `UPDATE newsletter_subscribers
     SET status = 'confirmed', confirmed_at = COALESCE(confirmed_at, ?), confirm_token = NULL, updated_at = ?
     WHERE id = ?`,
  )
    .bind(timestamp, timestamp, row.id)
    .run();

  let topics = [];
  try {
    topics = JSON.parse(row.topics || '[]');
  } catch {}

  return ok({
    subscriber: {
      email: row.email,
      fullName: row.full_name || '',
      language: row.language || 'en',
      topics,
      manageToken: row.manage_token,
    },
  });
}

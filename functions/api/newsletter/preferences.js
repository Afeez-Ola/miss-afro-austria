import { cleanText, csrfValid, fail, nowIso, ok, readJson } from '../../_lib/utils.js';

const ALLOWED_TOPICS = new Set(['season', 'auditions', 'events', 'partners']);

function mapSubscriber(row) {
  let topics = [];
  try {
    topics = JSON.parse(row.topics || '[]');
  } catch {}
  return {
    email: row.email,
    fullName: row.full_name || '',
    language: row.language || 'en',
    topics,
    status: row.status,
    manageToken: row.manage_token,
  };
}

export async function onRequestGet({ request, env }) {
  const token = cleanText(new URL(request.url).searchParams.get('token'), 120);
  if (!token) return fail('Missing preference token.', 400, 'missing_token');

  const row = await env.DB.prepare(
    'SELECT * FROM newsletter_subscribers WHERE manage_token = ? LIMIT 1',
  )
    .bind(token)
    .first();
  if (!row) return fail('Preference link not found.', 404, 'not_found');

  return ok({ subscriber: mapSubscriber(row) });
}

export async function onRequestPatch({ request, env }) {
  if (!csrfValid(request)) {
    return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  }

  const body = await readJson(request);
  const token = cleanText(body?.token, 120);
  if (!token) return fail('Missing preference token.', 400, 'missing_token');

  const row = await env.DB.prepare(
    'SELECT * FROM newsletter_subscribers WHERE manage_token = ? LIMIT 1',
  )
    .bind(token)
    .first();
  if (!row) return fail('Preference link not found.', 404, 'not_found');

  const timestamp = nowIso();
  if (body?.action === 'unsubscribe') {
    await env.DB.prepare(
      `UPDATE newsletter_subscribers
       SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ?
       WHERE id = ?`,
    )
      .bind(timestamp, timestamp, row.id)
      .run();
    const updated = await env.DB.prepare('SELECT * FROM newsletter_subscribers WHERE id = ?')
      .bind(row.id)
      .first();
    return ok({ subscriber: mapSubscriber(updated) });
  }

  const language = body?.language === 'de' ? 'de' : 'en';
  const topics = Array.isArray(body?.topics)
    ? [...new Set(body.topics.map(String).filter((t) => ALLOWED_TOPICS.has(t)))]
    : ['season'];

  await env.DB.prepare(
    `UPDATE newsletter_subscribers
     SET language = ?, topics = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(language, JSON.stringify(topics), timestamp, row.id)
    .run();

  const updated = await env.DB.prepare('SELECT * FROM newsletter_subscribers WHERE id = ?')
    .bind(row.id)
    .first();
  return ok({ subscriber: mapSubscriber(updated) });
}

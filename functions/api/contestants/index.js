import { mapContestant } from '../../_lib/content.js';
import { json } from '../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const year = Number.parseInt(url.searchParams.get('year'), 10);
  const q = (url.searchParams.get('q') || '').trim();
  const where = ['published = 1'];
  const values = [];
  if (!Number.isNaN(year)) {
    where.push('year = ?');
    values.push(year);
  }
  if (q) {
    where.push('(name LIKE ? OR heritage_country LIKE ? OR city LIKE ?)');
    const like = `%${q}%`;
    values.push(like, like, like);
  }

  const rows = await env.DB.prepare(
    `SELECT * FROM contestants WHERE ${where.join(' AND ')} ORDER BY sort_order ASC, name ASC`,
  )
    .bind(...values)
    .all();

  return json(
    { ok: true, contestants: (rows.results || []).map(mapContestant) },
    200,
    { 'cache-control': 'public, max-age=60, s-maxage=300' },
  );
}

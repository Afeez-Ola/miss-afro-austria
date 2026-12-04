import { mapContestant } from '../../_lib/content.js';
import { fail, json } from '../../_lib/utils.js';

export async function onRequestGet({ env, params }) {
  const row = await env.DB.prepare('SELECT * FROM contestants WHERE slug = ? AND published = 1 LIMIT 1')
    .bind(params.slug)
    .first();
  if (!row) return fail('Contestant not found.', 404, 'not_found');
  return json(
    { ok: true, contestant: mapContestant(row) },
    200,
    { 'cache-control': 'public, max-age=60, s-maxage=300' },
  );
}

import { requireAdmin } from '../../_lib/auth.js';
import { servePhoto } from '../../_lib/media.js';
import { fail } from '../../_lib/utils.js';

const COLUMNS = {
  headshot: 'headshot_key',
  full_length: 'full_length_key',
};

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const url = new URL(request.url);
  const applicationId = url.searchParams.get('applicationId');
  const kind = url.searchParams.get('kind') || '';
  const column = COLUMNS[kind];
  if (!applicationId || !column) return fail('Unknown photo.', 404, 'not_found');

  const row = await env.DB.prepare(`SELECT ${column} AS key FROM applications WHERE id = ? LIMIT 1`)
    .bind(applicationId)
    .first();
  if (!row?.key) return fail('Photo not found.', 404, 'not_found');
  return servePhoto(env, row.key, request);
}

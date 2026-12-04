import { requireAdmin } from '../../../_lib/auth.js';
import { csrfValid, fail, nowIso, ok, readJson } from '../../../_lib/utils.js';

const STATUSES = new Set(['new', 'replied', 'archived']);

export async function onRequestPatch({ request, env, params }) {
  if (!csrfValid(request)) {
    return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  }

  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const body = await readJson(request);
  if (!body || !STATUSES.has(body.status)) {
    return fail('Please choose a valid enquiry status.', 422, 'invalid_status');
  }

  const existing = await env.DB.prepare('SELECT id FROM enquiries WHERE id = ? LIMIT 1')
    .bind(params.id)
    .first();
  if (!existing) return fail('Enquiry not found.', 404, 'not_found');

  await env.DB.prepare('UPDATE enquiries SET status = ?, updated_at = ? WHERE id = ?')
    .bind(body.status, nowIso(), existing.id)
    .run();

  return ok({ status: body.status });
}

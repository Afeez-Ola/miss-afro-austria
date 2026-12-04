import { requireAdmin } from '../../_lib/auth.js';
import { ok } from '../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const rows = await env.DB.prepare(
    'SELECT id, email, full_name, language, topics, status, confirmed_at, updated_at FROM newsletter_subscribers ORDER BY updated_at DESC LIMIT 250',
  ).all();

  const countRows = await env.DB.prepare(
    'SELECT status, COUNT(*) AS total FROM newsletter_subscribers GROUP BY status',
  ).all();

  const counts = {};
  for (const row of countRows.results || []) {
    counts[row.status] = Number(row.total);
  }

  return ok({ subscribers: rows.results || [], counts });
}

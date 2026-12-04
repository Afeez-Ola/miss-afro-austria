import { requireAdmin } from '../../../_lib/auth.js';
import { ok } from '../../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const rows = await env.DB.prepare(
    'SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 200',
  ).all();

  return ok({ enquiries: rows.results || [] });
}

import { requireAdmin } from '../../_lib/auth.js';
import { ok } from '../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const rows = await env.DB.prepare(
    'SELECT id, to_email, subject, kind, status, error, created_at, sent_at FROM email_outbox ORDER BY created_at DESC LIMIT 100',
  ).all();

  return ok({ emails: rows.results || [] });
}

import { requireAdmin } from '../../_lib/auth.js';
import { ok } from '../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const statuses = await env.DB.prepare(
    'SELECT status, COUNT(*) AS count FROM applications GROUP BY status',
  ).all();
  const counts = Object.fromEntries((statuses.results || []).map((row) => [row.status, row.count]));

  const totalUsers = await env.DB.prepare('SELECT COUNT(*) AS count FROM users').first();
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM applications WHERE submitted_at IS NOT NULL AND submitted_at > ?",
  )
    .bind(new Date(Date.now() - 7 * 86400 * 1000).toISOString())
    .first();
  const emails = await env.DB.prepare(
    "SELECT status, COUNT(*) AS count FROM email_outbox GROUP BY status",
  ).all();

  return ok({
    counts,
    totalUsers: totalUsers?.count || 0,
    submittedLast7Days: recent?.count || 0,
    emails: Object.fromEntries((emails.results || []).map((row) => [row.status, row.count])),
  });
}

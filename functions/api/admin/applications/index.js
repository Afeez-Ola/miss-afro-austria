import { requireAdmin } from '../../../_lib/auth.js';
import { mapApplication } from '../../../_lib/applications.js';
import { clampInt, ok } from '../../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const url = new URL(request.url);
  const status = url.searchParams.get('status') || '';
  const q = (url.searchParams.get('q') || '').trim();
  const page = clampInt(url.searchParams.get('page'), 1, 1000, 1);
  const limit = clampInt(url.searchParams.get('limit'), 10, 100, 25);
  const offset = (page - 1) * limit;

  const where = [];
  const values = [];
  if (status) {
    where.push('a.status = ?');
    values.push(status);
  }
  if (q) {
    where.push('(a.full_name LIKE ? OR u.email LIKE ? OR a.heritage LIKE ? OR a.city LIKE ?)');
    const like = `%${q}%`;
    values.push(like, like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) AS total FROM applications a JOIN users u ON u.id = a.user_id ${clause}`,
  )
    .bind(...values)
    .first();

  const rows = await env.DB.prepare(
    `SELECT a.*, u.email AS user_email
     FROM applications a JOIN users u ON u.id = a.user_id
     ${clause}
     ORDER BY a.updated_at DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(...values, limit, offset)
    .all();

  return ok({
    applications: (rows.results || []).map((row) => ({
      ...mapApplication(row),
      email: row.user_email,
    })),
    pagination: {
      page,
      limit,
      total: countRow?.total || 0,
      pages: Math.max(1, Math.ceil((countRow?.total || 0) / limit)),
    },
  });
}

import { requireAdmin } from '../../_lib/auth.js';
import { clampInt, ok } from '../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const params = new URL(request.url).searchParams;
  const page = clampInt(params.get('page'), 1, 1000000, 1);
  const limit = 25;
  const query = (params.get('q') || '').trim().slice(0, 200);
  const where = "WHERE (? = '' OR instr(lower(u.full_name), lower(?)) > 0 OR instr(lower(u.email), lower(?)) > 0)";
  const { total } = await env.DB.prepare(
    `SELECT COUNT(*) AS total FROM users u ${where}`,
  ).bind(query, query, query).first();
  const pages = Math.max(1, Math.ceil(total / limit));
  const currentPage = Math.min(page, pages);

  const { results } = await env.DB.prepare(
    `SELECT u.full_name, u.email, u.role, u.created_at, u.last_login_at,
            a.id AS application_id, a.status AS application_status
     FROM users u LEFT JOIN applications a ON a.user_id = u.id
     ${where}
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT ? OFFSET ?`,
  ).bind(query, query, query, limit, (currentPage - 1) * limit).all();

  return ok({ users: results || [], pagination: { page: currentPage, pages, total } });
}

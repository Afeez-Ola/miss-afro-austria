import { AUDITION_CITY } from '../../_lib/applications.js';
import { requireAdmin } from '../../_lib/auth.js';
import { csvEscape } from '../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const rows = await env.DB.prepare(
    `SELECT a.*, u.email AS user_email FROM applications a
     JOIN users u ON u.id = a.user_id
     ORDER BY a.submitted_at DESC, a.updated_at DESC`,
  ).all();

  const headers = [
    'Application ID', 'Status', 'Full name', 'Email', 'Date of birth', 'Phone', 'City',
    'Heritage', 'Residency', 'Occupation', 'Instagram', 'Heard about us', 'Audition location',
    'Statement', 'Photo link', 'Headshot', 'Full-length photo', 'Submitted at', 'Updated at',
  ];

  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows.results || []) {
    lines.push([
      row.id, row.status, row.full_name, row.user_email, row.date_of_birth, row.phone, row.city,
      row.heritage, row.residency, row.occupation, row.instagram, row.heard, AUDITION_CITY,
      row.statement, row.photo_link,
      row.headshot_key ? 'yes' : 'no', row.full_length_key ? 'yes' : 'no',
      row.submitted_at, row.updated_at,
    ].map(csvEscape).join(','));
  }

  return new Response(lines.join('\n'), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="miss-afro-austria-applications-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
}

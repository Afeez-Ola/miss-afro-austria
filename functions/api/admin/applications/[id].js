import { requireAdmin } from '../../../_lib/auth.js';
import { logApplicationEvent, mapApplication } from '../../../_lib/applications.js';
import { queueEmail } from '../../../_lib/email.js';
import { APPLICATION_STATUSES } from '../../../_lib/validate.js';
import { cleanText, csrfValid, fail, nowIso, ok, readJson } from '../../../_lib/utils.js';

const NOTIFY_STATUSES = new Set(['shortlisted', 'audition', 'finalist', 'declined']);

const STATUS_COPY = {
  shortlisted: {
    subject: 'You have been shortlisted — Miss Afro Austria 2027',
    body: 'Congratulations. Our selection team would like to invite you to the next stage of Miss Afro Austria 2027. We will contact you shortly with audition details.',
  },
  audition: {
    subject: 'Your audition invitation — Miss Afro Austria 2027',
    body: 'Your application has progressed to the audition stage. We will send your audition details, including the city, date and what to prepare, by email.',
  },
  finalist: {
    subject: 'You are a Miss Afro Austria 2027 finalist',
    body: 'Congratulations — you have been selected as a finalist for Miss Afro Austria 2027. We will be in touch with the bootcamp and finale details.',
  },
  declined: {
    subject: 'Your Miss Afro Austria 2027 application',
    body: 'Thank you for applying and for the care you put into your application. We are unable to take your application further this year, and we hope you will stay connected with the Miss Afro Austria community.',
  },
};

export async function onRequestGet({ request, env, params }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;

  const row = await env.DB.prepare(
    `SELECT a.*, u.email AS user_email FROM applications a
     JOIN users u ON u.id = a.user_id WHERE a.id = ? LIMIT 1`,
  )
    .bind(params.id)
    .first();
  if (!row) return fail('Application not found.', 404, 'not_found');

  const events = await env.DB.prepare(
    'SELECT id, type, note, actor_user_id, created_at FROM application_events WHERE application_id = ? ORDER BY id DESC LIMIT 100',
  )
    .bind(row.id)
    .all();

  return ok({
    application: {
      ...mapApplication(row),
      email: row.user_email,
      userId: row.user_id,
      adminNotes: row.admin_notes || '',
      photos: {
        headshot: row.headshot_key ? `/api/admin/photo?applicationId=${row.id}&kind=headshot` : null,
        fullLength: row.full_length_key ? `/api/admin/photo?applicationId=${row.id}&kind=full_length` : null,
      },
    },
    events: events.results || [],
  });
}

export async function onRequestPatch({ request, env, params }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const { user, error } = await requireAdmin(request, env);
  if (error) return error;

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');

  const row = await env.DB.prepare(
    `SELECT a.*, u.email AS user_email FROM applications a
     JOIN users u ON u.id = a.user_id WHERE a.id = ? LIMIT 1`,
  )
    .bind(params.id)
    .first();
  if (!row) return fail('Application not found.', 404, 'not_found');

  const updates = [];
  const values = [];
  let statusChanged = false;
  let notesChanged = false;

  if (body.status !== undefined) {
    if (!APPLICATION_STATUSES.includes(body.status)) return fail('Unknown application status.', 422, 'invalid_status');
    if (body.status !== row.status) {
      updates.push('status = ?');
      values.push(body.status);
      statusChanged = true;
    }
  }

  if (body.adminNotes !== undefined) {
    const notes = cleanText(body.adminNotes, 8000);
    if (notes !== (row.admin_notes || '')) {
      updates.push('admin_notes = ?');
      values.push(notes);
      notesChanged = true;
    }
  }

  if (!updates.length) return ok({ changed: false });

  updates.push('updated_at = ?');
  values.push(nowIso(), row.id);
  await env.DB.prepare(`UPDATE applications SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run();

  if (statusChanged) {
    await logApplicationEvent(env, row.id, user.id, 'status_changed', `${row.status} → ${body.status}`);
    const copy = STATUS_COPY[body.status];
    if (copy) {
      await queueEmail(env, {
        to: row.user_email,
        subject: copy.subject,
        body: [`Dear ${row.full_name || 'applicant'},`, '', copy.body, '', 'With warmth,', 'The Miss Afro Austria team'].join('\n'),
        kind: `status_${body.status}`,
      });
    }
  }
  if (notesChanged) {
    await logApplicationEvent(env, row.id, user.id, 'note_added');
  }

  return ok({ changed: true });
}

import { applicationsAreOpen } from '../../../src/data/application-season.js';
import { requireUser } from '../../_lib/auth.js';
import { getOrCreateApplication, logApplicationEvent, mapApplication } from '../../_lib/applications.js';
import { notifyAdmins, queueEmail } from '../../_lib/email.js';
import { validateApplicationForSubmit } from '../../_lib/validate.js';
import { csrfValid, fail, nowIso, ok } from '../../_lib/utils.js';

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const { user, error } = await requireUser(request, env);
  if (error) return error;

  if (!applicationsAreOpen()) {
    return fail('Applications are closed. You can still track your status in the portal.', 409, 'applications_closed');
  }

  const application = await getOrCreateApplication(env, user);
  if (!['draft', 'submitted'].includes(application.status)) {
    return fail('This application can no longer be submitted because it has moved out of the editable stages.', 409, 'not_submittable');
  }

  const errors = validateApplicationForSubmit(application);
  if (Object.keys(errors).length) {
    return fail('Please complete the highlighted fields before submitting.', 422, 'validation', errors);
  }

  const timestamp = nowIso();
  const wasSubmitted = application.status === 'submitted';
  if (!applicationsAreOpen(Date.parse(timestamp))) {
    return fail('Applications are closed. You can still track your status in the portal.', 409, 'applications_closed');
  }

  const updated = await env.DB.prepare(
    `UPDATE applications
     SET status = 'submitted', submitted_at = COALESCE(submitted_at, ?), updated_at = ?
     WHERE id = ? AND status = ? AND updated_at = ?
     RETURNING *`,
  )
    .bind(timestamp, timestamp, application.id, application.status, application.updated_at)
    .first();

  if (!updated) {
    return fail('Your application changed or moved to review. Refresh to see its current status before trying again.', 409, 'application_changed');
  }

  await logApplicationEvent(env, application.id, user.id, wasSubmitted ? 'resubmitted' : 'submitted');

  const origin = new URL(request.url).origin;
  const adminLink = `${origin}/admin/application/?id=${application.id}`;
  const summary = [
    `Applicant: ${application.full_name}`,
    `Email: ${user.email}`,
    `Heritage: ${application.heritage}`,
    `City: ${application.city}`,
    `Preferred audition city: ${application.preferred_city}`,
    `Submitted: ${timestamp}`,
    '',
    `Review in the admin portal: ${adminLink}`,
  ].join('\n');

  await notifyAdmins(env, {
    subject: `${wasSubmitted ? 'Updated' : 'New'} application — ${application.full_name} · Miss Afro Austria 2027`,
    body: summary,
    kind: 'application_admin',
  });

  await queueEmail(env, {
    to: user.email,
    subject: 'We received your Miss Afro Austria 2027 application',
    body: [
      `Dear ${user.full_name},`,
      '',
      'Thank you for applying to Miss Afro Austria 2027. Your application has been received by the selection team.',
      '',
      'If you are shortlisted, we will contact you about a regional audition in Vienna, Graz, Linz or Salzburg.',
      'You can return to the portal at any time to view your application status.',
      '',
      'With warmth,',
      'The Miss Afro Austria team',
      'irokoawards@gmail.com · +36 20 351 0972',
    ].join('\n'),
    kind: 'application_confirmation',
  });

  return ok({ application: mapApplication(updated) });
}

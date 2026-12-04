import { requireUser } from '../../_lib/auth.js';
import { getOrCreateApplication, logApplicationEvent, mapApplication } from '../../_lib/applications.js';
import { notifyAdmins } from '../../_lib/email.js';
import { csrfValid, fail, nowIso, ok } from '../../_lib/utils.js';

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const { user, error } = await requireUser(request, env);
  if (error) return error;

  const application = await getOrCreateApplication(env, user);
  if (application.status === 'withdrawn') return ok({ application: mapApplication(application) });

  const timestamp = nowIso();
  await env.DB.prepare("UPDATE applications SET status = 'withdrawn', updated_at = ? WHERE id = ?")
    .bind(timestamp, application.id)
    .run();
  await logApplicationEvent(env, application.id, user.id, 'withdrawn');
  await notifyAdmins(env, {
    subject: `Application withdrawn — ${application.full_name}`,
    body: `${application.full_name} (${user.email}) has withdrawn their application.`,
    kind: 'application_withdrawn',
  });

  const updated = await env.DB.prepare('SELECT * FROM applications WHERE id = ?').bind(application.id).first();
  return ok({ application: mapApplication(updated) });
}

import { nowIso, uid } from './utils.js';

function adminRecipients(env) {
  return String(env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim())
    .filter(Boolean);
}

export async function queueEmail(env, { to, subject, body, kind = 'notification' }) {
  const id = uid();
  const createdAt = nowIso();
  await env.DB.prepare(
    `INSERT INTO email_outbox (id, to_email, subject, body, kind, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'queued', ?)`,
  )
    .bind(id, to, subject, body, kind, createdAt)
    .run();

  if (!env.RESEND_API_KEY) {
    return { id, status: 'queued' };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || 'Miss Afro Austria <onboarding@resend.dev>',
        to: [to],
        subject,
        text: body,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok) {
      await env.DB.prepare(
        "UPDATE email_outbox SET status = 'sent', provider_id = ?, sent_at = ? WHERE id = ?",
      )
        .bind(payload.id || null, nowIso(), id)
        .run();
      return { id, status: 'sent' };
    }
    await env.DB.prepare("UPDATE email_outbox SET status = 'failed', error = ? WHERE id = ?")
      .bind(`${response.status} ${payload.message || 'Resend error'}`.slice(0, 500), id)
      .run();
    return { id, status: 'failed' };
  } catch (error) {
    await env.DB.prepare("UPDATE email_outbox SET status = 'failed', error = ? WHERE id = ?")
      .bind((error instanceof Error ? error.message : 'Email error').slice(0, 500), id)
      .run();
    return { id, status: 'failed' };
  }
}

export async function notifyAdmins(env, { subject, body, kind = 'admin_notification' }) {
  const results = [];
  for (const to of adminRecipients(env)) {
    results.push(await queueEmail(env, { to, subject, body, kind }));
  }
  return results;
}

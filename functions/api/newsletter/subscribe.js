import { queueEmail } from '../../_lib/email.js';
import { cleanText, csrfValid, fail, isEmail, nowIso, ok, randomToken, readJson, uid } from '../../_lib/utils.js';

const ALLOWED_TOPICS = new Set(['season', 'auditions', 'events', 'partners']);

function sanitizeTopics(input) {
  if (!Array.isArray(input)) return ['season', 'events'];
  const list = input.map((t) => String(t)).filter((t) => ALLOWED_TOPICS.has(t));
  return list.length ? [...new Set(list)] : ['season', 'events'];
}

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) {
    return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  }

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');

  if (cleanText(body.website, 200)) {
    return ok({ status: 'pending' });
  }

  const language = body.language === 'de' ? 'de' : 'en';
  const email = cleanText(body.email, 160).toLowerCase();
  const fullName = cleanText(body.fullName, 120);
  const topics = sanitizeTopics(body.topics);
  const consent = Boolean(body.consent);

  if (!isEmail(email)) {
    return fail(
      language === 'de'
        ? 'Bitte geben Sie eine gültige E-Mail-Adresse ein.'
        : 'Please enter a valid email address.',
      422,
      'invalid_email',
    );
  }

  if (!consent) {
    return fail(
      language === 'de'
        ? 'Bitte bestätigen Sie Ihre Einwilligung gemäß DSGVO.'
        : 'Please accept the GDPR consent checkbox to continue.',
      422,
      'consent_required',
    );
  }

  const origin = new URL(request.url).origin;
  const timestamp = nowIso();
  const existing = await env.DB.prepare(
    'SELECT * FROM newsletter_subscribers WHERE email = ? LIMIT 1',
  )
    .bind(email)
    .first();

  if (existing && existing.status === 'confirmed') {
    const manageUrl = `${origin}/newsletter/?manage=${encodeURIComponent(existing.manage_token)}`;
    await queueEmail(env, {
      to: email,
      subject:
        language === 'de'
          ? 'Ihre Newsletter-Einstellungen — Miss Afro Austria 2027'
          : 'Your newsletter preferences — Miss Afro Austria 2027',
      body:
        language === 'de'
          ? [
              `Guten Tag ${existing.full_name || ''},`.trim(),
              '',
              'Sie sind bereits für Updates zu Miss Afro Austria 2027 angemeldet.',
              `Ihre Sprache und Themen können Sie jederzeit hier verwalten: ${manageUrl}`,
              '',
              'Mit freundlichen Grüßen,',
              'Miss Afro Austria 2027',
            ].join('\n')
          : [
              `Hello ${existing.full_name || ''},`.trim(),
              '',
              'You are already confirmed for Miss Afro Austria 2027 updates.',
              `You can update your language or topics anytime here: ${manageUrl}`,
              '',
              'With warmth,',
              'Miss Afro Austria 2027',
            ].join('\n'),
      kind: 'newsletter_manage',
    });

    return ok({
      status: 'confirmed',
      message:
        language === 'de'
          ? 'Sie sind bereits angemeldet — wir haben Ihnen einen Link zu Ihren Einstellungen gesendet.'
          : 'You are already subscribed — we sent a link to manage your preferences.',
    });
  }

  const confirmToken = randomToken(24);
  const manageToken = existing?.manage_token || randomToken(24);
  const topicsJson = JSON.stringify(topics);

  if (existing) {
    await env.DB.prepare(
      `UPDATE newsletter_subscribers
       SET full_name = ?, language = ?, topics = ?, status = 'pending',
           confirm_token = ?, consent_at = ?, unsubscribed_at = NULL, updated_at = ?
       WHERE id = ?`,
    )
      .bind(fullName, language, topicsJson, confirmToken, timestamp, timestamp, existing.id)
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO newsletter_subscribers
       (id, email, full_name, language, topics, status, confirm_token, manage_token, consent_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
    )
      .bind(uid(), email, fullName, language, topicsJson, confirmToken, manageToken, timestamp, timestamp, timestamp)
      .run();
  }

  const confirmUrl = `${origin}/newsletter/?confirm=${encodeURIComponent(confirmToken)}`;
  const unsubUrl = `${origin}/newsletter/?unsubscribe=${encodeURIComponent(manageToken)}`;

  await queueEmail(env, {
    to: email,
    subject:
      language === 'de'
        ? 'Bitte bestätigen Sie Ihre Anmeldung — Miss Afro Austria 2027'
        : 'Confirm your subscription — Miss Afro Austria 2027',
    body:
      language === 'de'
        ? [
            `Guten Tag ${fullName || ''},`.trim(),
            '',
            'vielen Dank für Ihr Interesse an Miss Afro Austria 2027.',
            'Bitte bestätigen Sie Ihre E-Mail-Adresse (Double-Opt-In), um Updates zu erhalten:',
            confirmUrl,
            '',
            `Falls Sie sich nicht angemeldet haben, ignorieren Sie diese E-Mail oder tragen Sie sich aus: ${unsubUrl}`,
            '',
            'Mit freundlichen Grüßen,',
            'Iroko Events International · Miss Afro Austria 2027',
          ].join('\n')
        : [
            `Hello ${fullName || ''},`.trim(),
            '',
            'Thank you for subscribing to Miss Afro Austria 2027 updates.',
            'Please confirm your email address (double opt-in) by clicking the link below:',
            confirmUrl,
            '',
            `If you did not request this, you can ignore this email or unsubscribe anytime: ${unsubUrl}`,
            '',
            'With warmth,',
            'Iroko Events International · Miss Afro Austria 2027',
          ].join('\n'),
    kind: 'newsletter_confirm',
  });

  return ok({
    status: 'pending',
    message:
      language === 'de'
        ? 'Fast fertig — bitte prüfen Sie Ihr Postfach und bestätigen Sie den Link.'
        : 'Almost done — please check your inbox and click the confirmation link.',
  }, 201);
}

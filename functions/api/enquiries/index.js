import { notifyAdmins, queueEmail } from '../../_lib/email.js';
import { cleanText, csrfValid, fail, isEmail, nowIso, ok, readJson, uid } from '../../_lib/utils.js';

const KINDS = new Set(['partnership', 'press', 'general']);

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) {
    return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  }

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');

  // Honeypot field for bots
  if (cleanText(body.website, 200)) {
    return ok({ enquiry: { id: 'received' }, deckUnlocked: true });
  }

  const kind = KINDS.has(body.kind) ? body.kind : 'partnership';
  const language = body.language === 'de' ? 'de' : 'en';
  const name = cleanText(body.name, 120);
  const email = cleanText(body.email, 160).toLowerCase();
  const organisation = cleanText(body.organisation, 160);
  const role = cleanText(body.role, 120);
  const interest = cleanText(body.interest, 160);
  const message = cleanText(body.message, 4000);

  const errors = {};
  if (name.length < 2) {
    errors.name = language === 'de' ? 'Bitte geben Sie Ihren Namen ein.' : 'Please enter your name.';
  }
  if (!isEmail(email)) {
    errors.email =
      language === 'de'
        ? 'Bitte geben Sie eine gültige E-Mail-Adresse ein.'
        : 'Please enter a valid email address.';
  }
  if (Object.keys(errors).length) {
    return fail(
      language === 'de'
        ? 'Bitte prüfen Sie die markierten Felder.'
        : 'Please check the highlighted fields.',
      422,
      'validation',
      errors,
    );
  }

  const id = uid();
  const timestamp = nowIso();
  await env.DB.prepare(
    `INSERT INTO enquiries
     (id, kind, name, email, organisation, role, interest, message, language, deck_unlocked, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'new', ?, ?)`,
  )
    .bind(id, kind, name, email, organisation, role, interest, message, language, timestamp, timestamp)
    .run();

  const origin = new URL(request.url).origin;
  await notifyAdmins(env, {
    subject: `New ${kind} enquiry — ${name}${organisation ? ` (${organisation})` : ''} · Miss Afro Austria 2027`,
    body: [
      `Type: ${kind}`,
      `Name: ${name}`,
      `Email: ${email}`,
      `Organisation: ${organisation || '—'}`,
      `Role: ${role || '—'}`,
      `Interest: ${interest || '—'}`,
      `Language: ${language.toUpperCase()}`,
      '',
      'Message:',
      message || '—',
      '',
      `Manage enquiries: ${origin}/admin/enquiries/`,
    ].join('\n'),
    kind: `enquiry_${kind}`,
  });

  const confirmSubject =
    language === 'de'
      ? 'Ihre Anfrage bei Miss Afro Austria 2027'
      : 'Your Miss Afro Austria 2027 enquiry';
  const confirmBody =
    language === 'de'
      ? [
          `Guten Tag ${name},`,
          '',
          'vielen Dank für Ihre Nachricht an Miss Afro Austria 2027 (Iroko Events International).',
          'Unser Team hat Ihre Anfrage erhalten und meldet sich in Kürze persönlich bei Ihnen.',
          '',
          `Das vollständige Presse- & Partnerschaftsdossier steht Ihnen direkt auf ${origin}/de/press/ zur Verfügung.`,
          '',
          'Mit freundlichen Grüßen,',
          'Ihr Miss Afro Austria Team',
          'irokoawards@gmail.com · +36 20 351 0972',
        ].join('\n')
      : [
          `Dear ${name},`,
          '',
          'Thank you for contacting Miss Afro Austria 2027 (Iroko Events International).',
          'Our team has received your enquiry and will respond shortly.',
          '',
          `You can also access the full 2027 press & partnership brief anytime at ${origin}/press/.`,
          '',
          'With warmth,',
          'The Miss Afro Austria team',
          'irokoawards@gmail.com · +36 20 351 0972',
        ].join('\n');

  await queueEmail(env, {
    to: email,
    subject: confirmSubject,
    body: confirmBody,
    kind: 'enquiry_confirmation',
  });

  return ok({
    enquiry: { id, kind, createdAt: timestamp },
    deckUnlocked: true,
  }, 201);
}

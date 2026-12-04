import { createSession, createUser, isAdminEmail, publicUser } from '../../_lib/auth.js';
import { ensureCsrf, fail, ok, readJson, csrfValid } from '../../_lib/utils.js';
import { normalizeEmail, validateRegistration } from '../../_lib/validate.js';

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');

  const fullName = String(body.fullName || '').trim();
  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  const errors = validateRegistration({ fullName, email, password, acceptTerms: body.acceptTerms });
  if (Object.keys(errors).length) return fail('Please check the highlighted fields.', 422, 'validation', errors);

  if (isAdminEmail(env, email)) return fail('This email is reserved for staff sign-in.', 403, 'reserved_email');

  const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1').bind(email).first();
  if (existing) return fail('An account with this email already exists. Try signing in instead.', 409, 'email_exists');

  try {
    const user = await createUser(env, { email, password, fullName });
    const { cookie } = await createSession(request, env, user);
    const response = ok({ user: publicUser(user) }, 201, { 'Set-Cookie': cookie });
    return ensureCsrf(request, response);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Registration failed.';
    return fail(message.includes('UNIQUE') ? 'An account with this email already exists.' : 'We could not create your account. Please try again.', 400, 'registration_failed');
  }
}

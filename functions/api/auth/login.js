import {
  createSession,
  isAdminEmail,
  publicUser,
  recentFailedAttempts,
  recordLoginAttempt,
  verifyPassword,
} from '../../_lib/auth.js';
import { ensureCsrf, fail, ok, readJson, csrfValid, nowIso } from '../../_lib/utils.js';
import { normalizeEmail, validateLogin } from '../../_lib/validate.js';

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');

  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  const errors = validateLogin({ email, password });
  if (Object.keys(errors).length) return fail('Please check your email and password.', 422, 'validation', errors);

  const attempts = await recentFailedAttempts(env, request, email);
  if (attempts >= 8) {
    return fail('Too many sign-in attempts. Please wait 15 minutes and try again.', 429, 'rate_limited');
  }

  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ? LIMIT 1').bind(email).first();
  const valid = user ? await verifyPassword(password, user.password_hash) : false;

  if (!user || !valid) {
    await recordLoginAttempt(env, request, email, false);
    return fail('Email or password is incorrect.', 401, 'invalid_credentials');
  }

  await recordLoginAttempt(env, request, email, true);
  if (isAdminEmail(env, email) && user.role !== 'admin') {
    await env.DB.prepare("UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?")
      .bind(nowIso(), user.id)
      .run();
    user.role = 'admin';
  }
  await env.DB.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?')
    .bind(nowIso(), nowIso(), user.id)
    .run();
  user.last_login_at = nowIso();

  const { cookie } = await createSession(request, env, user);
  const response = ok({ user: publicUser(user) }, 200, { 'Set-Cookie': cookie });
  return ensureCsrf(request, response);
}

import {
  createSession, isAdminEmail, publicUser, recentFailedAttempts, recordLoginAttempt, verifyPassword,
} from '../../_lib/auth.js';
import { csrfValid, ensureCsrf, fail, nowIso, ok, readJson, uid } from '../../_lib/utils.js';
import { normalizeEmail, validateLogin } from '../../_lib/validate.js';

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Refresh the page and try again.', 403, 'csrf');
  if (!env.ADMIN_PASSWORD_HASH) return fail('Staff sign-in has not been configured.', 503, 'admin_unconfigured');

  const body = await readJson(request);
  if (!body) return fail('Please send a valid request.', 400, 'invalid_json');

  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  const errors = validateLogin({ email, password });
  if (Object.keys(errors).length) return fail('Please check your email and password.', 422, 'validation', errors);

  if (await recentFailedAttempts(env, request, email) >= 8) {
    return fail('Too many sign-in attempts. Please wait 15 minutes and try again.', 429, 'rate_limited');
  }

  const valid = isAdminEmail(env, email) && await verifyPassword(password, env.ADMIN_PASSWORD_HASH);
  await recordLoginAttempt(env, request, email, valid);
  if (!valid) return fail('Email or password is incorrect.', 401, 'invalid_credentials');

  const now = nowIso();
  const user = await env.DB.prepare(
    `INSERT INTO users (id, email, password_hash, full_name, role, email_verified, created_at, updated_at, last_login_at)
     VALUES (?, ?, '', 'Administrator', 'admin', 0, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET role = 'admin', updated_at = excluded.updated_at,
       last_login_at = excluded.last_login_at
     RETURNING id, email, full_name, role, email_verified, created_at, last_login_at`,
  ).bind(uid(), email, now, now, now).first();

  const { cookie } = await createSession(request, env, user);
  return ensureCsrf(request, ok({ user: publicUser(user) }, 200, { 'Set-Cookie': cookie }));
}

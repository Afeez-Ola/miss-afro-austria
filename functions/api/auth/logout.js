import { destroySession } from '../../_lib/auth.js';
import {
  CSRF_COOKIE,
  SESSION_COOKIE,
  clearCookieHeader,
  cookieHeader,
  csrfValid,
  fail,
  isSecure,
  ok,
} from '../../_lib/utils.js';

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');
  await destroySession(request, env);

  const headers = new Headers();
  headers.append('Set-Cookie', clearCookieHeader(SESSION_COOKIE, request));
  headers.append(
    'Set-Cookie',
    cookieHeader(CSRF_COOKIE, '', {
      maxAge: 0,
      httpOnly: false,
      secure: isSecure(request),
    }),
  );
  return ok({}, 200, headers);
}

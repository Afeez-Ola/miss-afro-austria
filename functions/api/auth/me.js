import { getSessionUser, publicUser } from '../../_lib/auth.js';
import { ensureCsrf, fail, ok } from '../../_lib/utils.js';

export async function onRequestGet({ request, env }) {
  const user = await getSessionUser(request, env);
  const response = user
    ? ok({ user: publicUser(user) })
    : fail('Not signed in.', 401, 'unauthorized');
  return ensureCsrf(request, response);
}

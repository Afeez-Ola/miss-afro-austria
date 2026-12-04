import { requireUser } from '../../../_lib/auth.js';
import { getOrCreateApplication } from '../../../_lib/applications.js';
import { servePhoto } from '../../../_lib/media.js';
import { fail } from '../../../_lib/utils.js';

const COLUMNS = {
  headshot: 'headshot_key',
  'full-length': 'full_length_key',
};

export async function onRequestGet({ request, env, params }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;

  const kind = String(params.kind || '');
  const column = COLUMNS[kind];
  if (!column) return fail('Unknown photo.', 404, 'not_found');

  const application = await getOrCreateApplication(env, user);
  return servePhoto(env, application[column], request);
}

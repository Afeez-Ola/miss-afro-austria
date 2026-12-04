import { applicationsAreOpen } from '../../../src/data/application-season.js';
import { requireUser } from '../../_lib/auth.js';
import { getOrCreateApplication } from '../../_lib/applications.js';
import { MAX_PHOTO_BYTES, PHOTO_KINDS, photoExtension, photoKey } from '../../_lib/media.js';
import { csrfValid, fail, ok } from '../../_lib/utils.js';

const EDITABLE = new Set(['draft', 'submitted']);

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const { user, error } = await requireUser(request, env);
  if (error) return error;

  if (!applicationsAreOpen()) return fail('Applications are closed. You can still track your status in the portal.', 409, 'applications_closed');

  let form;
  try {
    form = await request.formData();
  } catch {
    return fail('Please upload the photo as a form attachment.', 400, 'invalid_form');
  }

  const kind = String(form.get('kind') || '');
  const file = form.get('file');
  if (!PHOTO_KINDS.includes(kind)) return fail('Unknown photo type.', 400, 'invalid_kind');
  if (!(file instanceof File)) return fail('Please choose a photo to upload.', 400, 'missing_file');
  if (file.size === 0) return fail('That file is empty.', 400, 'empty_file');
  if (file.size > MAX_PHOTO_BYTES) return fail('Photos must be 5 MB or smaller.', 413, 'too_large');

  const extension = photoExtension(file);
  if (!extension) return fail('Please upload a JPG, PNG, WebP or HEIC image.', 415, 'unsupported_type');

  const application = await getOrCreateApplication(env, user);
  if (!EDITABLE.has(application.status)) {
    return fail('This application can no longer be edited.', 409, 'not_editable');
  }

  const key = photoKey(user.id, kind, extension);
  const column = kind === 'headshot' ? 'headshot_key' : 'full_length_key';
  const previous = application[column];

  await env.MEDIA.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || `image/${extension === 'jpg' ? 'jpeg' : extension}` },
    customMetadata: { userId: user.id, kind },
  });

  const current = new Date();
  const updated = applicationsAreOpen(current.getTime()) && await env.DB.prepare(
    `UPDATE applications SET ${column} = ?, updated_at = ?
     WHERE id = ? AND status IN ('draft', 'submitted') AND ${column} IS ? RETURNING id`,
  ).bind(key, current.toISOString(), application.id, previous).first();

  if (!updated) {
    await env.MEDIA.delete(key).catch(() => {});
    return fail('Your application changed or moved to review. Refresh to see its current status before trying again.', 409, 'application_changed');
  }

  if (previous && previous !== key) {
    await env.MEDIA.delete(previous).catch(() => {});
  }

  return ok({
    photo: {
      kind,
      url: `/api/application/photo/${kind === 'full_length' ? 'full-length' : 'headshot'}`,
    },
  });
}

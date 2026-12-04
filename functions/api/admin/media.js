import { requireAdmin } from '../../_lib/auth.js';
import { photoExtension } from '../../_lib/media.js';
import { csrfValid, fail, ok } from '../../_lib/utils.js';

const MAX_BYTES = 12 * 1024 * 1024;

export async function onRequestPost({ request, env }) {
  if (!csrfValid(request)) return fail('Your session expired. Refresh the page and try again.', 403, 'csrf');

  const { error } = await requireAdmin(request, env);
  if (error) return error;

  let form;
  try {
    form = await request.formData();
  } catch {
    return fail('Please upload the image as a form attachment.', 400, 'invalid_form');
  }

  const file = form.get('file');
  if (!(file instanceof File)) return fail('Please choose an image to upload.', 400, 'missing_file');
  if (file.size === 0) return fail('That file is empty.', 400, 'empty_file');
  if (file.size > MAX_BYTES) return fail('Images must be 12 MB or smaller.', 413, 'too_large');

  const extension = photoExtension(file);
  if (!extension) return fail('Please upload a JPG, PNG, WebP or HEIC image.', 415, 'unsupported_type');

  const key = `media-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
  await env.MEDIA.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || `image/${extension === 'jpg' ? 'jpeg' : extension}` },
    customMetadata: { scope: 'public' },
  });

  return ok({ media: { key, url: `/media/${key}` } });
}

export const PHOTO_KINDS = ['headshot', 'full_length'];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/heic', 'heic'],
  ['image/heif', 'heic'],
]);

export function photoExtension(file) {
  const byType = ALLOWED_TYPES.get(String(file.type || '').toLowerCase());
  if (byType) return byType;
  const match = String(file.name || '').toLowerCase().match(/\.(jpe?g|png|webp|heic|heif)$/);
  if (!match) return null;
  return match[1] === 'jpeg' ? 'jpg' : match[1] === 'heif' ? 'heic' : match[1];
}

export async function servePhoto(env, key, request) {
  if (!key) return new Response('Not found', { status: 404 });
  const object = await env.MEDIA.get(key);
  if (!object) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  headers.set('content-type', object.httpMetadata?.contentType || 'application/octet-stream');
  headers.set('cache-control', 'private, max-age=300');
  headers.set('x-content-type-options', 'nosniff');
  if (request.method === 'HEAD') return new Response(null, { headers });
  return new Response(object.body, { headers });
}

export function photoKey(userId, kind, extension) {
  return `applications/${userId}/${kind}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
}

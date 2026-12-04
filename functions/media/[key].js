import { fail } from '../_lib/utils.js';

export async function onRequestGet({ env, params }) {
  const key = String(params.key || '');
  if (!/^media-[a-z0-9-]+\.(jpg|jpeg|png|webp|heic)$/i.test(key)) {
    return fail('Not found.', 404, 'not_found');
  }
  const object = await env.MEDIA.get(key);
  if (!object) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  headers.set('content-type', object.httpMetadata?.contentType || 'application/octet-stream');
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('content-length', String(object.size));
  return new Response(object.body, { headers });
}

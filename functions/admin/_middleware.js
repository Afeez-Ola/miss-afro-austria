import { requireAdmin } from '../_lib/auth.js';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.pathname === '/admin/login/' || url.pathname === '/admin/login' || url.pathname === '/admin/login/index.html') {
    return context.next();
  }

  const { error } = await requireAdmin(context.request, context.env);
  if (!error) return context.next();

  const login = new URL('/admin/login/', url);
  login.searchParams.set('next', url.pathname + url.search);
  return new Response(null, {
    status: 302,
    headers: { Location: login.href, 'Cache-Control': 'no-store' },
  });
}

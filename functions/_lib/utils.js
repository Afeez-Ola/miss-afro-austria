export const SESSION_COOKIE = 'maa_session';
export const CSRF_COOKIE = 'maa_csrf';
export const SESSION_DAYS = 30;
const encoder = new TextEncoder();

export const nowIso = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

export function ok(data = {}, status = 200, headers = {}) {
  return json({ ok: true, ...data }, status, headers);
}

export function fail(error, status = 400, code = 'request_failed', details = null) {
  return json({ ok: false, error, code, ...(details ? { errors: details } : {}) }, status);
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function getCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function cookieHeader(name, value, options = {}) {
  const secure = options.secure ?? true;
  const maxAge = options.maxAge ?? SESSION_DAYS * 86400;
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'SameSite=Lax',
  ];
  if (secure) parts.push('Secure');
  if (options.httpOnly) parts.push('HttpOnly');
  return parts.join('; ');
}

export function clearCookieHeader(name, request) {
  return cookieHeader(name, '', {
    maxAge: 0,
    httpOnly: true,
    secure: isSecure(request),
  });
}

export function isSecure(request) {
  return new URL(request.url).protocol === 'https:';
}

export async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return toHex(digest);
}

export function randomToken(bytes = 32) {
  const array = crypto.getRandomValues(new Uint8Array(bytes));
  return toBase64Url(array);
}

export function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function toBase64(bytes) {
  let binary = '';
  const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (const byte of array) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function clientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function hashIp(request, env) {
  return sha256(`${clientIp(request)}|${env.IP_SALT || 'miss-afro-austria-2027'}`);
}

export function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    return origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function csrfValid(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  if (!sameOrigin(request)) return false;
  const cookie = getCookie(request, CSRF_COOKIE);
  const header = request.headers.get('X-CSRF-Token');
  return Boolean(cookie && header && cookie === header);
}

export function ensureCsrf(request, response) {
  if (getCookie(request, CSRF_COOKIE)) return response;
  const headers = new Headers(response.headers);
  headers.append(
    'Set-Cookie',
    cookieHeader(CSRF_COOKIE, randomToken(24), {
      httpOnly: false,
      secure: isSecure(request),
      maxAge: SESSION_DAYS * 86400,
    }),
  );
  return new Response(response.body, { status: response.status, headers });
}

export function cleanText(value, max = 2000) {
  if (typeof value !== 'string') return '';
  return value.replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

export function clampInt(value, min, max, fallback) {
  const number = Number.parseInt(value, 10);
  if (Number.isNaN(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function csvEscape(value) {
  const string = value == null ? '' : String(value);
  return `"${string.replace(/"/g, '""')}"`;
}

export function wordCount(value) {
  const trimmed = String(value || '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function ageFromDate(value) {
  if (!value) return null;
  const birth = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const month = today.getUTCMonth() - birth.getUTCMonth();
  if (month < 0 || (month === 0 && today.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
}

export function isEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(value.trim());
}


export function slugify(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}

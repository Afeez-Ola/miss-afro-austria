import {
  SESSION_COOKIE,
  SESSION_DAYS,
  cookieHeader,
  fail,
  getCookie,
  hashIp,
  isSecure,
  randomToken,
  sha256,
  uid,
  nowIso,
  fromBase64,
  toBase64,
} from './utils.js';

const ITERATIONS = 100000;

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, stored) {
  try {
    const [scheme, iterationsRaw, saltRaw, hashRaw] = String(stored).split('$');
    if (scheme !== 'pbkdf2') return false;
    const iterations = Number.parseInt(iterationsRaw, 10);
    const salt = fromBase64(saltRaw);
    const expected = fromBase64(hashRaw);
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const bits = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        key,
        256,
      ),
    );
    if (bits.length !== expected.length) return false;
    let diff = 0;
    for (let index = 0; index < bits.length; index += 1) {
      diff |= bits[index] ^ expected[index];
    }
    return diff === 0;
  } catch {
    return false;
  }
}

export function adminEmails(env) {
  return String(env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(env, email) {
  return adminEmails(env).includes(String(email).toLowerCase());
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
  };
}

export async function getSessionUser(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;

  const sessionId = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.full_name, u.role, u.email_verified, u.created_at, u.last_login_at, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? LIMIT 1`,
  )
    .bind(sessionId)
    .first();

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
    return null;
  }

  if (isAdminEmail(env, row.email) && row.role !== 'admin') {
    await env.DB.prepare("UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?")
      .bind(nowIso(), row.id)
      .run();
    row.role = 'admin';
  }

  return row;
}

export async function requireUser(request, env) {
  const user = await getSessionUser(request, env);
  if (!user) return { error: fail('Please sign in to continue.', 401, 'unauthorized') };
  return { user };
}

export async function requireAdmin(request, env) {
  const result = await requireUser(request, env);
  if (result.error) return result;
  if (result.user.role !== 'admin') {
    return { error: fail('Administrator access is required.', 403, 'forbidden') };
  }
  return result;
}

export async function createSession(request, env, user) {
  const token = randomToken(32);
  const sessionId = await sha256(token);
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString();
  const ipHash = await hashIp(request, env);
  const userAgent = (request.headers.get('User-Agent') || '').slice(0, 300);

  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, created_at, expires_at, user_agent, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(sessionId, user.id, createdAt, expiresAt, userAgent, ipHash)
    .run();

  const cookie = cookieHeader(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isSecure(request),
    maxAge: SESSION_DAYS * 86400,
  });

  return { cookie, token };
}

export async function destroySession(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return;
  const sessionId = await sha256(token);
  await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
}

export async function recordLoginAttempt(env, request, email, success) {
  const ipHash = await hashIp(request, env);
  await env.DB.prepare(
    'INSERT INTO login_attempts (email, ip_hash, success, created_at) VALUES (?, ?, ?, ?)',
  )
    .bind(String(email || '').toLowerCase(), ipHash, success ? 1 : 0, nowIso())
    .run();
}

export async function recentFailedAttempts(env, request, email) {
  const ipHash = await hashIp(request, env);
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS count FROM login_attempts
     WHERE success = 0 AND created_at > ? AND (email = ? OR ip_hash = ?)`,
  )
    .bind(since, String(email || '').toLowerCase(), ipHash)
    .first();
  return row?.count || 0;
}

export async function createUser(env, { email, password, fullName }) {
  const id = uid();
  const timestamp = nowIso();
  const passwordHash = await hashPassword(password);
  const role = isAdminEmail(env, email) ? 'admin' : 'applicant';

  await env.DB.prepare(
    `INSERT INTO users (id, email, password_hash, full_name, role, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
  )
    .bind(id, email.toLowerCase(), passwordHash, fullName, role, timestamp, timestamp)
    .run();

  return { id, email: email.toLowerCase(), full_name: fullName, role, email_verified: 1, created_at: timestamp };
}

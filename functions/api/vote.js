import { clientIp, fail, isEmail, ok, randomToken, readJson, sha256, uid } from '../_lib/utils.js';
import { hasVotingSender, votingRound, votingState, votingTally } from '../_lib/voting.js';

export async function onRequestGet({ env }) {
  const round = await votingRound(env.DB);
  const state = votingState(round);
  const finalists = state === 'draft' ? [] : JSON.parse(round.finalists);
  const results = state === 'published' ? await votingTally(env.DB, finalists) : null;
  return ok({ state, finalists, results, opensAt: round.opens_at, closesAt: round.closes_at,
    viewerEmail: Boolean(round.viewer_email && hasVotingSender(env)) });
}

export async function onRequestPost({ env, request }) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return fail('Invalid origin.', 403, 'origin');
  const body = await readJson(request);
  if (!body) return fail('Invalid request.', 400, 'invalid');
  if (body.action === 'email') return issueViewerCode(env, request, body);

  const { code, finalistId } = body;
  if (typeof code !== 'string' || !/^[\w-]{22}$/.test(code.trim()) ||
      typeof finalistId !== 'string' || finalistId.length > 100) {
    return fail('Enter a voting code and select a finalist.', 400, 'invalid');
  }

  const digest = await sha256(code.trim());
  const receipt = uid();
  // One guarded insert commits both the ballot and the credential claim.
  const cast = await env.DB.prepare(
    `INSERT INTO audience_ballots (receipt, code_id, voter_key, finalist_id, cast_at)
     SELECT ?, c.id, c.voter_key, ?, CAST(unixepoch('subsec') * 1000 AS INTEGER)
     FROM audience_codes c JOIN audience_round r ON r.id = 1
     WHERE c.digest = ? AND c.revoked = 0 AND r.state = 'scheduled'
       AND unixepoch('subsec') * 1000 >= r.opens_at AND unixepoch('subsec') * 1000 < r.closes_at
       AND (c.expires_at IS NULL OR c.expires_at > unixepoch('subsec') * 1000)
       AND (c.channel = 'venue' OR r.viewer_email = 1)
       AND EXISTS (SELECT 1 FROM json_each(r.finalists) f WHERE json_extract(f.value, '$.id') = ?)
     ON CONFLICT DO NOTHING RETURNING receipt`,
  ).bind(receipt, finalistId, digest, finalistId).first();

  if (cast) return ok(cast, 201);
  const existing = await env.DB.prepare(
    `SELECT b.receipt, b.finalist_id FROM audience_codes c
     JOIN audience_ballots b ON b.code_id = c.id WHERE c.digest = ?`,
  ).bind(digest).first();
  if (existing?.finalist_id === finalistId) return ok({ receipt: existing.receipt });

  const state = votingState(await votingRound(env.DB));
  if (state !== 'open') return fail('Voting is not open.', 409, 'closed');
  return fail('This code is expired, invalid, or has already been used.', 409, 'code_unavailable');
}

async function issueViewerCode(env, request, body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !isEmail(email)) return fail('Enter a valid email address.', 400, 'email');
  const round = await votingRound(env.DB);
  if (votingState(round) !== 'open' || !round.viewer_email || !hasVotingSender(env)) {
    return fail('Online viewer codes are unavailable.', 409, 'viewer_unavailable');
  }

  const now = Date.now();
  const code = randomToken(16);
  const [voterKey, ipKey, digest] = await Promise.all([
    sha256(`${round.identity_salt}:email:${email}`),
    sha256(`${round.identity_salt}:ip:${clientIp(request)}`),
    sha256(code),
  ]);
  const issued = await env.DB.prepare(
    `INSERT INTO audience_codes (id, digest, channel, voter_key, issued_at, expires_at, ip_key)
     SELECT ?, ?, 'email', ?, ?, ?, ? FROM audience_round
     WHERE id = 1 AND state = 'scheduled' AND viewer_email = 1 AND ? >= opens_at AND ? < closes_at
       AND (SELECT COUNT(*) FROM audience_codes WHERE voter_key = ? AND issued_at > ?) < 3
       AND (SELECT COUNT(*) FROM audience_codes WHERE ip_key = ? AND issued_at > ?) < 20
       AND (SELECT COUNT(*) FROM audience_codes WHERE channel = 'email' AND issued_at > ?) < 100
       AND NOT EXISTS (SELECT 1 FROM audience_ballots WHERE voter_key = ?)
     RETURNING id`,
  ).bind(uid(), digest, voterKey, now, now + 15 * 60_000, ipKey, now, now,
    voterKey, now - 900_000, ipKey, now - 900_000, now - 60_000, voterKey).first();

  // Keep the response identical for previously used or rate-limited addresses.
  if (!issued) return ok({});
  const german = body.lang === 'de';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.EMAIL_FROM.trim(), to: [email],
        subject: german ? 'Dein Abstimmungscode für Miss Afro Austria' : 'Your Miss Afro Austria voting code',
        text: german ? `Dein Code: ${code}\nEr ist 15 Minuten gültig. Nutze ihn auf der Abstimmungsseite.`
          : `Your code: ${code}\nIt expires in 15 minutes. Enter it on the voting page.`,
      }),
    });
    if (response.ok) return ok({});
  } catch {
    // Revoke the code if the provider did not accept the request.
  }
  await env.DB.prepare('UPDATE audience_codes SET revoked = 1 WHERE id = ?').bind(issued.id).run();
  return fail('Could not send the code. Try again shortly.', 502, 'delivery');
}

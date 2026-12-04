import { requireAdmin } from '../../_lib/auth.js';
import { mapContestant } from '../../_lib/content.js';
import { csrfValid, fail, ok, randomToken, readJson, sha256, uid } from '../../_lib/utils.js';
import { hasVotingSender, votingRound, votingState, votingTally } from '../../_lib/voting.js';

async function eligibleFinalists(db) {
  const { results } = await db.prepare(
    "SELECT * FROM contestants WHERE published = 1 AND year = 2027 AND status = 'finalist' ORDER BY sort_order, name",
  ).all();
  return results.map(mapContestant);
}

export async function onRequestGet({ env, request }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const round = await votingRound(env.DB);
  const state = votingState(round);
  const finalists = JSON.parse(round.finalists);
  const [eligible, tally, turnout, codes] = await Promise.all([
    state === 'draft' ? eligibleFinalists(env.DB) : [],
    ['closed', 'published'].includes(state) ? votingTally(env.DB, finalists) : null,
    env.DB.prepare(
      `SELECT c.channel, COUNT(*) AS votes FROM audience_ballots b
       JOIN audience_codes c ON c.id = b.code_id GROUP BY c.channel`,
    ).all(),
    env.DB.prepare(
      `SELECT c.id, c.issued_at, c.revoked, b.receipt IS NOT NULL AS used
       FROM audience_codes c LEFT JOIN audience_ballots b ON c.id = b.code_id
       WHERE c.channel = 'venue' ORDER BY c.issued_at DESC, c.id DESC LIMIT 100`,
    ).all(),
  ]);
  return ok({ state, finalists, eligible, tally, turnout: turnout.results, codes: codes.results,
    opensAt: round.opens_at, closesAt: round.closes_at, viewerEmail: Boolean(round.viewer_email),
    senderReady: hasVotingSender(env) });
}

export async function onRequestPost({ env, request }) {
  if (!csrfValid(request)) return fail('Refresh your session and try again.', 403, 'csrf');
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const body = await readJson(request);
  if (!body) return fail('Invalid request.', 400, 'invalid');
  const db = env.DB;

  if (body.action === 'schedule') {
    const { opensAt, closesAt, finalistIds } = body;
    const validTime = value => typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(value);
    const opens = validTime(opensAt) ? Date.parse(opensAt) : NaN;
    const closes = validTime(closesAt) ? Date.parse(closesAt) : NaN;
    if (!Number.isFinite(opens) || !Number.isFinite(closes) || closes <= Math.max(opens, Date.now())) {
      return fail('Enter a voting window with a time zone and a future closing time.', 422, 'window');
    }
    const ids = new Set(Array.isArray(finalistIds) ? finalistIds : []);
    const finalists = (await eligibleFinalists(db)).filter(item => ids.has(item.id));
    if (finalists.length < 2 || finalists.length !== ids.size) {
      return fail('Select at least two published 2027 finalists.', 422, 'finalists');
    }
    const viewerEmail = body.viewerEmail === true;
    if (viewerEmail && !hasVotingSender(env)) {
      return fail('Set up the production email sender before enabling viewer voting.', 409, 'sender');
    }
    const result = await db.prepare(
      `UPDATE audience_round SET state = 'scheduled', opens_at = ?, closes_at = ?,
        finalists = ?, viewer_email = ? WHERE id = 1 AND state = 'draft' RETURNING id`,
    ).bind(opens, closes, JSON.stringify(finalists.map(({id, name, slug, imageUrl, heritageCountry}) =>
      ({id, name, slug, imageUrl, heritageCountry}))), Number(viewerEmail)).first();
    return result ? ok({}) : fail('This round is already configured.', 409, 'state');
  }

  if (body.action === 'issue') {
    const n = body.count;
    if (!Number.isInteger(n) || n < 1 || n > 25) return fail('Issue between 1 and 25 codes at a time.', 422, 'count');
    const codes = await Promise.all(Array.from({ length: n }, async () => {
      const code = randomToken(16);
      return { id: uid(), code, digest: await sha256(code) };
    }));
    const now = Date.now();
    const results = await db.batch(codes.map(({ id, digest }) => db.prepare(
      `INSERT INTO audience_codes (id, digest, channel, voter_key, issued_at)
       SELECT ?, ?, 'venue', ?, ? FROM audience_round
       WHERE id = 1 AND (state = 'draft' OR (state = 'scheduled' AND closes_at > ?))`,
    ).bind(id, digest, id, now, now)));
    if (!results.every(result => result.meta.changes === 1)) return fail('Voting is closed.', 409, 'closed');
    return ok({ codes: codes.map(({ id, code }) => ({ id, code })) }, 201);
  }

  if (body.action === 'revoke') {
    const result = await db.prepare(
      `UPDATE audience_codes SET revoked = 1 WHERE id = ? AND channel = 'venue' AND revoked = 0
       AND NOT EXISTS (SELECT 1 FROM audience_ballots WHERE code_id = audience_codes.id) RETURNING id`,
    ).bind(String(body.id || '').slice(0, 100)).first();
    return result ? ok({}) : fail('Only unused venue codes can be revoked.', 409, 'code');
  }

  if (body.action === 'close') {
    const closed = await db.prepare(
      "UPDATE audience_round SET state = 'closed' WHERE id = 1 AND state = 'scheduled' RETURNING id",
    ).first();
    return closed ? ok({}) : fail('Only a scheduled round can be closed.', 409, 'state');
  }

  if (body.action === 'publish') {
    const published = await db.prepare(
      `UPDATE audience_round SET state = 'published'
       WHERE id = 1 AND (state = 'closed' OR (state = 'scheduled' AND closes_at <= ?)) RETURNING id`,
    ).bind(Date.now()).first();
    return published ? ok({}) : fail('Close the vote before publishing results.', 409, 'state');
  }

  return fail('Unknown action.', 400, 'action');
}

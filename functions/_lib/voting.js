export const votingRound = (db) => db.prepare('SELECT * FROM audience_round WHERE id = 1').first();

export function votingState(round, now = Date.now()) {
  if (round.state === 'scheduled') {
    if (now >= round.closes_at) return 'closed';
    return now >= round.opens_at ? 'open' : 'upcoming';
  }
  return round.state;
}

export const hasVotingSender = (env) => Boolean(env.RESEND_API_KEY && env.EMAIL_FROM?.trim());

export async function votingTally(db, finalists) {
  const { results } = await db.prepare(
    'SELECT finalist_id, COUNT(*) AS votes FROM audience_ballots GROUP BY finalist_id',
  ).all();
  const counts = new Map(results.map(row => [row.finalist_id, row.votes]));
  return finalists.map(finalist => ({ ...finalist, votes: counts.get(finalist.id) || 0 }))
    .sort((a, b) => b.votes - a.votes);
}

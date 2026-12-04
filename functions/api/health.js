export async function onRequestGet({ env }) {
  try {
    const row = await env.DB.prepare('SELECT 1 AS ok').first();
    return Response.json({
      ok: true,
      database: row?.ok === 1 ? 'connected' : 'unexpected',
      media: Boolean(env.MEDIA),
      time: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 },
    );
  }
}

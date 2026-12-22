type HealthStore = { db: D1Database; audio: R2Bucket };

// Readiness checks exercise bindings and required tables without writing data.
export async function healthResponse(store: () => HealthStore, head = false): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ready = false;
  try {
    const { db, audio } = store();
    const probes = Promise.all([
      db.prepare("SELECT COUNT(*) AS ready FROM sqlite_master WHERE type='table' AND name IN ('novels','chapters','users','auth_state','collection_items','listening_completions','listening_progress')").first<{ ready: number }>(),
      audio.head('__ghien_audio_health_probe__'),
    ]).then(([schema]) => schema?.ready === 7);
    ready = await Promise.race([
      probes,
      new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), 2500); }),
    ]);
  } catch {
    ready = false;
  } finally {
    if (timer) clearTimeout(timer);
  }
  return new Response(head ? null : JSON.stringify({ status: ready ? 'ok' : 'unavailable' }), {
    status: ready ? 200 : 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

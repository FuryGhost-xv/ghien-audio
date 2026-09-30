import { randomUUID } from 'node:crypto';
import { Database, LeaseLostError } from '@ghien-audio/database';
import { parseEnv } from '@ghien-audio/core';
import { createStorage } from '@ghien-audio/storage';
import { LocalLLMProvider, LocalTTSProvider } from './providers';
import { runJob } from './runner';
const env = parseEnv();
if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const database = new Database(env.DATABASE_URL),
  workerId = `local-${randomUUID()}`,
  storage = createStorage();
let stopping = false,
  active: AbortController | undefined;
const stop = () => {
  stopping = true;
  active?.abort(new Error('Worker shutdown'));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
const log = (event: string, data: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ time: new Date().toISOString(), event, workerId, ...data }));
log('worker.online');
try {
  while (!stopping) {
    const job = await database.claimJob(workerId, env.WORKER_LEASE_SECONDS);
    if (!job) {
      await new Promise((r) => setTimeout(r, env.WORKER_POLL_MS));
      continue;
    }
    active = new AbortController();
    const controller = active;
    let heartbeating = false;
    const heartbeat = setInterval(
      () => {
        if (heartbeating) return;
        heartbeating = true;
        void database
          .heartbeat(job, env.WORKER_LEASE_SECONDS)
          .catch((error) => controller.abort(error))
          .finally(() => {
            heartbeating = false;
          });
      },
      Math.max(1000, (env.WORKER_LEASE_SECONDS * 1000) / 3),
    );
    try {
      log('job.started', { jobId: job.id, kind: job.kind, attempt: job.attempts });
      await database.setJobProgress(job, 1);
      const result = await runJob(database, job, {
        llm: new LocalLLMProvider(controller.signal),
        tts: new LocalTTSProvider(controller.signal),
        storage,
        signal: controller.signal,
      });
      controller.signal.throwIfAborted();
      await database.completeJob(job, result);
      log('job.completed', { jobId: job.id });
    } catch (error) {
      log('job.failed', {
        jobId: job.id,
        message: error instanceof Error ? error.message : 'Unknown error',
      });
      try {
        await database.failJob(job, error instanceof Error ? error.message : 'Unknown error');
      } catch (failure) {
        if (!(failure instanceof LeaseLostError)) throw failure;
        log('job.lease_lost', { jobId: job.id });
      }
    } finally {
      clearInterval(heartbeat);
      active = undefined;
    }
  }
} finally {
  await database.close();
  log('worker.offline');
}

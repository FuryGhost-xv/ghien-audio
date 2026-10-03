import { z } from 'zod';
const flag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');
const optional = z.preprocess((v) => (v === '' ? undefined : v), z.string().optional());
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: optional,
  APP_NAME: z.string().default('Ghiền Audio'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  API_URL: optional,
  CDN_URL: optional,
  PAID_AI_ENABLED: flag,
  PAID_TTS_ENABLED: flag,
  LLM_PROVIDER: z.string().default('local'),
  TTS_PROVIDER: z.string().default('local'),
  LOCAL_LLM_URL: z.string().url().default('http://127.0.0.1:11434'),
  LOCAL_LLM_MODEL: z.string().default('qwen2.5:7b'),
  LOCAL_TTS_URL: z.string().url().default('http://127.0.0.1:5002'),
  STORAGE_PROVIDER: z.string().default('local'),
  STORAGE_PATH: z.string().default('./storage'),
  SESSION_SECRET: optional,
  ADMIN_EMAIL: optional,
  ADMIN_PASSWORD: optional,
  FFMPEG_PATH: z.string().default('ffmpeg'),
  FFPROBE_PATH: z.string().default('ffprobe'),
  WORKER_POLL_MS: z.coerce.number().int().min(100).default(3000),
  WORKER_LEASE_SECONDS: z.coerce.number().int().min(10).max(3600).default(120),
});
export type AppEnv = z.infer<typeof envSchema>;
export function parseEnv(raw: Record<string, string | undefined> = process.env): AppEnv {
  const env = envSchema.parse(raw);
  if (!env.PAID_AI_ENABLED && !['local', 'mock'].includes(env.LLM_PROVIDER))
    throw new Error('Paid LLM provider requires PAID_AI_ENABLED=true');
  if (!env.PAID_TTS_ENABLED && !['local', 'mock'].includes(env.TTS_PROVIDER))
    throw new Error('Paid TTS provider requires PAID_TTS_ENABLED=true');
  if (!env.PAID_AI_ENABLED && /(?:[:/-]cloud)(?:$|[:/-])/i.test(env.LOCAL_LLM_MODEL))
    throw new Error('Cloud-routed model requires PAID_AI_ENABLED=true');
  if (
    !env.PAID_AI_ENABLED &&
    env.LLM_PROVIDER === 'local' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(env.LOCAL_LLM_URL).hostname)
  )
    throw new Error('Unpaid local LLM endpoint must use loopback');
  if (
    !env.PAID_TTS_ENABLED &&
    env.TTS_PROVIDER === 'local' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(env.LOCAL_TTS_URL).hostname)
  )
    throw new Error('Unpaid local TTS endpoint must use loopback');
  if (env.NODE_ENV === 'production' && (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32))
    throw new Error('SESSION_SECRET must be at least 32 characters in production');
  return env;
}

import { Database } from '@ghien-audio/database';
import { parseEnv } from '@ghien-audio/core';
const env = parseEnv(),
  [providerVoiceId, name] = process.argv.slice(2);
if (!env.DATABASE_URL || !providerVoiceId || !name)
  throw new Error(
    'Usage: npm run voice:add -- <runtime-voice-id> "Tên giọng". Set DATABASE_URL first.',
  );
const database = new Database(env.DATABASE_URL);
try {
  await database.query(
    'INSERT INTO voices(name,provider,provider_voice_id,language) VALUES($1,$2,$3,$4) ON CONFLICT(provider,provider_voice_id) DO UPDATE SET name=excluded.name,enabled=true',
    [name, 'local', providerVoiceId, 'vi'],
  );
  console.log('Voice registered. Verify Vietnamese output and model license before publication.');
} finally {
  await database.close();
}

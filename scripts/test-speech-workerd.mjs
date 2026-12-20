import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

mkdirSync('outputs', { recursive: true });
await build({
  stdin: {
    contents: `import {createVoicePcm} from './features/production/server/speech';
      export default {async fetch(request) {
        try {
          const url = new URL(request.url);
          const pcm = await createVoicePcm({
            speechifyApiKey:'runtime-speechify-fixture',
          }, 'Xin chào & hẹn gặp lại.', url.searchParams.get('voice'));
          return Response.json({ok:true,pcm:Array.from(pcm)});
        } catch(error) {
          return Response.json({ok:false,name:error.name,message:error.message,status:error.status ?? null});
        }
      }};`,
    resolveDir: process.cwd(), sourcefile: 'speech-runtime-test.ts',
  },
  outfile: 'outputs/speech-runtime-test.js', bundle: true, format: 'esm', platform: 'neutral',
});

// Independent 24 kHz mono 16-bit RIFF fixture: two samples, four PCM bytes.
const pcm = new Uint8Array([1, 2, 3, 4]);
const wave = new Uint8Array(48), view = new DataView(wave.buffer);
const text = (offset, value) => wave.set(new TextEncoder().encode(value), offset);
text(0, 'RIFF'); view.setUint32(4, 40, true); text(8, 'WAVE'); text(12, 'fmt ');
view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
view.setUint32(24, 24000, true); view.setUint32(28, 48000, true);
view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data');
view.setUint32(40, 4, true); wave.set(pcm, 44);
const encoded = Buffer.from(wave).toString('base64');
const runtime = JSON.parse(readFileSync('dist/server/wrangler.json', 'utf8'));
let calls = [], redirect = false;
const endpoint = 'https://api.speechify.ai/v1/audio/speech';
const mf = new Miniflare({
  modules: true, script: readFileSync('outputs/speech-runtime-test.js', 'utf8'),
  compatibilityDate: runtime.compatibility_date, compatibilityFlags: runtime.compatibility_flags,
  outboundService: async request => {
    calls.push(request.url);
    assert.equal(request.method, 'POST');
    assert.equal(request.url, endpoint, 'Unexpected outbound URL');
    if (redirect) return new Response(null, { status: 302, headers: { location: 'https://evil.invalid/redirected' } });
    assert.equal(request.headers.get('Authorization'), 'Bearer runtime-speechify-fixture');
    assert.equal(request.headers.get('Speechify-Version'), '2026-09-30');
    assert.deepEqual(await request.json(), {
      input: '<speak>Xin chào &amp; hẹn gặp lại.</speak>', voice_id: 'thanh-diep',
      model: 'simba-3.5', language: 'vi-VN', output_format: 'wav_24000',
    });
    return Response.json({ audio_data: encoded, audio_format: 'wav', output_format: 'wav_24000' });
  },
});

try {
  const voiceUrl = 'http://localhost/voice?voice=speechify%3Athanh-diep';
  const generated = await (await mf.dispatchFetch(voiceUrl)).json();
  assert.deepEqual(generated, { ok: true, pcm: [1, 2, 3, 4] });
  assert.deepEqual(calls, [endpoint]);

  calls = [];
  const unsupported = await (await mf.dispatchFetch('http://localhost/voice?voice=gemini%3ACharon')).json();
  assert.equal(unsupported.status, 400);
  assert.deepEqual(calls, []);

  redirect = true;
  const refused = await (await mf.dispatchFetch(voiceUrl)).json();
  assert.equal(refused.status, 502);
  assert.match(refused.message, /HTTP 302/);
  assert.deepEqual(calls, [endpoint], 'Do not follow redirect or forward the key');
  console.log('PASS Workerd: SpeechifyAI PCM, removed voice rejected, no redirect followed; mock outbound.');
} finally {
  await mf.dispose();
}

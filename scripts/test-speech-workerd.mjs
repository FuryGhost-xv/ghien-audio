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
          if (url.pathname === '/unsupported-redirect') {
            await fetch('https://example.invalid/probe', {redirect:'error',signal:AbortSignal.timeout(120000)});
            return Response.json({ok:true});
          }
          const pcm = await createVoicePcm({
            azureSpeechKey:'runtime-azure-fixture', azureSpeechRegion:'southeastasia',
            googleTtsApiKey:'runtime-google-fixture', geminiTtsApiKey:'runtime-gemini-fixture',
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
const endpoints = {
  azure: 'https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1',
  google: 'https://texttospeech.googleapis.com/v1/text:synthesize',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent',
  speechify: 'https://api.speechify.ai/v1/audio/speech',
};
const mf = new Miniflare({
  modules: true, script: readFileSync('outputs/speech-runtime-test.js', 'utf8'),
  compatibilityDate: runtime.compatibility_date, compatibilityFlags: runtime.compatibility_flags,
  outboundService: async request => {
    calls.push(request.url);
    assert.equal(request.method, 'POST');
    assert.ok(Object.values(endpoints).includes(request.url), 'Unexpected outbound URL');
    if (redirect) return new Response(null, { status: 302, headers: { location: 'https://evil.invalid/redirected' } });
    if (request.url === endpoints.azure) {
      assert.equal(request.headers.get('Ocp-Apim-Subscription-Key'), 'runtime-azure-fixture');
      assert.match(await request.text(), /Xin chào &amp; hẹn gặp lại\./);
      return new Response(pcm);
    }
    const body = await request.json();
    if (request.url === endpoints.google) {
      assert.equal(request.headers.get('x-goog-api-key'), 'runtime-google-fixture');
      assert.equal(body.voice.name, 'vi-VN-Wavenet-D');
      assert.equal(body.input.text, 'Xin chào & hẹn gặp lại.');
      return Response.json({ audioContent: encoded });
    }
    if (request.url === endpoints.speechify) {
      assert.equal(request.headers.get('Authorization'), 'Bearer runtime-speechify-fixture');
      assert.equal(request.headers.get('Speechify-Version'), '2026-09-30');
      assert.deepEqual(body, {
        input: '<speak>Xin chào &amp; hẹn gặp lại.</speak>', voice_id: 'thanh-diep',
        model: 'simba-3.5', language: 'vi-VN', output_format: 'wav_24000',
      });
      return Response.json({ audio_data: encoded, audio_format: 'wav', output_format: 'wav_24000' });
    }
    assert.equal(request.headers.get('x-goog-api-key'), 'runtime-gemini-fixture');
    assert.equal(body.contents[0].parts[0].text, 'Xin chào & hẹn gặp lại.');
    assert.equal(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Charon');
    assert.equal(body.generationConfig.responseFormat, undefined);
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{
      inlineData: { mimeType: 'audio/wav', data: encoded },
    }] } }] });
  },
});

try {
  const unsupported = await (await mf.dispatchFetch('http://localhost/unsupported-redirect')).json();
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.name, 'TypeError');
  assert.match(unsupported.message, /Invalid redirect value/);
  assert.equal(calls.length, 0, 'Unsupported redirect must fail before outbound fetch');
  const voices = { azure: 'azure:vi-VN-HoaiMyNeural', google: 'google:vi-VN-Wavenet-D', gemini: 'gemini:Charon', speechify: 'speechify:thanh-diep' };
  for (const [provider, voice] of Object.entries(voices)) {
    calls = [];
    const result = await (await mf.dispatchFetch('http://localhost/voice?voice=' + encodeURIComponent(voice))).json();
    assert.deepEqual(result, { ok: true, pcm: [1, 2, 3, 4] });
    assert.deepEqual(calls, [endpoints[provider]]);
  }
  redirect = true;
  for (const [provider, voice] of Object.entries(voices)) {
    calls = [];
    const result = await (await mf.dispatchFetch('http://localhost/voice?voice=' + encodeURIComponent(voice))).json();
    assert.equal(result.ok, false);
    assert.equal(result.status, 502);
    assert.match(result.message, /HTTP 302/);
    assert.deepEqual(calls, [endpoints[provider]], 'Never follow redirect or forward provider credentials');
  }
  console.log('PASS actual Workerd runtime: unsupported redirect:error reproduced; Azure, WaveNet, Gemini and SpeechifyAI return PCM; all provider redirects rejected without a second fetch. Outbound mocked; no real API calls or secrets.');
} finally {
  await mf.dispose();
}

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { LocalTTSProvider } from './providers';
import * as audio from './audio';

function streamedWav(): Buffer {
  const sampleRate = 24000,
    bytes = Buffer.alloc(44 + sampleRate * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(0xffffffff, 4);
  bytes.write('WAVE', 8);
  bytes.write('fmt ', 12);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(0xffffffff, 40);
  for (let i = 0; i < sampleRate; i++)
    bytes.writeInt16LE(
      Math.round(4000 * Math.sin((2 * Math.PI * 440 * i) / sampleRate)),
      44 + i * 2,
    );
  return bytes;
}
function wavResponse(header?: string): Response {
  const bytes = streamedWav();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.subarray(0, 19));
      controller.enqueue(bytes.subarray(19, 4096));
      controller.enqueue(bytes.subarray(4096));
      controller.close();
    },
  });
  return new Response(stream, { headers: header ? { 'X-VieNeu-Ignored': header } : {} });
}
let directory: string;
beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'ghien-tts-tests-'));
});
afterAll(async () => {
  if (dirname(directory) !== resolve(tmpdir())) throw new Error('Unexpected TTS test directory');
  await rm(directory, { recursive: true, force: true });
});
beforeEach(() => {
  for (const [key, value] of Object.entries({
    NODE_ENV: 'test',
    LLM_PROVIDER: 'local',
    TTS_PROVIDER: 'local',
    PAID_AI_ENABLED: 'false',
    PAID_TTS_ENABLED: 'false',
    LOCAL_LLM_URL: 'http://127.0.0.1:11434',
    LOCAL_LLM_MODEL: 'qwen2.5:7b',
    LOCAL_TTS_URL: 'http://127.0.0.1:5002',
  }))
    vi.stubEnv(key, value);
  vi.spyOn(audio, 'probe').mockResolvedValue(1000);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('local TTS HTTP contract', () => {
  it('accepts VieNeu data catalog and defaults missing language to Vietnamese', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({
            object: 'list',
            data: [{ id: 'binh', name: 'Bình', metadata: { preset: true } }],
          }),
        ),
    );
    expect(await new LocalTTSProvider().getVoices()).toEqual([
      { id: 'binh', name: 'Bình', language: 'vi' },
    ]);
  });
  it('preserves an explicit language in the legacy voices catalog', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ voices: [{ id: 'test', name: 'Test', language: 'en' }] }),
        ),
    );
    expect(await new LocalTTSProvider().getVoices()).toEqual([
      { id: 'test', name: 'Test', language: 'en' },
    ]);
  });
  it.each([
    { data: [{ id: '', name: 'Invalid' }] },
    { data: [{ id: 'voice', name: 12 }] },
    { voices: 'invalid' },
  ])(
    'rejects invalid voice metadata instead of persisting unusable identifiers',
    async (payload) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(payload)));
      await expect(new LocalTTSProvider().getVoices()).rejects.toThrow(
        /non-empty string id and name/,
      );
    },
  );
  it('rejects ignored non-default speed before saving misleading audio', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(wavResponse('SPEED, temperature')));
    const outputPath = join(directory, 'ignored-speed.wav');
    await expect(
      new LocalTTSProvider().generateSegment({
        text: 'Xin chào.',
        voiceId: 'binh',
        speed: 1.25,
        outputPath,
      }),
    ).rejects.toThrow(/Use speed=1/);
    await expect(readFile(outputPath)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(audio.probe).not.toHaveBeenCalled();
  });
  it('accepts streaming RIFF unknown-size headers at supported speed=1', async () => {
    const fetcher = vi.fn().mockResolvedValue(wavResponse('speed'));
    vi.stubGlobal('fetch', fetcher);
    const outputPath = join(directory, 'streaming.wav');
    expect(
      await new LocalTTSProvider().generateSegment({
        text: 'Xin chào.',
        voiceId: 'binh',
        speed: 1,
        outputPath,
      }),
    ).toEqual({ path: outputPath, durationMs: 1000 });
    expect(await readFile(outputPath)).toEqual(streamedWav());
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toMatchObject({
      voice: 'binh',
      speed: 1,
      response_format: 'wav',
    });
  });
  it.skipIf(!process.env.FFPROBE_PATH)(
    'probes a completed unknown-size stream with the configured real FFprobe',
    async () => {
      vi.mocked(audio.probe).mockRestore();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(wavResponse('speed')));
      const result = await new LocalTTSProvider().generateSegment({
        text: 'Xin chào.',
        voiceId: 'binh',
        speed: 1,
        outputPath: join(directory, 'real-probe.wav'),
      });
      expect(result.durationMs).toBeGreaterThanOrEqual(990);
      expect(result.durationMs).toBeLessThanOrEqual(1010);
    },
  );
});

import { writeFile } from 'node:fs/promises';
import { z, type ZodType } from 'zod';
import {
  parseEnv,
  type LLMProvider,
  type LLMRequest,
  type LLMResult,
  type TTSProvider,
} from '@ghien-audio/core';
import { probe } from './audio';

export function localEndpoint(raw: string): URL {
  const url = new URL(raw);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  )
    throw new Error(
      'Local providers must use a loopback HTTP endpoint. Cloud adapters require explicit implementation and cost guard.',
    );
  return url;
}
export class LocalLLMProvider implements LLMProvider {
  name = 'local';
  private endpoint: URL;
  private model: string;
  constructor(private signal?: AbortSignal) {
    const env = parseEnv();
    if (env.LLM_PROVIDER !== 'local') throw new Error('Only local LLM adapter is installed');
    this.endpoint = localEndpoint(env.LOCAL_LLM_URL);
    this.model = env.LOCAL_LLM_MODEL;
  }
  private url(path: string) {
    return new URL(path, this.endpoint).toString();
  }
  async generate(input: LLMRequest): Promise<LLMResult> {
    const response = await fetch(this.url('/v1/chat/completions'), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([AbortSignal.timeout(600000), ...(this.signal ? [this.signal] : [])]),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        temperature: input.temperature ?? 0.2,
        messages: [
          ...(input.system ? [{ role: 'system', content: input.system }] : []),
          { role: 'user', content: input.prompt },
        ],
        stream: false,
      }),
    });
    if (!response.ok) throw new Error(`Local LLM returned HTTP ${response.status}`);
    const result = (await response.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const choice = result.choices?.[0],
      text = choice?.message?.content?.trim();
    if (!text || choice?.finish_reason === 'length')
      throw new Error('Local LLM returned empty or truncated output');
    return {
      text,
      model: this.model,
      inputTokens: result.usage?.prompt_tokens ?? 0,
      outputTokens: result.usage?.completion_tokens ?? 0,
      costUsd: 0,
    };
  }
  async structuredOutput<T>(input: LLMRequest, schema: ZodType<T>): Promise<T> {
    const result = await this.generate(input);
    return schema.parse(
      JSON.parse(result.text.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '')),
    );
  }
  estimateCost(_characters: number) {
    return 0;
  }
  async healthCheck() {
    try {
      return (
        await fetch(this.url('/v1/models'), {
          signal: AbortSignal.timeout(5000),
          redirect: 'error',
        })
      ).ok;
    } catch {
      return false;
    }
  }
}
export class LocalTTSProvider implements TTSProvider {
  name = 'local';
  private endpoint: URL;
  constructor(private signal?: AbortSignal) {
    const env = parseEnv();
    if (env.TTS_PROVIDER !== 'local') throw new Error('Only local TTS adapter is installed');
    this.endpoint = localEndpoint(env.LOCAL_TTS_URL);
  }
  async generateSegment(input: {
    text: string;
    voiceId: string;
    speed: number;
    outputPath: string;
  }) {
    const response = await fetch(new URL('/v1/audio/speech', this.endpoint), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([AbortSignal.timeout(600000), ...(this.signal ? [this.signal] : [])]),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.LOCAL_TTS_MODEL || 'local',
        input: input.text,
        voice: input.voiceId,
        speed: input.speed,
        response_format: 'wav',
      }),
    });
    if (!response.ok) throw new Error(`Local TTS returned HTTP ${response.status}`);
    const ignoredSettings = (response.headers.get('X-VieNeu-Ignored') || '')
      .toLowerCase()
      .split(/[\s,;]+/);
    if (input.speed !== 1 && ignoredSettings.includes('speed')) {
      await response.body?.cancel();
      throw new Error(
        'Local TTS runtime ignores the speed setting. Use speed=1 (1×) or select a runtime that supports synthesis speed.',
      );
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (
      bytes.length < 44 ||
      bytes.length > 50 * 1024 * 1024 ||
      bytes.toString('ascii', 0, 4) !== 'RIFF' ||
      bytes.toString('ascii', 8, 12) !== 'WAVE'
    )
      throw new Error('Local TTS must return a valid WAV file');
    await writeFile(input.outputPath, bytes);
    return { path: input.outputPath, durationMs: await probe(input.outputPath, this.signal) };
  }
  async getVoices() {
    const result = await fetch(new URL('/v1/voices', this.endpoint), {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!result.ok)
      throw new Error('Configure voices through voice:add; runtime does not expose /v1/voices');
    const voice = z.object({
      id: z.string().trim().min(1),
      name: z.string().trim().min(1),
      language: z.string().trim().min(1).default('vi'),
    });
    const catalog = z
      .union([z.object({ voices: z.array(voice) }), z.object({ data: z.array(voice) })])
      .safeParse(await result.json());
    if (!catalog.success)
      throw new Error(
        'Local TTS /v1/voices must return a voices or data array with non-empty string id and name fields.',
      );
    return 'voices' in catalog.data ? catalog.data.voices : catalog.data.data;
  }
  estimateCost(_characters: number) {
    return 0;
  }
  async healthCheck() {
    try {
      return (
        await fetch(new URL('/health', this.endpoint), {
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        })
      ).ok;
    } catch {
      return false;
    }
  }
}

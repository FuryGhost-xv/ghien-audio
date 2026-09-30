import type { ZodType } from 'zod';
export interface LLMRequest {
  prompt: string;
  system?: string;
  temperature?: number;
}
export interface LLMResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}
export interface LLMProvider {
  name: string;
  generate(input: LLMRequest): Promise<LLMResult>;
  structuredOutput<T>(input: LLMRequest, schema: ZodType<T>): Promise<T>;
  estimateCost(inputCharacters: number): number;
  healthCheck(): Promise<boolean>;
}
export interface TTSProvider {
  name: string;
  generateSegment(input: {
    text: string;
    voiceId: string;
    speed: number;
    outputPath: string;
  }): Promise<{ path: string; durationMs: number }>;
  getVoices(): Promise<Array<{ id: string; name: string; language: string }>>;
  estimateCost(characters: number): number;
  healthCheck(): Promise<boolean>;
}
export interface StorageProvider {
  upload(
    localPath: string,
    key: string,
    contentType: string,
  ): Promise<{ path: string; bytes: number }>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string;
  getSignedUrl(key: string, expiresSeconds: number): Promise<string>;
}

export const chapterStatuses = [
  'IMPORTED',
  'CLEANED',
  'TRANSLATION_QUEUED',
  'TRANSLATING',
  'TRANSLATED',
  'REVIEWING',
  'EDITING',
  'TEXT_APPROVED',
  'TTS_QUEUED',
  'GENERATING_AUDIO',
  'AUDIO_READY',
  'AUDIO_REVIEW',
  'READY_TO_PUBLISH',
  'PUBLISHED',
  'FAILED',
] as const;
export type ChapterStatus = (typeof chapterStatuses)[number];
export type RightsStatus = 'UNKNOWN' | 'OWNED' | 'LICENSED' | 'PUBLIC_DOMAIN';
export interface Novel {
  updatedAt?: string;
  id: string;
  slug: string;
  title: string;
  alternativeTitle: string;
  author: string;
  sourceLanguage: string;
  description: string;
  coverUrl: string;
  genres: string[];
  tags: string[];
  status: string;
  defaultVoiceId: string | null;
  translationStyle: string;
  rightsStatus: RightsStatus;
  source: string;
  licenseType: string;
  attribution: string;
  rightsNotes: string;
  takedownStatus: string;
  chapterCount: number;
  totalDurationSeconds: number;
  listeningCount: number;
  followers: number;
  createdAt: string;
}
export interface Chapter {
  id: string;
  novelId: string;
  number: number;
  title: string;
  status: ChapterStatus;
  durationSeconds: number;
  audioPath: string | null;
  publishedAt: string | null;
  createdAt: string;
}
export interface Voice {
  id: string;
  name: string;
  provider: string;
  providerVoiceId: string;
  language: string;
  description: string;
  defaultSpeed: number;
  enabled: boolean;
}
export interface AudioSegment {
  textVersionId: string | null;
  id: string;
  chapterId: string;
  index: number;
  sourceText: string;
  ttsText: string;
  voiceId: string;
  provider: string;
  audioPath: string | null;
  durationMs: number;
  status: 'PENDING' | 'READY' | 'FAILED';
  generationVersion: number;
  textHash: string;
  settingsHash: string;
  settings: { speed: number };
}
export interface AudioFile {
  id: string;
  path: string;
  durationMs: number;
  bytes: number;
  format: string;
  version: number;
  qcStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
}
export interface ChapterVersion {
  id: string;
  version: number;
  kind: string;
  text: string;
  createdAt: string;
}
export interface Studio {
  novel: Novel;
  chapter: Chapter;
  rawText: string;
  translationText: string;
  editedText: string;
  approvedText: string;
  segments: AudioSegment[];
  voices: Voice[];
  audio: AudioFile | null;
  versions: ChapterVersion[];
}
export interface PromptVersion {
  id: string;
  version: number;
  body: string;
}
export interface NovelEntity {
  sourceText: string;
  vietnameseText: string;
  entityType: string;
  pronunciation?: string;
}
export interface TranslationContext {
  novel: Novel;
  chapter: Chapter;
  rawText: string;
  prompts: Record<string, PromptVersion>;
  glossary: Array<{ sourceText: string; vietnameseText: string }>;
  entities: NovelEntity[];
  recentSummaries: string[];
}
export type JobKind = 'TRANSLATE' | 'GENERATE_AUDIO' | 'REGENERATE_SEGMENT' | 'PREVIEW';
export type JobStatus =
  | 'QUEUED'
  | 'CLAIMED'
  | 'PROCESSING'
  | 'UPLOADING'
  | 'RETRY_WAIT'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';
export interface JobPayload {
  chapterId?: string;
  novelId?: string;
  segmentId?: string;
  text?: string;
  voiceId?: string;
  speed?: number;
  previousStatus?: ChapterStatus;
  audioVersion?: number;
}
export interface Job {
  id: string;
  kind: JobKind;
  status: JobStatus;
  payload: JobPayload;
  attempts: number;
  maxAttempts: number;
  progress: number;
  result: JobResult | null;
  error: string | null;
  leaseToken: string | null;
  workerId: string | null;
  createdAt: string;
}
export interface ClaimedJob extends Job {
  leaseToken: string;
  workerId: string;
}
export type JobResult =
  | {
      kind: 'TRANSLATE';
      text: string;
      summary?: string;
      entities?: NovelEntity[];
      provider?: string;
      model?: string;
      inputTokens?: number;
      outputTokens?: number;
      costUsd?: number;
    }
  | {
      kind: 'GENERATE_AUDIO' | 'REGENERATE_SEGMENT';
      segments: Array<{ id: string; audioPath: string; durationMs: number }>;
      audio: { path: string; durationMs: number; bytes: number; format: string };
    }
  | { kind: 'PREVIEW'; path: string; durationMs: number };
export interface Progress {
  novelId: string;
  chapterId: string;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: string;
}
export interface User {
  id: string;
  email: string;
  passwordHash: string;
  role: 'ADMIN' | 'EDITOR' | 'USER';
  disabled: boolean;
}

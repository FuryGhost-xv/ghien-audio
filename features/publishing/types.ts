import type { Novel, Chapter } from '../novels/types';

export type Voice = {
  id: string;
  name: string;
  provider: string;
  language: string;
  description?: string;
  defaultSpeed: number;
  enabled: boolean;
};
export type Segment = {
  id: string;
  index: number;
  sourceText: string;
  ttsText: string;
  status: string;
  audioUrl?: string | null;
  durationMs?: number | null;
  generationVersion: number;
};
export type StudioData = {
  chapter: Chapter;
  novel: Novel;
  rawText: string;
  translationText?: string | null;
  editedText?: string | null;
  approvedText?: string | null;
  voices: Voice[];
  voiceId?: string | null;
  segments: Segment[];
  audio?: { url: string; durationMs: number; qcStatus: string; version: number } | null;
};
export type Job = {
  id: string;
  type: string;
  status: string;
  progress: number;
  attempts: number;
  createdAt: string;
  updatedAt?: string;
  error?: string | null;
  lastError?: string | null;
  chapterId?: string | null;
  result?: { audioUrl?: string; url?: string; durationMs?: number } | null;
};


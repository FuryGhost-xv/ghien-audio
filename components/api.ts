'use client';

import { useCallback, useEffect, useState } from 'react';

export type Novel = {
  isPreview?: boolean;
  audioReleaseStatus?: 'UPCOMING' | 'UPDATING';
  id: string;
  title: string;
  alternativeTitle?: string | null;
  author: string;
  sourceLanguage: string;
  description: string;
  coverUrl?: string | null;
  genres: string[];
  tags: string[];
  status: string;
  voiceName?: string | null;
  chapterCount: number;
  totalDurationSeconds: number;
  listeningCount: number;
  followers: number;
  rightsStatus?: string;
  updatedAt?: string;
  defaultVoiceId?: string | null;
};
export type Chapter = {
  id: string;
  novelId: string;
  number: number;
  title: string;
  status: string;
  durationSeconds: number;
  audioUrl?: string | null;
  publishedAt?: string | null;
};
export type NovelDetail = { novel: Novel; chapters: Chapter[] };
export type Progress = {
  novel: Novel;
  chapter: Chapter;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: string;
};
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

export async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as T & {
    error?: string | { message?: string };
    message?: string;
  };
  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error : data?.error?.message;
    throw new Error(
      message || data?.message || `Không thể hoàn thành yêu cầu (${response.status}).`,
    );
  }
  return data;
}

export function useResource<T>(path: string, pollMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void api<T>(path, undefined, controller.signal)
      .then((value) => {
        setData(value);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, revision]);
  useEffect(() => {
    if (!pollMs) return;
    const interval = window.setInterval(reload, pollMs);
    return () => window.clearInterval(interval);
  }, [pollMs, reload]);
  return { data, error, loading, reload };
}

export function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}
export function clock(seconds: number) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(value / 3600);
  return hours
    ? `${hours}:${String(Math.floor((value % 3600) / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
    : `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}
export function durationLabel(seconds: number) {
  if (seconds < 60) return `${Math.max(0, Math.round(seconds))} giây`;
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)} giờ ${Math.floor((seconds % 3600) / 60)} phút`
    : `${Math.ceil(seconds / 60)} phút`;
}
export function dateLabel(date?: string | null) {
  return date ? new Date(date).toLocaleDateString('vi-VN') : '—';
}

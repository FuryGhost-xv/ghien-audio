import type { Novel, Chapter } from '../novels/types';

export const PROGRESS_KEY = 'ghien-audio:progress:v1';
export const PROGRESS_HISTORY_LIMIT = 20;

export type ListeningRun = { id: string; seconds: number; playedThrough: number; sent: boolean };

export type Progress = {
  novel: Novel;
  chapter: Chapter;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: string;
  listeningRun?: ListeningRun;
};

export type ProgressUpdate = Pick<Progress, 'positionSeconds' | 'durationSeconds' | 'updatedAt' | 'listeningRun'> & {
  chapterId: string;
  audioKey: string;
  allowCreate: boolean;
};

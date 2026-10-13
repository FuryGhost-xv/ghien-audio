import type { Novel, Chapter } from '../novels/types';

export type Progress = {
  novel: Novel;
  chapter: Chapter;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: string;
};

import type { Novel, Chapter } from '../novels/types';

export type AdminNovel=Novel&{visible:boolean;revision:number;deletedAt?:string|null};
export type AdminChapter = Omit<Chapter, 'voices'> & {
  revision: number;
  managedBy: string;
  audioKey: string;
  voices: { name: string; audioKey: string; audioUrl: string; durationSeconds: number }[];
};

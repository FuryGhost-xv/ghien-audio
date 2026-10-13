import type { Novel, Chapter } from '../novels/types';

export type AdminNovel=Novel&{visible:boolean;revision:number};
export type AdminChapter = Chapter & { revision: number; managedBy: string; audioKey: string };

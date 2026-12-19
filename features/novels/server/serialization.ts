import type { Novel, Chapter } from '../types';

export type StoredVoice = { name: string; audioKey: string; durationSeconds: number };
export type StoredChapter = Omit<Chapter, 'voices'> & { extraVoices?: StoredVoice[] };

export function storedChapterVoices(data: StoredChapter, key: string, fallback = ''): StoredVoice[] {
  if (!key) return [];
  return [
    { name: data.voiceName || fallback, audioKey: key, durationSeconds: data.durationSeconds },
    ...(data.extraVoices ?? []),
  ];
}

export const novel=(row:{data:string}):Novel=>JSON.parse(row.data);
export const chapter=(row:{data:string;audio_key:string}, fallback = ''):Chapter=>{
  const data: StoredChapter = JSON.parse(row.data);
  const voices = data.status === 'PUBLISHED' ? storedChapterVoices(data, row.audio_key, fallback).map(
    ({ name, audioKey, durationSeconds }) => ({ name: name || 'Chưa rõ người đọc', audioUrl: '/api/media/' + audioKey, durationSeconds }),
  ) : [];
  delete data.extraVoices;
  return { ...data, audioUrl: voices[0]?.audioUrl ?? null, voiceName: voices[0]?.name, voices };
};

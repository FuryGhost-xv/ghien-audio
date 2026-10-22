import type { Novel, Chapter } from '../types';

export const novel=(row:{data:string}):Novel=>JSON.parse(row.data);
export const chapter=(row:{data:string;audio_key:string}):Chapter=>({...JSON.parse(row.data),audioUrl:row.audio_key ? '/api/media/'+row.audio_key : null});

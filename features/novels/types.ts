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
  backgroundUrl?: string | null;
  genres: string[];
  tags: string[];
  status: string;
  voiceName?: string | null;
  chapterCount: number;
  audioChapterCount?: number;
  totalDurationSeconds: number;
  listeningCount: number;
  followers: number;
  rightsStatus?: string;
  updatedAt?: string;
  defaultVoiceId?: string | null;
};
export type ChapterVoice = { name: string; audioUrl: string; durationSeconds: number };

export type Chapter = {
  id: string;
  novelId: string;
  number: number;
  title: string;
  status: string;
  durationSeconds: number;
  audioUrl?: string | null;
  voiceName?: string;
  voices?: ChapterVoice[];
  publishedAt?: string | null;
};
export type NovelRating = {
  average: number | null;
  count: number;
  myScore: number | null;
  authenticated: boolean;
};

export type NovelDetail = { novel: Novel; chapters: Chapter[] };

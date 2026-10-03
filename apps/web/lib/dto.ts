import type { Chapter, Novel, Studio, Job } from '@ghien-audio/core';
import { mediaUrl } from '@ghien-audio/storage';
export const chapterDto = (chapter: Chapter) => {
  const { audioPath, ...rest } = chapter;
  return { ...rest, audioUrl: audioPath ? mediaUrl(audioPath) : null };
};
export const publicNovel = (novel: Novel) => ({
  id: novel.id,
  slug: novel.slug,
  updatedAt: novel.updatedAt,
  title: novel.title,
  alternativeTitle: novel.alternativeTitle,
  author: novel.author,
  sourceLanguage: novel.sourceLanguage,
  description: novel.description,
  coverUrl: novel.coverUrl,
  genres: novel.genres,
  tags: novel.tags,
  status: novel.status,
  chapterCount: novel.chapterCount,
  totalDurationSeconds: novel.totalDurationSeconds,
  listeningCount: novel.listeningCount,
  followers: novel.followers,
  attribution: novel.attribution,
});
export const studioDto = (studio: Studio) => ({
  ...studio,
  chapter: chapterDto(studio.chapter),
  audio: studio.audio ? { ...studio.audio, url: mediaUrl(studio.audio.path) } : null,
  segments: studio.segments.map((s) => ({
    ...s,
    audioUrl: s.audioPath ? mediaUrl(s.audioPath) : null,
  })),
});
export function jobDto(job: Job) {
  return {
    ...job,
    type: job.kind,
    text: job.payload.text,
    chapterId: job.payload.chapterId,
    result: job.result
      ? {
          ...job.result,
          ...(job.result.kind === 'PREVIEW'
            ? { audioUrl: mediaUrl(job.result.path), url: mediaUrl(job.result.path) }
            : {}),
        }
      : null,
  };
}

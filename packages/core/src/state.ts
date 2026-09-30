import type { ChapterStatus } from './types';
export class DomainError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
const transitions: Record<ChapterStatus, readonly ChapterStatus[]> = {
  IMPORTED: ['CLEANED', 'TRANSLATION_QUEUED', 'EDITING'],
  CLEANED: ['TRANSLATION_QUEUED', 'EDITING'],
  TRANSLATION_QUEUED: ['TRANSLATING', 'IMPORTED', 'EDITING', 'FAILED'],
  TRANSLATING: ['TRANSLATED', 'FAILED', 'IMPORTED', 'EDITING'],
  TRANSLATED: ['REVIEWING', 'EDITING', 'TEXT_APPROVED', 'TRANSLATION_QUEUED'],
  REVIEWING: ['EDITING', 'TEXT_APPROVED', 'TRANSLATION_QUEUED'],
  EDITING: ['TEXT_APPROVED', 'TRANSLATION_QUEUED'],
  TEXT_APPROVED: ['TTS_QUEUED', 'EDITING', 'TRANSLATION_QUEUED'],
  TTS_QUEUED: ['GENERATING_AUDIO', 'TEXT_APPROVED', 'AUDIO_READY', 'READY_TO_PUBLISH', 'FAILED'],
  GENERATING_AUDIO: ['AUDIO_READY', 'TEXT_APPROVED', 'READY_TO_PUBLISH', 'FAILED'],
  AUDIO_READY: ['AUDIO_REVIEW', 'READY_TO_PUBLISH', 'TTS_QUEUED', 'EDITING'],
  AUDIO_REVIEW: ['READY_TO_PUBLISH', 'TTS_QUEUED', 'EDITING'],
  READY_TO_PUBLISH: ['PUBLISHED', 'TTS_QUEUED', 'EDITING'],
  PUBLISHED: [],
  FAILED: ['TRANSLATION_QUEUED', 'TTS_QUEUED', 'EDITING'],
};
export function assertTransition(from: ChapterStatus, to: ChapterStatus): void {
  if (from !== to && !transitions[from].includes(to))
    throw new DomainError(
      'INVALID_TRANSITION',
      `Cannot transition chapter from ${from} to ${to}`,
      409,
    );
}
export function retryDelayMs(attempt: number): number {
  return Math.min(300000, 1000 * 2 ** Math.max(0, attempt - 1));
}
export function assertRights(rightsStatus: string, takedownStatus: string): void {
  if (!['OWNED', 'LICENSED', 'PUBLIC_DOMAIN'].includes(rightsStatus) || takedownStatus !== 'NONE')
    throw new DomainError(
      'RIGHTS_REQUIRED',
      'Publication requires documented rights and no active takedown.',
      409,
    );
}

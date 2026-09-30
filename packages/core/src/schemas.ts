import { z } from 'zod';
export const uuidSchema = z.string().uuid();
export const novelSchema = z.object({
  title: z.string().trim().min(1).max(250),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(150),
  alternativeTitle: z.string().max(500).default(''),
  author: z.string().max(250).default(''),
  sourceLanguage: z.enum(['en', 'zh']),
  description: z.string().max(10000).default(''),
  coverUrl: z.union([z.literal(''), z.string().url()]).default(''),
  genres: z.array(z.string().max(80)).max(20).default([]),
  tags: z.array(z.string().max(80)).max(30).default([]),
  defaultVoiceId: uuidSchema.nullable().optional(),
  status: z.enum(['ONGOING', 'COMPLETED', 'PAUSED']).default('ONGOING'),
  translationStyle: z.string().max(120).default('NATURAL_VIETNAMESE'),
  rightsStatus: z.enum(['UNKNOWN', 'OWNED', 'LICENSED', 'PUBLIC_DOMAIN']).default('UNKNOWN'),
  source: z.string().max(1000).default(''),
  licenseType: z.string().max(300).default(''),
  attribution: z.string().max(2000).default(''),
  rightsNotes: z.string().max(5000).default(''),
});
export type CreateNovelInput = z.input<typeof novelSchema>;
export const chapterImportSchema = z.object({
  number: z.number().int().positive().max(1000000),
  title: z.string().trim().min(1).max(250),
  rawText: z.string().trim().min(1).max(200000),
});
export const editedTextSchema = z.string().trim().min(1).max(200000);
export const ttsSettingsSchema = z.object({
  voiceId: uuidSchema,
  speed: z.number().min(0.5).max(2).default(1),
});
export const previewSchema = ttsSettingsSchema.extend({
  text: z.string().trim().min(1).max(10000),
  novelId: uuidSchema.optional(),
});
export const progressSchema = z.object({
  novelId: uuidSchema,
  chapterId: uuidSchema,
  positionSeconds: z.number().finite().min(0),
  durationSeconds: z.number().finite().positive(),
});

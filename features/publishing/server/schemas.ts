import { z } from 'zod';
import { id } from '../../../server/http';
import { audioKey as keySchema } from '../../novels/domain/media-keys';

export const chapterSchema=z.object({id,novelId:id,number:z.number().int().nonnegative(),title:z.string().max(300),status:z.literal('PUBLISHED'),durationSeconds:z.number().positive(),publishedAt:z.string().nullable(),audioKey:keySchema});
export const novelSchema=z.object({id,updatedAt:z.string().optional(),title:z.string().min(1).max(300),author:z.string().max(300),alternativeTitle:z.string().nullable().optional(),sourceLanguage:z.string().max(12),description:z.string().max(10000),coverUrl:z.string().max(2000).optional(),genres:z.array(z.string().max(100)).max(30),tags:z.array(z.string().max(100)).max(50),status:z.string().max(30),chapterCount:z.number().int().nonnegative(),totalDurationSeconds:z.number().nonnegative(),listeningCount:z.number().nonnegative(),followers:z.number().nonnegative(),attribution:z.string().max(2000).optional(),voiceName:z.string().max(300).optional()});

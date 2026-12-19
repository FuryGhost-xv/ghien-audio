import { z } from 'zod';

export const coverKey = z.string().regex(/^covers\/[a-f0-9-]+\/[a-f0-9]{64}\.(?:jpg|png|webp)$/);
export const coverContentType = (key: string) => key.endsWith('.jpg') ? 'image/jpeg' : key.endsWith('.png') ? 'image/png' : 'image/webp';
export const audioKey = z.string().regex(/^[a-f0-9-]+\/[a-f0-9-]+\/[a-f0-9]{64}\.(?:mp3|wav)$/);

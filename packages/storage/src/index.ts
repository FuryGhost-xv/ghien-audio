import { copyFile, mkdir, rm, stat } from 'node:fs/promises';
import { isAbsolute, resolve, sep, dirname } from 'node:path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createReadStream } from 'node:fs';
import type { StorageProvider } from '@ghien-audio/core';

export function projectRoot(): string {
  if (process.env.GHIEN_AUDIO_ROOT) return resolve(process.env.GHIEN_AUDIO_ROOT);
  const cwd = process.cwd();
  return /[\\/]apps[\\/](web|worker)$/.test(cwd) ? resolve(cwd, '../..') : cwd;
}
export function safeStoragePath(root: string, key: string): string {
  if (
    !key ||
    isAbsolute(key) ||
    key.includes('\\') ||
    key.split('/').some((v) => !v || v === '.' || v === '..')
  )
    throw new Error('Invalid storage key');
  const base = resolve(root),
    path = resolve(base, key);
  if (!path.startsWith(base + sep)) throw new Error('Storage path escapes root');
  return path;
}
export function mediaUrl(key: string): string {
  return '/api/media/' + key.split('/').map(encodeURIComponent).join('/');
}
export class LocalStorage implements StorageProvider {
  readonly root: string;
  constructor(root = process.env.STORAGE_PATH || 'storage') {
    this.root = resolve(projectRoot(), root);
  }
  async upload(localPath: string, key: string, _contentType: string) {
    const target = safeStoragePath(this.root, key);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(localPath, target);
    return { path: key, bytes: (await stat(target)).size };
  }
  async delete(key: string) {
    await rm(safeStoragePath(this.root, key), { force: true });
  }
  getPublicUrl(key: string) {
    return mediaUrl(key);
  }
  async getSignedUrl(key: string, _expiresSeconds: number) {
    return mediaUrl(key);
  }
}
export class S3Storage implements StorageProvider {
  readonly client: S3Client;
  readonly bucket: string;
  constructor() {
    const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
    if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY)
      throw new Error('S3 configuration is incomplete');
    this.bucket = S3_BUCKET;
    this.client = new S3Client({
      endpoint: S3_ENDPOINT,
      region: process.env.S3_REGION || 'auto',
      credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
    });
  }
  async upload(path: string, key: string, contentType: string) {
    safeStoragePath(projectRoot(), key);
    const bytes = (await stat(path)).size;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: createReadStream(path),
        ContentLength: bytes,
        ContentType: contentType,
      }),
    );
    return { path: key, bytes };
  }
  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
  getPublicUrl(key: string) {
    return mediaUrl(key);
  }
  getSignedUrl(key: string, expiresSeconds: number) {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: Math.min(604800, expiresSeconds),
    });
  }
}
export function createStorage(): StorageProvider {
  const provider = process.env.STORAGE_PROVIDER || 'local';
  if (provider === 'local') return new LocalStorage();
  if (provider === 's3') return new S3Storage();
  throw new Error(`Unsupported storage provider: ${provider}`);
}

import { mkdir, copyFile, stat, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join, resolve } from 'node:path';
import type { Database } from '@ghien-audio/database';
import {
  segmentText,
  type ClaimedJob,
  type JobResult,
  type TTSProvider,
  type StorageProvider,
  type LLMProvider,
} from '@ghien-audio/core';
import { LocalStorage, safeStoragePath, projectRoot } from '@ghien-audio/storage';
import { mergeAudio, standardizeAudio } from './audio';
import { translate } from './translation';

async function cachedSegment(
  storage: StorageProvider,
  key: string,
  output: string,
  signal: AbortSignal,
) {
  if (storage instanceof LocalStorage) {
    await copyFile(safeStoragePath(storage.root, key), output);
    return;
  }
  const response = await fetch(await storage.getSignedUrl(key, 900), { signal });
  if (!response.ok || !response.body)
    throw new Error(`Cannot retrieve audio segment: ${response.status}`);
  await pipeline(
    Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
    createWriteStream(output),
    { signal },
  );
}
export async function runJob(
  database: Database,
  job: ClaimedJob,
  deps: { llm: LLMProvider; tts: TTSProvider; storage: StorageProvider; signal: AbortSignal },
): Promise<JobResult> {
  const { llm, tts, storage, signal } = deps;
  if (job.kind === 'TRANSLATE') {
    if (!job.payload.chapterId) throw new Error('Translation job missing chapter');
    return translate(await database.getTranslationContext(job.payload.chapterId), llm, (p) =>
      database.setJobProgress(job, p),
    );
  }
  const workRoot = resolve(projectRoot(), process.env.WORK_PATH || 'work'),
    dir = join(workRoot, job.id, job.leaseToken);
  await mkdir(dir, { recursive: true });
  try {
    const voices = await database.listVoices();
    const voiceId = (id: string) => {
      const voice = voices.find((v) => v.id === id);
      if (!voice || voice.provider !== tts.name)
        throw new Error('Voice provider mismatch or disabled voice');
      return voice.providerVoiceId;
    };
    if (job.kind === 'PREVIEW') {
      const text = job.payload.text;
      if (!text || !job.payload.voiceId) throw new Error('Invalid preview payload');
      const parts = segmentText(text),
        paths: string[] = [];
      for (const [index, part] of parts.entries()) {
        signal.throwIfAborted();
        const raw = join(dir, `raw-${index}.wav`),
          wav = join(dir, `segment-${index}.wav`);
        await tts.generateSegment({
          text: part,
          voiceId: voiceId(job.payload.voiceId),
          speed: job.payload.speed ?? 1,
          outputPath: raw,
        });
        await standardizeAudio(raw, wav, signal);
        paths.push(wav);
        await database.setJobProgress(job, Math.round(((index + 1) / parts.length) * 80));
      }
      const final = join(dir, 'preview.mp3'),
        durationMs = await mergeAudio(paths, final, signal);
      await database.setJobProgress(job, 95, 'UPLOADING');
      const uploaded = await storage.upload(
        final,
        `previews/${job.id}/${job.leaseToken}/preview.mp3`,
        'audio/mpeg',
      );
      return { kind: 'PREVIEW', path: uploaded.path, durationMs };
    }
    if (!job.payload.chapterId || !job.payload.audioVersion)
      throw new Error('Audio job missing chapter/version');
    const studio = await database.getAudioContext(job.payload.chapterId);
    if (!studio.approvedText || !studio.segments.length)
      throw new Error('Approved text and segments required');
    const paths: string[] = [],
      segments: Array<{ id: string; audioPath: string; durationMs: number }> = [];
    for (const [index, segment] of studio.segments.entries()) {
      signal.throwIfAborted();
      const raw = join(dir, `raw-${index}.wav`),
        wav = join(dir, `segment-${index}.wav`);
      let audioPath = segment.audioPath,
        durationMs = segment.durationMs;
      if (segment.status === 'READY' && audioPath) {
        await cachedSegment(storage, audioPath, raw, signal);
        await standardizeAudio(raw, wav, signal);
      } else {
        await tts.generateSegment({
          text: segment.ttsText,
          voiceId: voiceId(segment.voiceId),
          speed: segment.settings.speed ?? 1,
          outputPath: raw,
        });
        durationMs = await standardizeAudio(raw, wav, signal);
        signal.throwIfAborted();
        const key = `novels/${studio.novel.id}/chapters/${studio.chapter.id}/segments/${segment.id}/v${segment.generationVersion}/${job.leaseToken}.wav`;
        audioPath = (await storage.upload(wav, key, 'audio/wav')).path;
      }
      paths.push(wav);
      segments.push({ id: segment.id, audioPath, durationMs });
      await database.setJobProgress(job, Math.round(((index + 1) / studio.segments.length) * 85));
    }
    const output = join(dir, 'chapter.mp3'),
      durationMs = await mergeAudio(paths, output, signal);
    if ((await stat(output)).size <= 0) throw new Error('Empty encoded audio');
    await database.setJobProgress(job, 95, 'UPLOADING');
    signal.throwIfAborted();
    const key = `novels/${studio.novel.id}/chapters/${studio.chapter.id}/audio/v${job.payload.audioVersion}/${job.leaseToken}/chapter.mp3`;
    const uploaded = await storage.upload(output, key, 'audio/mpeg');
    return {
      kind: job.kind,
      segments,
      audio: { path: uploaded.path, durationMs, bytes: uploaded.bytes, format: 'mp3' },
    };
  } finally {
    // Only this job's ephemeral directory; never delete persisted audio or another lease's files.
    if (dir.startsWith(workRoot + requireSeparator()))
      await rm(dir, { recursive: true, force: true });
  }
}
function requireSeparator() {
  return process.platform === 'win32' ? '\\' : '/';
}

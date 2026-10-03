import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
const exec = promisify(execFile);
export async function probe(path: string, signal?: AbortSignal): Promise<number> {
  const { stdout } = await exec(
    process.env.FFPROBE_PATH || 'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      path,
    ],
    { signal, windowsHide: true, timeout: 60000 },
  );
  const duration = Number(stdout.trim()) * 1000;
  if (!Number.isFinite(duration) || duration <= 0)
    throw new Error('Audio QC failed: invalid duration');
  return Math.round(duration);
}
export async function mergeAudio(
  paths: string[],
  output: string,
  signal?: AbortSignal,
): Promise<number> {
  if (!paths.length) throw new Error('No audio segments to merge');
  // All inputs are worker-created sibling files, never user-provided ffmpeg directives.
  if (paths.some((p) => dirname(p) !== dirname(output) || !/^[a-zA-Z0-9_.-]+$/.test(basename(p))))
    throw new Error('Unsafe audio input path');
  const list = join(dirname(output), 'concat.txt');
  await writeFile(list, paths.map((p) => `file '${basename(p)}'`).join('\n'));
  await exec(
    process.env.FFMPEG_PATH || 'ffmpeg',
    [
      '-nostdin',
      '-y',
      '-f',
      'concat',
      '-safe',
      '1',
      '-i',
      basename(list),
      '-vn',
      '-af',
      'loudnorm=I=-19:TP=-1.5:LRA=7',
      '-ar',
      '24000',
      '-ac',
      '1',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '48k',
      output,
    ],
    {
      cwd: dirname(output),
      signal,
      windowsHide: true,
      timeout: 1800000,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  const duration = await probe(output, signal);
  const analysis = await exec(
    process.env.FFMPEG_PATH || 'ffmpeg',
    ['-nostdin', '-hide_banner', '-i', output, '-af', 'volumedetect', '-f', 'null', '-'],
    { signal, windowsHide: true, timeout: 300000, maxBuffer: 4 * 1024 * 1024 },
  );
  const peak = /max_volume:\s*(-?inf|-?[\d.]+)\s*dB/i.exec(analysis.stderr)?.[1];
  if (!peak || peak.toLowerCase() === '-inf' || Number(peak) <= -90)
    throw new Error('Audio QC failed: silent or undecodable output');
  return duration;
}
export async function standardizeAudio(input: string, output: string, signal?: AbortSignal) {
  await exec(
    process.env.FFMPEG_PATH || 'ffmpeg',
    ['-nostdin', '-y', '-i', input, '-vn', '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', output],
    { signal, windowsHide: true, timeout: 300000, maxBuffer: 4 * 1024 * 1024 },
  );
  return probe(output, signal);
}

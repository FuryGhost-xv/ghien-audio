'use client';

import { scopedDeviceKey } from '../../accounts/client/device-identity';
import { PROGRESS_HISTORY_LIMIT, PROGRESS_KEY, type Progress, type ProgressUpdate } from '../types';

const PROGRESS_API = '/api/listening/progress';
const OUTBOX_KEY = 'ghien-audio:progress-pending:v1';
const activeWrites = new Map<string, Promise<void>>();
const activeReads = new Map<string, Promise<void>>();

export function readLocalProgress(key = scopedDeviceKey(PROGRESS_KEY)): Progress[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(parsed)) return [];
    const items = parsed.filter((value): value is Progress => Boolean(
      value?.novel?.id && value?.chapter?.id && typeof value.updatedAt === 'string'
      && Number.isFinite(value.positionSeconds) && Number.isFinite(value.durationSeconds),
    ));
    const recent = items.slice(0, PROGRESS_HISTORY_LIMIT);
    if (items.length > recent.length) {
      try { localStorage.setItem(key, JSON.stringify(recent)); } catch { /* Keep showing the recent entries. */ }
    }
    return recent;
  } catch {
    return [];
  }
}

export function writeLocalProgress(items: Progress[], key = scopedDeviceKey(PROGRESS_KEY)) {
  localStorage.setItem(key, JSON.stringify(items.slice(0, PROGRESS_HISTORY_LIMIT)));
  window.dispatchEvent(new Event('ghien:progress'));
}

function progressUpdate(entry: Progress, allowCreate: boolean): ProgressUpdate[] {
  const url = entry.chapter.audioUrl;
  if (!url?.startsWith('/api/media/') || !Number.isFinite(Date.parse(entry.updatedAt))) return [];
  return [{
    chapterId: entry.chapter.id,
    audioKey: url.slice('/api/media/'.length),
    positionSeconds: entry.positionSeconds,
    durationSeconds: entry.durationSeconds,
    updatedAt: entry.updatedAt,
    listeningRun: entry.listeningRun,
    allowCreate,
  }];
}

const newestFirst = (a: { updatedAt: string }, b: { updatedAt: string }) => b.updatedAt.localeCompare(a.updatedAt);

function readOutbox(accountId: string): ProgressUpdate[] {
  const raw = localStorage.getItem(`${OUTBOX_KEY}:${accountId}`);
  // Pre-sync account history migrates once on each browser.
  if (raw === null) return readLocalProgress(`${PROGRESS_KEY}:${accountId}`).flatMap(item => progressUpdate(item, true));
  try {
    const updates = JSON.parse(raw);
    return Array.isArray(updates) ? updates : [];
  } catch {
    return [];
  }
}

function writeOutbox(accountId: string, items: ProgressUpdate[]) {
  localStorage.setItem(`${OUTBOX_KEY}:${accountId}`, JSON.stringify(items.slice(0, PROGRESS_HISTORY_LIMIT)));
}

function enqueue(accountId: string, entries: ProgressUpdate[]) {
  const byChapter = new Map(readOutbox(accountId).map(item => [item.chapterId, item]));
  for (const entry of entries) {
    const previous = byChapter.get(entry.chapterId);
    if (!previous || previous.updatedAt <= entry.updatedAt) {
      byChapter.set(entry.chapterId, { ...entry, allowCreate: entry.allowCreate || Boolean(previous?.allowCreate) });
    }
  }
  writeOutbox(accountId, [...byChapter.values()].sort(newestFirst));
}

export function importGuestProgress(accountId: string) {
  try {
    enqueue(accountId, readLocalProgress(PROGRESS_KEY).flatMap(item => progressUpdate(item, true)));
  } catch { /* The original browser history is still available. */ }
}

async function progressRequest(body?: unknown) {
  const response = await fetch(PROGRESS_API, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    keepalive: body !== undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Chưa đồng bộ được lịch sử nghe.');
  return response;
}

function flushProgress(accountId: string): Promise<void> {
  const existing = activeWrites.get(accountId);
  if (existing) return existing;
  const pending = (async () => {
    let entries = readOutbox(accountId);
    while (entries.length) {
      await progressRequest({ action: 'save', accountId, entries });
      const sent = new Map(entries.map(item => [item.chapterId, item.updatedAt]));
      entries = readOutbox(accountId).filter(item => sent.get(item.chapterId) !== item.updatedAt);
      writeOutbox(accountId, entries);
    }
    writeOutbox(accountId, []);
  })().finally(() => activeWrites.delete(accountId));
  activeWrites.set(accountId, pending);
  return pending;
}

export function syncProgress(accountId: string, item: Progress, allowCreate: boolean) {
  enqueue(accountId, progressUpdate(item, allowCreate));
  return flushProgress(accountId);
}

export function refreshAccountProgress(accountId: string): Promise<void> {
  const existing = activeReads.get(accountId);
  if (existing) return existing;
  const pending = (async () => {
    await flushProgress(accountId).catch(() => {});
    const key = `${PROGRESS_KEY}:${accountId}`;
    const before = localStorage.getItem(key);
    const response = await progressRequest();
    const data: { accountId: string; items: Progress[] } = await response.json();
    if (data.accountId !== accountId || scopedDeviceKey(PROGRESS_KEY) !== key || before !== localStorage.getItem(key)) return;
    const waiting = new Set(readOutbox(accountId).map(item => item.chapterId));
    const byChapter = new Map(data.items.map(item => [item.chapter.id, item]));
    for (const item of readLocalProgress(key)) {
      const remote = byChapter.get(item.chapter.id);
      if (waiting.has(item.chapter.id) && (!remote || item.updatedAt > remote.updatedAt)) byChapter.set(item.chapter.id, item);
    }
    writeLocalProgress([...byChapter.values()].sort(newestFirst), key);
  })().finally(() => activeReads.delete(accountId));
  activeReads.set(accountId, pending);
  return pending;
}

export async function removeAccountProgress(accountId: string, chapterId: string) {
  await flushProgress(accountId).catch(() => {});
  await progressRequest({ action: 'remove', accountId, chapterId });
  writeOutbox(accountId, readOutbox(accountId).filter(item => item.chapterId !== chapterId));
  const key = `${PROGRESS_KEY}:${accountId}`;
  writeLocalProgress(readLocalProgress(key).filter(item => item.chapter.id !== chapterId), key);
}

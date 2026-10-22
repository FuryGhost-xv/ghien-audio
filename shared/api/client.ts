'use client';

import { invalidatePublicResources } from './public-cache';

export async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as T & {
    error?: string | { message?: string };
    message?: string;
  };
  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error : data?.error?.message;
    throw new Error(
      message || data?.message || `Không thể hoàn thành yêu cầu (${response.status}).`,
    );
  }
  if (body !== undefined && !path.startsWith('/api/chapter-reports') && !path.startsWith('/api/admin/chapter-reports')) invalidatePublicResources();
  return data;
}


export function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}

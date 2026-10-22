'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { readPublicResource, seedPublicResource, loadPublicResource, invalidatePublicResources, isPublicResource } from '../api/public-cache';

type ResourceOptions<T> = { initialData?: T | null };
export function useResource<T>(path: string, pollMs = 0, options?: ResourceOptions<T>) {
  const initialData = options?.initialData;
  const [state, setState] = useState(() => {
    if (initialData != null) seedPublicResource(path, initialData);
    const data = initialData ?? readPublicResource<T>(path);
    return { path, data, error: '', loading: data === null };
  });
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => { invalidatePublicResources(path); setRevision(value => value + 1); }, [path]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const cached = readPublicResource<T>(path);
    // Public SSR payloads seed the browser cache, removing the hydration fetch waterfall.
    if (revision === 0 && initialData != null && cached === null) seedPublicResource(path, initialData);
    const ready = readPublicResource<T>(path);
    if (ready !== null) { setState({ path, data: ready, error: '', loading: false }); return; }
    setState(previous => ({ path, data: previous.path === path ? previous.data : null, error: '', loading: true }));
    const request = () => api<T>(path, undefined, isPublicResource(path) ? undefined : controller.signal);
    void loadPublicResource(path, request)
      .then(data => { if (active) setState({ path, data, error: '', loading: false }); })
      .catch(cause => { if (active && !controller.signal.aborted) setState(previous => ({ ...previous, path, error: errorMessage(cause), loading: false })); });
    return () => { active = false; controller.abort(); };
  }, [path, revision, initialData]);
  useEffect(() => {
    if (!pollMs) return;
    const interval = window.setInterval(reload, pollMs);
    return () => window.clearInterval(interval);
  }, [pollMs, reload]);
  const current = state.path === path ? state : { path, data: initialData ?? readPublicResource<T>(path), error: '', loading: initialData == null };
  return { data: current.data, error: current.error, loading: current.loading, reload };
}

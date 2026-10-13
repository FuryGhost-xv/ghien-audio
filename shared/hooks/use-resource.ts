'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api/client';

export function useResource<T>(path: string, pollMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void api<T>(path, undefined, controller.signal)
      .then((value) => {
        setData(value);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, revision]);
  useEffect(() => {
    if (!pollMs) return;
    const interval = window.setInterval(reload, pollMs);
    return () => window.clearInterval(interval);
  }, [pollMs, reload]);
  return { data, error, loading, reload };
}


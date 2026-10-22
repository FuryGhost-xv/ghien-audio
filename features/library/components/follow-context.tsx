'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '../../../shared/api/client';
import type { FollowResult, FollowSnapshot, FollowState } from '../types';

type FollowContextValue = {
  novels: Record<string, FollowState>;
  pending: Set<string>;
  loading: boolean;
  change: (novelId: string, active: boolean) => Promise<void>;
};
const FollowContext = createContext<FollowContextValue | null>(null);

export function FollowProvider({ children }: { children: ReactNode }) {
  const router = useRouter(), pathname = usePathname();
  const [novels, setNovels] = useState<Record<string, FollowState>>({});
  const [pending, setPending] = useState(new Set<string>());
  const [loading, setLoading] = useState(true);
  const authenticated = useRef<boolean | null>(null);
  const locks = useRef(new Set<string>());
  const generation = useRef(0);
  const mounted = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    const version = generation.current;
    const snapshot = await api<FollowSnapshot>('/api/library/follows', undefined, signal);
    if (!signal?.aborted && mounted.current && version === generation.current) {
      authenticated.current = snapshot.authenticated;
      setNovels(Object.fromEntries(snapshot.novels.map(item => [item.id, item])));
    }
    return snapshot;
  }, []);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void load(controller.signal).catch(() => { /* Retry on focus or the next interaction. */ })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    const refresh = () => { if (document.visibilityState === 'visible') void load(controller.signal).catch(() => {}); };
    window.addEventListener('focus', refresh);
    return () => { mounted.current = false; controller.abort(); window.removeEventListener('focus', refresh); };
  }, [load, pathname]);

  const change = useCallback(async (novelId: string, active: boolean) => {
    if (locks.current.has(novelId)) return;
    locks.current.add(novelId);
    setPending(new Set(locks.current));
    try {
      if (authenticated.current === null) authenticated.current = (await load()).authenticated;
      if (!authenticated.current) { router.push('/account'); return; }
      generation.current++;
      const result = await api<FollowResult>('/api/library', { novelId, kind: 'follow', active });
      generation.current++;
      if (mounted.current) setNovels(previous => ({ ...previous, [novelId]: result }));
      window.dispatchEvent(new Event('ghien-library-updated'));
    } finally {
      locks.current.delete(novelId);
      if (mounted.current) setPending(new Set(locks.current));
    }
  }, [load, router]);

  return <FollowContext.Provider value={{ novels, pending, loading, change }}>{children}</FollowContext.Provider>;
}

export function useFollows() {
  const value = useContext(FollowContext);
  if (!value) throw new Error('Theo dõi truyện cần FollowProvider.');
  return value;
}

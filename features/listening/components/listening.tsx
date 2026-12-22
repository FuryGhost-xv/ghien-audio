'use client';

import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../../../shared/api/client';
import { clock } from '../../../shared/format';
import { type NovelDetail } from '../../novels/types';
import { type Progress } from '../types';
import { Icon } from '../../../components/icons';
import { usePlayer } from './player-context';
import { readLocalProgress } from '../client/progress-sync';
import { Cover } from '../../novels/components/cover';

export function useListening() {
  const { refreshProgress } = usePlayer();
  const [items, setItems] = useState<Progress[]>([]);
  const reload = useCallback(() => {
    setItems(readLocalProgress());
  }, []);
  useEffect(() => {
    void reload();
    void refreshProgress();
    const focus = () => void reload();
    window.addEventListener('focus', focus);
    window.addEventListener('storage', focus);
    window.addEventListener('ghien:progress', focus);
    return () => { window.removeEventListener('focus', focus); window.removeEventListener('storage', focus); window.removeEventListener('ghien:progress', focus); };
  }, [reload, refreshProgress]);
  return { items };
}

export function ProgressRow({ item, onRemove }: { item: Progress; onRemove?: (chapterId: string) => void }) {
  const player = usePlayer();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function resume() {
    setBusy(true);
    setError('');
    try {
      const [detail] = await Promise.all([
        api<NovelDetail>(`/api/novels/${item.novel.id}`),
        player.refreshProgress(),
      ]);
      const chapter = detail.chapters.find((entry) => entry.id === item.chapter.id);
      if (!chapter?.audioUrl) throw new Error('Audio này hiện chưa sẵn sàng để phát.');
      player.play(detail.novel, chapter, detail.chapters);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="progress-row">
      <Link href={`/novels/${item.novel.id}`} tabIndex={-1} aria-hidden="true">
        <Cover novel={item.novel} />
      </Link>
      <div className="progress-row-body">
        <Link href={`/novels/${item.novel.id}`}>
          <h3>{item.novel.title}</h3>
        </Link>
        <p>
          Chương {item.chapter.number} · {item.chapter.title}
        </p>
        <div className="progress-track">
          <span
            style={{
              width: `${Math.min(100, (item.positionSeconds / Math.max(item.durationSeconds, 1)) * 100)}%`,
            }}
          />
        </div>
        <span className="muted small">
          {clock(item.positionSeconds)} / {clock(item.durationSeconds)}
        </span>
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
      </div>
      <div className="progress-row-actions">
        <button
          type="button"
          className="round-play"
          onClick={() => void resume()}
          disabled={busy}
          aria-label={`Tiếp tục nghe ${item.novel.title}`}
        >
          <Icon name="play" size={20} />
        </button>
        {onRemove && <button
          type="button"
          className="round-play history-remove"
          onClick={() => onRemove(item.chapter.id)}
          disabled={busy}
          title="Xóa khỏi lịch sử nghe"
          aria-label={`Xóa chương ${item.chapter.number} của ${item.novel.title} khỏi lịch sử nghe`}
        >
          <Trash2 size={18} aria-hidden="true" />
        </button>}
      </div>
    </article>
  );
}

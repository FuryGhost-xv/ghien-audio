'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '../../../components/icons';
import { ProgressRow, useListening } from './listening';
import { EmptyState, Notice } from '../../../components/feedback';
import { usePlayer } from './player-context';

export function HistoryView() {
  const { items } = useListening();
  const { removeProgress } = usePlayer();
  const [error, setError] = useState('');

  async function remove(chapterId: string) {
    setError('');
    try {
      await removeProgress(chapterId);
    } catch {
      setError('Chưa thể xóa chương khỏi lịch sử nghe. Vui lòng thử lại.');
    }
  }

  return (
    <div className="page-stack">
      <header className="page-heading">
        <span className="eyebrow">NHỮNG CHUYẾN ĐI ĐÃ QUA</span>
        <h1>Lịch sử nghe</h1>
      </header>
      {error && <Notice>{error}</Notice>}
      {items.length ? (
        <div className="history-list">
          {items.map((item) => (
            <ProgressRow key={item.chapter.id} item={item} onRemove={remove} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon="history"
          title="Chuyến đi của bạn sắp bắt đầu"
          action={
            <Link className="button button-primary" href="/search">
              Tìm truyện để nghe
              <Icon name="arrow" size={17} />
            </Link>
          }
        >
          Chưa có chương nào trong lịch sử nghe.
        </EmptyState>
      )}
    </div>
  );
}

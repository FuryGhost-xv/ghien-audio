'use client';

import Link from 'next/link';
import { Icon } from '../../../components/icons';
import { ProgressRow, useListening } from './listening';
import { EmptyState, Notice } from '../../../components/feedback';

export function HistoryView() {
  const { items, error } = useListening();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <span className="eyebrow">NHỮNG CHUYẾN ĐI ĐÃ QUA</span>
        <h1>Lịch sử nghe</h1>
        <p>Tiến độ đang nghe lưu trên thiết bị này. Chỉ chương đã nghe xong được ghi nhận trên cloud.</p>
      </header>
      {error && <Notice kind="info">{error}</Notice>}
      {items.length ? (
        <div className="history-list">
          {items.map((item) => (
            <ProgressRow key={item.chapter.id} item={item} />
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
          Tiến độ và lịch sử nghe được lưu trên trình duyệt của thiết bị này. Lượt nghe chỉ được ghi nhận khi hoàn tất chương.
        </EmptyState>
      )}
    </div>
  );
}

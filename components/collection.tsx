'use client';

import Link from 'next/link';
import { LibraryView } from './reading-lists';
import { useResource, type Novel } from './api';
import { Icon } from './icons';
import { ProgressRow, useListening } from './listening';
import { EmptyState, Loading, NovelCard, Notice } from './ui';

export function CollectionView({ kind }: { kind: 'library' | 'following' }) {
  return kind === 'library' ? <LibraryView /> : <LegacyCollectionView kind={kind} />;
}
function LegacyCollectionView({ kind }: { kind: 'library' | 'following' }) {
  const { data, loading, error } = useResource<{ favorites: Novel[]; following: Novel[] }>(
    '/api/library',
  );
  const novels = (kind === 'library' ? data?.favorites : data?.following) || [];
  return (
    <div className="page-stack">
      <header className="page-heading">
        <span className="eyebrow">KHÔNG GIAN CỦA RIÊNG BẠN</span>
        <h1>{kind === 'library' ? 'Thư viện của bạn' : 'Truyện đang theo dõi'}</h1>
        <p>
          {kind === 'library'
            ? 'Giữ lại những câu chuyện mà bạn muốn quay về.'
            : 'Những thế giới bạn chưa muốn nói lời tạm biệt.'}
        </p>
      </header>
      {loading ? (
        <Loading />
      ) : error ? (
        <Notice>{error}</Notice>
      ) : novels.length ? (
        <div className="novel-grid">
          {novels.map((novel, index) => (
            <NovelCard key={novel.id} novel={novel} index={index} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={kind === 'library' ? 'library' : 'heart'}
          title={
            kind === 'library'
              ? 'Để dành một câu chuyện cho riêng mình'
              : 'Theo dõi một câu chuyện yêu thích'
          }
          action={
            <Link className="button button-primary" href="/search">
              Khám phá truyện
              <Icon name="arrow" size={17} />
            </Link>
          }
        >
          {kind === 'library'
            ? 'Nhấn “Lưu vào thư viện” trên trang truyện để tìm lại dễ dàng ở đây.'
            : 'Nhấn “Theo dõi” trên trang truyện để tập hợp những truyện bạn quan tâm.'}
        </EmptyState>
      )}
      <p className="small muted">
        Đăng nhập để sử dụng bộ sưu tập của bạn trên nhiều thiết bị.
      </p>
    </div>
  );
}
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
export { AccountView } from './account';

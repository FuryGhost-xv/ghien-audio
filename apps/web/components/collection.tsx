'use client';

import Link from 'next/link';
import { useResource, type Novel } from './api';
import { Icon } from './icons';
import { ProgressRow, useListening } from './listening';
import { EmptyState, Loading, NovelCard, Notice } from './ui';

export function CollectionView({ kind }: { kind: 'library' | 'following' }) {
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
        Bộ sưu tập được gắn với phiên truy cập trên trình duyệt này. Tài khoản người nghe sẽ được bổ
        sung sau.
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
        <p>Câu chuyện vẫn ở đây, ngay tại nơi bạn đã dừng.</p>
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
          Những chương đã nghe và tiến độ của bạn sẽ được lưu tại đây.
        </EmptyState>
      )}
    </div>
  );
}
export function AccountView() {
  return (
    <div className="page-stack narrow-page">
      <header className="page-heading">
        <span className="eyebrow">CHÀO BẠN, NGƯỜI NGHE</span>
        <h1>Không gian của bạn</h1>
        <p>Bạn có thể bắt đầu nghe mà không cần tạo tài khoản.</p>
      </header>
      <div className="panel account-panel">
        <span className="empty-icon">
          <Icon name="user" size={30} />
        </span>
        <h2>Đang nghe với phiên ẩn danh</h2>
        <p>
          Tiến độ và bộ sưu tập được gắn với trình duyệt hiện tại. Tiến độ gần nhất cũng được giữ
          trên thiết bị để bạn tiếp tục nghe khi quay lại.
        </p>
        <div className="button-row">
          <Link href="/history" className="button button-secondary">
            <Icon name="history" size={18} />
            Lịch sử nghe
          </Link>
          <Link href="/library" className="button button-secondary">
            <Icon name="library" size={18} />
            Thư viện
          </Link>
        </div>
      </div>
      <div className="account-admin">
        <div>
          <h3>Bạn là người biên tập?</h3>
          <p>Mở không gian sản xuất và phát hành audio.</p>
        </div>
        <Link href="/admin" className="text-link">
          Đến Studio
          <Icon name="arrow" size={18} />
        </Link>
      </div>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { LibraryView } from './reading-lists';
import { useResource } from '../../../shared/hooks/use-resource';
import { type Novel } from '../../novels/types';
import { Icon } from '../../../components/icons';
import { EmptyState, Loading, Notice } from '../../../components/feedback';
import { NovelCard } from '../../novels/components/novel-card';

export function CollectionView({ kind }: { kind: 'library' | 'following' }) {
  return kind === 'library' ? <LibraryView /> : <LegacyCollectionView kind={kind} />;
}
function LegacyCollectionView({ kind }: { kind: 'library' | 'following' }) {
  const { data, loading, error, reload } = useResource<{ favorites: Novel[]; following: Novel[] }>(
    '/api/library',
  );
  useEffect(() => {
    window.addEventListener('ghien-library-updated', reload);
    return () => window.removeEventListener('ghien-library-updated', reload);
  }, [reload]);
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

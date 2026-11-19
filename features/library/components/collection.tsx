'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useResource } from '../../../shared/hooks/use-resource';
import { type Novel } from '../../novels/types';
import { Icon } from '../../../components/icons';
import { EmptyState, Loading, Notice } from '../../../components/feedback';
import { NovelCard } from '../../novels/components/novel-card';

export function FollowingView() {
  const { data, loading, error, reload } = useResource<{ following: Novel[] }>(
    '/api/library',
  );
  useEffect(() => {
    window.addEventListener('ghien-library-updated', reload);
    return () => window.removeEventListener('ghien-library-updated', reload);
  }, [reload]);
  const novels = data?.following || [];
  return (
    <div className="page-stack">
      <header className="page-heading">
        <span className="eyebrow">KHÔNG GIAN CỦA RIÊNG BẠN</span>
        <h1>Truyện đang theo dõi</h1>
        <p>Những thế giới bạn chưa muốn nói lời tạm biệt.</p>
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
          icon="heart"
          title="Theo dõi một câu chuyện yêu thích"
          action={
            <Link className="button button-primary" href="/search">
              Khám phá truyện
              <Icon name="arrow" size={17} />
            </Link>
          }
        >
          Nhấn “Theo dõi” trên trang truyện để tập hợp những truyện bạn quan tâm.
        </EmptyState>
      )}
      <p className="small muted">
        Đăng nhập để sử dụng bộ sưu tập của bạn trên nhiều thiết bị.
      </p>
    </div>
  );
}

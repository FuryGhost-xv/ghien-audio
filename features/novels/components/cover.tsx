'use client';

import { useState } from 'react';
import { Icon } from '../../../components/icons';
import type { Novel } from '../types';

export function Cover({
  novel,
  className = '',
  eager = false,
}: {
  novel: Pick<Novel, 'title' | 'coverUrl' | 'sourceLanguage'>;
  className?: string;
  eager?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const hasImage = Boolean(novel.coverUrl && novel.coverUrl !== failedUrl);
  return (
    <div className={`cover ${className} ${hasImage ? "cover-image" : ""}`}>
      {hasImage ? (
        <img
          src={novel.coverUrl || undefined}
          alt={`Bìa ${novel.title}`}
          onError={() => setFailedUrl(novel.coverUrl || null)}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
        />
      ) : (
        <>
          <span className="cover-label">GHIỀN AUDIO / {novel.sourceLanguage.toUpperCase()}</span>
          <span className="cover-title">{novel.title}</span>
          <span className="cover-line" />
          <span className="cover-footer">
            <Icon name="headphones" size={15} /> MỘT THẾ GIỚI ĐỂ LẮNG NGHE
          </span>
        </>
      )}
    </div>
  );
}


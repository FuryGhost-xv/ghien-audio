'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../components/icons';
import type { Novel } from '../types';

export function Cover({ novel, className = '', eager = false, priority }: {
  novel: Pick<Novel, 'title' | 'coverUrl' | 'sourceLanguage'>;
  className?: string;
  eager?: boolean;
  priority?: 'high' | 'low' | 'auto';
}) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(eager);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = novel.coverUrl || '';
  const hasImage = Boolean(url && failedUrl !== url);

  useEffect(() => {
    if (eager || visible || !root.current) return;
    if (!('IntersectionObserver' in window)) { setVisible(true); return; }
    // Native lazy loading can fetch images thousands of pixels below the fold.
    // This tighter margin keeps the first screen from downloading the whole catalog.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: '240px' });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [eager, visible]);

  return <div ref={root} className={`cover ${className} ${hasImage ? 'cover-image' : ''}`}>
    {hasImage ? (eager || visible) && <img
      src={url}
      alt={`Bìa ${novel.title}`}
      decoding="async"
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={priority || (eager ? 'high' : 'auto')}
      onError={() => setFailedUrl(url)}
    /> : <>
      <span className="cover-label">GHIỀN AUDIO / {novel.sourceLanguage.toUpperCase()}</span>
      <span className="cover-title">{novel.title}</span>
      <span className="cover-line" />
      <span className="cover-footer"><Icon name="headphones" size={15} /> MỘT THẾ GIỚI ĐỂ LẮNG NGHE</span>
    </>}
  </div>;
}

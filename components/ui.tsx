'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { api, errorMessage, type Novel, type NovelDetail } from './api';
import { Eye } from 'lucide-react';
import { Icon, type IconName } from './icons';
import { usePlayer } from './player-context';
import {hasNovelAudio,novelStatusLabel} from '../lib/novel-status';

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

export function NovelCard({ novel, index = 0, featured = false, catalog = false }: { novel: Novel; index?: number; featured?: boolean; catalog?: boolean }) {
  const player = usePlayer();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function play() {
    setBusy(true);
    setError('');
    try {
      const detail = await api<NovelDetail>(`/api/novels/${novel.id}`);
      const chapter = detail.chapters.find((item) => Boolean(item.audioUrl));
      if (!chapter) throw new Error('Truyện chưa có chương audio được phát hành.');
      player.play(detail.novel, chapter, detail.chapters);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={`novel-card tone-${index % 4} ${featured ? 'novel-card-featured' : ''} ${catalog ? 'catalog-card' : ''}`}>
      <div className="novel-card-art">
        <Link href={`/novels/${novel.id}`} tabIndex={-1} aria-hidden="true">
          <Cover novel={novel} />
        </Link>
        <button
          className="card-play"
          aria-label={!hasNovelAudio(novel) ? `Chưa có audio: ${novel.title}` : `Nghe ${novel.title}`}
          disabled={busy || !hasNovelAudio(novel)}
          title={!hasNovelAudio(novel) ? novelStatusLabel(novel) + ' · Chưa có audio' : undefined} onClick={() => void play()}
        >
          <Icon name="play" size={21} />
        </button>
        {!hasNovelAudio(novel) && <span className="cover-badge">{novelStatusLabel(novel)}</span>}
        {hasNovelAudio(novel) && novel.status === 'COMPLETED' && <span className="cover-badge">Trọn bộ</span>}
        {catalog && <span className="catalog-chapters">{novel.chapterCount} chương</span>}
      </div>
      <div className="novel-card-copy">
      <span className="eyebrow card-genre">{novel.genres[0] || 'Truyện audio'}</span>
      <Link className="novel-card-title" href={`/novels/${novel.id}`}>
        {novel.title}
      </Link>
      <p>{novel.author || 'Chưa cập nhật tác giả'}</p>
      <span className="card-meta">
        <span className="card-chapter-count"><Icon name="headphones" size={13} /><span>{novel.chapterCount} chương</span></span>
        {catalog && <span className="catalog-listens card-listens" role="img" aria-label={`${novel.listeningCount.toLocaleString('vi-VN')} lượt nghe`} title={`${novel.listeningCount.toLocaleString('vi-VN')} lượt nghe`}><Eye size={13} strokeWidth={2} aria-hidden="true"/>{novel.listeningCount.toLocaleString('vi-VN')}</span>}
      </span>
      {featured && <p className="discovery-description">{novel.description}</p>}
      {featured && <div className="discovery-actions">
        <button className="button button-primary" disabled={busy || !hasNovelAudio(novel)} title={!hasNovelAudio(novel) ? 'Truyện xem trước, chưa có audio' : undefined} onClick={() => void play()}>
          <Icon name="play" size={18} />{!hasNovelAudio(novel) ? novelStatusLabel(novel) : busy ? 'Đang mở audio…' : 'Nghe ngay'}
        </button>
        <Link className="text-link" href={`/novels/${novel.id}`}>Xem truyện <Icon name="arrow" size={17} /></Link>
      </div>}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      </div>
    </article>
  );
}

export function EmptyState({
  icon = 'headphones',
  title,
  children,
  action,
}: {
  icon?: IconName;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={29} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Notice({
  children,
  kind = 'error',
}: {
  children: ReactNode;
  kind?: 'error' | 'success' | 'info';
}) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
export function Loading({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      {label}
    </div>
  );
}
export function SectionHeading({
  eyebrow,
  title,
  href,
  action = 'Xem tất cả',
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {href && (
        <Link className="text-link" href={href}>
          {action}
          <Icon name="arrow" size={16} />
        </Link>
      )}
    </div>
  );
}
export function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = {
    IMPORTED: 'Đã nhập nguồn',
    TRANSLATION_QUEUED: 'Chờ dịch',
    TRANSLATING: 'Đang dịch',
    TRANSLATED: 'Đã dịch',
    EDITING: 'Đang biên tập',
    TEXT_APPROVED: 'Văn bản đã duyệt',
    TTS_QUEUED: 'Chờ tạo audio',
    GENERATING_AUDIO: 'Đang tạo audio',
    AUDIO_READY: 'Audio sẵn sàng',
    AUDIO_REVIEW: 'Chờ QC',
    READY_TO_PUBLISH: 'Sẵn sàng phát hành',
    PUBLISHED: 'Đã phát hành',
    QUEUED: 'Trong hàng đợi',
    CLAIMED: 'Đã nhận',
    PROCESSING: 'Đang xử lý',
    UPLOADING: 'Đang tải lên',
    COMPLETED: 'Hoàn tất',
    FAILED: 'Thất bại',
    RETRY_WAIT: 'Chờ thử lại',
    CANCELLED: 'Đã hủy',
    READY: 'Sẵn sàng',
    STALE: 'Cần tạo lại',
    APPROVED: 'Đã duyệt',
    PENDING: 'Chưa duyệt',
  };
  return (
    <span className={`status-badge status-${status.toLowerCase()}`}>
      {labels[status] || status}
    </span>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Eye } from 'lucide-react';
import { api, errorMessage } from '../../../shared/api/client';
import type { Novel, NovelDetail } from '../types';
import { Icon } from '../../../components/icons';
import { usePlayer } from '../../listening/components/player-context';
import { hasNovelAudio, novelStatusLabel } from '../domain/novel-status';
import { Cover } from './cover';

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


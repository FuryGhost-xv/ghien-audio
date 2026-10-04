'use client';

import Link from 'next/link';
import { ListPicker } from './reading-lists';
import { useState } from 'react';
import {
  api,
  clock,
  dateLabel,
  durationLabel,
  errorMessage,
  useResource,
  type Novel,
  type NovelDetail,
} from './api';
import { Icon } from './icons';
import { useListening } from './listening';
import { usePlayer } from './player-context';
import { Cover, EmptyState, Loading, Notice } from './ui';

export function NovelDetailView({ novelId }: { novelId: string }) {
  const { data, loading, error } = useResource<NovelDetail>(`/api/novels/${novelId}`);
  const library = useResource<{ favorites: Novel[]; following: Novel[] }>('/api/library');
  const listening = useListening();
  const player = usePlayer();
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('chapters');
  if (loading) return <Loading label="Đang mở câu chuyện…" />;
  if (error || !data) return <Notice>{error || 'Không tìm thấy truyện này.'}</Notice>;
  const { novel, chapters } = data;
  const saved = library.data?.favorites.some((entry) => entry.id === novelId) || false;
  const following = library.data?.following.some((entry) => entry.id === novelId) || false;
  const progress = listening.items.find(
    (item) =>
      item.novel.id === novelId && chapters.some((chapter) => chapter.id === item.chapter.id),
  );
  const playable = chapters.filter((chapter) => Boolean(chapter.audioUrl));
  const resume = playable.find((chapter) => chapter.id === progress?.chapter.id) || playable[0];
  const visible = chapters.filter((chapter) =>
    `${chapter.number} ${chapter.title}`
      .toLocaleLowerCase('vi')
      .includes(query.toLocaleLowerCase('vi')),
  );
  async function updateLibrary(kind: 'favorite' | 'follow', active: boolean) {
    setBusy(true);
    setActionError('');
    try {
      await api('/api/library', { novelId, kind, active });
      library.reload();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="novel-detail-page">
      <Link href="/search" className="back-link">
        ← Khám phá truyện audio
      </Link>
      <section className="novel-hero">
        <Cover novel={novel} className="detail-cover" />
        <div className="novel-hero-copy">
          <div className="novel-kickers">
            <span className="eyebrow">TRUYỆN AUDIO</span>
            <span className="status-badge">
              {novel.status === 'COMPLETED' ? 'Trọn bộ' : 'Đang cập nhật'}
            </span>
          </div>
          <h1>{novel.title}</h1>
          {novel.alternativeTitle && <p className="alternative-title">{novel.alternativeTitle}</p>}
          <p className="novel-byline">
            {novel.author || 'Chưa cập nhật tác giả'}
            <span>·</span>
            {novel.sourceLanguage === 'zh'
              ? 'Tiếng Trung'
              : novel.sourceLanguage === 'en'
                ? 'Tiếng Anh'
                : novel.sourceLanguage}
          </p>
          <div className="filter-row">
            {novel.genres.map((genre) => (
              <Link key={genre} className="chip" href={`/search?q=${encodeURIComponent(genre)}`}>
                {genre}
              </Link>
            ))}
          </div>
          <p className="novel-description">
            {novel.description || 'Nội dung giới thiệu đang được cập nhật.'}
          </p>
          <div className="novel-stats">
            <span>
              <Icon name="headphones" size={17} />
              <strong>{chapters.length}</strong> chương
            </span>
            <span>
              <Icon name="history" size={17} />
              {durationLabel(novel.totalDurationSeconds)}
            </span>
            <span>
              <Icon name="heart" size={17} />
              {novel.followers} theo dõi
            </span>
          </div>
          <div className="button-row">
            <button
              className="button button-primary"
              disabled={!resume}
              onClick={() =>
                resume &&
                player.play(
                  novel,
                  resume,
                  chapters,
                  progress?.chapter.id === resume.id ? progress.positionSeconds : 0,
                )
              }
            >
              <Icon name="play" size={19} />
              {progress ? 'Tiếp tục nghe' : 'Nghe ngay'}
            </button>
            <button
              className={`button button-secondary ${following ? 'is-saved' : ''}`}
              disabled={busy}
              onClick={() => void updateLibrary('follow', !following)}
            >
              <Icon name={following ? 'check' : 'heart'} size={18} />
              {following ? 'Đang theo dõi' : 'Theo dõi'}
            </button>
            <button
              className={`button button-secondary ${saved ? 'is-saved' : ''}`}
              disabled={busy}
              onClick={() => void updateLibrary('favorite', !saved)}
            >
              <Icon name={saved ? 'check' : 'plus'} size={18} />
              {saved ? 'Đã lưu' : 'Lưu vào thư viện'}
            </button>
          </div>
          <div className="novel-list-action"><ListPicker novel={novel} /></div>
          {actionError && <Notice>{actionError}</Notice>}
        </div>
      </section>
      <div className="detail-tabs" role="tablist" aria-label="Thông tin truyện">
        <button
          role="tab"
          id="chapters-tab"
          aria-controls="novel-panel"
          aria-selected={tab === 'chapters'}
          onClick={() => setTab('chapters')}
        >
          Danh sách chương<span>{chapters.length}</span>
        </button>
        <button
          role="tab"
          id="about-tab"
          aria-controls="novel-panel"
          aria-selected={tab === 'about'}
          onClick={() => setTab('about')}
        >
          Về câu chuyện
        </button>
      </div>
      <section
        id="novel-panel"
        role="tabpanel"
        aria-labelledby={tab === 'chapters' ? 'chapters-tab' : 'about-tab'}
      >
        {tab === 'about' ? (
          <div className="about-novel">
            <h2>Một thế giới đang chờ bạn</h2>
            <p>{novel.description}</p>
            <dl>
              <div>
                <dt>Tác giả</dt>
                <dd>{novel.author || 'Đang cập nhật'}</dd>
              </div>
              <div>
                <dt>Giọng đọc</dt>
                <dd>{novel.voiceName || 'Được thiết lập theo từng chương'}</dd>
              </div>
              <div>
                <dt>Lượt nghe</dt>
                <dd>{novel.listeningCount.toLocaleString('vi-VN')}</dd>
              </div>
            </dl>
            {novel.tags.length > 0 && (
              <div className="filter-row">
                {novel.tags.map((tag) => (
                  <Link key={tag} href={`/search?q=${encodeURIComponent(tag)}`} className="chip">
                    #{tag}
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="chapter-toolbar">
              <span className="muted">Chọn một chương và bắt đầu hành trình.</span>
              <label className="chapter-search">
                <Icon name="search" size={16} />
                <input
                  aria-label="Tìm chương"
                  placeholder="Tìm tên hoặc số chương"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
            </div>
            {visible.length ? (
              <div className="chapter-list">
                <div className="chapter-table-head">
                  <span>#</span>
                  <span>CHƯƠNG AUDIO</span>
                  <span>PHÁT HÀNH</span>
                  <span>THỜI LƯỢNG</span>
                  <span />
                </div>
                {visible.map((chapter) => {
                  const chapterProgress = listening.items.find(
                    (entry) => entry.chapter.id === chapter.id,
                  );
                  const current = player.track?.chapter.id === chapter.id;
                  return (
                    <div key={chapter.id} className={`chapter-row ${current ? 'is-current' : ''}`}>
                      <span className="chapter-number">
                        {String(chapter.number).padStart(2, '0')}
                      </span>
                      <div className="chapter-row-title">
                        <strong>{chapter.title}</strong>
                        {chapterProgress && (
                          <span>
                            Đã nghe {clock(chapterProgress.positionSeconds)}
                            <span className="chapter-mini-progress">
                              <i
                                style={{
                                  width: `${Math.min(100, (chapterProgress.positionSeconds / Math.max(chapterProgress.durationSeconds, 1)) * 100)}%`,
                                }}
                              />
                            </span>
                          </span>
                        )}
                      </div>
                      <span className="chapter-date">{dateLabel(chapter.publishedAt)}</span>
                      <span className="chapter-duration">{clock(chapter.durationSeconds)}</span>
                      <button
                        className="icon-button"
                        disabled={!chapter.audioUrl}
                        aria-label={`${current && player.playing ? 'Tạm dừng' : 'Phát'} chương ${chapter.number}`}
                        onClick={() =>
                          current ? player.toggle() : player.play(novel, chapter, chapters)
                        }
                      >
                        <Icon name={current && player.playing ? 'pause' : 'play'} size={19} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title={query ? 'Không tìm thấy chương này' : 'Chương audio đang được chuẩn bị'}
              >
                {query
                  ? 'Thử một số chương hoặc tên khác.'
                  : 'Chương đã qua biên tập và kiểm tra chất lượng sẽ được phát hành tại đây.'}
              </EmptyState>
            )}
          </>
        )}
      </section>
    </div>
  );
}

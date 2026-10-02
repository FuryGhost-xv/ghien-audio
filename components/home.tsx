'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useResource, type Novel } from './api';
import { Icon } from './icons';
import { ProgressRow, useListening } from './listening';
import { EmptyState, Loading, NovelCard, Notice, SectionHeading } from './ui';

export function HomeView() {
  const { data, loading, error, reload } = useResource<{ novels: Novel[]; configured: boolean }>(
    '/api/catalog',
  );
  const listening = useListening();
  const [filter, setFilter] = useState('all');
  const novels = data?.novels || [];
  const visible =
    filter === 'completed' ? novels.filter((novel) => novel.status === 'COMPLETED')
      : filter === 'ongoing' ? novels.filter((novel) => novel.status === 'ONGOING') : novels;
  const continuing = listening.items
    .filter(
      (item, index, items) =>
        items.findIndex((entry) => entry.novel.id === item.novel.id) === index,
    )
    .slice(0, 3);
  const genres = [...new Set(novels.flatMap((novel) => novel.genres))];
  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="hero-copy">
          <span className="eyebrow hero-eyebrow">
            <span className="live-dot" />
            MỘT THẾ GIỚI ĐỂ LẮNG NGHE
          </span>
          <h1>
            Nhắm mắt lại.
            <br />
            Mở một <em>thế giới.</em>
          </h1>
          <p>
            Những câu chuyện đưa bạn đi xa hơn.
            <br />
            Tìm một góc thật êm, và để trí tưởng tượng cất lời.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" href="/search">
              <Icon name="headphones" size={19} />
              Khám phá truyện audio
            </Link>
            <span>Chạm để nghe. Thả mình vào truyện.</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="audio-orbit orbit-one" />
          <div className="audio-orbit orbit-two" />
          <div className="audio-orbit orbit-three" />
          <div className="hero-disc">
            <div className="disc-center">
              <Icon name="headphones" size={44} />
            </div>
          </div>
          <span className="hero-art-label">
            PRESS PLAY.
            <br />
            <strong>GO ANYWHERE.</strong>
          </span>
          <div className="hero-wave">
            {[18, 35, 23, 51, 71, 43, 61, 86, 47, 65, 33, 51, 25, 39, 18].map((height, index) => (
              <i key={index} style={{ height }} />
            ))}
          </div>
        </div>
      </section>
      {continuing.length > 0 && (
        <section className="content-section">
          <SectionHeading eyebrow="CÂU CHUYỆN VẪN ĐANG ĐỢI" title="Tiếp tục nghe" href="/history" />
          <div className="continue-grid">
            {continuing.map((item) => (
              <ProgressRow key={item.chapter.id} item={item} />
            ))}
          </div>
        </section>
      )}
      <section className="content-section home-discovery">
        <SectionHeading eyebrow="THÊM MỘT CHUYẾN ĐI MỚI" title="Khám phá hôm nay" href="/search" />
        <div className="filter-row" role="group" aria-label="Lọc truyện">
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'ongoing', label: 'Đang ra' },
            { id: 'completed', label: 'Trọn bộ' },
          ].map((tab) => (
            <button
              key={tab.id}
              className={`chip ${filter === tab.id ? 'selected' : ''}`}
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
          <span className="filter-description" role="status">{loading ? 'Đang tải thư viện…' : `${visible.length} truyện trong thư viện`}</span>
        </div>
        {loading && !data ? (
          <Loading label="Đang tìm những câu chuyện…" />
        ) : error ? (
          <Notice>
            {error}{' '}
            <button className="text-button" onClick={reload}>
              Thử lại
            </button>
          </Notice>
        ) : visible.length ? (
          <div className={`novel-grid discovery-grid ${visible.length <= 3 ? 'discovery-compact' : ''}`}>
            {visible.slice(0, 10).map((novel, index) => (
              <NovelCard key={novel.id} novel={novel} index={index} featured={visible.length <= 3} />
            ))}
          </div>
        ) : (
          <EmptyState
            title={filter !== 'all' ? 'Chưa có truyện phù hợp' : 'Thư viện đang chờ câu chuyện đầu tiên'}
            action={filter !== 'all' ? (
              <button className="button button-secondary" onClick={() => setFilter('all')}>Xem tất cả truyện</button>
            ) : undefined}
          >
            {filter !== 'all' ? 'Thử chọn trạng thái khác để tiếp tục khám phá.' : 'Các truyện có audio được phát hành sẽ xuất hiện tại đây.'}
          </EmptyState>
        )}
      </section>
      {genres.length > 0 && (
        <section className="content-section">
          <SectionHeading eyebrow="BẠN MUỐN ĐI ĐÂU?" title="Khám phá theo thể loại" />
          <div className="genre-grid home-genres">
            {genres.map((genre, index) => (
              <Link
                key={genre}
                href={`/search?q=${encodeURIComponent(genre)}`}
                className={`genre-card tone-${index % 4}`}
              >
                <span>{novels.filter((novel) => novel.genres.includes(genre)).length} truyện</span>
                <h3>{genre}</h3>
                <Icon name="arrow" />
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="listening-banner">
        <Icon name="headphones" size={27} />
        <div>
          <h3>Một khoảng riêng, chỉ dành cho bạn.</h3>
          <p>Nghe tiếp ở nơi đã dừng. Chuyển chương tự động. Hẹn giờ trước giấc ngủ.</p>
        </div>
        <span className="eyebrow">CỨ THẾ, ĐẮM CHÌM.</span>
      </section>
    </div>
  );
}

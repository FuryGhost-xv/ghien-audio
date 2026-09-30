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
    filter === 'completed' ? novels.filter((novel) => novel.status === 'COMPLETED') : novels;
  const continuing = listening.items
    .filter(
      (item, index, items) =>
        items.findIndex((entry) => entry.novel.id === item.novel.id) === index,
    )
    .slice(0, 3);
  const popular = [...novels]
    .filter((novel) => novel.listeningCount > 0)
    .sort((a, b) => b.listeningCount - a.listeningCount)
    .slice(0, 5);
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
      <section className="content-section">
        <SectionHeading eyebrow="THÊM MỘT CHUYẾN ĐI MỚI" title="Khám phá hôm nay" href="/search" />
        <div className="filter-row" role="group" aria-label="Lọc truyện">
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'updated', label: 'Mới cập nhật' },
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
          <span className="filter-description">Audio tiếng Việt · Nghe theo cách của bạn</span>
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
          <div className="novel-grid">
            {visible.slice(0, 10).map((novel, index) => (
              <NovelCard key={novel.id} novel={novel} index={index} />
            ))}
          </div>
        ) : (
          <EmptyState
            title={
              filter === 'completed'
                ? 'Những bộ truyện trọn vẹn sẽ xuất hiện ở đây'
                : 'Những câu chuyện đầu tiên đang chờ được cất lời'
            }
            action={
              <Link href="/admin" className="button button-secondary">
                Đến không gian sáng tạo
                <Icon name="arrow" size={17} />
              </Link>
            }
          >
            {filter === 'completed'
              ? 'Chưa có truyện hoàn thành được phát hành. Khám phá các truyện khác trong thư viện.'
              : 'Thư viện sẽ mở ra khi chương audio đầu tiên được biên tập và phát hành. Chưa có audio công khai lúc này.'}
          </EmptyState>
        )}
      </section>
      {novels.length > 0 && (
        <section className="content-section">
          <SectionHeading
            eyebrow="MỖI NGÀY MỘT CHƯƠNG MỚI"
            title="Audio mới phát hành"
            href="/search"
          />
          <div className="novel-grid">
            {novels.slice(0, 5).map((novel, index) => (
              <NovelCard key={novel.id} novel={novel} index={index + 1} />
            ))}
          </div>
        </section>
      )}
      {popular.length > 0 && (
        <section className="content-section">
          <SectionHeading eyebrow="ĐƯỢC NGHE NHIỀU" title="Đang thịnh hành" href="/search" />
          <div className="novel-grid">
            {popular.map((novel, index) => (
              <NovelCard key={novel.id} novel={novel} index={index + 2} />
            ))}
          </div>
        </section>
      )}
      {genres.length > 0 && (
        <section className="content-section">
          <SectionHeading eyebrow="BẠN MUỐN ĐI ĐÂU?" title="Khám phá theo thể loại" />
          <div className="genre-grid">
            {genres.map((genre, index) => (
              <Link
                key={genre}
                href={`/search?q=${encodeURIComponent(genre)}`}
                className={`genre-card tone-${index % 4}`}
              >
                <span>{String(index + 1).padStart(2, '0')}</span>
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

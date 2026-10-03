"use client";

import Link from "next/link";
import { useState } from "react";
import { useResource, type Novel } from "./api";
import { Icon } from "./icons";
import { ProgressRow, useListening } from "./listening";
import { EmptyState, Loading, NovelCard, Notice, SectionHeading } from "./ui";

export function HomeView() {
  const { data, loading, error, reload } = useResource<{
    novels: Novel[];
    configured: boolean;
  }>("/api/catalog");
  const listening = useListening();
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("updated");
  const [limit, setLimit] = useState(12);
  const novels = data?.novels || [];
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  const visible = novels
    .filter(
      (novel) =>
        (filter === "all" || novel.status === filter) &&
        (!genre || novel.genres.includes(genre)) &&
        normalize(novel.title + " " + novel.author).includes(
          normalize(query.trim()),
        ),
    )
    .sort((a, b) =>
      sort === "listens"
        ? b.listeningCount - a.listeningCount
        : sort === "title"
          ? a.title.localeCompare(b.title, "vi")
          : (Date.parse(b.updatedAt || "") || 0) -
            (Date.parse(a.updatedAt || "") || 0),
    );
  const popular = [...novels]
    .filter((n) => n.listeningCount > 0)
    .sort((a, b) => b.listeningCount - a.listeningCount)
    .slice(0, 4);
  const filtered = Boolean(query || genre || filter !== "all");
  function resetFilters() {
    setQuery("");
    setGenre("");
    setFilter("all");
    setSort("updated");
    setLimit(12);
  }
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
            {[18, 35, 23, 51, 71, 43, 61, 86, 47, 65, 33, 51, 25, 39, 18].map(
              (height, index) => (
                <i key={index} style={{ height }} />
              ),
            )}
          </div>
        </div>
      </section>
      {continuing.length > 0 && (
        <section className="content-section">
          <SectionHeading
            eyebrow="CÂU CHUYỆN VẪN ĐANG ĐỢI"
            title="Tiếp tục nghe"
            href="/history"
          />
          <div className="continue-grid">
            {continuing.map((item) => (
              <ProgressRow key={item.chapter.id} item={item} />
            ))}
          </div>
        </section>
      )}
      <section
        className="content-section home-catalog"
        aria-label="Khám phá kho truyện"
      >
        <form
          className="catalog-filters"
          onSubmit={(event) => {
            event.preventDefault();
            setLimit(12);
          }}
        >
          <label>
            Tìm truyện
            <input
              type="search"
              placeholder="Tên truyện, tác giả…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(12);
              }}
            />
          </label>
          <label>
            Thể loại
            <select
              value={genre}
              onChange={(e) => {
                setGenre(e.target.value);
                setLimit(12);
              }}
            >
              <option value="">Tất cả thể loại</option>
              {genres.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Trạng thái
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setLimit(12);
              }}
            >
              <option value="all">Mọi trạng thái</option>
              <option value="ONGOING">Đang ra</option>
              <option value="COMPLETED">Trọn bộ</option>
              <option value="PAUSED">Tạm dừng</option>
            </select>
          </label>
          <label>
            Sắp xếp
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="updated">Mới cập nhật</option>
              <option value="listens">Nhiều lượt nghe</option>
              <option value="title">Tên truyện A–Z</option>
            </select>
          </label>
          <button className="button button-primary" type="submit">
            <Icon name="search" size={18} />
            Lọc truyện
          </button>
        </form>
        <div className="catalog-results">
          <span role="status">
            {loading ? "Đang tải thư viện…" : visible.length + " truyện"}
          </span>
          {filtered && (
            <button className="text-button" onClick={resetFilters}>
              Xóa bộ lọc
            </button>
          )}
        </div>
        <SectionHeading
          title={
            filtered
              ? "Kết quả tìm truyện"
              : sort === "listens"
                ? "Truyện được nghe nhiều"
                : sort === "title"
                  ? "Kho truyện A–Z"
                  : "Truyện mới cập nhật"
          }
          href="/search"
        />
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <Notice>
            {error}{" "}
            <button className="text-button" onClick={reload}>
              Thử lại
            </button>
          </Notice>
        ) : visible.length ? (
          <>
            <div className="catalog-grid">
              {visible.slice(0, limit).map((novel, index) => (
                <NovelCard key={novel.id} novel={novel} index={index} catalog />
              ))}
            </div>
            {visible.length > limit && (
              <div className="catalog-more">
                <button
                  className="button button-secondary"
                  onClick={() => setLimit(limit + 12)}
                >
                  Xem thêm truyện
                </button>
              </div>
            )}
          </>
        ) : (
          <EmptyState
            title="Chưa có truyện phù hợp"
            action={
              filtered ? (
                <button
                  className="button button-secondary"
                  onClick={resetFilters}
                >
                  Xem tất cả truyện
                </button>
              ) : undefined
            }
          >
            Thử tên truyện, thể loại hoặc trạng thái khác.
          </EmptyState>
        )}
      </section>
      {genres.length > 0 && (
        <section className="content-section">
          <SectionHeading
            eyebrow="BẠN MUỐN ĐI ĐÂU?"
            title="Thể loại phổ biến"
          />
          <div className="genre-grid home-genres">
            {genres.map((genre, index) => (
              <Link
                key={genre}
                href={`/search?q=${encodeURIComponent(genre)}`}
                className={`genre-card tone-${index % 4}`}
              >
                <span>
                  {
                    novels.filter((novel) => novel.genres.includes(genre))
                      .length
                  }{" "}
                  truyện
                </span>
                <h3>{genre}</h3>
                <Icon name="arrow" />
              </Link>
            ))}
          </div>
        </section>
      )}
      {popular.length > 0 && (
        <section className="content-section home-catalog">
          <SectionHeading
            eyebrow="CÙNG LẮNG NGHE"
            title="Truyện được nghe nhiều"
            href="/search"
          />
          <div className="catalog-grid">
            {popular.map((novel, index) => (
              <NovelCard key={novel.id} novel={novel} index={index} catalog />
            ))}
          </div>
        </section>
      )}
      <section className="listening-banner">
        <Icon name="headphones" size={27} />
        <div>
          <h3>Một khoảng riêng, chỉ dành cho bạn.</h3>
          <p>
            Nghe tiếp ở nơi đã dừng. Chuyển chương tự động. Hẹn giờ trước giấc
            ngủ.
          </p>
        </div>
        <span className="eyebrow">CỨ THẾ, ĐẮM CHÌM.</span>
      </section>
    </div>
  );
}

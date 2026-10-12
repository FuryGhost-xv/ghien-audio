'use client';

import Link from 'next/link';
import { Flame } from 'lucide-react';
import { AllNovels } from './all-novels';
import { HomeSpotlight } from './home-spotlight';
import { StoryRanking } from './story-ranking';
import { RecentCarousel } from './recent-carousel';
import { selectRecent } from '../lib/home-recent';
import { useState } from 'react';
import { useResource, type Novel } from './api';
import { SearchSuggestions } from './search-suggestions';
import { Icon } from './icons';
import { ProgressRow, useListening } from './listening';
import { Cover, EmptyState, Loading, NovelCard, Notice, SectionHeading } from './ui';

export function HomeView() {
  const { data, loading, error, reload } = useResource<{ novels: Novel[]; configured: boolean; homeRecent?: { mode: string; ids: string[] } }>(
    '/api/catalog',
  );
  const listening = useListening();
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('updated');
  const [limit, setLimit] = useState(12);
  const novels = data?.novels || [];
  const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const visible = novels.filter(novel =>
    (filter === 'all' || novel.status === filter) &&
    (!genre || novel.genres.includes(genre)) &&
    normalize(novel.title + ' ' + novel.author).includes(normalize(query.trim()))
  ).sort((a, b) => sort === 'listens' ? b.listeningCount - a.listeningCount : sort === 'title' ? a.title.localeCompare(b.title, 'vi') : (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0));
  const recent = selectRecent(novels, data?.homeRecent);
  const popular = [...novels].filter(n => n.listeningCount > 0).sort((a,b) => b.listeningCount - a.listeningCount).slice(0, 4);
  const filtered = Boolean(query || genre || filter !== 'all');
  function resetFilters() { setQuery(''); setGenre(''); setFilter('all'); setSort('updated'); setLimit(12); }
  const continuing = listening.items
    .filter(
      (item, index, items) =>
        items.findIndex((entry) => entry.novel.id === item.novel.id) === index,
    )
    .slice(0, 3);
  const genres = [...new Set(novels.flatMap((novel) => novel.genres))];
  return (
    <div className="home-page">
      <HomeSpotlight novels={[...recent].sort((a, b) => b.listeningCount - a.listeningCount).slice(0, 5)} loading={loading} />
      {genres.length > 0 && <section className="home-discover" aria-label="Khám phá theo thể loại">
        <div className="home-discover-heading"><h2><span className="discover-desktop-title">Hôm nay, bạn muốn nghe gì?</span><span className="discover-mobile-title"><Flame size={18} />Bạn đang quan tâm gì?</span></h2><Link href="/search?browse=genres">Tất cả thể loại <Icon name="arrow" size={15} /></Link></div>
        <div className="home-topic-grid">{genres.slice(0, 7).map((name, index) => <Link key={name} href={`/search?genre=${encodeURIComponent(name)}`} className={`home-topic topic-${index % 5}`}><span>{name}</span><small>{novels.filter(n => n.genres.includes(name)).length} truyện</small><div className="home-topic-art" aria-hidden="true">{novels.filter(n => n.genres.includes(name)).slice(0, 2).map(novel => <Cover key={novel.id} novel={novel} />)}</div><Icon name="arrow" size={17} /></Link>)}</div>
      </section>}
      {continuing.length > 0 && (
        <section className="content-section home-continue">
          <SectionHeading eyebrow="CÂU CHUYỆN VẪN ĐANG ĐỢI" title="Tiếp tục nghe" href="/history" />
          <div className="continue-grid">
            {continuing.map((item) => (
              <ProgressRow key={item.chapter.id} item={item} />
            ))}
          </div>
        </section>
      )}
      <section className="content-section home-catalog" aria-label="Khám phá kho truyện">
        <details className="home-filter-panel"><summary><Icon name="settings" size={16} />Tìm theo sở thích<Icon name="down" size={14} /></summary><form className="catalog-filters" onSubmit={event => { event.preventDefault(); setLimit(12); }}>
          <div className="catalog-search-field"><span>Tìm truyện</span><SearchSuggestions label="Tìm truyện" placeholder="Tên truyện, tác giả…" value={query} onChange={text => {setQuery(text); setLimit(12);}} /></div>
          <label>Thể loại<select value={genre} onChange={e => {setGenre(e.target.value); setLimit(12);}}><option value="">Tất cả thể loại</option>{genres.map(g => <option key={g}>{g}</option>)}</select></label>
          <label>Trạng thái<select value={filter} onChange={e => {setFilter(e.target.value); setLimit(12);}}><option value="all">Mọi trạng thái</option><option value="ONGOING">Đang ra</option><option value="COMPLETED">Trọn bộ</option><option value="PAUSED">Tạm dừng</option></select></label>
          <label>Sắp xếp<select value={sort} onChange={e => setSort(e.target.value)}><option value="updated">Mới cập nhật</option><option value="listens">Nhiều lượt nghe</option><option value="title">Tên truyện A–Z</option></select></label>
          <button className="button button-primary" type="submit"><Icon name="search" size={18} />Lọc truyện</button>
        </form></details>
        <div className={`catalog-results ${!filtered && sort === 'updated' ? 'catalog-results-quiet' : ''}`}><span role="status">{loading ? 'Đang tải thư viện…' : visible.length + ' truyện'}</span>{filtered && <button className="text-button" onClick={resetFilters}>Xóa bộ lọc</button>}</div>
        {!(!filtered && sort === 'updated' && !(loading && !data) && !error && visible.length > 0) && (<SectionHeading title={filtered ? 'Kết quả tìm truyện' : sort === 'listens' ? 'Truyện được nghe nhiều' : sort === 'title' ? 'Kho truyện A–Z' : 'Truyện mới cập nhật'} href="/search" />)}
        {loading && !data ? <Loading /> : error ? <Notice>{error} <button className="text-button" onClick={reload}>Thử lại</button></Notice> : visible.length ? <>
          {!filtered && sort === 'updated' ? <RecentCarousel novels={recent} /> : <div className="catalog-grid">{visible.slice(0,limit).map((novel,index) => <NovelCard key={novel.id} novel={novel} index={index} catalog />)}</div>}
          {(filtered || sort !== 'updated') && visible.length > limit && <div className="catalog-more"><button className="button button-secondary" onClick={() => setLimit(limit + 12)}>Xem thêm truyện</button></div>}
        </> : <EmptyState title="Chưa có truyện phù hợp" action={filtered ? <button className="button button-secondary" onClick={resetFilters}>Xem tất cả truyện</button> : undefined}>Thử tên truyện, thể loại hoặc trạng thái khác.</EmptyState>}
      </section>
      {popular.length > 0 && <section className="content-section home-catalog home-popular"><SectionHeading eyebrow="CÙNG LẮNG NGHE" title="Truyện được nghe nhiều" href="/search" /><div className="catalog-grid">{popular.map((novel,index) => <NovelCard key={novel.id} novel={novel} index={index} catalog />)}</div></section>}
      <div className="home-library-layout"><AllNovels /><StoryRanking /></div>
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

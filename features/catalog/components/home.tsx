'use client';

import Link from 'next/link';
import { Flame } from 'lucide-react';
import { AllNovels } from './all-novels';
import { HomeSpotlight } from './home-spotlight';
import { StoryRanking } from './story-ranking';
import { RecentCarousel } from './recent-carousel';
import { selectRecent } from '../domain/home-recent';
import { useRouter } from 'next/navigation';
import { CatalogFilterForm } from './catalog-filter-form';
import { catalogFilterParams,emptyFilters } from '../domain/catalog-filters';
import { useResource } from '../../../shared/hooks/use-resource';
import { Icon } from '../../../components/icons';
import { ProgressRow, useListening } from '../../listening/components/listening';
import { EmptyState, Loading, Notice, SectionHeading } from '../../../components/feedback';

import type { HomeData, CatalogData } from '../types';

export function HomeView({ initialData }: { initialData?: HomeData | null }) {
  const { data, loading, error, reload } = useResource<CatalogData>(
    '/api/catalog', 0, { initialData: initialData?.catalog },
  );
  const listening = useListening();
  const router = useRouter();
  const novels = data?.novels || [];
  const recent = selectRecent(novels, data?.homeRecent);
  const continuing = listening.items
    .filter(
      (item, index, items) =>
        items.findIndex((entry) => entry.novel.id === item.novel.id) === index,
    )
    .slice(0, 3);
  const genres = [...new Set(novels.flatMap((novel) => novel.genres))];
  return (
    <div className="home-page" data-home-cache={initialData?.cacheStatus}>
      <HomeSpotlight novels={[...recent].sort((a, b) => b.listeningCount - a.listeningCount).slice(0, 5)} loading={loading} />
      {genres.length > 0 && <section className="home-discover" aria-label="Khám phá theo thể loại">
        <div className="home-discover-heading"><h2><span className="discover-desktop-title">Bạn đang quan tâm gì?</span><span className="discover-mobile-title"><Flame size={18} />Bạn đang quan tâm gì?</span></h2><Link prefetch={false} href="/search?browse=genres">Tất cả thể loại <Icon name="arrow" size={15} /></Link></div>
        <div className="home-topic-grid">{genres.slice(0, 7).map((name, index) => <Link prefetch={false} key={name} href={`/search?genre=${encodeURIComponent(name)}`} className={`home-topic topic-${index % 5}`}><span>{name}</span><small>{novels.filter(n => n.genres.includes(name)).length} truyện</small><Icon name="arrow" size={17} /></Link>)}</div>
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
      <section id="recent-stories" className="content-section home-catalog" aria-label="Khám phá kho truyện">
        <details className="home-filter-panel"><summary><Icon name="settings" size={16} />Tìm theo sở thích<Icon name="down" size={14} /></summary>
          <CatalogFilterForm initial={emptyFilters} genres={genres} applyLabel="Lọc truyện" onApply={filters=>{const params=catalogFilterParams(filters);router.push('/search'+(params.size?'?'+params:''));}}/>
        </details>
        {loading && !data ? <Loading /> : error ? <Notice>{error} <button className="text-button" onClick={reload}>Thử lại</button></Notice> : recent.length ? <RecentCarousel novels={recent} /> : <EmptyState title="Chưa có truyện mới cập nhật">Các truyện mới sẽ xuất hiện tại đây khi được phát hành.</EmptyState>}
      </section>
      <div className="home-library-layout"><AllNovels initialData={initialData?.all} /><StoryRanking initialData={initialData?.rankings} /></div>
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

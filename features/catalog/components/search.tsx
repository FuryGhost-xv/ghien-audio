'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useResource } from '../../../shared/hooks/use-resource';
import { type Novel } from '../../novels/types';
import { SearchSuggestions } from './search-suggestions';
import { Icon } from '../../../components/icons';
import { EmptyState, Loading, Notice } from '../../../components/feedback';
import { NovelCard } from '../../novels/components/novel-card';

export function SearchView({
  query = '',
  genre = '',
  browseGenres = false,
  status = '',
  initialSort = 'recent',
}: {
  query?: string;
  genre?: string;
  browseGenres?: boolean;
  status?: string;
  initialSort?: string;
}) {
  const router = useRouter();
  const [input, setInput] = useState(query);
  const [sort, setSort] = useState(initialSort);
  const { data, loading, error } = useResource<{ novels: Novel[] }>(
    `/api/catalog?q=${encodeURIComponent(query)}`,
  );
  useEffect(() => setInput(query), [query]);
  useEffect(() => setSort(initialSort), [initialSort]);
  const novels = (data?.novels || []).filter(n => (!status || n.status === status) && (!genre || n.genres.some(g => g.normalize('NFC').toLocaleLowerCase('vi') === genre.normalize('NFC').toLocaleLowerCase('vi'))));
  if (sort === 'title') novels.sort((a, b) => a.title.localeCompare(b.title, 'vi'));
  if (sort === 'popular') novels.sort((a, b) => b.listeningCount - a.listeningCount);
  const genres = [...new Set(novels.flatMap((novel) => novel.genres))];
  function search(event: FormEvent) {
    event.preventDefault();
    router.push(`/search?q=${encodeURIComponent(input.trim())}${genre ? '&genre=' + encodeURIComponent(genre) : ''}${status ? '&status=' + encodeURIComponent(status) : ''}&sort=${encodeURIComponent(sort)}`);
  }
  return (
    <div className="page-stack">
      <header className="page-heading">
        <span className="eyebrow">THEO TIẾNG GỌI CỦA TRÍ TƯỞNG TƯỢNG</span>
        <h1>{genre ? genre : browseGenres ? 'Thể loại' : 'Tìm câu chuyện của bạn'}</h1>
        <p>Tên truyện, tác giả, thể loại hay một từ khóa bạn đang nghĩ đến.</p>
      </header>
      <form className="large-search" onSubmit={search} role="search">
        <Icon name="search" size={24} />
        <SearchSuggestions label="Từ khóa tìm kiếm" placeholder="Hôm nay, bạn muốn nghe gì?" value={input} onChange={setInput} />
        <button className="button button-primary" type="submit">
          Tìm kiếm
        </button>
      </form>
      {!genre && genres.length > 0 && (
        <div className="filter-row">
          {genres.map((genre) => (
            <button
              key={genre}
              className={`chip ${query === genre ? 'selected' : ''}`}
              onClick={() => router.push(`/search?q=${encodeURIComponent(genre)}`)}
            >
              {genre}
            </button>
          ))}
        </div>
      )}
      <div className="results-heading">
        <h2>
          {query ? `Kết quả cho “${query}”` : genre ? 'Thể loại: ' + genre : 'Tất cả truyện audio'}
          <span>{loading ? '' : `${novels.length} truyện`}</span>
        </h2>
        <label className="sort-label">
          Sắp xếp
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="recent">Mới cập nhật</option>
            <option value="popular">Nghe nhiều</option>
            <option value="title">Tên A–Z</option>
          </select>
        </label>
      </div>
      {loading ? (
        <Loading />
      ) : error ? (
        <Notice>{error}</Notice>
      ) : novels.length ? (
        <div className="novel-grid">
          {novels.map((novel, index) => (
            <NovelCard key={novel.id} novel={novel} index={index} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon="search"
          title={
            genre ? 'Chưa có truyện phù hợp trong thể loại này' : query ? 'Chưa tìm thấy câu chuyện phù hợp' : 'Thư viện đang chờ chương audio đầu tiên'
          }
        >
          {query
            ? 'Thử một tên truyện, tác giả hoặc từ khóa khác.'
            : (genre ? 'Thể loại này chưa có truyện đã phát hành. Bạn có thể chọn thể loại khác ở header.' : 'Các truyện có audio đã phát hành sẽ xuất hiện tại đây.')}
        </EmptyState>
      )}
    </div>
  );
}

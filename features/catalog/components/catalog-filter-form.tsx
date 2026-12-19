'use client';

import { useState, type FormEvent } from 'react';
import { Icon } from '../../../components/icons';
import { genreGroups, standardGenres } from '../domain/genres';
import { emptyFilters, filterStatuses, type CatalogFilters } from '../domain/catalog-filters';

const normalizeGenre = (name: string) => name.normalize('NFC').trim().toLocaleLowerCase('vi');
const standardNames = new Set(standardGenres.map(normalizeGenre));

type Props = {
  initial: CatalogFilters;
  genres: string[];
  onApply: (filters: CatalogFilters) => void;
  compact?: boolean;
  applyLabel?: string;
};

export function CatalogFilterForm({ initial, genres, onApply, compact = false, applyLabel = 'Lọc' }: Props) {
  const [draft, setDraft] = useState(initial);
  const seen = new Set(standardNames);
  const extras = [...genres, ...initial.genres].filter(name => {
    const key = normalizeGenre(name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => a.localeCompare(b, 'vi'));
  const sections = extras.length ? [...genreGroups, { title: 'Thể loại khác', items: extras }] : genreGroups;

  function toggle(key: 'genres' | 'statuses', value: string) {
    setDraft(previous => {
      const selected = previous[key];
      const next = selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value];
      return { ...previous, [key]: next };
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    onApply({ ...draft, query: draft.query.trim() });
  }

  return <form className={'catalog-filter-form ' + (compact ? 'is-compact' : '')} onSubmit={submit} aria-label="Bộ lọc truyện">
    <div className="catalog-filter-fields">
      <label className="catalog-filter-query">Tên truyện hoặc từ khóa
        <input type="search" aria-label="Từ khóa tìm kiếm" maxLength={300} value={draft.query}
          onChange={event => setDraft({ ...draft, query: event.target.value })} placeholder="Nhập tên truyện, tác giả…" />
      </label>
      <fieldset>
        <legend>Thể loại</legend>
        <details className="catalog-genre-picker">
          <summary>
            <span>{draft.genres.length ? 'Đã chọn ' + draft.genres.length + ' thể loại' : 'Chọn thể loại'}</span>
            <span className="catalog-genre-arrow" aria-hidden="true"><Icon name="down" size={16} /></span>
          </summary>
          <div className="catalog-genre-list">
            {sections.map(group => <section className="catalog-genre-group" key={group.title}>
              <h3>{group.title}</h3>
              {group.items.map(genre => <label key={genre}>
                <input type="checkbox" checked={draft.genres.includes(genre)} onChange={() => toggle('genres', genre)} />
                <span>{genre}</span>
              </label>)}
            </section>)}
          </div>
        </details>
        {draft.genres.length > 0 && <p>Đã chọn: {draft.genres.join(' · ')}</p>}
      </fieldset>
      <fieldset>
        <legend>Trạng thái</legend>
        <div className="catalog-filter-options">
          {Object.entries(filterStatuses).map(([value, label]) => <button key={value} type="button"
            aria-pressed={draft.statuses.includes(value)} onClick={() => toggle('statuses', value)}>{label}</button>)}
        </div>
      </fieldset>
      <label>Sắp xếp
        <select aria-label="Sắp xếp kết quả" value={draft.sort} onChange={event => setDraft({ ...draft, sort: event.target.value })}>
          <option value="relevance">Phù hợp nhất</option>
          <option value="recent">Mới cập nhật</option>
          <option value="popular">Nghe nhiều</option>
          <option value="title">Tên A–Z</option>
        </select>
      </label>
    </div>
    <div className="catalog-filter-actions">
      <button type="submit" className="button button-primary">{applyLabel}</button>
      <button type="button" className="button button-secondary" onClick={() => setDraft(emptyFilters)}>Xóa lựa chọn</button>
    </div>
  </form>;
}

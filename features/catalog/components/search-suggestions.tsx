'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../shared/api/client';
import { type Novel } from '../../novels/types';
import { Command, CommandInput, CommandItem, CommandList } from '../../../components/ui/command';

const normalize = (text: string) => text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export function SearchSuggestions({ value, onChange, label, placeholder }: {
  value: string; onChange: (value: string) => void; label: string; placeholder: string;
}) {
  const router = useRouter();
  const [focused, setFocused] = useState(false);
  const [result, setResult] = useState<{ query: string; novels: Novel[]; error: boolean } | null>(null);
  const query = value.trim();
  const open = focused && !!query;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void api<{ novels: Novel[] }>(`/api/catalog?q=${encodeURIComponent(query)}`, undefined, controller.signal)
        .then(data => { if (!controller.signal.aborted) setResult({ query, novels: data.novels.filter(n => normalize(n.title).includes(normalize(query))).slice(0, 6), error: false }); })
        .catch(() => { if (!controller.signal.aborted) setResult({ query, novels: [], error: true }); });
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, open]);
  const current = result?.query === query ? result : null;
  function navigate(url: string) { setFocused(false); router.push(url); }
  return (
    <Command className="search-suggest" shouldFilter={false}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); setFocused(false); } }}>
      <CommandInput value={value} aria-label={label} placeholder={placeholder} autoComplete="off"
        aria-expanded={open} onFocus={() => setFocused(true)}
        onValueChange={text => { onChange(text); setFocused(true); }} />
      <CommandList className="search-suggest-list" hidden={!open} aria-label="Gợi ý truyện">
        {open && <>
          <div className="search-suggest-status" role="status">
            {!current ? 'Đang tìm truyện…' : current.error ? 'Chưa tải được gợi ý. Bạn có thể thử tìm kiếm.' : current.novels.length ? 'Truyện phù hợp' : 'Không có tên truyện phù hợp'}
          </div>
          {current?.novels.map(novel => (
            <CommandItem key={novel.id} value={novel.id} className="search-suggest-item"
              onSelect={() => navigate(`/novels/${novel.id}`)}>
              {novel.coverUrl && <img src={novel.coverUrl} alt="" width={36} height={48} />}
              <span><strong>{novel.title}</strong><small>{novel.author}</small></span>
            </CommandItem>
          ))}
          <CommandItem value="all-results" className="search-suggest-item search-suggest-all"
            onSelect={() => navigate(`/search?q=${encodeURIComponent(query)}`)}>
            Tìm tất cả kết quả cho “{query}”
          </CommandItem>
        </>}
      </CommandList>
    </Command>
  );
}
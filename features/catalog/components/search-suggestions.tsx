'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../shared/api/client';
import { type Novel } from '../../novels/types';
import { Command, CommandInput, CommandItem, CommandList } from '../../../components/ui/command';

export function SearchSuggestions({ value, onChange, label, placeholder }: {
  value: string; onChange: (value: string) => void; label: string; placeholder: string;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [focused, setFocused] = useState(false);
  const [result, setResult] = useState<{ query: string; novels: Novel[]; error: boolean } | null>(null);
  const query = value.trim();
  const open = focused && !!query;
  useEffect(() => { setReady(true); }, []);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void api<{ novels: Novel[] }>(`/api/catalog?q=${encodeURIComponent(query)}`, undefined, controller.signal)
        .then(data => { if (!controller.signal.aborted) setResult({ query, novels: data.novels.slice(0, 6), error: false }); })
        .catch(() => { if (!controller.signal.aborted) setResult({ query, novels: [], error: true }); });
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, open]);
  const current = result?.query === query ? result : null;
  function navigate(url: string) { setFocused(false); router.push(url); }
  return (
    <Command className="search-suggest" shouldFilter={false}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === 'Escape') { event.preventDefault(); setFocused(false); }
        if (event.key === 'Enter' && !open) {
          event.preventDefault();
          event.currentTarget.closest('form')?.requestSubmit();
        }
      }}>
      <CommandInput value={value} aria-label={label} placeholder={placeholder} autoComplete="off" maxLength={300} disabled={!ready}
        aria-expanded={open} onFocus={() => setFocused(true)}
        onValueChange={text => { onChange(text); setFocused(true); }} />
      <CommandList className="search-suggest-list" hidden={!open} aria-label="Gợi ý truyện">
        {open && <>
          <div className="search-suggest-status" role="status">
            {!current ? 'Đang tìm truyện…' : current.error ? 'Chưa tải được gợi ý. Bạn có thể thử tìm kiếm.' : current.novels.length ? 'Truyện phù hợp' : 'Không có truyện phù hợp'}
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

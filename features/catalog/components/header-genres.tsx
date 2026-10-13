'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LayoutGrid } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useResource } from '../../../shared/hooks/use-resource';
import { type Novel } from '../../novels/types';
import { genreGroups as groups } from '../domain/genres';
const normalize = (s: string) => s.normalize('NFC').trim().toLocaleLowerCase('vi');
export function HeaderGenres() {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hover = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const { data } = useResource<{ novels: Novel[] }>('/api/catalog');
  const counts = new Map<string, number>();
  for (const novel of data?.novels || []) for (const name of new Set(novel.genres.map(normalize))) counts.set(name, (counts.get(name) || 0) + 1);
  const known = new Set(groups.flatMap(g => g.items.map(normalize)));
  const extra = [...new Set((data?.novels || []).flatMap(n => n.genres))].filter(g => !known.has(normalize(g)));
  const sections = extra.length ? [...groups, { title: 'Thể loại khác', items: extra }] : groups;
  function cancelClose() { if (timer.current) clearTimeout(timer.current); }
  function closeLater() {
    cancelClose();
    timer.current = setTimeout(() => { if (!panel.current?.contains(document.activeElement)) setOpen(false); }, 220);
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <div className="header-genres">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" className="header-genres-button"
            onPointerEnter={event => { if (event.pointerType === 'mouse') { cancelClose(); hover.current = true; setOpen(true); } }}
            onPointerLeave={closeLater}
            onPointerDown={() => { hover.current = false; }}
            onKeyDown={event => { hover.current = false; if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); } }}>
            <LayoutGrid size={17} /><span>Thể loại</span><ChevronDown size={14} />
          </button>
        </PopoverTrigger>
        <PopoverContent ref={panel} className="header-genres-panel" align="end" sideOffset={10} collisionPadding={12}
          aria-label="Danh sách thể loại truyện"
          onOpenAutoFocus={event => { if (hover.current) event.preventDefault(); }}
          onCloseAutoFocus={event => { if (hover.current) event.preventDefault(); }}
          onPointerEnter={cancelClose} onPointerLeave={closeLater}>
          <div className="header-genres-heading"><strong>Thể loại &amp; chủ đề</strong><Link href="/search" onClick={() => setOpen(false)}>Tất cả truyện →</Link></div>
          <div className="header-genres-grid">
            {sections.map(group => <section key={group.title}>
              <h2>{group.title}</h2>
              {group.items.map(name => {
                const count = counts.get(normalize(name)) || 0;
                return <Link key={name} href={`/search?genre=${encodeURIComponent(name)}`} onClick={() => setOpen(false)}
                  className={count ? 'has-stories' : ''} title={data ? `${count} truyện` : name}>
                  <span>{name}</span>{data && <small>{count}</small>}
                </Link>;
              })}
            </section>)}
          </div>
          <p className="header-genres-note">56 mục theo thể loại, chủ đề và hình thức. Số bên cạnh là số truyện hiện có.</p>
        </PopoverContent>
      </Popover>
    </div>
  );
}
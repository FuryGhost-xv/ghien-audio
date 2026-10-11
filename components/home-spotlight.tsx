'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Headphones, ArrowUpRight } from 'lucide-react';
import { api, errorMessage, type Novel, type NovelDetail } from './api';
import { Icon } from './icons';
import { usePlayer } from './player-context';
import { Cover } from './ui';

export function HomeSpotlight({ novels, loading }: { novels: Novel[]; loading: boolean }) {
  const player = usePlayer();
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const root = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(true);
  const index = Math.max(0, novels.findIndex(novel => novel.id === selected));
  const novel = novels[index];
  const sequence = novels.map(novel => novel.id).join('|');

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(preference.matches);
    sync();
    preference.addEventListener('change', sync);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.15 });
    if (root.current) observer.observe(root.current);
    return () => { preference.removeEventListener('change', sync); observer.disconnect(); };
  }, []);

  useEffect(() => {
    if (hovered || focused || reduced || busy || !inView || novels.length < 2) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) { setSelected(novels[(index + 1) % novels.length].id); setError(''); }
    }, 8000);
    return () => window.clearInterval(timer);
  }, [index, sequence, hovered, focused, reduced, busy, inView]);

  function choose(next: number) {
    setSelected(novels[(next + novels.length) % novels.length].id);
    setError('');
  }
  async function listen() {
    if (!novel || busy) return;
    setBusy(true); setError('');
    try {
      const detail = await api<NovelDetail>(`/api/novels/${novel.id}`);
      const chapter = detail.chapters.find(item => Boolean(item.audioUrl));
      if (!chapter) throw new Error('Truyện chưa có chương audio được phát hành.');
      player.play(detail.novel, chapter, detail.chapters);
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }

  return <section className={`home-spotlight ${!novel ? 'spotlight-empty' : ''}`} ref={root}
    aria-label="Truyện nổi bật" aria-roledescription="băng chuyền"
    onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
    onPointerLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <div className="spotlight-backdrops" aria-hidden="true">
      {novels.map((item, i) => <div key={item.id} className={`spotlight-backdrop ${i === index ? 'is-active' : ''}`}>
        <Cover novel={item} eager={i === 0} />
      </div>)}
    </div>
    <div className="spotlight-shade" />
    <div className="spotlight-copy" key={novel?.id || 'empty'}>
      <span className="spotlight-eyebrow"><Headphones size={15} aria-hidden="true" /> MỘT THẾ GIỚI ĐỂ LẮNG NGHE</span>
      <h1>{novel?.title || 'Nhắm mắt lại. Mở một thế giới.'}</h1>
      {novel && <div className="spotlight-facts"><span>{novel.status === 'COMPLETED' ? 'Trọn bộ' : novel.status === 'PAUSED' ? 'Tạm dừng' : 'Đang ra'}</span><span>{novel.chapterCount} chương</span><span>{novel.author || 'Ghiền Audio'}</span></div>}
      {novel && <div className="spotlight-genres">{novel.genres.slice(0, 3).map(genre => <Link key={genre} href={`/search?genre=${encodeURIComponent(genre)}`}>{genre}</Link>)}</div>}
      <p>{novel?.description || (loading ? 'Đang tìm câu chuyện dành cho bạn…' : 'Tìm một góc thật êm, để trí tưởng tượng cất lời.')}</p>
      <div className="spotlight-actions">
        {novel ? <><button type="button" className="button button-primary spotlight-listen" disabled={busy} onClick={() => void listen()}><Icon name="play" size={19} />{busy ? 'Đang mở audio…' : 'Nghe ngay'}</button><Link href={`/novels/${novel.id}`} className="spotlight-detail">Xem chi tiết <ArrowUpRight size={18} aria-hidden="true" /></Link></> : <Link href="/search" className="button button-primary">Khám phá truyện</Link>}
      </div>
      {error && <div className="spotlight-error" role="alert">{error}</div>}
    </div>
    {novels.length > 0 && <div className="spotlight-bottom">
      <div className="spotlight-pagination"><span><b>{String(index + 1).padStart(2, '0')}</b> / {String(novels.length).padStart(2, '0')}</span>{novels.length > 1 && <div><button type="button" aria-label="Truyện nổi bật trước" disabled={busy} onClick={() => choose(index - 1)}><ChevronLeft size={18} /></button><button type="button" aria-label="Truyện nổi bật tiếp theo" disabled={busy} onClick={() => choose(index + 1)}><ChevronRight size={18} /></button></div>}</div>
      <div className="spotlight-thumbnails" aria-label="Chọn truyện nổi bật">{novels.map((item, i) => <button key={item.id} type="button" className={i === index ? 'is-selected' : ''} aria-label={`Giới thiệu ${item.title}`} aria-pressed={i === index} title={item.title} disabled={busy} onClick={() => choose(i)}><Cover novel={item} /><span>{item.title}</span></button>)}</div>
    </div>}
  </section>;
}

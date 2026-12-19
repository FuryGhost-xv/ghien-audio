'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Headphones } from 'lucide-react';
import { api, errorMessage } from '../../../shared/api/client';
import { type Novel, type NovelDetail } from '../../novels/types';
import { Icon } from '../../../components/icons';
import { usePlayer } from '../../listening/components/player-context';
import { Cover } from '../../novels/components/cover';
import { hasNovelAudio, novelStatusLabel } from '../../novels/domain/novel-status';

export function HomeSpotlight({ novels, loading }: { novels: Novel[]; loading: boolean }) {
  const player = usePlayer();
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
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
  }, [index, novels, hovered, focused, reduced, busy, inView]);

  useEffect(() => { if (novel) setVisited(previous => new Set(previous).add(novel.id)); }, [novel]);

  function choose(next: number) {
    setSelected(novels[(next + novels.length) % novels.length].id);
    setError('');
  }
  async function listen() {
    if (!novel || busy || !hasNovelAudio(novel)) return;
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
        {(i === index || visited.has(item.id)) && <Cover novel={item} image="background" eager={i === index} />}
      </div>)}
    </div>
    <div className="spotlight-shade" />
    {novel && <Link prefetch={false} href={`/novels/${novel.id}`} className="spotlight-image-link" aria-label={`Xem truyện ${novel.title}`} />}
    <div className="spotlight-copy" key={novel?.id || 'empty'}>
      <span className="spotlight-eyebrow"><Headphones size={15} aria-hidden="true" /> MỘT THẾ GIỚI ĐỂ LẮNG NGHE</span>
      <h1>{novel?.title || 'Nhắm mắt lại. Mở một thế giới.'}</h1>
      {novel && <div className="spotlight-subtitle">{novel.alternativeTitle || novel.author || 'Ghiền Audio'}</div>}
      {novel && <div className="spotlight-facts"> <span>{novelStatusLabel(novel)}</span><span>{novel.chapterCount} chương</span><span>{novel.author || 'Ghiền Audio'}</span></div>}
      {novel && <div className="spotlight-genres">{novel.genres.slice(0, 3).map(genre => <Link prefetch={false} key={genre} href={`/search?genre=${encodeURIComponent(genre)}`}>{genre}</Link>)}</div>}
      <p>{novel?.description || (loading ? 'Đang tìm câu chuyện dành cho bạn…' : 'Tìm một góc thật êm, để trí tưởng tượng cất lời.')}</p>
      <div className="spotlight-actions">
        {novel ? <button type="button" className="button button-primary spotlight-listen" disabled={busy || !hasNovelAudio(novel)} onClick={() => void listen()}><Icon name="play" size={19} />{!hasNovelAudio(novel) ? novelStatusLabel(novel) : busy ? 'Đang mở audio…' : 'Nghe ngay'}</button> : <Link prefetch={false} href="/search" className="button button-primary">Khám phá truyện</Link>}
      </div>
      {error && <div className="spotlight-error" role="alert">{error}</div>}
    </div>
    {novels.length > 0 && <div className="spotlight-bottom">
      <div className="spotlight-thumbnails" aria-label="Chọn truyện nổi bật">{novels.map((item, i) => <button key={item.id} type="button" className={i === index ? 'is-selected' : ''} aria-label={`Giới thiệu ${item.title}`} aria-pressed={i === index} title={item.title} disabled={busy} onClick={() => choose(i)}><Cover novel={item} image="background" eager priority="low" /><span>{item.title}</span></button>)}</div>
    </div>}
  </section>;
}

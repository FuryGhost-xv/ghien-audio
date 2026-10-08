'use client';

import { useEffect, useRef, useState } from 'react';
import type { Novel } from './api';
import { NovelCard } from './ui';
import { Icon } from './icons';

export function RecentCarousel({ novels }: { novels: Novel[] }) {
  const rail = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [inView, setInView] = useState(false);
  const [canMove, setCanMove] = useState(false);
  function move(direction: number) {
    const el = rail.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const step = (el.firstElementChild as HTMLElement)?.offsetWidth + 20 || el.clientWidth;
    const left = direction > 0
      ? el.scrollLeft >= max - 2 ? 0 : Math.min(max, el.scrollLeft + step)
      : el.scrollLeft <= 2 ? max : Math.max(0, el.scrollLeft - step);
    el.scrollTo({ left, behavior: reduced ? 'instant' : 'smooth' });
  }
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const measure = () => setCanMove(el.scrollWidth > el.clientWidth + 2);
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const visible = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: .25 });
    visible.observe(el);
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(preference.matches);
    sync(); measure(); preference.addEventListener('change', sync);
    return () => { resize.disconnect(); visible.disconnect(); preference.removeEventListener('change', sync); };
  }, [novels.length]);
  useEffect(() => {
    if (hovered || focused || paused || reduced || !inView || !canMove) return;
    const timer = window.setInterval(() => { if (!document.hidden) move(1); }, 5000);
    return () => window.clearInterval(timer);
  }, [hovered, focused, paused, reduced, inView, canMove]);
  return <div className="recent-carousel" role="region" aria-label="Truyện mới cập nhật" aria-roledescription="băng chuyền"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setFocused(false); }}>
    {canMove && <div className="recent-carousel-controls">
      {!reduced && <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Bật tự chuyển truyện' : 'Tạm dừng tự chuyển truyện'}><Icon name={paused ? 'play' : 'pause'} size={15} /><span>{paused ? 'Tự chuyển' : 'Tạm dừng'}</span></button>}
      <button type="button" aria-label="Xem truyện trước" onClick={() => move(-1)}><Icon name="chevron" size={18} style={{ transform: 'rotate(180deg)' }} /></button>
      <button type="button" aria-label="Xem truyện tiếp theo" onClick={() => move(1)}><Icon name="chevron" size={18} /></button>
    </div>}
    <div className="recent-carousel-rail" ref={rail}>
      {novels.map((novel, index) => <div className="recent-carousel-item" key={novel.id}><NovelCard novel={novel} index={index} catalog /></div>)}
    </div>
  </div>;
}
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Novel } from '../../novels/types';
import Link from 'next/link';
import { NovelCard } from '../../novels/components/novel-card';
import { Icon } from '../../../components/icons';

export function RecentCarousel({ novels }: { novels: Novel[] }) {
  const rail = useRef<HTMLDivElement>(null);
  const desktopIndex = useRef(0);
  const [hovered, setHovered] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [inView, setInView] = useState(false);
  const [canMove, setCanMove] = useState(false);
  const move = useCallback((direction: number) => {
    const el = rail.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (matchMedia('(min-width:761px)').matches) {
      const first = el.firstElementChild as HTMLElement | null;
      if (!first) return;
      const step = first.getBoundingClientRect().width + (parseFloat(getComputedStyle(el).columnGap) || 0);
      const index = Math.round(el.scrollLeft / step);
      const last = Math.max(0, el.children.length - Math.round((el.clientWidth + (parseFloat(getComputedStyle(el).columnGap) || 0)) / step));
      desktopIndex.current = direction > 0 ? index >= last ? 0 : index + 1 : index <= 0 ? last : index - 1;
      el.scrollTo({ left: Math.min(max, desktopIndex.current * step), behavior: reduced ? 'instant' : 'smooth' });
      return;
    }
    const step = (el.firstElementChild as HTMLElement)?.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0) || el.clientWidth;
    const left = direction > 0
      ? el.scrollLeft >= max - 2 ? 0 : Math.min(max, el.scrollLeft + step)
      : el.scrollLeft <= 2 ? max : Math.max(0, el.scrollLeft - step);
    el.scrollTo({ left, behavior: reduced ? 'instant' : 'smooth' });
  }, [reduced]);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const measure = () => {
      setCanMove(el.scrollWidth > el.clientWidth + 2);
      if (!matchMedia('(min-width:761px)').matches) return;
      const first = el.firstElementChild as HTMLElement | null;
      if (!first) return;
      const step = first.getBoundingClientRect().width + (parseFloat(getComputedStyle(el).columnGap) || 0);
      desktopIndex.current = Math.min(desktopIndex.current, Math.max(0, el.children.length - Math.round((el.clientWidth + (parseFloat(getComputedStyle(el).columnGap) || 0)) / step)));
      el.scrollTo({ left: desktopIndex.current * step, behavior: 'instant' });
    };
    const rememberPosition = () => {
      if (!matchMedia('(min-width:761px)').matches) return;
      const first = el.firstElementChild as HTMLElement | null;
      if (!first) return;
      const step = first.getBoundingClientRect().width + (parseFloat(getComputedStyle(el).columnGap) || 0);
      desktopIndex.current = Math.round(el.scrollLeft / step);
    };
    el.addEventListener('scrollend', rememberPosition);
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const visible = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: .25 });
    visible.observe(el);
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(preference.matches);
    sync(); measure(); preference.addEventListener('change', sync);
    return () => { el.removeEventListener('scrollend', rememberPosition); resize.disconnect(); visible.disconnect(); preference.removeEventListener('change', sync); };
  }, [novels.length]);
  useEffect(() => {
    if (hovered || reduced || !inView || !canMove) return;
    const timer = window.setInterval(() => { if (!document.hidden) move(1); }, 5000);
    return () => window.clearInterval(timer);
  }, [hovered, reduced, inView, canMove, move]);
  return <div className="recent-carousel" role="region" aria-label="Truyện mới cập nhật" aria-roledescription="băng chuyền"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onTouchStart={() => setHovered(true)} onTouchEnd={() => setHovered(false)} onTouchCancel={() => setHovered(false)}>
    <div className="section-heading recent-carousel-heading"><div><h2>Truyện mới cập nhật</h2></div><div className="recent-carousel-actions">
    {canMove && <div className="recent-carousel-controls">
      <button type="button" aria-label="Xem truyện trước" onClick={() => move(-1)}><Icon name="chevron" size={18} style={{ transform: 'rotate(180deg)' }} /></button>
      <button type="button" aria-label="Xem truyện tiếp theo" onClick={() => move(1)}><Icon name="chevron" size={18} /></button>
    </div>}
    <Link prefetch={false} className="text-link" href="/search">Xem tất cả<Icon name="arrow" size={16} /></Link></div></div>
    <div className="recent-carousel-rail" ref={rail}>
      {novels.map((novel, index) => <div className="recent-carousel-item" key={novel.id}><NovelCard novel={novel} index={index} catalog /></div>)}
    </div>
  </div>;
}

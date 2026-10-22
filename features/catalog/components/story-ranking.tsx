'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Eye } from 'lucide-react';
import { useResource } from '../../../shared/hooks/use-resource';
import { type Novel } from '../../novels/types';
import { Cover } from '../../novels/components/cover';
import { Loading, Notice } from '../../../components/feedback';
import type { RankingData } from '../types';
export function StoryRanking({ initialData }: { initialData?: RankingData }) {
 const [period,setPeriod]=useState('month');
 const {data,loading,error,reload}=useResource<{days:number;items:{novel:Novel;listeners:number}[]}>('/api/rankings?period='+period, 0, { initialData: period === 'month' ? initialData : undefined });
 return <aside className="story-ranking" aria-label="Bảng xếp hạng truyện">
  <h2>Bảng xếp hạng</h2>
  <div className="ranking-tabs" role="group" aria-label="Khoảng thời gian xếp hạng">
   {[['month','Top Tháng'],['week','Top Tuần'],['day','Top Ngày']].map(([value,label])=><button key={value} type="button" aria-pressed={period===value} onClick={()=>setPeriod(value)}>{label}</button>)}
  </div>
  <div aria-live="polite" aria-busy={loading}>
   {error?<Notice>{error}<button onClick={reload}>Thử lại</button></Notice>:loading?<Loading/>:<ol className="ranking-list">{data?.items.map(({novel,listeners},index)=><li key={novel.id}>
    <Link prefetch={false} className="ranking-link" href={'/novels/'+novel.id}>
     <span className="ranking-number">{String(index+1).padStart(2,'0')}</span><Cover novel={novel} className="ranking-cover"/>
     <span className="ranking-copy"><strong className="ranking-title">{novel.title}</strong><span className="ranking-meta"><span>{novel.chapterCount} chương</span><span className="ranking-listeners" role="img" aria-label={`${listeners.toLocaleString('vi-VN')} người nghe`} title={`${listeners.toLocaleString('vi-VN')} người nghe`}><Eye size={14} strokeWidth={2} aria-hidden="true"/>{listeners.toLocaleString('vi-VN')}</span></span></span>
    </Link>
   </li>)}</ol>}
  </div>
 </aside>;
}

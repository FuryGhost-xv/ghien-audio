'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useResource, type Novel } from './api';
import { Cover, Loading, Notice } from './ui';
export function StoryRanking() {
 const [period,setPeriod]=useState('month');
 const {data,loading,error,reload}=useResource<{days:number;items:{novel:Novel;listeners:number}[]}>('/api/rankings?period='+period);
 return <aside className="story-ranking" aria-label="Bảng xếp hạng truyện">
  <h2>Bảng xếp hạng</h2>
  <div className="ranking-tabs" role="group" aria-label="Khoảng thời gian xếp hạng">
   {[['month','Top Tháng'],['week','Top Tuần'],['day','Top Ngày']].map(([value,label])=><button key={value} type="button" aria-pressed={period===value} onClick={()=>setPeriod(value)}>{label}</button>)}
  </div>
  <div aria-live="polite" aria-busy={loading}>
   {error?<Notice>{error}<button onClick={reload}>Thử lại</button></Notice>:loading?<Loading/>:<ol className="ranking-list">{data?.items.map(({novel,listeners},index)=><li key={novel.id}>
    <Link className="ranking-link" href={'/novels/'+novel.id}>
     <span className="ranking-number">{String(index+1).padStart(2,'0')}</span><Cover novel={novel} className="ranking-cover"/>
     <span className="ranking-copy"><strong className="ranking-title">{novel.title}</strong><span className="ranking-meta"><span>{novel.chapterCount} chương</span><span>{listeners.toLocaleString('vi-VN')} người nghe</span></span></span>
    </Link>
   </li>)}</ol>}
  </div>
  <p className="ranking-note">Theo số người nghe đã lưu tiến độ trong {period==='day'?1:period==='week'?7:30} ngày gần nhất. Đồng hạng xếp truyện cập nhật mới hơn trước.</p>
 </aside>;
}
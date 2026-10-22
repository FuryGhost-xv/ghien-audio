'use client';
import { useRef, useState } from 'react';
import { useResource } from '../../../shared/hooks/use-resource';
import { type Novel } from '../../novels/types';
import { EmptyState, Loading, Notice } from '../../../components/feedback';
import { NovelCard } from '../../novels/components/novel-card';
type CatalogPage = { novels:Novel[]; page:number; pages:number; total:number; pageSize:number; offset:number };
export function AllNovels({ initialData }: { initialData?: CatalogPage }) {
 const [requested,setRequested]=useState(1);
 const heading=useRef<HTMLHeadingElement>(null);
 const {data,loading,error,reload}=useResource<CatalogPage>('/api/catalog/all?page='+requested, 0, { initialData: requested === 1 ? initialData : undefined });
 const current=data?.page||1, pages=data?.pages||1;
 const numbers=Array.from({length:Math.min(5,pages)},(_,i)=>Math.max(1,Math.min(current-2,pages-4))+i);
 const links=[...new Set([1,...numbers,pages])];
 function changePage(page:number){setRequested(page);heading.current?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});heading.current?.focus({preventScroll:true});}
 return <section id="all-stories" className="content-section home-catalog all-novels" aria-label="Tất cả truyện" aria-busy={loading}>
  <h2 ref={heading} tabIndex={-1} className="all-novels-heading">Tất cả truyện</h2>
  {error?<Notice>{error} <button className="text-button" onClick={reload}>Thử lại</button></Notice>:loading?<Loading/>:data?.novels.length?<div className="catalog-grid all-novels-grid">{data.novels.map((novel,index)=><NovelCard key={novel.id} novel={novel} index={data.offset+index} catalog/>)}</div>:<EmptyState title="Kho truyện đang được cập nhật">Truyện đã xuất bản sẽ hiển thị tại đây.</EmptyState>}
  {data&&data.total>0&&<nav className="catalog-pagination" aria-label="Phân trang tất cả truyện">
   <button disabled={loading||current===1} onClick={()=>changePage(current-1)}>Trước</button>
   {links.map((page,index)=><span className="catalog-page-entry" key={page}>{index>0&&page-links[index-1]>1&&<span aria-hidden="true">…</span>}<button aria-label={`Trang ${page}`} aria-current={page===current?'page':undefined} disabled={loading} onClick={()=>changePage(page)}>{page}</button></span>)}
   <button disabled={loading||current===pages} onClick={()=>changePage(current+1)}>Sau</button>
  </nav>}
 </section>;
}
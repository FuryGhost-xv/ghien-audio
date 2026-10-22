'use client';
import {useRouter} from 'next/navigation';
import {useResource} from '../../../shared/hooks/use-resource';
import {EmptyState,Loading,Notice} from '../../../components/feedback';
import {NovelCard} from '../../novels/components/novel-card';
import {CatalogFilterForm} from './catalog-filter-form';
import {filterCatalog,catalogFilterParams,filterStatuses,type CatalogFilters} from '../domain/catalog-filters';
import type {CatalogData} from '../types';
export function SearchView({initialData,filters,browseGenres=false}:{initialData?:CatalogData|null;filters:CatalogFilters;browseGenres?:boolean}){
 const router=useRouter();
 const resource=useResource<CatalogData>('/api/catalog',0,{initialData});
 const novels=filterCatalog(resource.data?.novels||[],filters);
 const genres=[...new Set((resource.data?.novels||[]).flatMap(n=>n.genres))];
 const key=catalogFilterParams(filters).toString();
 const summary=[...filters.genres,...filters.statuses.map(s=>filterStatuses[s as keyof typeof filterStatuses])];
 return <div className="page-stack"><header className="page-heading"><span className="eyebrow">KHÁM PHÁ KHO TRUYỆN</span><h1>{browseGenres?'Thể loại':'Tìm câu chuyện của bạn'}</h1><p>Kết hợp từ khóa, thể loại và trạng thái để chọn truyện phù hợp.</p></header>
  <CatalogFilterForm key={key} initial={filters} genres={genres} onApply={next=>{const params=catalogFilterParams(next);router.push('/search'+(params.size?'?'+params:''));}}/>
  <div className="results-heading"><h2>{filters.query?'Kết quả cho “'+filters.query+'”':'Kết quả lọc'}<span>{resource.loading?'':novels.length+' truyện'}</span></h2></div>
  <p className="catalog-applied-filters">Đang áp dụng: {summary.length?summary.join(' · '):'Tất cả thể loại và trạng thái'}</p>
  {resource.loading?<Loading/>:resource.error?<Notice>{resource.error}<button className="text-button" onClick={resource.reload}>Thử lại</button></Notice>:novels.length?<div className="novel-grid" data-testid="search-results">{novels.map((novel,index)=><NovelCard key={novel.id} novel={novel} index={index}/>)}</div>:<EmptyState icon="search" title="Chưa tìm thấy truyện phù hợp">Thử bỏ bớt điều kiện hoặc thay đổi từ khóa, rồi bấm Lọc.</EmptyState>}
 </div>;
}

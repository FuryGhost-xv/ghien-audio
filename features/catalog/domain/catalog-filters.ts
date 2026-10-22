import type { Novel } from '../../novels/types';
import { hasNovelAudio, audioReleaseStatus } from '../../novels/domain/novel-status';
export const filterStatuses = {ONGOING:'Đang cập nhật',COMPLETED:'Trọn bộ',UPCOMING:'Sắp ra mắt'} as const;
export type CatalogFilters = {query:string;genres:string[];statuses:string[];sort:string};
export const emptyFilters: CatalogFilters = {query:'',genres:[],statuses:[],sort:'relevance'};
export const normalizeSearch = (value:string) => value.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/\s+/g,' ');
const filterStatus=(value:string)=>value==='UPDATING'?'ONGOING':value;
export function parseCatalogFilters(params:URLSearchParams):CatalogFilters {
 return {query:(params.get('q')||'').trim().slice(0,300),genres:[...new Set(params.getAll('genre').map(v=>v.trim()).filter(Boolean))],statuses:[...new Set(params.getAll('status').map(filterStatus).filter(v=>Object.hasOwn(filterStatuses,v)))],sort:['relevance','recent','popular','title'].includes(params.get('sort')||'')?params.get('sort')!:'relevance'};
}
export function catalogFilterParams(filters:CatalogFilters):URLSearchParams {
 const params=new URLSearchParams();if(filters.query.trim())params.set('q',filters.query.trim());
 filters.genres.forEach(v=>params.append('genre',v));filters.statuses.forEach(v=>params.append('status',v));
 if(filters.sort!=='relevance')params.set('sort',filters.sort);return params;
}
export function titleMatchScore(novel:Novel,query:string):number {
 const term=normalizeSearch(query);if(!term)return 0;
 const title=normalizeSearch(novel.title),alternative=normalizeSearch(novel.alternativeTitle||'');
 if(title===term)return 6;if(alternative===term)return 5;if(title.startsWith(term))return 4;
 if(title.includes(term))return 3;if(alternative.includes(term))return 2;
 return normalizeSearch([novel.author,...novel.genres,...novel.tags].join(' ')).includes(term)?1:0;
}
export function filterCatalog(novels:Novel[],filters:CatalogFilters):Novel[]{
 const selected=filters.genres.map(normalizeSearch),statuses=filters.statuses.map(filterStatus);
 return novels.map(novel=>({novel,score:titleMatchScore(novel,filters.query)})).filter(({novel,score})=>{
  const status=hasNovelAudio(novel)?novel.status:audioReleaseStatus(novel);
  return (!filters.query.trim()||score>0)&&selected.every(g=>novel.genres.some(value=>normalizeSearch(value)===g))&&(!statuses.length||statuses.includes(filterStatus(status)));
 }).sort((a,b)=>{
  if(a.score!==b.score)return b.score-a.score;
  if(filters.sort==='title')return a.novel.title.localeCompare(b.novel.title,'vi')||a.novel.id.localeCompare(b.novel.id);
  if(filters.sort==='popular'&&a.novel.listeningCount!==b.novel.listeningCount)return b.novel.listeningCount-a.novel.listeningCount;
  return (b.novel.updatedAt||'').localeCompare(a.novel.updatedAt||'')||a.novel.title.localeCompare(b.novel.title,'vi')||a.novel.id.localeCompare(b.novel.id);
 }).map(item=>item.novel);
}

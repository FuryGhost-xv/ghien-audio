import {describe,it,expect} from 'vitest';
import {emptyFilters,parseCatalogFilters,catalogFilterParams,filterCatalog,normalizeSearch} from '../../features/catalog/domain/catalog-filters';
import type {Novel} from '../../features/novels/types';
const base:Novel={id:'a',title:'Bình Minh',author:'Tác giả',description:'',sourceLanguage:'vi',genres:['Tiên hiệp','Phiêu lưu'],tags:[],status:'ONGOING',chapterCount:1000,audioChapterCount:1,totalDurationSeconds:1,listeningCount:0,followers:0};
const stories=[{...base,id:'author',title:'Một truyện khác',author:'Bình Minh',listeningCount:99999},{...base,id:'partial',title:'Bình Minh Phương Xa',chapterCount:50,status:'COMPLETED'},base,{...base,id:'genre',title:'Truyện đơn thể loại',genres:['Tiên hiệp']},{...base,id:'upcoming',title:'Sắp ra mắt',audioChapterCount:0,audioReleaseStatus:'UPCOMING' as const}];
describe('combined catalog filters',()=>{
 it('keeps query bounds and empty URLs consistent for every search form',()=>{
  expect(catalogFilterParams({...emptyFilters,query:'   '}).toString()).toBe('');
  expect(catalogFilterParams({...emptyFilters,query:'  Bình Minh  '}).get('q')).toBe('Bình Minh');
  expect(catalogFilterParams({...emptyFilters,query:'a'.repeat(301)}).get('q')).toHaveLength(300);
  expect(parseCatalogFilters(new URLSearchParams('q='+'a'.repeat(301))).query).toHaveLength(300);
 });
 it('ignores removed PAUSED filters in old URLs',()=>{const filters=parseCatalogFilters(new URLSearchParams('status=PAUSED&status=COMPLETED'));expect(filters.statuses).toEqual(['COMPLETED']);expect(catalogFilterParams(filters).getAll('status')).toEqual(['COMPLETED']);});
 it('normalizes Vietnamese and whitespace',()=>{expect(normalizeSearch('  ĐƯỜNG   SÁNG  ')).toBe('duong sang');});
 it('ranks exact title above prefix and author even with popular sorting',()=>{expect(filterCatalog(stories,{...emptyFilters,query:'binh minh',sort:'popular'}).map(n=>n.id)).toEqual(['a','partial','author']);});
 it('combines all genres with any selected status',()=>{expect(filterCatalog(stories,{...emptyFilters,genres:['tiên hiệp','PHIÊU LƯU'],statuses:['ONGOING','COMPLETED']}).map(n=>n.id).sort()).toEqual(['a','author','partial']);});
 it('groups ongoing audio and updating releases without including upcoming',()=>{
  const updating={...base,id:'updating',chapterCount:0,audioChapterCount:0,audioReleaseStatus:'UPDATING' as const};
  for(const status of ['ONGOING','UPDATING'])expect(filterCatalog([base,updating,stories[4]],{...emptyFilters,statuses:[status]}).map(n=>n.id).sort()).toEqual(['a','updating']);
 });
 it('keeps upcoming as a separate status',()=>{expect(filterCatalog(stories,{...emptyFilters,statuses:['UPCOMING']}).map(n=>n.id)).toEqual(['upcoming']);});
 it('roundtrips filters and normalizes old updating URLs',()=>{
  const filters={...emptyFilters,query:'Bình Minh',genres:['Tiên hiệp','Phiêu lưu'],statuses:['ONGOING','COMPLETED'],sort:'popular'};
  expect(parseCatalogFilters(catalogFilterParams(filters))).toEqual(filters);
  expect(parseCatalogFilters(new URLSearchParams('status=UPDATING&status=ONGOING&genre=Tiên+hiệp'))).toMatchObject({statuses:['ONGOING'],genres:['Tiên hiệp']});
 });
 it('ignores removed chapter limits even in old URLs',()=>{
  const filters=parseCatalogFilters(new URLSearchParams('minChapters=99999&maxChapters=0'));
  expect(filters).toEqual(emptyFilters);expect(catalogFilterParams(filters).toString()).toBe('');expect(filterCatalog(stories,filters)).toHaveLength(stories.length);
 });
 it('ignores invalid status/sort and never mutates input on empty results',()=>{expect(parseCatalogFilters(new URLSearchParams('status=toString&sort=bad'))).toEqual(emptyFilters);const before=stories.map(n=>n.id);expect(filterCatalog(stories,{...emptyFilters,query:'không tồn tại'})).toEqual([]);expect(stories.map(n=>n.id)).toEqual(before);});
});

import type {Metadata} from 'next';
import {SearchView} from '../../features/catalog/components/search';
import {readCatalog} from '../../features/catalog/server/read-model';
import {parseCatalogFilters} from '../../features/catalog/domain/catalog-filters';
import {catalogStore} from '../../db/storage';
import {ensureCompactData} from '../../db/compact-data';
export const metadata:Metadata={title:'Khám phá truyện audio'};
export default async function SearchPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=await searchParams,search=new URLSearchParams();
 for(const [key,value] of Object.entries(params)){if(Array.isArray(value))value.forEach(v=>search.append(key,v));else if(value!==undefined)search.set(key,value);}
 let initialData=null;try{const {db,audio}=catalogStore();await ensureCompactData(db);initialData=await readCatalog(db,audio);}catch{}
 return <SearchView initialData={initialData} filters={parseCatalogFilters(search)} browseGenres={search.get('browse')==='genres'}/>;
}

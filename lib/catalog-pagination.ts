export const CATALOG_PAGE_SIZE = 36;
export function catalogPage(total: number, requested: number) {
 const pages=Math.max(1,Math.ceil(total/CATALOG_PAGE_SIZE));
 const page=Math.min(pages,Math.max(1,Number.isSafeInteger(requested)?requested:1));
 return {page,pages,total,pageSize:CATALOG_PAGE_SIZE,offset:(page-1)*CATALOG_PAGE_SIZE};
}
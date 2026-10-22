import {test,expect,type Page} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 if(baseURL!=='http://127.0.0.1:3011')throw Error('Local QA only');
 await page.route('**/*',route=>{const url=new URL(route.request().url());return url.protocol.startsWith('http')&&url.origin!==baseURL?route.abort():route.continue();});
 await page.emulateMedia({reducedMotion:'reduce'});
});
async function aligned(page:Page,columns:number){
 await expect.poll(()=>page.locator('.recent-carousel-rail').evaluate((el,columns)=>{
  const rail=el.getBoundingClientRect();const cards=Array.from(el.children).map(c=>c.getBoundingClientRect());
  const visible=cards.filter(c=>c.left>=rail.left-1&&c.right<=rail.right+1);
  const partial=cards.filter(c=>c.right>rail.left+1&&c.left<rail.right-1&&!visible.includes(c));
  return visible.length===columns&&partial.length===0&&Math.abs(visible[0].left-rail.left)<1.1&&Math.abs(visible.at(-1)!.right-rail.right)<1.1;
 },columns)).toBe(true);
}
async function desktopColumns(page:Page){
 return page.locator('.all-novels-grid').evaluate(el=>{
  const container=el.closest('.home-page')!;
  return container.getBoundingClientRect().width<=1099?getComputedStyle(el).gridTemplateColumns.split(' ').length:7;
 });
}
test('E-RECENT-DESKTOP: follows catalog columns on compact layouts and keeps seven on wide layouts',async({page},info)=>{
 test.skip(info.project.name!=='desktop','Desktop only');test.setTimeout(60000);
 await page.goto('/');await expect(page.locator('.recent-carousel-item')).toHaveCount(8);
 const observed=new Set<number>();
 for(const width of [761,820,1024,1280,1366,1440,1536,1920]){
  await page.setViewportSize({width,height:1000});const columns=await desktopColumns(page);observed.add(columns);await aligned(page,columns);
  const rail=page.locator('.recent-carousel-rail');await rail.evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));await aligned(page,columns);
  await expect(page.locator('.recent-carousel .catalog-chapters').first()).toBeHidden();await expect(page.locator('.recent-carousel .card-chapter-count').first()).toContainText('chương');
  // Previous from the first position wraps to the last complete group.
  await page.getByRole('button',{name:'Xem truyện trước',exact:true}).click();await aligned(page,columns);
  await expect.poll(()=>rail.evaluate(el=>Math.abs(el.scrollLeft-(el.scrollWidth-el.clientWidth)))).toBeLessThan(1);
  await page.getByRole('button',{name:'Xem truyện tiếp theo',exact:true}).click();await aligned(page,columns);expect(await rail.evaluate(el=>el.scrollLeft)).toBeLessThan(1);
  // Leave the rail scrolled for the next resize.
  await page.getByRole('button',{name:'Xem truyện tiếp theo',exact:true}).click();await aligned(page,columns);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  if(columns===4)await page.locator('.recent-carousel').screenshot({path:'outputs/recent-four-desktop.png'});
 }
 expect(observed.has(4)).toBe(true);expect(observed.has(5)).toBe(true);expect(observed.has(7)).toBe(true);
 await page.setViewportSize({width:1024,height:1000});await aligned(page,await desktopColumns(page));
 await page.locator('.sidebar-edge-toggle').click();await page.mouse.move(900,800);await aligned(page,await desktopColumns(page));
 await page.emulateMedia({reducedMotion:'no-preference'});await page.locator('.recent-carousel').hover();
 const rail=page.locator('.recent-carousel-rail');await rail.evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));await aligned(page,await desktopColumns(page));
 const target=await rail.evaluate(el=>el.scrollWidth-el.clientWidth);
 await page.getByRole('button',{name:'Xem truyện trước',exact:true}).click();await expect.poll(()=>rail.evaluate((el,target)=>Math.abs(el.scrollLeft-target),target)).toBeLessThan(1);await aligned(page,await desktopColumns(page));
});
test('E-RECENT-MOBILE: preserves three columns and chapter label',async({page},info)=>{
 test.skip(info.project.name!=='mobile','Phone regression');await page.goto('/');
 for(const width of [320,390,430,760]){
  await page.setViewportSize({width,height:844});await page.locator('.recent-carousel-rail').evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));await aligned(page,3);
  await expect(page.locator('.recent-carousel .catalog-chapters').first()).toBeVisible();
 }
 await page.setViewportSize({width:390,height:844});await page.locator('.recent-carousel').screenshot({path:'outputs/recent-three-mobile.png'});
});

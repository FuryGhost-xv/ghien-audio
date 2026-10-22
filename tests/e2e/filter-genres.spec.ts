import {test,expect} from '@playwright/test';
import {standardGenres} from '../../features/catalog/domain/genres';
test.beforeEach(async({page,baseURL})=>{
 if(baseURL!=='http://127.0.0.1:3011')throw Error('Local QA only');
 await page.route('**/*',route=>{const url=new URL(route.request().url());return url.protocol.startsWith('http')&&url.origin!==baseURL?route.abort():route.continue();});
});
test('E-GENRES: full header taxonomy, grouped grid and uniform typography',async({page},info)=>{
 await page.goto('/search?status=PAUSED');const form=page.getByRole('form',{name:'Bộ lọc truyện'}),picker=form.locator('.catalog-genre-picker');
 await expect(form.locator('.catalog-filter-options button')).toHaveText(['Đang cập nhật','Trọn bộ','Sắp ra mắt']);
 await expect(form.getByRole('button',{name:'Tạm dừng',exact:true})).toHaveCount(0);
 await expect(picker.getByRole('checkbox')).toHaveCount(0);await picker.locator('summary').click();
 await expect(picker.getByRole('checkbox')).toHaveCount(56);await expect(picker.locator('.catalog-genre-group')).toHaveCount(8);
 for(const name of standardGenres)await expect(picker.getByRole('checkbox',{name,exact:true})).toHaveCount(1);
 const layout=await picker.locator('.catalog-genre-list').evaluate(el=>({columns:getComputedStyle(el).gridTemplateColumns.split(' ').length,rows:new Set(Array.from(el.children).map(c=>Math.round(c.getBoundingClientRect().top))).size}));
 expect(layout.columns).toBe(info.project.name==='desktop'?4:2);expect(layout.rows).toBe(info.project.name==='desktop'?2:4);
 const fonts=await form.evaluate(el=>Array.from(el.querySelectorAll('input:not([type="checkbox"]), select, button, legend, summary, p, label, h3, .catalog-filter-actions > span')).map(node=>{const css=getComputedStyle(node);return {size:css.fontSize,family:css.fontFamily};}));
 expect([...new Set(fonts.map(f=>f.size))]).toEqual(['14px']);expect(new Set(fonts.map(f=>f.family)).size).toBe(1);
 await picker.getByRole('checkbox',{name:'Kiếm hiệp',exact:true}).check();await picker.getByRole('checkbox',{name:'Truyện sáng tác',exact:true}).check();await expect(page).toHaveURL(/status=PAUSED/);
 await picker.locator('summary').click();await expect(picker.locator('summary')).toContainText('2 thể loại');await picker.locator('summary').click();await expect(picker.getByRole('checkbox',{name:'Truyện sáng tác',exact:true})).toBeChecked();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await picker.locator('.catalog-genre-list').evaluate(el=>el.scrollTop=0);await picker.screenshot({path:'outputs/grouped-genres-'+info.project.name+'.png'});
 await form.getByRole('button',{name:'Lọc',exact:true}).click();await expect(page.getByRole('heading',{name:'Chưa tìm thấy truyện phù hợp',exact:true})).toBeVisible();
 expect(new URL(page.url()).searchParams.getAll('genre')).toEqual(['Kiếm hiệp','Truyện sáng tác']);
});

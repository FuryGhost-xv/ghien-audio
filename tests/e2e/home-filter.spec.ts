import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 if(baseURL!=='http://127.0.0.1:3011')throw Error('Only local QA is allowed.');
 await page.route('**/*',route=>{const url=new URL(route.request().url());return url.protocol.startsWith('http')&&url.origin!==baseURL?route.abort():route.continue();});
});

test('E-HOME-FILTER: draft preserves homepage; submit transports combined selections',async({page},info)=>{
 test.skip(info.project.name!=='desktop','Mobile uses dock filter');await page.goto('/');await page.locator('.home-filter-panel summary').first().click();
 const form=page.locator('.home-filter-panel').getByRole('form',{name:'Bộ lọc truyện'});
 const recent=await page.locator('.recent-carousel .novel-card-title').allTextContents(),all=await page.locator('.all-novels-grid .novel-card-title').allTextContents();
 await expect(form.getByRole('spinbutton')).toHaveCount(0);await form.getByLabel('Từ khóa tìm kiếm').fill('binh minh');await form.locator('.catalog-genre-picker summary').click();
 await form.getByRole('checkbox',{name:'Tiên hiệp',exact:true}).check();await form.getByRole('checkbox',{name:'Phiêu lưu',exact:true}).check();await form.getByRole('button',{name:'Đang cập nhật',exact:true}).click();await form.getByRole('button',{name:'Trọn bộ',exact:true}).click();await form.getByLabel('Sắp xếp kết quả').selectOption('popular');
 expect(await page.locator('.recent-carousel .novel-card-title').allTextContents()).toEqual(recent);expect(await page.locator('.all-novels-grid .novel-card-title').allTextContents()).toEqual(all);await expect(page).toHaveURL('http://127.0.0.1:3011/');
 await form.locator('.catalog-genre-picker summary').click();await form.screenshot({path:'outputs/compact-home-filter.png'});await form.getByLabel('Từ khóa tìm kiếm').press('Enter');await expect(page).toHaveURL(/q=binh/);
 const params=new URL(page.url()).searchParams;expect(params.getAll('genre')).toEqual(['Tiên hiệp','Phiêu lưu']);expect(params.getAll('status')).toEqual(['ONGOING','COMPLETED']);expect(params.has('minChapters')).toBe(false);
 await expect(page.getByTestId('search-results').locator('.novel-card')).toHaveCount(2);await expect(page.getByTestId('search-results').locator('.novel-card').first().getByRole('link',{name:'Bình Minh',exact:true})).toBeVisible();
});

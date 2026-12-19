import {test,expect} from '@playwright/test';
test.beforeEach(async({page,baseURL})=>{
 if(baseURL!=='http://127.0.0.1:3011')throw Error('Only local QA is allowed.');
 await page.route('**/*',route=>{const url=new URL(route.request().url());return url.protocol.startsWith('http')&&url.origin!==baseURL?route.abort():route.continue();});
});

test('E-FILTER: collapsed multiselect, apply, reset and history',async({page},info)=>{
 await page.goto('/search');const form=page.getByRole('form',{name:'Bộ lọc truyện'}),results=page.getByTestId('search-results');
 const count=await results.locator('.novel-card').count();
 await expect(form.getByRole('spinbutton')).toHaveCount(0);await expect(form.getByRole('button',{name:'Đang ra',exact:true})).toHaveCount(0);
 await expect(form.getByRole('button',{name:'Đang cập nhật',exact:true})).toHaveCount(1);
 await expect(form.getByRole('checkbox',{name:'Tiên hiệp',exact:true})).not.toBeVisible();
 await form.locator('.catalog-genre-picker summary').focus();await page.keyboard.press('Enter');
 await form.getByRole('checkbox',{name:'Tiên hiệp',exact:true}).check();await form.getByRole('checkbox',{name:'Phiêu lưu',exact:true}).check();
 await form.locator('.catalog-genre-picker summary').click();await expect(form.locator('.catalog-genre-picker summary')).toContainText('2 thể loại');
 await expect(form.getByRole('checkbox',{name:'Tiên hiệp',exact:true})).not.toBeVisible();
 await form.getByRole('button',{name:'Đang cập nhật',exact:true}).click();await form.getByRole('button',{name:'Trọn bộ',exact:true}).click();await form.getByLabel('Sắp xếp kết quả').selectOption('popular');
 await expect(page).toHaveURL(/\/search$/);await expect(results.locator('.novel-card')).toHaveCount(count);
 await form.getByRole('button',{name:'Lọc',exact:true}).click();await expect(results.locator('.novel-card')).toHaveCount(2);
 expect(new URL(page.url()).searchParams.getAll('genre')).toHaveLength(2);expect(new URL(page.url()).searchParams.has('minChapters')).toBe(false);
 await page.reload();await expect(results.locator('.novel-card')).toHaveCount(2);await form.locator('.catalog-genre-picker summary').click();await expect(form.getByRole('checkbox',{name:'Phiêu lưu',exact:true})).toBeChecked();
 await form.getByRole('button',{name:'Xóa lựa chọn',exact:true}).click();await expect(form.getByRole('checkbox',{name:'Phiêu lưu',exact:true})).not.toBeChecked();await expect(results.locator('.novel-card')).toHaveCount(2);
 await form.getByLabel('Từ khóa tìm kiếm').fill('binh minh');await form.getByLabel('Sắp xếp kết quả').selectOption('popular');await form.getByRole('button',{name:'Lọc',exact:true}).click();await expect(page).toHaveURL(/q=binh/);await expect(results.locator('.novel-card')).toHaveCount(4);await expect(results.locator('.novel-card').first().getByRole('link',{name:'Bình Minh',exact:true})).toBeVisible();
 await page.goBack();await expect(results.locator('.novel-card')).toHaveCount(2);await form.locator('.catalog-genre-picker summary').click();await expect(form.getByRole('checkbox',{name:'Phiêu lưu',exact:true})).toBeChecked();
 await form.getByLabel('Từ khóa tìm kiếm').fill('không tồn tại');await form.getByRole('button',{name:'Lọc',exact:true}).click();await expect(page.getByRole('heading',{name:'Chưa tìm thấy truyện phù hợp',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await form.screenshot({path:'outputs/compact-filters-'+info.project.name+'.png'});
 await page.goto('/search?minChapters=99999&maxChapters=0&status=UPDATING');await expect(form.getByRole('button',{name:'Đang cập nhật',exact:true})).toHaveAttribute('aria-pressed','true');await expect(results.locator('.novel-card').first()).toBeVisible();
 await form.getByRole('button',{name:'Lọc',exact:true}).click();await expect(page).toHaveURL(/status=ONGOING/);expect(new URL(page.url()).searchParams.has('minChapters')).toBe(false);
});
test('E-FILTER-MOBILE: dialog discards draft on close and applies multiple genres',async({page},info)=>{
 test.skip(info.project.name!=='mobile','Mobile dock only');await page.goto('/search?genre=Tiên+hiệp');const before=page.url();
 await page.getByRole('button',{name:'Lọc truyện',exact:true}).click();const dialog=page.getByRole('dialog');
 await dialog.locator('.catalog-genre-picker summary').click();await expect(dialog.getByRole('checkbox',{name:'Tiên hiệp',exact:true})).toBeChecked();await dialog.getByRole('checkbox',{name:'Phiêu lưu',exact:true}).check();await expect(page).toHaveURL(before);
 await dialog.getByRole('button',{name:'Đóng bộ lọc'}).click();await page.getByRole('button',{name:'Lọc truyện',exact:true}).click();await dialog.locator('.catalog-genre-picker summary').click();await expect(dialog.getByRole('checkbox',{name:'Phiêu lưu',exact:true})).not.toBeChecked();
 await dialog.getByRole('checkbox',{name:'Phiêu lưu',exact:true}).check();await dialog.getByRole('button',{name:'Đang cập nhật',exact:true}).click();await dialog.getByRole('button',{name:'Lọc',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(page.getByTestId('search-results').locator('.novel-card')).toHaveCount(1);
 await page.getByRole('button',{name:'Lọc truyện',exact:true}).click();await dialog.locator('.catalog-genre-picker summary').click();await expect(dialog.getByRole('checkbox',{name:'Phiêu lưu',exact:true})).toBeChecked();await page.screenshot({path:'outputs/compact-filter-mobile-dialog.png'});
});

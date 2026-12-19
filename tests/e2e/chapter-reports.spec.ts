import {test,expect} from '@playwright/test';
import type {ReportPage} from '../../features/chapter-reports/types';
const novel='10000000-0000-4000-8000-000000000003';
const chapter='20000000-0000-4000-8000-000000000003';
test.beforeEach(async({page,baseURL})=>{
 if(baseURL!=='http://127.0.0.1:3011')throw Error('Report writes only target disposable local QA.');
 await page.route('**/*',route=>{const url=new URL(route.request().url());return url.protocol.startsWith('http')&&url.origin!==baseURL?route.abort():route.continue();});
});
test('E-REPORT: guest login prompt, submission/retry/cap and admin resolution',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const playChapter=page.getByRole('button',{name:'Phát chương 1: MP3 im lặng',exact:true});
 const pauseChapter=page.getByRole('button',{name:'Tạm dừng chương 1: MP3 im lặng',exact:true});
 const report=page.locator('.global-player').getByRole('button',{name:'Báo lỗi chương 1',exact:true});
 await page.goto('/novels/'+novel);
 await expect(page.getByRole('button',{name:'Báo lỗi chương 1',exact:true})).toHaveCount(0);
 await playChapter.click();
 await report.click();
 await expect(page.getByRole('dialog')).toContainText('Đăng nhập để gửi báo lỗi');
 await page.getByRole('dialog').getByRole('link',{name:'Đăng nhập',exact:true}).click();
 await page.getByLabel('Email',{exact:true}).fill('qa-admin@example.invalid');
 await page.getByLabel('Mật khẩu',{exact:true}).fill('QA-Local-Only-2026!');
 await page.locator('button.auth-submit').click();
 await expect(page.getByRole('button', { name: /^Menu tài khoản của / })).toBeVisible();
 // Reset resolution only; existing rows must survive and continue occupying slots.
 const saved=await page.evaluate(async()=>await (await fetch('/api/admin/chapter-reports?status=resolved')).json()) as ReportPage;
 expect(saved).toHaveProperty('items');
 for(const row of saved.items)if(row.chapterId===chapter)await page.evaluate(async data=>fetch('/api/admin/chapter-reports',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}).then(r=>r.status),{chapterId:chapter,slot:row.slot,resolved:false});
 await page.goto('/novels/'+novel);
 await playChapter.click();
 await pauseChapter.click();
 await report.click();
 await page.getByLabel('Mô tả thêm (không bắt buộc)').fill('Kiểm thử lỗi ở phút 12:30');
 await page.route('**/api/chapter-reports',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{message:'Lỗi kiểm thử, thử lại'}})}),{times:1});
 await page.getByRole('button',{name:'Gửi báo lỗi',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('Lỗi kiểm thử, thử lại');
 await expect(page.getByLabel('Mô tả thêm (không bắt buộc)')).toHaveValue('Kiểm thử lỗi ở phút 12:30');
 await page.screenshot({path:'outputs/report-dialog-'+info.project.name+'.png'});
 for(let i=0;i<4;i++){
  if(i)await report.click();
  const response=page.waitForResponse(r=>r.url().endsWith('/api/chapter-reports')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Gửi báo lỗi',exact:true}).click();expect((await response).status()).toBe(200);
  await expect(page.getByRole('dialog')).toContainText('Đã gửi báo lỗi thành công');
  await page.getByRole('button',{name:'Đóng',exact:true}).click();
 }
 const parallel=await page.evaluate(async chapterId=>Promise.all(Array.from({length:12},()=>fetch('/api/chapter-reports',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chapterId,reason:'OTHER',details:'discarded parallel request'})}).then(r=>r.status))),chapter);
 expect(parallel.every(status=>status===200)).toBe(true);
 const list=await page.evaluate(async()=>await (await fetch('/api/admin/chapter-reports')).json()) as ReportPage;
 expect(list.items.filter((row:{chapterId:string})=>row.chapterId===chapter)).toHaveLength(3);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 // Existing audio control remains independent of the report action.
 await playChapter.click();
 await expect.poll(()=>page.getByTestId('global-audio').evaluate((audio:HTMLAudioElement)=>!audio.paused&&audio.currentTime>0)).toBe(true);
 await pauseChapter.click();
 await page.goto('/admin');await page.getByRole('tab',{name:'Báo lỗi chương',exact:true}).click();
 await expect(page.locator('.chapter-report-inbox li')).toHaveCount(3);
 await page.locator('.chapter-report-inbox').getByRole('button',{name:'Đánh dấu đã xử lý',exact:true}).first().click();
 await expect(page.locator('.chapter-report-inbox li')).toHaveCount(2);
 await page.getByRole('combobox',{name:'Trạng thái',exact:true}).selectOption('resolved');
 await expect(page.locator('.chapter-report-inbox li')).toHaveCount(1);
 await page.getByRole('button',{name:'Mở lại',exact:true}).click();
 await expect(page.getByText('Chưa có báo lỗi đã xử lý',{exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Trạng thái',exact:true}).selectOption('pending');
 await expect(page.locator('.chapter-report-inbox li')).toHaveCount(3);
 await page.screenshot({path:'outputs/report-admin-'+info.project.name+'.png',fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});

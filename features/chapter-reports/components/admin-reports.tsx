'use client';
import Link from 'next/link';
import {useState} from 'react';
import {useResource} from '../../../shared/hooks/use-resource';
import {api,errorMessage} from '../../../shared/api/client';
import {Notice,Loading,EmptyState} from '../../../components/feedback';
import {reportReasons,type ReportPage,type ChapterReport} from '../types';

export function AdminChapterReports(){
 const [status,setStatus]=useState('pending'),[page,setPage]=useState(1),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const resource=useResource<ReportPage>('/api/admin/chapter-reports?status='+status+'&page='+page);
 async function resolve(report:ChapterReport){setBusy(report.chapterId+report.slot);setError('');try{await api('/api/admin/chapter-reports',{chapterId:report.chapterId,slot:report.slot,resolved:!report.resolvedAt});resource.reload();}catch(cause){setError(errorMessage(cause));}finally{setBusy('');}}
 return <section className="panel cloud-admin-panel"><div className="cloud-admin-section-heading"><h2>Báo lỗi chương</h2><button className="button button-secondary" onClick={resource.reload} disabled={resource.loading}>Làm mới</button></div>
  <p>Tối đa 3 báo cáo cho mỗi chương, tính cả báo cáo đã xử lý.</p>
  <div className="chapter-report-admin-tools"><label>Trạng thái <select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="pending">Chưa xử lý</option><option value="resolved">Đã xử lý</option></select></label>{resource.data&&<span>{resource.data.pending} báo cáo chưa xử lý</span>}</div>
  {(error||resource.error)&&<Notice>{error||resource.error}</Notice>}
  {resource.loading?<Loading/>:resource.data?.items.length?<ul className="chapter-report-inbox">{resource.data.items.map(report=><li key={report.chapterId+report.slot}>
   <div><Link href={'/novels/'+report.novelId}>{report.novelTitle}</Link><h3>Chương {report.chapterNumber}: {report.chapterTitle}</h3><strong>{reportReasons[report.reason]}</strong>{report.details&&<p className="chapter-report-details">{report.details}</p>}<small>{report.reporter||'Tài khoản đã xóa'} · {new Date(report.createdAt).toLocaleString('vi-VN')}{report.resolvedAt&&' · Đã xử lý '+new Date(report.resolvedAt).toLocaleString('vi-VN')}</small></div>
   <button className="button button-secondary" disabled={Boolean(busy)} onClick={()=>void resolve(report)}>{busy===report.chapterId+report.slot?'Đang lưu…':report.resolvedAt?'Mở lại':'Đánh dấu đã xử lý'}</button>
  </li>)}</ul>:!resource.error&&<EmptyState title={status==='pending'?'Không có báo lỗi chờ xử lý':'Chưa có báo lỗi đã xử lý'}>Báo lỗi được lưu sẽ xuất hiện tại đây.</EmptyState>}
  {resource.data&&resource.data.pages>1&&<div className="chapter-report-admin-tools"><button className="button button-secondary" disabled={resource.loading||resource.data.page<=1} onClick={()=>setPage(resource.data!.page-1)}>Trang trước</button><span>Trang {resource.data.page}/{resource.data.pages}</span><button className="button button-secondary" disabled={resource.loading||resource.data.page>=resource.data.pages} onClick={()=>setPage(resource.data!.page+1)}>Trang sau</button></div>}
 </section>;
}

'use client';
import Link from 'next/link';
import {useRef,useState, type FormEvent} from 'react';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '../../../components/ui/dialog';
import {Notice,Loading} from '../../../components/feedback';
import {api,errorMessage} from '../../../shared/api/client';
import {useResource} from '../../../shared/hooks/use-resource';
import {reportReasons,type ReportReason} from '../types';
import type {Chapter} from '../../novels/types';

export function ChapterReportDialog({chapter,onClose}:{chapter:Chapter;onClose:()=>void}) {
 const session=useResource<{user:{id:string}|null}>('/api/auth/session');
 const [reason,setReason]=useState<ReportReason>('NO_SOUND'),[details,setDetails]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
 const submitting=useRef(false);
 async function submit(event:FormEvent){
  event.preventDefault();if(submitting.current)return;submitting.current=true;setBusy(true);setError('');
  try{const result=await api<{message:string}>('/api/chapter-reports',{chapterId:chapter.id,reason,details});setSuccess(result.message);}
  catch(cause){setError(errorMessage(cause));}finally{submitting.current=false;setBusy(false);}
 }
 return <Dialog open onOpenChange={open=>{if(!open&&!submitting.current)onClose();}}><DialogContent className="chapter-report-dialog" showCloseButton={false}><DialogHeader><DialogTitle>Báo lỗi chương {chapter.number}</DialogTitle><DialogDescription>{chapter.title}</DialogDescription></DialogHeader>
  {success?<><Notice kind="success">{success}</Notice><button className="button button-primary" onClick={onClose}>Đóng</button></>:session.loading?<Loading/>:session.error?<Notice>{session.error}<button className="text-button" onClick={session.reload}>Thử lại</button></Notice>:!session.data?.user?<><p>Đăng nhập để gửi báo lỗi cho quản trị viên.</p><Link className="button button-primary" href="/account" onClick={onClose}>Đăng nhập</Link></>:<form className="chapter-report-form" onSubmit={event=>void submit(event)}>
   <label>Loại lỗi<select value={reason} onChange={e=>setReason(e.target.value as ReportReason)} disabled={busy}>{Object.entries(reportReasons).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label>Mô tả thêm (không bắt buộc)<textarea rows={4} maxLength={500} value={details} onChange={e=>setDetails(e.target.value)} disabled={busy} placeholder="Ví dụ: audio bị ngắt ở phút 12:30…"/><small>{details.length}/500 ký tự</small></label>
   {error&&<Notice>{error}</Notice>}<button type="submit" className="button button-primary" disabled={busy}>{busy?'Đang gửi…':'Gửi báo lỗi'}</button>
  </form>}
  {!success&&<button type="button" className="text-button chapter-report-close" disabled={busy} onClick={onClose}>Đóng</button>}
 </DialogContent></Dialog>;
}

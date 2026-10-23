'use client';
import { AdminChapterReports } from '../../chapter-reports/components/admin-reports';
import { ProductionStudio } from '../../production/components/studio';
import { AdminNovelEditor } from './admin-novel-editor';
import Link from 'next/link';
import {useEffect,useState,type FormEvent} from 'react';
import {Plus} from 'lucide-react';
import { api, errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import { Cover } from '../../novels/components/cover';
import { Loading, Notice, EmptyState } from '../../../components/feedback';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '../../../components/ui/tabs';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '../../../components/ui/dialog';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '../../../components/ui/table';
import { selectRecent } from '../../catalog/domain/home-recent';
import type { AdminNovel } from '../types';
type Home={config:{mode:'auto'|'priority'|'manual';ids:string[]};revision:number};
type Dashboard={novels:AdminNovel[];totals:{total:number;visible:number};home:Home;audit:{action:string;target:string;createdAt:string}[];storage?:{ready:boolean;tableCount:number}};
const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
import { novelStatusLabel } from '../../novels/domain/novel-status';
export function AdminView(){
 const session=useResource<{user:{name:string;role:string}|null}>('/api/auth/session');
 if(session.loading)return <Loading/>;
 if(session.error)return <Notice>{session.error} <button className="text-button" onClick={session.reload}>Thử lại</button></Notice>;
 if(!session.data?.user)return <div className="page-stack narrow-page"><header className="page-heading"><h1>Quản trị Ghiền Audio</h1><p>Đăng nhập bằng tài khoản quản trị để tiếp tục.</p></header><Link className="button button-primary" href="/account">Đăng nhập</Link></div>;
 if(session.data.user.role!=='ADMIN')return <div className="page-stack narrow-page"><header className="page-heading"><h1>Chưa có quyền quản trị</h1><p>Hãy đăng nhập bằng tài khoản đã được cấp quyền quản trị.</p></header><Link className="button button-secondary" href="/account">Xem tài khoản</Link></div>;
 return <AdminWorkspace/>;
}
function AdminWorkspace(){
 const {data,loading,error,reload}=useResource<Dashboard>('/api/admin/dashboard');
 const [tab,setTab]=useState('home'),[query,setQuery]=useState(''),[filter,setFilter]=useState('all');
 const [home,setHome]=useState<Home|null>(null),[dirty,setDirty]=useState(false),[editing,setEditing]=useState<AdminNovel|null>(null),[creating,setCreating]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failure,setFailure]=useState('');
 useEffect(()=>{if(data&&!dirty)setHome(data.home);},[data,dirty]);
 useEffect(()=>{if(!dirty&&!editing)return;const before=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',before);return()=>window.removeEventListener('beforeunload',before);},[dirty,editing]);
 if(loading&&!data)return <Loading label="Đang tải trang quản trị…"/>;
 if(error)return <Notice>{error} <button className="text-button" onClick={reload}>Tải lại dữ liệu</button></Notice>;
 if(!data||!home)return null;
 const priorities=new Set(home.config.mode==='auto'?[]:home.config.ids);
 const preview=selectRecent(data.novels.filter(n=>n.visible),home.config),matches=data.novels.filter(n=>normalize(n.title+' '+n.author).includes(normalize(query))&&(tab!=='novels'||filter==='all'||n.visible===(filter==='visible')));
 function changeHome(config:Home['config']){setHome({...home!,config});setDirty(true);setMessage('');setFailure('');}
 function priority(id:string){changeHome({mode:'priority',ids:priorities.has(id)?home!.config.ids.filter(v=>v!==id):[...home!.config.ids,id]});}
 async function save(){setBusy(true);setFailure('');setMessage('');try{await api('/api/admin/home',home);setDirty(false);setMessage('Đã lưu cấu hình trang chủ.');reload();}catch(cause){setFailure(errorMessage(cause));}finally{setBusy(false);}}
 return <div className="cloud-admin page-stack">
  <header className="cloud-admin-heading"><div><span className="eyebrow">QUẢN TRỊ NỘI DUNG</span><h1>Ghiền Audio</h1><p>Quản lý truyện, chương audio và nội dung trang chủ.</p></div><Link className="button button-secondary" href="/" target="_blank">Xem website</Link></header>
  <div className="cloud-admin-stats"><span><strong>{data.totals.total}</strong> tổng số truyện</span><span><strong>{data.totals.visible||0}</strong> đang hiển thị</span><span><strong>{data.totals.total-(data.totals.visible||0)}</strong> đang ẩn</span>{data.storage&&<span><strong>{data.storage.tableCount}</strong> bảng dữ liệu · {data.storage.ready?'Đã chuyển dữ liệu':'Đang chuyển dữ liệu'}</span>}</div>
  <p className="small muted">Tiến độ đang nghe lưu trên thiết bị. Cloud chỉ ghi nhận lượt nghe khi hoàn tất chương; tài khoản và thư viện vẫn được đồng bộ.</p>
  {message&&<Notice kind="success">{message}</Notice>}{failure&&<Notice>{failure} <button className="text-button" onClick={()=>{setDirty(false);reload();}}>Tải lại dữ liệu</button></Notice>}
  <Tabs value={tab} onValueChange={setTab} className="cloud-admin-tabs"><TabsList aria-label="Các phần quản trị"><TabsTrigger value="home">Truyện mới cập nhật</TabsTrigger><TabsTrigger value="novels">Quản lý truyện</TabsTrigger><TabsTrigger value="production">Dịch &amp; lồng giọng</TabsTrigger><TabsTrigger value="reports">Báo lỗi chương</TabsTrigger><TabsTrigger value="history">Lịch sử chỉnh sửa</TabsTrigger></TabsList>
   <TabsContent value="home"><div className="cloud-admin-home-layout"><section className="panel cloud-admin-panel">
    <h2>Chọn truyện ưu tiên</h2><p>Truyện ưu tiên đứng trước, sau đó là truyện mới cập nhật. Tối đa 8 truyện hiển thị; trong cùng nhóm, truyện cũ hơn nhường chỗ cho truyện mới.</p>
    <fieldset className="cloud-admin-modes" disabled={busy}><legend>Cách chọn truyện</legend><label><input type="radio" name="home-mode" checked={home.config.mode==='auto'} onChange={()=>changeHome({mode:'auto',ids:[]})}/>Tự động theo cập nhật mới nhất</label><label><input type="radio" name="home-mode" checked={home.config.mode!=='auto'} onChange={()=>changeHome({mode:'priority',ids:home.config.ids})}/>Ưu tiên truyện được chọn</label></fieldset>
    <label className="cloud-admin-search">Tìm truyện<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tên truyện hoặc tác giả…"/></label>
    <div className="cloud-admin-selection">{matches.map(n=><label className={'cloud-admin-selection-row '+(!n.visible?'is-hidden':'')} key={n.id}><input type="checkbox" aria-label={'Ưu tiên '+n.title} checked={priorities.has(n.id)} disabled={busy||(!n.visible&&!priorities.has(n.id))} onChange={()=>priority(n.id)}/><Cover novel={n}/><span><strong>{n.title}</strong><small>{n.visible?novelStatusLabel(n)+' · '+n.chapterCount+' chương':'Đang ẩn khỏi website'}</small></span>{priorities.has(n.id)&&<span className="cloud-admin-badge">Ưu tiên</span>}</label>)}</div>
    <div className="cloud-admin-save-row"><span>{priorities.size} truyện ưu tiên{dirty?' · Chưa lưu':''}</span><button className="button button-primary" onClick={()=>void save()} disabled={busy||!dirty}>{busy?'Đang lưu…':'Lưu trang chủ'}</button></div>
   </section><aside className="panel cloud-admin-panel cloud-admin-preview"><h2>Xem trước mục mới cập nhật</h2><p>{dirty?'Cấu hình đang chỉnh, chưa xuất bản.':'Cấu hình đang áp dụng trên website.'}</p><ol>{preview.map(n=><li key={n.id}><Cover novel={n}/><div><strong>{n.title}</strong><small>{priorities.has(n.id)?'Ưu tiên':'Tự động'} · {n.updatedAt?new Date(n.updatedAt).toLocaleDateString('vi-VN'):'Chưa có ngày cập nhật'}</small></div></li>)}</ol>{!preview.length&&<p>Chưa có truyện đang hiển thị.</p>}</aside></div></TabsContent>
   <TabsContent value="novels"><section className="panel cloud-admin-panel"><div className="cloud-admin-section-heading"><h2>Quản lý truyện</h2><div className="cloud-admin-section-actions"><span>{matches.length} truyện</span><button className="button button-primary" type="button" onClick={()=>setCreating(true)}><Plus size={16}/>Thêm truyện</button></div></div><div className="cloud-admin-filter-row"><label className="cloud-admin-search">Tìm truyện<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tên truyện hoặc tác giả…"/></label><label className="cloud-admin-search">Hiển thị<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tất cả</option><option value="visible">Đang hiển thị</option><option value="hidden">Đang ẩn</option></select></label></div>
    <Table className="cloud-admin-table"><TableHeader><TableRow><TableHead>Truyện</TableHead><TableHead>Trạng thái</TableHead><TableHead>Website</TableHead><TableHead>Thao tác</TableHead></TableRow></TableHeader><TableBody>{matches.map(n=><TableRow key={n.id}><TableCell><div className="cloud-admin-story-cell"><Cover novel={n}/><span><strong>{n.title}</strong><small>{n.author} · {n.chapterCount} chương</small></span></div></TableCell><TableCell>{novelStatusLabel(n)}</TableCell><TableCell><span className={'cloud-admin-badge '+(!n.visible?'is-hidden':'')}>{n.visible?'Hiển thị':'Đang ẩn'}</span></TableCell><TableCell><button className="button button-secondary" onClick={()=>{setEditing(n);setMessage('');}}>Chỉnh sửa</button></TableCell></TableRow>)}</TableBody></Table>
    {!matches.length&&<EmptyState title="Không tìm thấy truyện">Thử tên truyện khác hoặc đổi bộ lọc.</EmptyState>}
    <p className="cloud-admin-help">Ẩn truyện giữ nguyên chương, audio và thư viện đã lưu. Các chỉnh sửa ở đây được giữ khi đồng bộ lại nội dung từ máy local.</p>
   </section></TabsContent>
   <TabsContent value="production"><ProductionStudio novels={data.novels}/></TabsContent>
   <TabsContent value="reports"><AdminChapterReports/></TabsContent>
   <TabsContent value="history"><section className="panel cloud-admin-panel"><h2>Thao tác gần đây</h2><ul className="cloud-admin-history">{data.audit.map((a,i)=><li key={a.createdAt+i}><strong>{a.action==='home.save'?'Cập nhật trang chủ':a.action==='novel.create'?'Thêm truyện':a.action==='novel.save'?'Chỉnh sửa truyện':a.action==='chapter.save'?'Cập nhật chương audio':a.action==='admin.bootstrap'?'Thiết lập quản trị viên':a.action}</strong><span>{['novel.create','novel.save','chapter.save'].includes(a.action)?data.novels.find(n=>n.id===a.target)?.title||'Truyện đã gỡ':''}</span><time dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleString('vi-VN')}</time></li>)}</ul>{!data.audit.length&&<p>Chưa có chỉnh sửa nào.</p>}</section></TabsContent>
  </Tabs>
  <Dialog open={Boolean(editing)} onOpenChange={open=>{if(!open)setEditing(null);}}><DialogContent className="cloud-admin-editor cloud-admin-editor-wide" showCloseButton={false}><DialogHeader><DialogTitle>Chỉnh sửa truyện</DialogTitle><DialogDescription>Quản lý thông tin, thể loại và các chương nghe trực tiếp trên website.</DialogDescription></DialogHeader>{editing&&<AdminNovelEditor key={editing.id} novel={editing} genres={[...new Set(data.novels.flatMap(n=>n.genres))]} onCancel={()=>setEditing(null)} onSaved={updated=>{setEditing(updated);reload();}}/>}</DialogContent></Dialog>
  <Dialog open={creating} onOpenChange={setCreating}><DialogContent className="cloud-admin-editor" showCloseButton={false}><DialogHeader><DialogTitle>Thêm truyện mới</DialogTitle><DialogDescription>Truyện mới được lưu ở trạng thái ẩn. Sau khi tạo, bạn có thể điền thông tin và thêm chương.</DialogDescription></DialogHeader><CreateNovelForm onCancel={()=>setCreating(false)} onCreated={novel=>{setCreating(false);setEditing(novel);setMessage('Đã tạo truyện mới.');reload();}}/></DialogContent></Dialog>
 </div>;
}

function CreateNovelForm({onCancel,onCreated}:{onCancel:()=>void;onCreated:(novel:AdminNovel)=>void}){
 const [draft,setDraft]=useState({title:'',author:'',sourceLanguage:'Tiếng Trung'}),[busy,setBusy]=useState(false),[failure,setFailure]=useState('');
 async function submit(event:FormEvent){event.preventDefault();setBusy(true);setFailure('');try{const result=await api<{novel:AdminNovel}>('/api/admin/novels',draft);onCreated(result.novel);}catch(cause){setFailure(errorMessage(cause));}finally{setBusy(false);}}
 return <form className="cloud-admin-form" onSubmit={submit}><fieldset disabled={busy}>
  <label>Tên truyện<input autoFocus required maxLength={300} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
  <label>Tác giả<input maxLength={300} value={draft.author} onChange={event=>setDraft({...draft,author:event.target.value})}/></label>
  <label>Ngôn ngữ nguồn<input required maxLength={100} value={draft.sourceLanguage} onChange={event=>setDraft({...draft,sourceLanguage:event.target.value})}/></label>
  {failure&&<Notice>{failure}</Notice>}
  <div className="cloud-admin-form-actions"><button type="button" className="button button-secondary" onClick={onCancel}>Hủy</button><button type="submit" className="button button-primary">{busy?'Đang tạo…':'Tạo truyện'}</button></div>
 </fieldset></form>;
}

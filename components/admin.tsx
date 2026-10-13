'use client';
import Link from 'next/link';
import {useEffect,useState,type FormEvent} from 'react';
import {api,useResource,errorMessage} from './api';
import {Cover,Loading,Notice,EmptyState} from './ui';
import {Tabs,TabsList,TabsTrigger,TabsContent} from './ui/tabs';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from './ui/dialog';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from './ui/table';
import {selectRecent} from '../lib/home-recent';
import type {AdminNovel} from '../lib/admin';
type Home={config:{mode:'auto'|'priority'|'manual';ids:string[]};revision:number};
type Dashboard={novels:AdminNovel[];totals:{total:number;visible:number};home:Home;audit:{action:string;target:string;createdAt:string}[]};
const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
import {audioReleaseStatus,hasNovelAudio,novelStatusLabel} from '../lib/novel-status';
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
 const [home,setHome]=useState<Home|null>(null),[dirty,setDirty]=useState(false),[editing,setEditing]=useState<AdminNovel|null>(null);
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
 async function addPreview(action:'import'|'restore'){setBusy(true);setFailure('');setMessage('');try{const result=await api<{message:string}>('/api/admin/preview-import',{action});setMessage(result.message);reload();}catch(cause){setFailure(errorMessage(cause));}finally{setBusy(false);}}
 async function save(){setBusy(true);setFailure('');setMessage('');try{await api('/api/admin/home',home);setDirty(false);setMessage('Đã lưu cấu hình trang chủ.');reload();}catch(cause){setFailure(errorMessage(cause));}finally{setBusy(false);}}
 return <div className="cloud-admin page-stack">
  <header className="cloud-admin-heading"><div><span className="eyebrow">QUẢN TRỊ NỘI DUNG</span><h1>Ghiền Audio</h1><p>Quản lý truyện đã xuất bản và nội dung trang chủ.</p></div><Link className="button button-secondary" href="/" target="_blank">Xem website</Link></header>
  <div className="cloud-admin-stats"><span><strong>{data.totals.total}</strong> truyện đã xuất bản</span><span><strong>{data.totals.visible||0}</strong> đang hiển thị</span><span><strong>{data.totals.total-(data.totals.visible||0)}</strong> đang ẩn</span></div>
  {message&&<Notice kind="success">{message}</Notice>}{failure&&<Notice>{failure} <button className="text-button" onClick={()=>{setDirty(false);reload();}}>Tải lại dữ liệu</button></Notice>}
  <section className="panel cloud-admin-panel"><h2>Bộ truyện xem trước</h2><p>Thêm 18 truyện mẫu có bìa và thay ba truyện minh họa cũ bằng ba truyện mới. Chưa có audio; ba truyện cũ được ẩn để có thể khôi phục.</p><button className="button button-secondary" disabled={busy||dirty} onClick={()=>void addPreview('import')}>{busy?'Đang thêm…':'Hiển thị bộ truyện xem trước'}</button>{data.novels.some(n=>n.isPreview&&n.visible)&&<button className="button button-secondary" disabled={busy||dirty} onClick={()=>void addPreview('restore')}>Hoàn tác bộ truyện xem trước</button>}</section>
  <Tabs value={tab} onValueChange={setTab} className="cloud-admin-tabs"><TabsList aria-label="Các phần quản trị"><TabsTrigger value="home">Truyện mới cập nhật</TabsTrigger><TabsTrigger value="novels">Truyện đã xuất bản</TabsTrigger><TabsTrigger value="history">Lịch sử chỉnh sửa</TabsTrigger></TabsList>
   <TabsContent value="home"><div className="cloud-admin-home-layout"><section className="panel cloud-admin-panel">
    <h2>Chọn truyện ưu tiên</h2><p>Truyện ưu tiên đứng trước, sau đó là truyện mới cập nhật. Tối đa 8 truyện hiển thị; trong cùng nhóm, truyện cũ hơn nhường chỗ cho truyện mới.</p>
    <fieldset className="cloud-admin-modes" disabled={busy}><legend>Cách chọn truyện</legend><label><input type="radio" name="home-mode" checked={home.config.mode==='auto'} onChange={()=>changeHome({mode:'auto',ids:[]})}/>Tự động theo cập nhật mới nhất</label><label><input type="radio" name="home-mode" checked={home.config.mode!=='auto'} onChange={()=>changeHome({mode:'priority',ids:home.config.ids})}/>Ưu tiên truyện được chọn</label></fieldset>
    <label className="cloud-admin-search">Tìm truyện<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tên truyện hoặc tác giả…"/></label>
    <div className="cloud-admin-selection">{matches.map(n=><label className={'cloud-admin-selection-row '+(!n.visible?'is-hidden':'')} key={n.id}><input type="checkbox" aria-label={'Ưu tiên '+n.title} checked={priorities.has(n.id)} disabled={busy||(!n.visible&&!priorities.has(n.id))} onChange={()=>priority(n.id)}/><Cover novel={n}/><span><strong>{n.title}</strong><small>{n.visible?novelStatusLabel(n)+' · '+n.chapterCount+' chương':'Đang ẩn khỏi website'}</small></span>{priorities.has(n.id)&&<span className="cloud-admin-badge">Ưu tiên</span>}</label>)}</div>
    <div className="cloud-admin-save-row"><span>{priorities.size} truyện ưu tiên{dirty?' · Chưa lưu':''}</span><button className="button button-primary" onClick={()=>void save()} disabled={busy||!dirty}>{busy?'Đang lưu…':'Lưu trang chủ'}</button></div>
   </section><aside className="panel cloud-admin-panel cloud-admin-preview"><h2>Xem trước mục mới cập nhật</h2><p>{dirty?'Cấu hình đang chỉnh, chưa xuất bản.':'Cấu hình đang áp dụng trên website.'}</p><ol>{preview.map(n=><li key={n.id}><Cover novel={n}/><div><strong>{n.title}</strong><small>{priorities.has(n.id)?'Ưu tiên':'Tự động'} · {n.updatedAt?new Date(n.updatedAt).toLocaleDateString('vi-VN'):'Chưa có ngày cập nhật'}</small></div></li>)}</ol>{!preview.length&&<p>Chưa có truyện đang hiển thị.</p>}</aside></div></TabsContent>
   <TabsContent value="novels"><section className="panel cloud-admin-panel"><div className="cloud-admin-section-heading"><h2>Truyện đã xuất bản</h2><span>{matches.length} truyện</span></div><div className="cloud-admin-filter-row"><label className="cloud-admin-search">Tìm truyện<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tên truyện hoặc tác giả…"/></label><label className="cloud-admin-search">Hiển thị<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tất cả</option><option value="visible">Đang hiển thị</option><option value="hidden">Đang ẩn</option></select></label></div>
    <Table className="cloud-admin-table"><TableHeader><TableRow><TableHead>Truyện</TableHead><TableHead>Trạng thái</TableHead><TableHead>Website</TableHead><TableHead>Thao tác</TableHead></TableRow></TableHeader><TableBody>{matches.map(n=><TableRow key={n.id}><TableCell><div className="cloud-admin-story-cell"><Cover novel={n}/><span><strong>{n.title}</strong><small>{n.author} · {n.chapterCount} chương</small></span></div></TableCell><TableCell>{novelStatusLabel(n)}</TableCell><TableCell><span className={'cloud-admin-badge '+(!n.visible?'is-hidden':'')}>{n.visible?'Hiển thị':'Đang ẩn'}</span></TableCell><TableCell><button className="button button-secondary" onClick={()=>{setEditing(n);setMessage('');}}>Chỉnh sửa</button></TableCell></TableRow>)}</TableBody></Table>
    {!matches.length&&<EmptyState title="Không tìm thấy truyện">Thử tên truyện khác hoặc đổi bộ lọc.</EmptyState>}
    <p className="cloud-admin-help">Ẩn truyện giữ nguyên chương, audio và thư viện đã lưu. Các chỉnh sửa ở đây được giữ khi đồng bộ lại nội dung từ máy local.</p>
   </section></TabsContent>
   <TabsContent value="history"><section className="panel cloud-admin-panel"><h2>Thao tác gần đây</h2><ul className="cloud-admin-history">{data.audit.map((a,i)=><li key={a.createdAt+i}><strong>{a.action==='home.save'?'Cập nhật trang chủ':a.action==='novel.save'?'Chỉnh sửa truyện':a.action==='admin.bootstrap'?'Thiết lập quản trị viên':a.action==='preview.import'?'Hiển thị bộ truyện xem trước':a.action==='preview.restore'?'Hoàn tác bộ truyện xem trước':a.action}</strong><span>{a.action==='novel.save'?data.novels.find(n=>n.id===a.target)?.title||'Truyện đã gỡ':''}</span><time dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleString('vi-VN')}</time></li>)}</ul>{!data.audit.length&&<p>Chưa có chỉnh sửa nào.</p>}</section></TabsContent>
  </Tabs>
  <Dialog open={Boolean(editing)} onOpenChange={open=>{if(!open)setEditing(null);}}><DialogContent className="cloud-admin-editor" showCloseButton={false}><DialogHeader><DialogTitle>Chỉnh sửa truyện</DialogTitle><DialogDescription>Thay đổi thông tin đang hiển thị trên website.</DialogDescription></DialogHeader>{editing&&<NovelEditor key={editing.id} novel={editing} onCancel={()=>setEditing(null)} onSaved={()=>{setEditing(null);setMessage('Đã lưu thông tin truyện.');reload();}}/>}</DialogContent></Dialog>
 </div>;
}
function NovelEditor({novel,onCancel,onSaved}:{novel:AdminNovel;onCancel:()=>void;onSaved:()=>void}){
 const [draft,setDraft]=useState({title:novel.title,author:novel.author,alternativeTitle:novel.alternativeTitle||'',description:novel.description,genres:novel.genres.join(', '),tags:novel.tags.join(', '),status:novel.status,audioReleaseStatus:audioReleaseStatus(novel)});
 const [visible,setVisible]=useState(novel.visible),[markUpdated,setMarkUpdated]=useState(false),[busy,setBusy]=useState(false),[failure,setFailure]=useState('');
 const split=(s:string)=>[...new Set(s.split(',').map(v=>v.trim()).filter(Boolean))];
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setFailure('');try{await api('/api/admin/novels/'+novel.id,{revision:novel.revision,visible,markUpdated,fields:{...draft,alternativeTitle:draft.alternativeTitle||null,genres:split(draft.genres),tags:split(draft.tags)}});onSaved();}catch(cause){setFailure(errorMessage(cause));}finally{setBusy(false);}}
 function change(key:keyof typeof draft,value:string){setDraft({...draft,[key]:value});}
 return <form className="cloud-admin-form" onSubmit={submit}><fieldset disabled={busy}>
  <label>Tên truyện<input required maxLength={300} value={draft.title} onChange={e=>change('title',e.target.value)}/></label><div className="cloud-admin-form-columns"><label>Tác giả<input maxLength={300} value={draft.author} onChange={e=>change('author',e.target.value)}/></label><label>Tên khác<input maxLength={300} value={draft.alternativeTitle} onChange={e=>change('alternativeTitle',e.target.value)}/></label></div>
  <label>Mô tả<textarea maxLength={10000} rows={4} value={draft.description} onChange={e=>change('description',e.target.value)}/></label>
  <div className="cloud-admin-form-columns"><label>Thể loại<input value={draft.genres} onChange={e=>change('genres',e.target.value)}/></label><label>Thẻ truyện<input value={draft.tags} onChange={e=>change('tags',e.target.value)}/></label></div><p className="cloud-admin-help">Ngăn cách các thể loại và thẻ bằng dấu phẩy.</p>
  {!hasNovelAudio(novel)&&<><label>Trạng thái khi chưa có audio<select value={draft.audioReleaseStatus} onChange={e=>change('audioReleaseStatus',e.target.value)}><option value="UPCOMING">Sắp ra mắt</option><option value="UPDATING">Đang cập nhật</option></select></label><p className="cloud-admin-help">Hiển thị trên bìa và trang chi tiết. Khi có chương audio, truyện sẽ dùng trạng thái phát hành bên dưới.</p></>}
  <label>Trạng thái phát hành<select value={draft.status} onChange={e=>change('status',e.target.value)}><option value="ONGOING">Đang ra</option><option value="COMPLETED">Trọn bộ</option><option value="PAUSED">Tạm dừng</option></select></label>
  <label className="cloud-admin-check"><input type="checkbox" checked={visible} onChange={e=>setVisible(e.target.checked)}/>Hiển thị truyện trên website</label><label className="cloud-admin-check"><input type="checkbox" checked={markUpdated} onChange={e=>setMarkUpdated(e.target.checked)}/>Đánh dấu là mới cập nhật</label>
  {!visible&&<p className="cloud-admin-help">Truyện sẽ tạm ẩn khỏi danh mục và không mở nghe được. Dữ liệu được giữ để hiện lại sau.</p>}
  {failure&&<Notice>{failure}</Notice>}<div className="cloud-admin-form-actions"><button type="button" className="button button-secondary" onClick={onCancel}>Hủy</button><button type="submit" className="button button-primary">{busy?'Đang lưu…':'Lưu thay đổi'}</button></div>
 </fieldset></form>;
}

'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { api, errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import { type Novel } from '../../novels/types';
import { Icon } from '../../../components/icons';
import { Cover } from '../../novels/components/cover';
import { EmptyState, Loading, Notice } from '../../../components/feedback';
import { NovelCard } from '../../novels/components/novel-card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from '../../../components/ui/alert-dialog';
import { Checkbox } from '../../../components/ui/checkbox';

export type ReadingList = { id: string; name: string; novels: Novel[] };
type ListsData = { collections: ReadingList[] };
const normalize = (value: string) => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

function ListModal({ title, description, children }: {title:string;description:string;children:ReactNode}) {
  return <DialogContent className="list-modal" showCloseButton={false}>
    <div className="list-modal-heading"><DialogTitle>{title}</DialogTitle><DialogClose asChild><button className="icon-button" aria-label="Đóng"><Icon name="close" size={20}/></button></DialogClose></div>
    <DialogDescription>{description}</DialogDescription>{children}
  </DialogContent>;
}

function NameForm({ list, novelId, onSaved }: {list?:ReadingList;novelId?:string;onSaved:(id:string)=>void}) {
  const [name, setName] = useState(list?.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <form className="list-name-form" onSubmit={async event => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api<{id:string}>('/api/collections', list ? {action:'rename',id:list.id,name} : {action:'create',name,novelId});
      onSaved(result.id);
    } catch(cause) { setError(errorMessage(cause)); } finally { setBusy(false); }
  }}>
    <label>Tên danh sách<input autoFocus value={name} onChange={event => setName(event.target.value)} required maxLength={70} placeholder="Ví dụ: Tiên hiệp, Nghe buổi tối…" /></label>
    {error && <Notice>{error}</Notice>}
    <button className="button button-primary" disabled={busy || !name.trim()}>{busy ? 'Đang lưu…' : list ? 'Lưu tên' : novelId ? 'Tạo và thêm truyện' : 'Tạo danh sách'}</button>
  </form>;
}
function NameDialog({ list, onSaved }: {list?:ReadingList;onSaved:(id:string)=>void}) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild>
    <button className={`button ${list ? 'button-secondary' : 'button-primary'}`}>{!list && <Icon name="plus" size={18}/>}{list ? 'Đổi tên' : 'Tạo danh sách'}</button>
  </DialogTrigger><ListModal title={list ? 'Đổi tên danh sách' : 'Tạo danh sách mới'} description="Gom truyện theo thể loại, tâm trạng hoặc lúc bạn muốn nghe.">
    <NameForm list={list} onSaved={id => {setOpen(false);onSaved(id);}}/>
  </ListModal></Dialog>;
}

export function ListPicker({ novel, onSaved }: {novel:Novel;onSaved?:()=>void}) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild>
    <button className="button button-secondary"><Icon name="plus" size={18}/>Thêm vào danh sách</button>
  </DialogTrigger><ListModal title="Lưu vào danh sách" description={novel.title}>
    <ListPickerContent novel={novel} onSaved={onSaved}/>
    <DialogClose asChild><button className="button button-secondary">Xong</button></DialogClose>
  </ListModal></Dialog>;
}
function ListPickerContent({novel,onSaved}:{novel:Novel;onSaved?:()=>void}) {
  const lists = useResource<ListsData>('/api/collections');
  const [busy,setBusy] = useState(false), [error,setError] = useState(''), [message,setMessage] = useState('');
  const [creating,setCreating] = useState(false);
  const changed = () => {lists.reload();onSaved?.();};
  return <>
    {lists.loading && !lists.data ? <Loading/> : lists.error ? <Notice>{lists.error}<button className="text-link" onClick={lists.reload}>Thử lại</button></Notice> : <div className="list-options">
      {lists.data?.collections.map(list => <label key={list.id} className="list-option">
        <Checkbox className="list-checkbox" checked={list.novels.some(item=>item.id===novel.id)} disabled={busy || lists.loading} onCheckedChange={async active => {
          setBusy(true);setError('');setMessage('');
          try {await api('/api/collections',{action:'membership',id:list.id,novelId:novel.id,active:active===true});changed();setMessage(active ? `Đã thêm vào “${list.name}”.` : `Đã bỏ khỏi “${list.name}”.`);} catch(cause){setError(errorMessage(cause));} finally{setBusy(false);}
        }}/><span><strong>{list.name}</strong><small>{list.novels.length} truyện</small></span>
      </label>)}
      {!lists.data?.collections.length && <p className="muted">Chưa có danh sách. Tạo danh sách đầu tiên cho truyện này.</p>}
    </div>}
    {error && <Notice>{error}</Notice>}{message && <p className="list-feedback" role="status">{message}</p>}
    {creating ? <NameForm novelId={novel.id} onSaved={()=>{setCreating(false);changed();setMessage('Đã tạo danh sách và thêm truyện.');}}/> : <button className="button button-secondary" onClick={()=>setCreating(true)}><Icon name="plus" size={18}/>Tạo danh sách mới</button>}
  </>;
}

function EditItems({list,onSaved}:{list:ReadingList;onSaved:()=>void}) {
  const catalog=useResource<{novels:Novel[]}>('/api/catalog');
  const [selected,setSelected]=useState(new Set(list.novels.map(n=>n.id)));
  const [query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const novels=(catalog.data?.novels || []).filter(n=>normalize([n.title,...n.genres].join(' ')).includes(normalize(query)));
  return <>
    <label className="list-search">Tìm truyện hoặc thể loại<input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Tên truyện, tiên hiệp, truyện ngắn…"/></label>
    {catalog.loading ? <Loading/> : catalog.error ? <Notice>{catalog.error}<button className="text-link" onClick={catalog.reload}>Thử lại</button></Notice> : <div className="list-options list-story-options">
      {novels.map(novel=><label className="list-option" key={novel.id}>
        <Checkbox className="list-checkbox" disabled={busy} checked={selected.has(novel.id)} onCheckedChange={active=>setSelected(previous=>{const next=new Set(previous);if(active)next.add(novel.id);else next.delete(novel.id);return next;})}/>
        <Cover novel={novel} className="list-option-cover"/><span><strong>{novel.title}</strong><small>{novel.genres.join(' · ')}</small></span>
      </label>)}
      {!novels.length && <p className="muted">{query ? 'Không có truyện phù hợp. Thử từ khóa khác.' : 'Chưa có truyện được phát hành.'}</p>}
    </div>}
    {error && <Notice>{error}</Notice>}
    <div className="list-save-row"><span className="muted">Đã chọn {selected.size} truyện</span><button className="button button-primary" disabled={busy || catalog.loading || !!catalog.error} onClick={async()=>{
      setBusy(true);setError('');try{await api('/api/collections',{action:'items',id:list.id,novelIds:[...selected]});onSaved();}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}
    }}>{busy ? 'Đang lưu…' : 'Lưu danh sách'}</button></div>
  </>;
}
function ItemsDialog({list,onSaved}:{list:ReadingList;onSaved:()=>void}) {
  const [open,setOpen]=useState(false);
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><button className="button button-primary"><Icon name="plus" size={18}/>Chọn truyện</button></DialogTrigger>
    <ListModal title="Chọn truyện cho danh sách" description={list.name}><EditItems list={list} onSaved={()=>{setOpen(false);onSaved();}}/></ListModal>
  </Dialog>;
}
function DeleteList({list,onDeleted}:{list:ReadingList;onDeleted:()=>void}) {
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  return <AlertDialog open={open} onOpenChange={value=>{if(!busy){setOpen(value);setError('');}}}><AlertDialogTrigger asChild><button className="button button-secondary list-delete">Xóa danh sách</button></AlertDialogTrigger>
    <AlertDialogContent className="list-modal"><AlertDialogTitle>Xóa “{list.name}”?</AlertDialogTitle><AlertDialogDescription>Chỉ xóa danh sách này. Truyện đã lưu riêng, các danh sách khác và lịch sử nghe vẫn được giữ.</AlertDialogDescription>
      {error && <Notice>{error}</Notice>}<div className="button-row"><AlertDialogCancel className="button button-secondary" disabled={busy}>Giữ lại</AlertDialogCancel><button className="button list-danger" disabled={busy} onClick={async()=>{
        setBusy(true);setError('');try{await api('/api/collections',{action:'delete',id:list.id});setOpen(false);onDeleted();}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}
      }}>{busy?'Đang xóa…':'Xóa danh sách'}</button></div>
    </AlertDialogContent>
  </AlertDialog>;
}

export function LibraryView() {
  const library=useResource<{favorites:Novel[]}>('/api/library'), lists=useResource<ListsData>('/api/collections');
  const [selected,setSelected]=useState<string|null>(null),[view,setView]=useState<'lists'|'all'>('lists');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const active=lists.data?.collections.find(list=>list.id===selected);
  const all=[...new Map([...(library.data?.favorites || []),...(lists.data?.collections.flatMap(list=>list.novels) || [])].map(n=>[n.id,n])).values()];
  const reload=()=>{lists.reload();library.reload();};
  const loading=(!lists.data&&lists.loading)||(!library.data&&library.loading);
  const dataError=lists.error||library.error;
  const novels=active?.novels || all;
  return <div className="page-stack library-page">
    <header className="library-heading"><div><span className="eyebrow">KHÔNG GIAN CỦA RIÊNG BẠN</span><h1>Thư viện của bạn</h1><p className="muted">Mỗi sở thích, một danh sách riêng.</p></div><NameDialog onSaved={id=>{setSelected(id);setView('lists');setMessage('Đã tạo danh sách. Chọn truyện để bắt đầu.');reload();}}/></header>
    <nav className="filter-row library-views" aria-label="Chế độ xem thư viện"><button className={`chip ${view==='lists'?'active':''}`} aria-pressed={view==='lists'} onClick={()=>{setView('lists');setSelected(null);setMessage('');}}>Danh sách của bạn <span>{lists.data?.collections.length || 0}</span></button><button className={`chip ${view==='all'?'active':''}`} aria-pressed={view==='all'} onClick={()=>{setView('all');setSelected(null);setMessage('');}}>Tất cả truyện <span>{all.length}</span></button></nav>
    {message && <p className="list-feedback" role="status">{message}</p>}{error && <Notice>{error}</Notice>}
    {loading ? <Loading/> : dataError ? <Notice>{dataError}<button className="button button-secondary" onClick={reload}>Thử lại</button></Notice> : active || view==='all' ? <>
      <div className="list-detail-heading"><div>{active && <button className="text-link" onClick={()=>{setSelected(null);setMessage('');}}>Về các danh sách</button>}<h2>{active?.name || 'Tất cả truyện'}</h2><p className="muted">{novels.length} truyện{!active && ' · Đã lưu riêng hoặc nằm trong danh sách'}</p></div>
        {active && <div className="button-row"><ItemsDialog list={active} onSaved={()=>{reload();setMessage('Đã cập nhật truyện trong danh sách.');}}/><NameDialog list={active} onSaved={()=>{reload();setMessage('Đã đổi tên danh sách.');}}/><DeleteList list={active} onDeleted={()=>{setSelected(null);reload();setMessage('Đã xóa danh sách.');}}/></div>}
      </div>
      {novels.length ? <div className="novel-grid library-novel-grid">{novels.map((novel,index)=><div className="library-novel" key={novel.id}><NovelCard novel={novel} index={index}/><div className="library-card-actions"><ListPicker novel={novel} onSaved={reload}/>{active && <button className="text-link" disabled={busy} aria-label={`Bỏ ${novel.title} khỏi ${active.name}`} onClick={async()=>{
        setBusy(true);setError('');try{await api('/api/collections',{action:'membership',id:active.id,novelId:novel.id,active:false});reload();setMessage(`Đã bỏ “${novel.title}” khỏi danh sách.`);}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}
      }}>Bỏ khỏi danh sách</button>}</div></div>)}</div> : <EmptyState icon="library" title={active ? 'Danh sách đang chờ truyện đầu tiên' : 'Chưa có truyện trong thư viện'} action={active ? <ItemsDialog list={active} onSaved={reload}/> : <Link href="/search" className="button button-primary">Khám phá truyện</Link>}>{active ? 'Chọn truyện theo sở thích để nghe dần.' : 'Lưu truyện hoặc thêm truyện vào một danh sách để tìm lại tại đây.'}</EmptyState>}
    </> : lists.data?.collections.length ? <div className="reading-list-grid">{lists.data.collections.map(list=><button className="reading-list-card" key={list.id} onClick={()=>{setSelected(list.id);setMessage('');setError('');}}>
      <span className={`reading-list-art ${list.novels.length?'has-covers':''}`}>{list.novels.length ? list.novels.slice(0,3).map(novel=><Cover key={novel.id} novel={novel}/>) : <Icon name="library" size={40}/>}</span>
      <strong>{list.name}</strong><span className="muted">{list.novels.length} truyện</span>
    </button>)}</div> : <EmptyState icon="library" title="Tạo danh sách đầu tiên của bạn" action={<NameDialog onSaved={id=>{setSelected(id);reload();}}/>}>Tiên hiệp, trinh thám hay truyện nghe trước khi ngủ — gom lại theo cách của bạn. Truyện đã lưu vẫn ở mục “Tất cả truyện”.</EmptyState>}
    <p className="small muted">Khi đăng nhập, danh sách được lưu theo tài khoản và có thể mở trên nhiều thiết bị.</p>
  </div>;
}
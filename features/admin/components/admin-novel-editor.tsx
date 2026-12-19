'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Upload, Search, Check, Headphones, FileAudio, Pencil, X } from 'lucide-react';
import { api, errorMessage } from '../../../shared/api/client';
import { clock } from '../../../shared/format';
import { useResource } from '../../../shared/hooks/use-resource';
import { AdminCover, NovelCoverUpload } from './novel-cover';
import { Loading, Notice } from '../../../components/feedback';
import type { AdminNovel } from '../types';
import type { AdminChapter } from '../types';
import { audioReleaseStatus, hasNovelAudio, novelStatusLabel } from '../../novels/domain/novel-status';
import { genreGroups, standardGenres } from '../../catalog/domain/genres';
import { normalizeSearch } from '../../catalog/domain/catalog-filters';

type EditorProps = { novel: AdminNovel; genres: string[]; onCancel: () => void; onSaved: (novel: AdminNovel) => void };
export function AdminNovelEditor({ novel, genres, onCancel, onSaved }: EditorProps) {
  const [tab, setTab] = useState<'info' | 'chapters'>('info');
  return <div className="admin-story-editor">
    <div className="admin-editor-summary"><AdminCover novel={novel}/><div><strong>{novel.title}</strong><span>{novelStatusLabel(novel)} · {novel.chapterCount} chương hiển thị</span></div><span className="cloud-admin-badge">{novel.visible ? 'Đang hiển thị' : 'Đang ẩn'}</span><button type="button" className="text-button" aria-label="Đóng chỉnh sửa truyện" onClick={onCancel}><X size={20}/></button></div>
    <div className="admin-editor-tabs" role="tablist" aria-label="Chỉnh sửa truyện">
      <button type="button" role="tab" aria-selected={tab === 'info'} aria-controls="admin-info-panel" onClick={() => setTab('info')}>Thông tin truyện</button>
      <button type="button" role="tab" aria-selected={tab === 'chapters'} aria-controls="admin-chapter-panel" onClick={() => setTab('chapters')}><Headphones size={16}/>Chương audio</button>
    </div>
    <div id="admin-info-panel" role="tabpanel" aria-label="Thông tin truyện" hidden={tab !== 'info'}><NovelInformation novel={novel} genres={genres} onCancel={onCancel} onSaved={onSaved}/></div>
    <div id="admin-chapter-panel" role="tabpanel" aria-label="Chương audio" hidden={tab !== 'chapters'}>{tab === 'chapters' && <ChapterManager novelId={novel.id} onSaved={onSaved}/>}</div>
  </div>;
}

function GenrePicker({ value, options, onChange }: { value: string[]; options: string[]; onChange: (value: string[]) => void }) {
  const [query, setQuery] = useState('');
  const term = normalizeSearch(query);
  const extras = [...new Set([...options, ...value])].filter(name => !standardGenres.includes(name));
  const groups = extras.length ? [...genreGroups, { title: 'Thể loại đang sử dụng', items: extras }] : genreGroups;
  function toggle(name: string) { onChange(value.includes(name) ? value.filter(v => v !== name) : [...value, name]); }
  const visible = groups.map(g => ({ ...g, items: g.items.filter(name => normalizeSearch(name).includes(term)) })).filter(g => g.items.length);
  return <div className="admin-genre-picker">
    <div className="admin-field-heading"><strong>Thể loại truyện</strong><span>Đã chọn {value.length}/30</span></div>
    <p className="cloud-admin-help">Chọn một hoặc nhiều thể loại phù hợp với truyện.</p>
    {value.length > 0 && <div className="admin-selected-genres">{value.map(name => <button key={name} type="button" onClick={() => toggle(name)} aria-label={'Bỏ thể loại ' + name}>{name}<X size={12}/></button>)}</div>}
    <label className="admin-genre-search"><Search size={16}/><input type="search" maxLength={300} aria-label="Tìm thể loại" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm thể loại…"/></label>
    <div className="admin-genre-options" role="group" aria-label="Chọn nhiều thể loại">{visible.map(group => <section key={group.title}><h3>{group.title}</h3><div>{group.items.map(name => <button type="button" key={name} aria-pressed={value.includes(name)} disabled={!value.includes(name) && value.length >= 30} onClick={() => toggle(name)}>{value.includes(name) && <Check size={13}/>}{name}</button>)}</div></section>)}{!visible.length && <p>Không tìm thấy thể loại phù hợp.</p>}</div>
  </div>;
}

function NovelInformation({ novel, genres, onCancel, onSaved }: EditorProps) {
  const [draft, setDraft] = useState({ title: novel.title, author: novel.author, alternativeTitle: novel.alternativeTitle || '', description: novel.description, genres: novel.genres, tags: novel.tags.join(', '), status: novel.status, audioReleaseStatus: audioReleaseStatus(novel) });
  const [visible, setVisible] = useState(novel.visible), [markUpdated, setMarkUpdated] = useState(false), [busy, setBusy] = useState(false), [failure, setFailure] = useState(''), [message, setMessage] = useState('');
  const split = (s: string) => [...new Set(s.split(',').map(v => v.trim()).filter(Boolean))];
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setFailure(''); setMessage('');
    try { const result = await api<{ novel: AdminNovel }>('/api/admin/novels/' + novel.id, { revision: novel.revision, visible, markUpdated, fields: { ...draft, alternativeTitle: draft.alternativeTitle || null, tags: split(draft.tags) } }); onSaved(result.novel); setMarkUpdated(false); setMessage('Đã lưu thông tin truyện.'); }
    catch (cause) { setFailure(errorMessage(cause)); } finally { setBusy(false); }
  }
  function change(key: keyof typeof draft, value: string) { setDraft({ ...draft, [key]: value }); }
  return <form className="cloud-admin-form" onSubmit={submit}><fieldset disabled={busy}>
    <NovelCoverUpload novel={novel} disabled={busy}
      onBusyChange={active => { setBusy(active); if (active) { setFailure(''); setMessage(''); } }}
      onSaved={updated => { onSaved(updated); setMessage('Đã cập nhật ảnh đại diện.'); }} />
    <NovelCoverUpload novel={novel} image="background" disabled={busy}
      onBusyChange={active => { setBusy(active); if (active) { setFailure(''); setMessage(''); } }}
      onSaved={updated => { onSaved(updated); setMessage('Đã cập nhật ảnh bìa.'); }} />
    <label>Tên truyện<input required maxLength={300} value={draft.title} onChange={e => change('title', e.target.value)}/></label>
    <div className="cloud-admin-form-columns"><label>Tác giả<input maxLength={300} value={draft.author} onChange={e => change('author', e.target.value)}/></label><label>Tên khác<input maxLength={300} value={draft.alternativeTitle} onChange={e => change('alternativeTitle', e.target.value)}/></label></div>
    <label>Mô tả<textarea aria-label="Mô tả" maxLength={10000} rows={4} value={draft.description} onChange={e => change('description', e.target.value)}/></label>
    <GenrePicker value={draft.genres} options={genres} onChange={selected => setDraft({ ...draft, genres: selected })}/>
    <label>Thẻ truyện<input value={draft.tags} onChange={e => change('tags', e.target.value)} placeholder="Các thẻ cách nhau bằng dấu phẩy"/></label>
    <div className="cloud-admin-form-columns">
      <label>Trạng thái phát hành<select value={draft.status} onChange={e => change('status', e.target.value)}><option value="ONGOING">Đang ra</option><option value="COMPLETED">Trọn bộ</option><option value="PAUSED">Tạm dừng</option></select></label>
      {!hasNovelAudio(novel) && <label>Trạng thái khi chưa có audio<select value={draft.audioReleaseStatus} onChange={e => change('audioReleaseStatus', e.target.value)}><option value="UPCOMING">Sắp ra mắt</option><option value="UPDATING">Đang cập nhật</option></select></label>}
    </div>
    <label className="cloud-admin-check"><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)}/>Hiển thị truyện trên website</label>
    <label className="cloud-admin-check"><input type="checkbox" checked={markUpdated} onChange={e => setMarkUpdated(e.target.checked)}/>Đánh dấu là mới cập nhật</label>
    {failure && <Notice>{failure}</Notice>}{message && <Notice kind="success">{message}</Notice>}
    <div className="cloud-admin-form-actions"><button type="button" className="button button-secondary" onClick={onCancel}>Đóng</button><button type="submit" className="button button-primary">{busy ? 'Đang lưu…' : 'Lưu thông tin'}</button></div>
  </fieldset></form>;
}

type VoiceDraft = { id: string; name: string; audioKey: string; durationSeconds: number; audioUrl?: string; file?: File };
type ChapterDraft = { id: string; number: number; title: string; status: 'DRAFT' | 'UPCOMING' | 'PUBLISHED'; voices: VoiceDraft[]; existing?: AdminChapter };
function readDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), audio = new Audio();
    const finish = (value?: number) => { clearTimeout(timer); audio.onloadedmetadata = null; audio.onerror = null; audio.removeAttribute('src'); audio.load(); URL.revokeObjectURL(url); if (value) resolve(value); else reject(new Error('Không đọc được audio. Hãy chọn tệp MP3 hoặc WAV hợp lệ.')); };
    const timer = setTimeout(() => finish(), 15000);
    audio.preload = 'metadata'; audio.onloadedmetadata = () => finish(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : undefined); audio.onerror = () => finish(); audio.src = url;
  });
}
function ChapterManager({ novelId, onSaved }: { novelId: string; onSaved: (novel: AdminNovel) => void }) {
  const resource = useResource<{ novel: AdminNovel; chapters: AdminChapter[] }>('/api/admin/novels/' + novelId + '/chapters');
  const [draft, setDraft] = useState<ChapterDraft | null>(null), [busy, setBusy] = useState(false), [failure, setFailure] = useState(''), [message, setMessage] = useState(''), [uploadProgress, setUploadProgress] = useState<number | null>(null), [query, setQuery] = useState('');
  const requestRef = useRef<XMLHttpRequest | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  function edit(chapter?: AdminChapter, number?: number) {
    setFailure(''); setMessage(''); setUploadProgress(null);
    setDraft(chapter ? {
      id: chapter.id, number: chapter.number, title: chapter.title,
      status: chapter.status === 'PUBLISHED' || chapter.status === 'UPCOMING' ? chapter.status : 'DRAFT',
      existing: chapter, voices: chapter.voices.map(voice => ({ ...voice, id: voice.audioKey })),
    } : {
      id: crypto.randomUUID(), number: number ?? Math.max(0, ...(resource.data?.chapters.map(c => c.number) || [])) + 1,
      title: number === 0 ? 'Nghe thử' : '', status: 'DRAFT', voices: [],
    });
  }
  function updateVoice(id: string, fields: Partial<VoiceDraft>) {
    setDraft(current => current && { ...current, voices: current.voices.map(voice => voice.id === id ? { ...voice, ...fields } : voice) });
  }
  async function upload(chapterId: string, selected: File) {
    if (!/\.(mp3|wav)$/i.test(selected.name) || selected.size > 50 * 1024 * 1024 || selected.size < 4) throw new Error('Chọn tệp MP3 hoặc WAV dung lượng tối đa 50 MB.');
    const contentType = /\.wav$/i.test(selected.name) ? 'audio/wav' : 'audio/mpeg';
    const durationSeconds = await readDuration(selected);
    if (durationSeconds > 86400) throw new Error('Audio quá dài. Mỗi chương tối đa 24 giờ.');
    setUploadProgress(0);
    const audioKey = await new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest(); requestRef.current = xhr;
      xhr.open('PUT', '/api/admin/novels/' + novelId + '/chapters/' + chapterId + '/audio'); xhr.setRequestHeader('Content-Type', contentType); xhr.withCredentials = true;
      xhr.upload.onprogress = event => { if (event.lengthComputable) setUploadProgress(Math.round(event.loaded / event.total * 100)); };
      xhr.onerror = () => reject(new Error('Mất kết nối khi tải audio. Hãy thử lại.'));
      xhr.timeout = 300000;
      xhr.ontimeout = () => reject(new Error('Tải audio quá lâu. Kiểm tra kết nối rồi thử lại.'));
      xhr.onabort = () => reject(new Error('Đã dừng tải audio.'));
      xhr.onload = () => { try { const data = JSON.parse(xhr.responseText); if (xhr.status < 200 || xhr.status >= 300) reject(new Error(data.error?.message || 'Tải audio thất bại.')); else resolve(data.audioKey); } catch { reject(new Error('Không nhận được kết quả tải audio.')); } };
      xhr.send(selected);
    });
    return { audioKey, durationSeconds };
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!draft || !resource.data || busy) return;
    setBusy(true); setFailure(''); setMessage('');
    try {
      const voices = [];
      for (const voice of draft.voices) {
        let ready = voice;
        if (voice.file) {
          const uploaded = await upload(draft.id, voice.file);
          ready = { ...voice, ...uploaded, file: undefined, audioUrl: undefined };
          updateVoice(voice.id, ready);
        }
        voices.push({ name: ready.name, audioKey: ready.audioKey, durationSeconds: ready.durationSeconds });
      }
      const result = await api<{ novel: AdminNovel; message: string }>('/api/admin/novels/' + novelId + '/chapters', { id: draft.id, revision: resource.data.novel.revision, number: draft.number, title: draft.title, published: draft.status === 'PUBLISHED', status: draft.status, voices });
      onSaved(result.novel); resource.reload(); setDraft(null); setMessage(result.message); setUploadProgress(null);
    } catch (cause) { setFailure(errorMessage(cause)); } finally { requestRef.current = null; setBusy(false); }
  }
  const chapters = resource.data?.chapters || [];
  const term = normalizeSearch(query);
  const filtered = chapters.filter(c => normalizeSearch(c.number + ' ' + c.title).includes(term));
  return <div className="admin-chapters">
    <div className="admin-chapters-heading"><div><h3>Quản lý chương audio</h3><p>Tải MP3 hoặc WAV lên, lưu bản nháp hoặc xuất bản ngay trên website.</p></div><div className="admin-chapter-buttons"><button className="button button-secondary" type="button" disabled={busy || resource.loading || chapters.some(c => c.number === 0)} onClick={() => edit(undefined, 0)}>+ Chương 0 nghe thử</button><button className="button button-primary" type="button" disabled={busy || resource.loading} onClick={() => edit()}><Plus size={16}/>Thêm chương</button></div></div>
    {resource.error && <Notice>{resource.error}<button type="button" className="text-button" onClick={resource.reload}>Thử lại</button></Notice>}
    {message && <Notice kind="success">{message}</Notice>}
    {draft && <form className="cloud-admin-form admin-chapter-form" onSubmit={submit}><fieldset disabled={busy}>
      <div className="admin-field-heading"><h3>{draft.existing ? 'Chỉnh sửa chương' : 'Thêm chương mới'}</h3><button type="button" className="text-button" aria-label="Hủy chỉnh sửa chương" onClick={() => { setDraft(null); setFailure(''); }}><X size={18}/></button></div>
      <div className="admin-chapter-fields"><label>Số chương<input type="number" min={0} max={1000000} step={1} required value={draft.number} onChange={e => setDraft({ ...draft, number: e.target.valueAsNumber })}/></label><label>Tên chương<input required maxLength={300} placeholder="Nhập tên chương" value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label></div>
      {draft.number === 0 && <p className="admin-trial-note">Chương 0 sẽ đứng đầu danh sách và có nhãn “Nghe thử”.</p>}
      <section className="admin-chapter-voices" aria-label="Giọng đọc">
        <h3>Giọng đọc</h3>
        {draft.voices.map((voice, index) => <div className="admin-chapter-voice" key={voice.id}>
          <div className="admin-field-heading">
            <strong>{index === 0 ? 'Giọng mặc định' : 'Giọng ' + (index + 1)}</strong>
            <button type="button" className="text-button" aria-label={'Bỏ giọng ' + (index + 1)} onClick={() => setDraft({ ...draft, voices: draft.voices.filter(item => item.id !== voice.id) })}><X size={16}/></button>
          </div>
          <label>Tên giọng đọc<input required={Boolean(voice.file) || !voice.audioKey} maxLength={300} value={voice.name} placeholder="Ví dụ: Nam Minh" onChange={event => updateVoice(voice.id, { name: event.target.value })}/></label>
          <label className="admin-audio-upload"><Upload size={20}/><strong>{voice.file?.name || (voice.audioKey ? 'Thay tệp audio' : 'Chọn tệp audio')}</strong><span>MP3 hoặc WAV PCM 16-bit · Tối đa 50 MB</span><input type="file" required={!voice.audioKey} accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/wave,.mp3,.wav" onChange={event => updateVoice(voice.id, { file: event.target.files?.[0] })}/></label>
          {!voice.file && voice.audioUrl && <audio className="admin-audio-preview" controls preload="none" src={voice.audioUrl}/>}
          {!voice.file && voice.audioKey && !voice.audioUrl && <p className="cloud-admin-help">Đã tải tệp · {clock(voice.durationSeconds)}</p>}
        </div>)}
        <button type="button" className="button button-secondary" disabled={draft.voices.length >= 10} onClick={() => setDraft({ ...draft, voices: [...draft.voices, { id: crypto.randomUUID(), name: '', audioKey: '', durationSeconds: 0 }] })}><Plus size={16}/>Thêm giọng đọc</button>
      </section>
      <label>Hiển thị chương<select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as ChapterDraft['status'] })}><option value="DRAFT">Bản nháp — chỉ admin xem được</option><option value="UPCOMING">Sắp ra mắt — hiển thị, chưa cho nghe</option><option value="PUBLISHED">Xuất bản — mọi người có thể nghe</option></select></label>
      <p className="cloud-admin-help">Bản nháp chỉ quản trị viên xem được. Sắp ra mắt hiển thị tên chương nhưng chưa cho nghe. Xuất bản cần có audio.</p>
      {busy && <div className="admin-upload-progress" role="status"><span>{uploadProgress === null ? 'Đang kiểm tra và lưu chương…' : uploadProgress < 100 ? `Đang tải audio: ${uploadProgress}%` : 'Đang lưu chương…'}</span>{uploadProgress !== null && <progress max={100} value={uploadProgress}/>}</div>}
      {failure && <Notice>{failure}<button type="button" className="text-button" onClick={resource.reload}>Tải lại danh sách</button></Notice>}
      <div className="cloud-admin-form-actions"><button type="button" className="button button-secondary" onClick={() => setDraft(null)}>Hủy</button><button type="submit" className="button button-primary">{busy ? 'Đang lưu…' : draft.status === 'PUBLISHED' ? 'Lưu và xuất bản' : draft.status === 'UPCOMING' ? 'Lưu chương sắp ra mắt' : 'Lưu bản nháp'}</button></div>
    </fieldset></form>}
    <label className="admin-chapter-search"><Search size={16}/><input type="search" maxLength={300} aria-label="Tìm chương trong admin" placeholder="Tìm theo số hoặc tên chương…" value={query} onChange={e => setQuery(e.target.value)}/></label>
    {resource.loading && !resource.data ? <Loading/> : <div className="admin-chapter-list">{filtered.map(chapter => <div className="admin-chapter-row" key={chapter.id}><span className="admin-chapter-number">{String(chapter.number).padStart(2, '0')}</span><div><strong>{chapter.title}</strong><small>{chapter.number === 0 ? 'Nghe thử · ' : ''}{chapter.audioKey ? clock(chapter.durationSeconds) : 'Chưa có audio'}</small></div><span className={'admin-chapter-status ' + (chapter.status === 'PUBLISHED' ? 'is-published' : '')}>{chapter.status === 'PUBLISHED' ? 'Đã xuất bản' : chapter.status === 'UPCOMING' ? 'Sắp ra mắt' : 'Bản nháp'}</span><button type="button" className="button button-secondary" disabled={busy} aria-label={'Sửa chương ' + chapter.number} onClick={() => edit(chapter)}><Pencil size={14}/><span>Chỉnh sửa</span></button></div>)}{!filtered.length && <div className="admin-chapter-empty"><FileAudio size={30}/><strong>{query ? 'Không tìm thấy chương' : 'Chưa có chương audio'}</strong><p>{query ? 'Thử tên hoặc số chương khác.' : 'Thêm chương đầu tiên hoặc chương 0 để mọi người nghe thử.'}</p></div>}</div>}
  </div>;
}

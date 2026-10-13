'use client';

import Link from 'next/link';
import { CommentsSection } from '../../comments/components/comments';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Share2, Headphones, BookOpen, Sparkles } from 'lucide-react';
import { ListPicker } from '../../library/components/reading-lists';
import { api, errorMessage } from '../../../shared/api/client';
import { clock, dateLabel, durationLabel } from '../../../shared/format';
import { useResource } from '../../../shared/hooks/use-resource';
import { type Novel, type NovelDetail } from '../types';
import { Icon } from '../../../components/icons';
import { useListening } from '../../listening/components/listening';
import { usePlayer } from '../../listening/components/player-context';
import { Cover } from './cover';
import { EmptyState, Loading, Notice } from '../../../components/feedback';
import { hasNovelAudio, novelStatusLabel } from '../domain/novel-status';

const tabs = [{ id: 'chapters', label: 'Danh sách chương' }, { id: 'about', label: 'Giới thiệu' }, { id: 'related', label: 'Truyện tương tự' }] as const;
type DetailTab = typeof tabs[number]['id'];
const normalize = (value: string) => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export function NovelDetailView({ novelId }: { novelId: string }) {
  const { data, loading, error } = useResource<NovelDetail>(`/api/novels/${novelId}`);
  const library = useResource<{ favorites: Novel[]; following: Novel[] }>('/api/library');
  const catalog = useResource<{ novels: Novel[] }>('/api/catalog');
  const listening = useListening();
  const player = usePlayer();
  const [actionError, setActionError] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [descending, setDescending] = useState(false);
  const [tab, setTab] = useState<DetailTab>('chapters');
  useEffect(() => { setQuery(''); setTab('chapters'); setActionError(''); setShareMessage(''); }, [novelId]);
  if (loading) return <Loading label="Đang mở câu chuyện…" />;
  if (error || !data) return <Notice>{error || 'Không tìm thấy truyện này.'}</Notice>;
  const { novel, chapters } = data;
  const saved = library.data?.favorites.some(entry => entry.id === novelId) || false;
  const following = library.data?.following.some(entry => entry.id === novelId) || false;
  const progress = listening.items.find(item => item.novel.id === novelId && chapters.some(chapter => chapter.id === item.chapter.id));
  const playable = chapters.filter(chapter => Boolean(chapter.audioUrl));
  const unfinished = progress && progress.positionSeconds < progress.durationSeconds - 0.5 ? progress : undefined;
  const resume = playable.find(chapter => chapter.id === unfinished?.chapter.id) || playable[0];
  const resumeIsPlaying = !!resume && player.track?.chapter.id === resume.id && player.playing;
  const visible = chapters.filter(chapter => normalize(`${chapter.number} ${chapter.title}`).includes(normalize(query))).sort((a, b) => descending ? b.number - a.number : a.number - b.number);
  const related = (catalog.data?.novels || []).filter(entry => entry.id !== novelId).map(entry => ({ entry, score: entry.genres.filter(genre => novel.genres.includes(genre)).length })).sort((a, b) => b.score - a.score).slice(0, 6).map(item => item.entry);
  const language = ({ vi: 'Tiếng Việt', zh: 'Tiếng Trung', en: 'Tiếng Anh', ja: 'Tiếng Nhật', ko: 'Tiếng Hàn' } as Record<string, string>)[novel.sourceLanguage] || novel.sourceLanguage;

  async function updateLibrary(kind: 'favorite' | 'follow', active: boolean) {
    setBusy(true); setActionError('');
    try { await api('/api/library', { novelId, kind, active }); library.reload(); }
    catch (cause) { setActionError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function share() {
    setActionError(''); setShareMessage('');
    try { await navigator.clipboard.writeText(window.location.href); setShareMessage('Đã sao chép liên kết truyện.'); }
    catch { setActionError('Chưa thể sao chép tự động. Bạn có thể sao chép liên kết trên thanh địa chỉ.'); }
  }
  function changeTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault(); setTab(tabs[next].id); document.getElementById(`story-tab-${tabs[next].id}`)?.focus();
  }
  return <article className="story-detail">
    <div className="story-backdrop" aria-hidden="true">{novel.coverUrl && <img src={novel.coverUrl} alt="" />}</div>
    <Link href="/search" className="story-back-link"><Icon name="chevron" size={15} />Khám phá truyện</Link>
    <div className="story-layout">
      <aside className="story-info" aria-label="Thông tin truyện">
        <Cover key={novel.id} novel={novel} className="story-poster" />
        <div className="story-identity">
          <span className="story-kicker">GHIỀN AUDIO · TRUYỆN AUDIO</span>
          <h1>{novel.title}</h1>
          {novel.alternativeTitle && <p className="story-alternative">{novel.alternativeTitle}</p>}
          <div className="story-badges"><span className="story-status">{novelStatusLabel(novel)}</span><span>{chapters.length} chương</span>{hasNovelAudio(novel)&&<span>{durationLabel(novel.totalDurationSeconds)}</span>}</div>
          <div className="story-genres">{novel.genres.map(genre => <Link key={genre} href={`/search?q=${encodeURIComponent(genre)}`}>{genre}</Link>)}</div>
          <p className="story-summary">{novel.description || 'Nội dung giới thiệu đang được cập nhật.'}</p>
          {novel.description && <button className="story-more" onClick={() => setTab('about')}>Đọc giới thiệu<Icon name="arrow" size={14} /></button>}
          <dl className="story-facts">
            <div><dt>Tác giả</dt><dd>{novel.author || 'Đang cập nhật'}</dd></div>
            <div><dt>Ngôn ngữ gốc</dt><dd>{language}</dd></div>
            <div><dt>Giọng đọc</dt><dd>{novel.voiceName || 'Theo từng chương'}</dd></div>
            <div><dt>Lượt nghe</dt><dd>{novel.listeningCount.toLocaleString('vi-VN')}</dd></div>
            <div><dt>Theo dõi</dt><dd>{novel.followers.toLocaleString('vi-VN')}</dd></div>
          </dl>
        </div>
      </aside>
      <div className="story-main">
        <div className="story-actions">
          <button className="story-listen" disabled={!resume} onClick={() => resume && (resumeIsPlaying ? player.toggle() : player.play(novel, resume, chapters, unfinished?.chapter.id === resume.id ? unfinished.positionSeconds : 0))}><Icon name={resumeIsPlaying ? 'pause' : 'play'} size={23} /><span>{!resume ? novelStatusLabel(novel) : resumeIsPlaying ? 'Tạm dừng' : unfinished ? 'Tiếp tục nghe' : 'Nghe ngay'}</span></button>
          <div className="story-secondary-actions">
            <button className="story-action" aria-pressed={following} disabled={busy || library.loading} onClick={() => void updateLibrary('follow', !following)}><Icon name={following ? 'check' : 'heart'} size={21}/><span>{following ? 'Đang theo dõi' : 'Theo dõi'}</span></button>
            <button className="story-action" aria-pressed={saved} disabled={busy || library.loading} onClick={() => void updateLibrary('favorite', !saved)}><Icon name={saved ? 'check' : 'library'} size={21}/><span>{saved ? 'Đã lưu truyện' : 'Lưu truyện'}</span></button>
            <div className="story-action-picker"><ListPicker novel={novel}/></div>
            <button className="story-action" onClick={() => void share()}><Share2 size={21} strokeWidth={1.7}/><span>Chia sẻ</span></button>
          </div>
        </div>
        {actionError && <Notice>{actionError}</Notice>}
        <p className="story-share-feedback" role="status">{shareMessage}</p>
        <div className="story-tabs" role="tablist" aria-label="Nội dung truyện">{tabs.map((item, index) => <button key={item.id} role="tab" id={`story-tab-${item.id}`} aria-controls="story-panel" aria-selected={tab === item.id} tabIndex={tab === item.id ? 0 : -1} onKeyDown={event => changeTab(event, index)} onClick={() => setTab(item.id)}><i className="story-pc-tab-icon" aria-hidden="true">{item.id === 'chapters' ? <Headphones size={16}/> : item.id === 'about' ? <BookOpen size={16}/> : <Sparkles size={16}/>}</i>{item.label}{item.id === 'chapters' && <span>{chapters.length}</span>}</button>)}</div>
        <section id="story-panel" className="story-panel" role="tabpanel" tabIndex={0} aria-labelledby={`story-tab-${tab}`}>
          {tab === 'chapters' ? <>
            <div className="story-pc-audio-note"><span aria-hidden="true"/>{playable.length ? 'Tiến độ đang nghe lưu trên thiết bị. Lượt nghe được ghi nhận khi nghe hết chương.' : 'Audio đang được chuẩn bị. Theo dõi truyện để tìm lại khi chương mới được phát hành.'}</div>
            <div className="story-pc-recording"><Headphones size={16}/><strong>GIỌNG ĐỌC</strong><span>{novel.voiceName || 'Theo từng chương'}</span></div>
            <div className="story-chapter-heading"><h2><span className="story-chapter-heading-mobile">Chọn chương để nghe</span><span className="story-chapter-heading-pc"><Icon name="list" size={16}/>Danh sách chương</span></h2><span>{playable.length}/{chapters.length} chương có audio</span></div>
            <div className="story-chapter-tools">
              <label className="story-chapter-search"><Icon name="search" size={18}/><input type="search" aria-label="Tìm chương" placeholder="Tìm tên hoặc số chương…" value={query} onChange={event => setQuery(event.target.value)}/></label>
              <select aria-label="Thứ tự chương" value={descending ? 'desc' : 'asc'} onChange={event => setDescending(event.target.value === 'desc')}><option value="asc">Cũ nhất trước</option><option value="desc">Mới nhất trước</option></select>
            </div>
            {visible.length ? <div className="story-chapters">{visible.map(chapter => {
              const chapterProgress = listening.items.find(entry => entry.chapter.id === chapter.id);
              const current = player.track?.chapter.id === chapter.id;
              const playing = current && player.playing;
              return <button key={chapter.id} title={`Chương ${chapter.number}: ${chapter.title} · ${clock(chapter.durationSeconds)}`} className={`story-chapter ${current ? 'is-current' : ''}`} disabled={!chapter.audioUrl} aria-label={`${playing ? 'Tạm dừng' : 'Phát'} chương ${chapter.number}: ${chapter.title}`} onClick={() => current ? player.toggle() : player.play(novel, chapter, chapters, chapterProgress?.positionSeconds || 0)}>
                <span className="story-chapter-top"><span>{chapter.number === 0 ? 'Chương 0 · Nghe thử' : 'Chương ' + String(chapter.number).padStart(2, '0')}</span><Icon name={playing ? 'pause' : 'play'} size={18}/></span>
                <strong>{chapter.title}</strong>
                <span className="story-chapter-meta"><span>{chapter.audioUrl ? clock(chapter.durationSeconds) : 'Đang chuẩn bị'}</span>{chapter.publishedAt && <span>{dateLabel(chapter.publishedAt)}</span>}</span>
                {chapterProgress && <span className="story-chapter-progress"><span>Đã nghe {clock(chapterProgress.positionSeconds)}</span><i><b style={{width:`${Math.min(100, chapterProgress.positionSeconds / Math.max(chapterProgress.durationSeconds, 1) * 100)}%`}}/></i></span>}
              </button>;
            })}</div> : <EmptyState title={query ? 'Không tìm thấy chương này' : 'Chương audio đang được chuẩn bị'}>{query ? 'Thử một số chương hoặc tên khác.' : 'Các chương sẽ xuất hiện tại đây sau khi phát hành.'}</EmptyState>}
          </> : tab === 'about' ? <div className="story-about"><h2>Giới thiệu truyện</h2><dl className="story-about-facts"><div><dt>Tác giả</dt><dd>{novel.author || "Đang cập nhật"}</dd></div><div><dt>Ngôn ngữ gốc</dt><dd>{language}</dd></div><div><dt>Giọng đọc</dt><dd>{novel.voiceName || "Theo từng chương"}</dd></div></dl><p>{novel.description || 'Nội dung giới thiệu đang được cập nhật.'}</p>{novel.tags.length > 0 && <div className="story-genres">{novel.tags.map(tag => <Link key={tag} href={`/search?q=${encodeURIComponent(tag)}`}>#{tag}</Link>)}</div>}</div> : <>
            <div className="story-chapter-heading"><h2>Khám phá câu chuyện tiếp theo</h2></div>
            {catalog.loading ? <Loading/> : catalog.error ? <Notice>{catalog.error}<button className="text-link" onClick={catalog.reload}>Thử lại</button></Notice> : related.length ? <div className="story-related">{related.map(entry => <Link key={entry.id} href={`/novels/${entry.id}`} className="story-related-card"><Cover novel={entry}/><strong>{entry.title}</strong><span>{entry.chapterCount} chương · {entry.genres[0] || 'Truyện audio'}</span></Link>)}</div> : <EmptyState title="Chưa có truyện gợi ý">Truyện mới sẽ xuất hiện khi được phát hành.</EmptyState>}
          </>}
        </section>
        <CommentsSection key={novelId} novelId={novelId}/>
      </div>
    </div>
  </article>;
}



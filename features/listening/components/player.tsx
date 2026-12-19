'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Volume2, VolumeX, Timer, ListMusic, Gauge, AudioLines, Flag, Check } from 'lucide-react';
import { Popover as RadixPopover } from 'radix-ui';
import { Popover, PopoverTrigger, PopoverContent } from '../../../components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '../../../components/ui/toggle-group';
import { Switch } from '../../../components/ui/switch';
import { clock } from '../../../shared/format';
import { Icon } from '../../../components/icons';
import { usePlayer } from './player-context';
import { Cover } from '../../novels/components/cover';
import { chapterGroups, selectChapters } from '../../novels/domain/chapter-groups';
import type { Chapter } from '../../novels/types';
import { ChapterReportDialog } from '../../chapter-reports/components/report-dialog';

function Transport({ large = false }: { large?: boolean }) {
  const player = usePlayer();
  const index = player.track?.queue.findIndex((item) => item.id === player.track?.chapter.id) ?? -1;
  return (
    <div className={`transport ${large ? 'transport-large' : ''}`}>
      <button
        className="icon-button"
        aria-label="Chương trước"
        disabled={!player.track || index <= 0}
        onClick={() => player.skip(-1)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M2 2h2v12H2zM14 2v12L5 8z" /></svg>
      </button>
      <button
        className="main-play"
        aria-label={player.playing ? 'Tạm dừng' : 'Phát audio'}
        disabled={!player.track}
        onClick={player.toggle}
      >
        <Icon name={player.playing ? 'pause' : 'play'} size={large ? 27 : 22} />
      </button>
      <button
        className="icon-button"
        aria-label="Chương tiếp theo"
        disabled={!player.track || index >= player.track.queue.length - 1}
        onClick={() => player.skip(1)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M12 2h2v12h-2zM2 2l9 6-9 6z" /></svg>
      </button>
    </div>
  );
}
function Seek({ name }: { name: string }) {
  const player = usePlayer();
  return (
    <div className="seek-row">
      <span>{clock(player.position)}</span>
      <input
        type="range"
        min={0}
        max={player.duration || 1}
        step={0.1}
        value={Math.min(player.position, player.duration || 1)}
        aria-label={name}
        className="audio-range"
        style={{ "--range-fill": `${player.duration ? Math.min(100, player.position / player.duration * 100) : 0}%` } as CSSProperties}
        aria-valuetext={`${clock(player.position)} trên ${clock(player.duration)}`}
        disabled={!player.track}
        onChange={(event) => player.seek(Number(event.target.value))}
      />
      <span>{clock(player.duration)}</span>
    </div>
  );
}
function Settings() {
  const player = usePlayer();
  const sleepValue = player.sleepMinutes ? [15, 30, 45, 60].find(value => value >= player.sleepMinutes) || 60 : 0;
  return <div className="playback-settings refined-settings">
    <section>
      <h3><Gauge size={17} />Tốc độ phát <span>{player.speed}×</span></h3>
      <ToggleGroup type="single" className="audio-choice-grid" value={String(player.speed)}
        onValueChange={value => { if (value) player.setSpeed(Number(value)); }} aria-label="Tốc độ phát">
        {[0.75, 1, 1.25, 1.5, 1.75, 2].map(value => <ToggleGroupItem key={value} value={String(value)} aria-label={`Tốc độ ${value}×`}>{value}×</ToggleGroupItem>)}
      </ToggleGroup>
    </section>
    <section>
      <h3><Timer size={17} />Hẹn giờ ngủ</h3>
      <ToggleGroup type="single" className="audio-choice-grid sleep-choices" value={String(sleepValue)}
        onValueChange={value => { if (value) player.setSleep(Number(value)); }} aria-label="Hẹn giờ ngủ">
        {[0, 15, 30, 45, 60].map(value => <ToggleGroupItem key={value} value={String(value)} aria-label={value ? `Dừng sau ${value} phút` : 'Tắt hẹn giờ'}>{value ? `${value} phút` : 'Tắt'}</ToggleGroupItem>)}
      </ToggleGroup>
      <p className="audio-setting-note">{player.sleepMinutes > 0 ? `Tự dừng sau khoảng ${player.sleepMinutes} phút.` : 'Tự dừng audio khi đến giờ bạn chọn.'}</p>
    </section>
    <div className="audio-auto-next"><span><strong>Tự chuyển chương</strong><small>Nghe tiếp chương kế khi kết thúc</small></span>
      <Switch className="audio-switch" aria-label="Tự chuyển chương" checked={player.autoNext} onCheckedChange={player.setAutoNext} />
    </div>
  </div>;
}

function FullPlayerChapters({ queue, current, onPlay }: {
  queue: Chapter[]; current: Chapter; onPlay: (chapter: Chapter) => void;
}) {
  const [query, setQuery] = useState('');
  const [groupStart, setGroupStart] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => chapterGroups(queue), [queue]);
  const group = groups.find(item => item.start === groupStart)
    ?? groups.find(item => item.start <= current.number && current.number <= item.end)
    ?? groups[0];
  const term = query.trim();
  const chapters = useMemo(() => /^\d+$/.test(term)
    ? queue.filter(chapter => chapter.number === Number(term))
    : selectChapters(queue, group, term, false), [queue, group, term]);
  const visible = chapters.slice(0, 100);
  useEffect(() => { if (list.current) list.current.scrollTop = 0; }, [group, term]);

  return <section className="full-player-chapters" aria-labelledby="full-player-chapters-title">
    <header><h3 id="full-player-chapters-title">Danh sách chương</h3><span>{queue.length} chương</span></header>
    {(queue.length > 10 || groups.length > 1) && <div className="full-player-chapter-tools">
      <input type="search" aria-label="Tìm chương trong trình phát" placeholder="Tìm số hoặc tên chương…"
        value={query} onChange={event => setQuery(event.target.value)} maxLength={300}/>
      {groups.length > 1 && !term && <select aria-label="Nhóm chương trong trình phát"
        value={group?.start} onChange={event => setGroupStart(Number(event.target.value))}>
        {groups.map(item => <option key={item.start} value={item.start}>
          {item.start === item.end ? `Chương ${item.start}` : `Chương ${item.start}–${item.end}`}
        </option>)}
      </select>}
    </div>}
    {chapters.length > visible.length && <p className="muted">Hiển thị {visible.length}/{chapters.length} kết quả. Nhập thêm để thu hẹp tìm kiếm.</p>}
    {visible.length ? <div className="full-player-chapter-list" ref={list}>
      {visible.map(chapter => <button key={chapter.id} type="button"
        aria-current={chapter.id === current.id ? 'true' : undefined}
        onClick={() => { setGroupStart(null); onPlay(chapter); }}>
        <span>{chapter.number}. {chapter.title}</span>
        <span>{clock(chapter.durationSeconds)}</span>
      </button>)}
    </div> : <p role="status" className="muted">Không tìm thấy chương.</p>}
  </section>;
}

export function GlobalPlayer() {
  const player = usePlayer();
  const [reportChapter, setReportChapter] = useState<Chapter | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const previousVolume = useRef(0.8);
  useEffect(() => {
    if (player.expanded && !dialog.current?.open) dialog.current?.showModal();
    else if (!player.expanded && dialog.current?.open) dialog.current?.close();
  }, [player.expanded]);
  useEffect(() => {
    if (!player.expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [player.expanded]);
  if (!player.hasStartedListening || !player.track) return null;
  const { novel, chapter, queue } = player.track;
  const voices = chapter.voices ?? [];
  return (
    <>
      <footer
        className={`global-player ${player.track ? 'has-track' : 'no-track'}`}
        aria-label="Trình phát audio"
      >
        <button
          className="player-track"
          onClick={() => player.track && player.setExpanded(true)}
          aria-label={
            player.track ? `Mở trình phát: ${player.track.novel.title}` : 'Chưa chọn truyện'
          }
          disabled={!player.track}
        >
          {player.track ? (
            <Cover novel={player.track.novel} className="player-cover" />
          ) : (
            <span className="player-cover-placeholder">
              <Icon name="headphones" size={24} />
            </span>
          )}
          <span className="player-track-text">
            <strong>{player.track?.novel.title || 'Câu chuyện tiếp theo đang chờ bạn'}</strong>
            <span>
              {player.track
                ? `Chương ${chapter.number} · ${chapter.voiceName || chapter.title}`
                : 'Chọn một truyện để bắt đầu nghe'}
            </span>
          </span>
        </button>
        <div className="player-center">
          <Transport />
          <Seek name="Vị trí phát" />
        </div>
        <div className="player-tools">
          <div className="player-chapter-actions">
            {voices.length > 1 && <Popover key={chapter.id}>
              <PopoverTrigger asChild>
                <button type="button" className="audio-option-button" aria-label={`Chọn giọng đọc chương ${chapter.number}`} title="Chọn giọng đọc"><AudioLines size={18} /></button>
              </PopoverTrigger>
              <PopoverContent className="audio-options-panel player-voice-panel" side="top" align="end" sideOffset={12} collisionPadding={12} aria-label="Giọng đọc">
                <div className="audio-panel-title">Giọng đọc</div>
                <div className="audio-queue-list">
                  {voices.map(voice => {
                    const selected = voice.audioUrl === chapter.audioUrl;
                    return <RadixPopover.Close asChild key={voice.audioUrl}>
                      <button type="button" className={selected ? 'is-current' : ''} aria-pressed={selected}
                        onClick={() => { if (!selected) player.play(novel, chapter, queue, 0, voice.audioUrl); }}>
                        <span>{voice.name}</span>{selected && <Check size={16} aria-hidden="true" />}
                      </button>
                    </RadixPopover.Close>;
                  })}
                </div>
              </PopoverContent>
            </Popover>}
            <button type="button" className="audio-option-button" title="Báo lỗi chương" aria-label={`Báo lỗi chương ${chapter.number}`}
              onClick={() => setReportChapter(chapter)}><Flag size={17} /></button>
          </div>
          <div className="player-options">
          <span className="volume-control">
            <button className="icon-button" title={player.volume ? 'Tắt tiếng' : 'Bật tiếng'} aria-label={player.volume ? 'Tắt tiếng' : 'Bật tiếng'}
              onClick={() => { if (player.volume) { previousVolume.current = player.volume; player.setVolume(0); } else player.setVolume(previousVolume.current); }}>
              {player.volume ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <input aria-label="Âm lượng" type="range" className="audio-range" min={0} max={1} step={0.05}
              value={player.volume} style={{ "--range-fill": `${player.volume * 100}%` } as CSSProperties}
              aria-valuetext={`${Math.round(player.volume * 100)} phần trăm`}
              onChange={event => player.setVolume(Number(event.target.value))} />
          </span>
          <Popover>
            <PopoverTrigger asChild><button className="audio-option-button" aria-label="Tùy chọn phát" title="Tốc độ và hẹn giờ">
              <Gauge size={17} /><span>{player.speed}×</span>{player.sleepMinutes > 0 && <span className="sleep-badge"><Timer size={12} />{player.sleepMinutes}p</span>}
            </button></PopoverTrigger>
            <PopoverContent className="audio-options-panel" side="top" align="end" sideOffset={18} collisionPadding={12} aria-label="Tùy chọn phát">
              <div className="audio-panel-title">Tùy chỉnh trải nghiệm nghe</div><Settings />
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild><button className="audio-option-button queue-trigger" disabled={!player.track} aria-label="Mở danh sách chương" title="Danh sách chương"><ListMusic size={20} /></button></PopoverTrigger>
            <PopoverContent className="audio-options-panel audio-queue-panel" side="top" align="end" sideOffset={18} collisionPadding={12} aria-label="Danh sách chương">
              <div className="audio-panel-title">Danh sách chương <span>{player.track?.queue.length || 0} chương</span></div>
              <p className="audio-queue-novel">{player.track?.novel.title}</p>
              <div className="audio-queue-list">
                {player.track?.queue.map(chapter => <button key={chapter.id} className={chapter.id === player.track?.chapter.id ? 'is-current' : ''}
                  aria-current={chapter.id === player.track?.chapter.id ? 'true' : undefined}
                  onClick={() => player.play(player.track!.novel, chapter, player.track!.queue)}>
                  <span className="queue-number">{chapter.number}</span><span className="queue-title"><strong>{chapter.title}</strong><small>{chapter.id === player.track?.chapter.id ? 'Đang chọn' : 'Chương ' + chapter.number}</small></span><span>{clock(chapter.durationSeconds)}</span>
                </button>)}
              </div>
            </PopoverContent>
          </Popover>
          </div>
        </div>
        <button
          className="mini-play icon-button"
          aria-label={player.playing ? 'Tạm dừng' : 'Phát audio'}
          disabled={!player.track}
          onClick={player.toggle}
        >
          <Icon name={player.playing ? 'pause' : 'play'} size={25} />
        </button>
        {player.error && (
          <div className="player-error" role="alert">
            {player.error}
          </div>
        )}
      </footer>
      <dialog
        ref={dialog}
        className="full-player"
        onCancel={() => player.setExpanded(false)}
        onClose={() => player.setExpanded(false)}
        aria-labelledby="full-player-title"
      >
        {player.track && (
          <>
            <div className="full-player-top">
              <span className="eyebrow">ĐANG PHÁT TRÊN GHIỀN AUDIO</span>
              <button
                className="icon-button"
                onClick={() => player.setExpanded(false)}
                aria-label="Thu nhỏ trình phát"
              >
                <Icon name="down" />
              </button>
            </div>
            <Cover novel={player.track.novel} className="full-player-cover" />
            <Link
              href={`/novels/${player.track.novel.id}`}
              onClick={() => player.setExpanded(false)}
            >
              <h2 id="full-player-title">{player.track.novel.title}</h2>
            </Link>
            <p className="muted">
              Chương {player.track.chapter.number} · {player.track.chapter.title}{player.track.chapter.voiceName && ' · ' + player.track.chapter.voiceName}
            </p>
            <Seek name="Vị trí phát toàn màn hình" />
            <Transport large />
            <Settings />
            {player.syncNote && <p className="sync-note" role="status">{player.syncNote}</p>}
            {player.expanded && <FullPlayerChapters key={novel.id} queue={queue} current={chapter}
              onPlay={selected => player.play(novel, selected, queue)} />}
          </>
        )}
      </dialog>
      {reportChapter && <ChapterReportDialog chapter={reportChapter} onClose={() => setReportChapter(null)} />}
    </>
  );
}

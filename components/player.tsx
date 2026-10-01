'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { clock } from './api';
import { Icon } from './icons';
import { usePlayer } from './player-context';
import { Cover } from './ui';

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
        <Icon name="previous" />
      </button>
      {large && (
        <button
          className="icon-button skip-seconds"
          aria-label="Lùi 15 giây"
          onClick={() => player.seek(player.position - 15)}
        >
          −15
        </button>
      )}
      <button
        className="main-play"
        aria-label={player.playing ? 'Tạm dừng' : 'Phát audio'}
        disabled={!player.track}
        onClick={player.toggle}
      >
        <Icon name={player.playing ? 'pause' : 'play'} size={large ? 27 : 22} />
      </button>
      {large && (
        <button
          className="icon-button skip-seconds"
          aria-label="Tiến 15 giây"
          onClick={() => player.seek(player.position + 15)}
        >
          +15
        </button>
      )}
      <button
        className="icon-button"
        aria-label="Chương tiếp theo"
        disabled={!player.track || index >= player.track.queue.length - 1}
        onClick={() => player.skip(1)}
      >
        <Icon name="next" />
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
        disabled={!player.track}
        onChange={(event) => player.seek(Number(event.target.value))}
      />
      <span>{clock(player.duration)}</span>
    </div>
  );
}
function Settings() {
  const player = usePlayer();
  return (
    <div className="playback-settings">
      <label>
        Tốc độ
        <select
          aria-label="Tốc độ phát"
          value={player.speed}
          onChange={(event) => player.setSpeed(Number(event.target.value))}
        >
          {[0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => (
            <option key={value} value={value}>
              {value}×
            </option>
          ))}
        </select>
      </label>
      <label>
        Hẹn giờ ngủ
        <select
          aria-label="Hẹn giờ ngủ"
          value={
            player.sleepMinutes
              ? [15, 30, 45, 60].find((value) => value >= player.sleepMinutes) || 60
              : 0
          }
          onChange={(event) => player.setSleep(Number(event.target.value))}
        >
          <option value={0}>Tắt</option>
          {[15, 30, 45, 60].map((value) => (
            <option key={value} value={value}>
              {value} phút
            </option>
          ))}
        </select>
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          checked={player.autoNext}
          onChange={(event) => player.setAutoNext(event.target.checked)}
        />
        Tự chuyển chương
      </label>
      {player.sleepMinutes > 0 && (
        <p className="muted">Dừng sau khoảng {player.sleepMinutes} phút.</p>
      )}
    </div>
  );
}

export function GlobalPlayer() {
  const player = usePlayer();
  const dialog = useRef<HTMLDialogElement>(null);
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
                ? `Chương ${player.track.chapter.number} · ${player.track.chapter.title}`
                : 'Chọn một truyện để bắt đầu nghe'}
            </span>
          </span>
        </button>
        <div className="player-center">
          <Transport />
          <Seek name="Vị trí phát" />
        </div>
        <div className="player-options">
          <span className="volume-control">
            <Icon name="volume" size={18} />
            <input
              aria-label="Âm lượng"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={player.volume}
              onChange={(event) => player.setVolume(Number(event.target.value))}
            />
          </span>
          <details className="player-settings">
            <summary aria-label="Tùy chọn phát">
              <Icon name="settings" size={19} />
            </summary>
            <Settings />
          </details>
          <button
            className="icon-button"
            disabled={!player.track}
            aria-label="Mở danh sách chương"
            onClick={() => player.setExpanded(true)}
          >
            <Icon name="list" />
          </button>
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
              Chương {player.track.chapter.number} · {player.track.chapter.title}
            </p>
            <Seek name="Vị trí phát toàn màn hình" />
            <Transport large />
            <Settings />
            <p className="sync-note" role="status">
              {player.syncNote || 'Tiến độ sẽ được lưu khi bạn nghe.'}
            </p>
            <div className="full-player-chapters">
              <h3>Danh sách chương</h3>
              {player.track.queue.map((chapter) => (
                <button
                  key={chapter.id}
                  className={chapter.id === player.track?.chapter.id ? 'is-current' : ''}
                  onClick={() => player.play(player.track!.novel, chapter, player.track!.queue)}
                >
                  <span>
                    {chapter.number}. {chapter.title}
                  </span>
                  <span>{clock(chapter.durationSeconds)}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}

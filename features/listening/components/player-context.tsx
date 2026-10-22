'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { errorMessage } from '../../../shared/api/client';
import { type Chapter, type Novel } from '../../novels/types';
import { type Progress } from '../types';
import { scopedDeviceKey } from '../../accounts/client/device-identity';
import { flushCompletions, recordDeviceCompletion } from '../client/completion-sync';
export { scopedDeviceKey } from '../../accounts/client/device-identity';

type Track = { novel: Novel; chapter: Chapter; queue: Chapter[] };
type SavedPlayer = Track & { position: number; speed: number; volume: number; autoNext: boolean };
type PlayerContextType = {
  track: Track | null;
  playing: boolean;
  hasStartedListening: boolean;
  position: number;
  duration: number;
  speed: number;
  volume: number;
  autoNext: boolean;
  sleepMinutes: number;
  error: string;
  syncNote: string;
  expanded: boolean;
  play: (novel: Novel, chapter: Chapter, queue: Chapter[], position?: number) => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  skip: (offset: number) => void;
  setSpeed: (speed: number) => void;
  setVolume: (volume: number) => void;
  setAutoNext: (value: boolean) => void;
  setSleep: (minutes: number) => void;
  setExpanded: (value: boolean) => void;
};
const PlayerContext = createContext<PlayerContextType | null>(null);
const STORAGE_KEY = 'ghien-audio:player:v1';
export const PROGRESS_KEY = 'ghien-audio:progress:v1';

export function readLocalProgress(): Progress[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(scopedDeviceKey(PROGRESS_KEY)) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is Progress =>
      Boolean(
        value?.novel?.id &&
        value?.chapter?.id &&
        typeof value.updatedAt === 'string' &&
        Number.isFinite(value.positionSeconds) &&
        Number.isFinite(value.durationSeconds),
      ),
    );
  } catch {
    return [];
  }
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const [hasStartedListening, setHasStartedListening] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeedState] = useState(1);
  const [volume, setVolumeState] = useState(0.8);
  const [autoNext, setAutoNext] = useState(true);
  const [sleepUntil, setSleepUntil] = useState<number | null>(null);
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const [error, setError] = useState('');
  const [syncNote, setSyncNote] = useState('');
  const [expanded, setExpanded] = useState(false);
  const pendingSeek = useRef(0);
  const shouldPlay = useRef(false);
  const chapterId = track?.chapter.id;
  const audioUrl = track?.chapter.audioUrl;
  const current = useRef({ track, position, duration, speed, volume, autoNext });
  current.current = { track, position, duration, speed, volume, autoNext };

  const save = useCallback(() => {
    const value = current.current;
    if (!value.track) return;
    const entry: Progress = {
      novel: value.track.novel,
      chapter: value.track.chapter,
      positionSeconds: audio.current?.currentTime ?? value.position,
      durationSeconds: Number.isFinite(audio.current?.duration)
        ? audio.current!.duration
        : value.duration,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(
        scopedDeviceKey(STORAGE_KEY),
        JSON.stringify({
          ...value.track,
          position: entry.positionSeconds,
          speed: value.speed,
          volume: value.volume,
          autoNext: value.autoNext,
        }),
      );
      localStorage.setItem(
        scopedDeviceKey(PROGRESS_KEY),
        JSON.stringify(
          [
            entry,
            ...readLocalProgress().filter((item) => item.chapter.id !== entry.chapter.id),
          ].slice(0, 100),
        ),
      );
      window.dispatchEvent(new Event('ghien:progress'));
    } catch {
      setSyncNote('Trình duyệt không cho lưu tiến độ trên thiết bị này.');
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(scopedDeviceKey(STORAGE_KEY));
      if (raw) {
        const saved = JSON.parse(raw) as SavedPlayer;
        if (saved.chapter?.audioUrl && saved.novel && Array.isArray(saved.queue)) {
          pendingSeek.current = Math.max(0, saved.position || 0);
          setPosition(pendingSeek.current);
          setSpeedState(saved.speed || 1);
          setVolumeState(saved.volume ?? 0.8);
          setAutoNext(saved.autoNext ?? true);
          setTrack(saved);
        }
      }
    } catch {
      setSyncNote('Chưa thể khôi phục phiên nghe trước.');
    }
    const interval = window.setInterval(() => {
      if (audio.current && !audio.current.paused) save();
    }, 10000);
    const flush = () => save();
    const complete = () => { void flushCompletions().catch(() => {}); };
    complete();
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', complete);
    window.addEventListener('focus', complete);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', complete);
      window.removeEventListener('focus', complete);
    };
  }, [save]);

  useEffect(() => {
    const element = audio.current;
    if (!element || !chapterId || !audioUrl) return;
    element.load();
    element.playbackRate = current.current.speed;
    element.volume = current.current.volume;
    if (shouldPlay.current)
      void element.play().catch((cause: unknown) => {
        setError(`Chưa thể phát audio: ${errorMessage(cause)}`);
        setPlaying(false);
      });
    // Changing routes does not change this audio element or its source.
  }, [chapterId, audioUrl]);

  useEffect(() => {
    if (!sleepUntil) {
      setSleepMinutes(0);
      return;
    }
    const tick = () => {
      const remaining = sleepUntil - Date.now();
      setSleepMinutes(Math.max(0, Math.ceil(remaining / 60000)));
      if (remaining <= 0) {
        audio.current?.pause();
        setSleepUntil(null);
        save();
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [sleepUntil, save]);

  const play = (novel: Novel, chapter: Chapter, queue: Chapter[], start?: number) => {
    if (!chapter.audioUrl) {
      setError('Chương này chưa có audio được phát hành.');
      return;
    }
    setHasStartedListening(true);
    if (track?.chapter.id === chapter.id) {
      if (start !== undefined && audio.current) audio.current.currentTime = start;
      void audio.current?.play().catch((cause: unknown) => setError(errorMessage(cause)));
      return;
    }
    save();
    setError('');
    const stored = readLocalProgress().find((item) => item.chapter.id === chapter.id);
    pendingSeek.current =
      start ??
      (stored && stored.positionSeconds < stored.durationSeconds - 5 ? stored.positionSeconds : 0);
    shouldPlay.current = true;
    setPosition(pendingSeek.current);
    setDuration(chapter.durationSeconds || 0);
    setTrack({ novel, chapter, queue: queue.filter((item) => Boolean(item.audioUrl)) });
  };
  const skip = (offset: number) => {
    if (!track) return;
    const index = track.queue.findIndex((item) => item.id === track.chapter.id);
    const chapter = track.queue[index + offset];
    if (chapter) play(track.novel, chapter, track.queue, 0);
  };
  const toggle = () => {
    if (!audio.current || !track) return;
    setHasStartedListening(true);
    setError('');
    if (audio.current.paused)
      void audio.current.play().catch((cause: unknown) => setError(errorMessage(cause)));
    else {
      audio.current.pause();
      save();
    }
  };
  const seek = (seconds: number) => {
    if (!audio.current) return;
    const next = Math.max(0, Math.min(seconds, duration || seconds));
    audio.current.currentTime = next;
    setPosition(next);
    save();
  };
  const setSpeed = (value: number) => {
    setSpeedState(value);
    if (audio.current) audio.current.playbackRate = value;
  };
  const setVolume = (value: number) => {
    setVolumeState(value);
    if (audio.current) audio.current.volume = value;
  };

  return (
    <PlayerContext.Provider
      value={{
        track,
        playing,
        hasStartedListening,
        position,
        duration,
        speed,
        volume,
        autoNext,
        sleepMinutes,
        error,
        syncNote,
        expanded,
        play,
        toggle,
        seek,
        skip,
        setSpeed,
        setVolume,
        setAutoNext,
        setSleep: (minutes) => setSleepUntil(minutes ? Date.now() + minutes * 60000 : null),
        setExpanded,
      }}
    >
      {children}
      <audio
        ref={audio}
        data-testid="global-audio"
        src={audioUrl || undefined}
        preload="metadata"
        onLoadedMetadata={() => {
          if (!audio.current) return;
          const length = Number.isFinite(audio.current.duration)
            ? audio.current.duration
            : track?.chapter.durationSeconds || 0;
          setDuration(length);
          audio.current.currentTime = Math.min(pendingSeek.current, length || pendingSeek.current);
          audio.current.playbackRate = speed;
          audio.current.volume = volume;
          pendingSeek.current = 0;
        }}
        onTimeUpdate={() => setPosition(audio.current?.currentTime || 0)}
        onPlay={() => { setHasStartedListening(true); setPlaying(true); }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          save();
          const finished=current.current.track;
          if(finished)void recordDeviceCompletion(finished.novel.id,finished.chapter.id).catch(()=>setSyncNote('Đã nghe xong; lượt nghe sẽ cập nhật khi có kết nối.'));
          setPlaying(false);
          if (autoNext) skip(1);
        }}
        onError={() => {
          setPlaying(false);
          setError('Không tải được audio. Kiểm tra kết nối rồi thử phát lại.');
        }}
      />
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error('PlayerProvider is required.');
  return context;
}

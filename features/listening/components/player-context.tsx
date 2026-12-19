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
import { PROGRESS_HISTORY_LIMIT, PROGRESS_KEY, type ListeningRun, type Progress } from '../types';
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
  play: (novel: Novel, chapter: Chapter, queue: Chapter[], position?: number, voiceUrl?: string) => void;
  removeProgress: (chapterId: string) => void;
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
const LISTEN_SECONDS = 120;
const PLAYBACK_TOLERANCE = 0.25;

export function readLocalProgress(): Progress[] {
  try {
    const key = scopedDeviceKey(PROGRESS_KEY);
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(parsed)) return [];
    const items = parsed.filter((value): value is Progress =>
      Boolean(
        value?.novel?.id &&
        value?.chapter?.id &&
        typeof value.updatedAt === 'string' &&
        Number.isFinite(value.positionSeconds) &&
        Number.isFinite(value.durationSeconds),
      ),
    );
    if (items.length <= PROGRESS_HISTORY_LIMIT) return items;
    const recent = items.slice(0, PROGRESS_HISTORY_LIMIT);
    try { localStorage.setItem(key, JSON.stringify(recent)); } catch { /* Show recent entries even if storage cannot be updated. */ }
    return recent;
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
  const pendingHistoryChapter = useRef<string | null>(null);
  const shouldPlay = useRef(false);
  const listeningRun = useRef<ListeningRun | null>(null);
  const playbackSample = useRef<number | null>(null);
  const chapterId = track?.chapter.id;
  const audioUrl = track?.chapter.audioUrl;
  const current = useRef({ track, position, duration, speed, volume, autoNext });
  current.current = { track, position, duration, speed, volume, autoNext };

  const finishListen = useCallback(() => {
    const { track } = current.current;
    const run = listeningRun.current;
    if (!track || !run || run.sent) return;
    run.sent = true;
    void recordDeviceCompletion(track.novel.id, track.chapter.id, run.id)
      .catch(() => setSyncNote('Chưa cập nhật được lượt nghe.'));
  }, []);

  const sampleListening = useCallback((element: HTMLAudioElement) => {
    const previousPosition = playbackSample.current;
    const run = listeningRun.current;
    if (previousPosition === null || element.seeking || !run || run.sent) return;
    playbackSample.current = element.currentTime;
    const contentSeconds = element.currentTime - previousPosition;
    if (!Number.isFinite(contentSeconds) || contentSeconds <= 0) return;
    run.seconds += contentSeconds;
    // A seek past an unplayed part must not extend the continuous coverage from the start.
    if (previousPosition <= run.playedThrough + PLAYBACK_TOLERANCE) {
      run.playedThrough = Math.max(run.playedThrough, element.currentTime);
    }
    if (run.seconds >= LISTEN_SECONDS) finishListen();
  }, [finishListen]);

  const save = useCallback(() => {
    const value = current.current;
    if (!value.track) return;
    if (audio.current) sampleListening(audio.current);
    const entry: Progress = {
      novel: value.track.novel,
      chapter: value.track.chapter,
      positionSeconds: pendingSeek.current || (audio.current?.currentTime ?? value.position),
      durationSeconds: Number.isFinite(audio.current?.duration)
        ? audio.current!.duration
        : value.duration || value.track.chapter.durationSeconds || 0,
      updatedAt: new Date().toISOString(),
      listeningRun: listeningRun.current ?? undefined,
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
      const history = readLocalProgress();
      const otherChapters = history.filter(item => item.chapter.id !== entry.chapter.id);
      // A saved player can outlive its history entry. Add a missing entry only after playback starts.
      if (otherChapters.length === history.length && pendingHistoryChapter.current !== entry.chapter.id) return;
      localStorage.setItem(
        scopedDeviceKey(PROGRESS_KEY),
        JSON.stringify([entry, ...otherChapters].slice(0, PROGRESS_HISTORY_LIMIT)),
      );
      if (pendingHistoryChapter.current === entry.chapter.id) pendingHistoryChapter.current = null;
      window.dispatchEvent(new Event('ghien:progress'));
    } catch {
      setSyncNote('Trình duyệt không cho lưu tiến độ trên thiết bị này.');
    }
  }, [sampleListening]);

  function removeProgress(chapterId: string) {
    const history = readLocalProgress().filter(item => item.chapter.id !== chapterId);
    localStorage.setItem(scopedDeviceKey(PROGRESS_KEY), JSON.stringify(history));
    if (pendingHistoryChapter.current === chapterId) pendingHistoryChapter.current = null;
    window.dispatchEvent(new Event('ghien:progress'));
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem(scopedDeviceKey(STORAGE_KEY));
      if (raw) {
        const saved = JSON.parse(raw) as SavedPlayer;
        if (saved.chapter?.audioUrl && saved.novel && Array.isArray(saved.queue)) {
          pendingSeek.current = Math.max(0, saved.position || 0);
          const progress = readLocalProgress().find(item =>
            item.chapter.id === saved.chapter.id && item.chapter.audioUrl === saved.chapter.audioUrl
            && item.positionSeconds === pendingSeek.current);
          listeningRun.current = progress?.listeningRun ?? null;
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
    const saveWhenHidden = () => { if (document.visibilityState === 'hidden') save(); };
    const complete = () => { void flushCompletions().catch(() => {}); };
    complete();
    document.addEventListener('visibilitychange', saveWhenHidden);
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', complete);
    window.addEventListener('focus', complete);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', saveWhenHidden);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', complete);
      window.removeEventListener('focus', complete);
    };
  }, [save]);

  useEffect(() => {
    const element = audio.current;
    if (!element || !chapterId || !audioUrl) return;
    playbackSample.current = null;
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

  const play = (novel: Novel, chapter: Chapter, queue: Chapter[], start?: number, voiceUrl?: string) => {
    if (!chapter.audioUrl) {
      setError('Chương này chưa có audio được phát hành.');
      return;
    }
    setHasStartedListening(true);
    const sameChapter = track?.chapter.id === chapter.id;
    const stored = start === undefined ? readLocalProgress().find(item => item.chapter.id === chapter.id) : undefined;
    const preferredUrl = voiceUrl ?? (sameChapter ? track.chapter.audioUrl : stored?.chapter.audioUrl);
    const voice = chapter.voices?.find(item => item.audioUrl === preferredUrl);
    const selected = voice ? { ...chapter, audioUrl: voice.audioUrl, durationSeconds: voice.durationSeconds, voiceName: voice.name } : chapter;
    if (sameChapter && track.chapter.audioUrl === selected.audioUrl) {
      if (start !== undefined && audio.current) audio.current.currentTime = start;
      void audio.current?.play().catch((cause: unknown) => setError(errorMessage(cause)));
      return;
    }
    save();
    setError('');
    setPlaying(false);
    playbackSample.current = null;
    const resume = stored && stored.chapter.audioUrl === selected.audioUrl
      && stored.positionSeconds < stored.durationSeconds - 0.5 ? stored : undefined;
    if (!sameChapter) listeningRun.current = resume?.listeningRun ?? null;
    else if (listeningRun.current) listeningRun.current.playedThrough = 0;
    pendingSeek.current = start ?? resume?.positionSeconds ?? 0;
    shouldPlay.current = true;
    setPosition(pendingSeek.current);
    setDuration(selected.durationSeconds || 0);
    setTrack({ novel, chapter: selected, queue: queue.filter((item) => Boolean(item.audioUrl)) });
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
  const startListeningSample = (element: HTMLAudioElement) => {
    if (element.paused || element.seeking || element.readyState < element.HAVE_FUTURE_DATA) return;
    playbackSample.current = element.currentTime;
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
        removeProgress,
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
        onTimeUpdate={(event) => {
          setPosition(event.currentTarget.currentTime);
          sampleListening(event.currentTarget);
        }}
        onPlay={() => {
          pendingHistoryChapter.current = track?.chapter.id ?? null;
          setHasStartedListening(true);
          setPlaying(true);
        }}
        onPlaying={(event) => {
          const element = event.currentTarget;
          if (!listeningRun.current && !element.seeking && pendingSeek.current === 0
            && element.currentTime <= PLAYBACK_TOLERANCE) {
            listeningRun.current = { id: crypto.randomUUID(), seconds: 0, playedThrough: 0, sent: false };
          }
          startListeningSample(element);
        }}
        onSeeking={() => { playbackSample.current = null; }}
        onSeeked={(event) => startListeningSample(event.currentTarget)}
        onWaiting={(event) => {
          sampleListening(event.currentTarget);
          playbackSample.current = null;
        }}
        onPause={(event) => {
          sampleListening(event.currentTarget);
          playbackSample.current = null;
          setPlaying(false);
        }}
        onEnded={(event) => {
          const element = event.currentTarget;
          sampleListening(element);
          const playedThrough = listeningRun.current?.playedThrough ?? 0;
          if (Number.isFinite(element.duration) && playedThrough > 0
            && element.duration - playedThrough <= PLAYBACK_TOLERANCE) {
            finishListen();
          }
          listeningRun.current = null;
          playbackSample.current = null;
          save();
          setPlaying(false);
          if (autoNext) skip(1);
        }}
        onError={() => {
          playbackSample.current = null;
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

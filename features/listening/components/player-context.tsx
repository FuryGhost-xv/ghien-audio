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
import { PROGRESS_KEY, type ListeningRun, type Progress } from '../types';
import { scopedDeviceKey } from '../../accounts/client/device-identity';
import { flushCompletions, recordDeviceCompletion } from '../client/completion-sync';
import { readLocalProgress, refreshAccountProgress, removeAccountProgress, syncProgress, writeLocalProgress } from '../client/progress-sync';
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
  removeProgress: (chapterId: string) => Promise<void>;
  refreshProgress: () => Promise<void>;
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

export function PlayerProvider({ children, accountId }: { children: ReactNode; accountId?: string }) {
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
  const progressChanged = useRef(false);
  const account = useRef(accountId);
  const progressScope = useRef<string | null>(null);
  account.current = accountId;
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
    if (!track || !run || run.sent || scopedDeviceKey(PROGRESS_KEY) !== progressScope.current) return;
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

  const save = useCallback((upload = true) => {
    const value = current.current;
    const key = scopedDeviceKey(PROGRESS_KEY);
    if (!value.track || key !== progressScope.current) return;
    const owner = account.current ?? (key === PROGRESS_KEY ? undefined : key.slice(PROGRESS_KEY.length + 1));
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
      if (owner && !progressChanged.current) return;
      const history = readLocalProgress();
      const otherChapters = history.filter(item => item.chapter.id !== entry.chapter.id);
      // A saved player can outlive its history entry. Add a missing entry only after playback starts.
      const started = pendingHistoryChapter.current === entry.chapter.id;
      const isNew = otherChapters.length === history.length;
      if (isNew && !started) return;
      writeLocalProgress([entry, ...otherChapters]);
      if (!upload && owner) return;
      progressChanged.current = false;
      if (started) pendingHistoryChapter.current = null;
      if (owner && key === `${PROGRESS_KEY}:${owner}`) {
        void syncProgress(owner, entry, started).catch(() => setSyncNote('Lịch sử nghe sẽ đồng bộ lại khi có kết nối.'));
      }
    } catch {
      setSyncNote('Trình duyệt không cho lưu tiến độ trên thiết bị này.');
    }
  }, [sampleListening]);

  async function removeProgress(chapterId: string) {
    if (pendingHistoryChapter.current === chapterId) pendingHistoryChapter.current = null;
    if (accountId) await removeAccountProgress(accountId, chapterId);
    else writeLocalProgress(readLocalProgress().filter(item => item.chapter.id !== chapterId));
  }

  const refreshProgress = useCallback(async () => {
    if (accountId) await refreshAccountProgress(accountId).catch(() => {});
  }, [accountId]);

  useEffect(() => {
    if (!accountId) return;
    const refresh = () => { void refreshProgress(); };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [accountId, refreshProgress]);

  useEffect(() => {
    progressScope.current = scopedDeviceKey(PROGRESS_KEY);
    try {
      const raw = localStorage.getItem(scopedDeviceKey(STORAGE_KEY));
      if (raw) {
        const saved = JSON.parse(raw) as SavedPlayer;
        if (saved.chapter?.audioUrl && saved.novel && Array.isArray(saved.queue)) {
          const progress = readLocalProgress().find(item =>
            item.chapter.id === saved.chapter.id && item.chapter.audioUrl === saved.chapter.audioUrl);
          pendingSeek.current = Math.max(0, progress?.positionSeconds ?? (saved.position || 0));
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
      if (progressChanged.current || (audio.current && !audio.current.paused)) save();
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
    const preferredUrl = voiceUrl ?? (sameChapter && playing ? track.chapter.audioUrl : stored?.chapter.audioUrl ?? (sameChapter ? track.chapter.audioUrl : undefined));
    const voice = chapter.voices?.find(item => item.audioUrl === preferredUrl);
    const selected = voice ? { ...chapter, audioUrl: voice.audioUrl, durationSeconds: voice.durationSeconds, voiceName: voice.name } : chapter;
    const resume = stored && stored.chapter.audioUrl === selected.audioUrl
      && stored.positionSeconds < stored.durationSeconds - 0.5 ? stored : undefined;
    if (sameChapter && track.chapter.audioUrl === selected.audioUrl) {
      const element = audio.current;
      if (!element) return;
      if (element.ended && start === undefined && !resume) {
        listeningRun.current = null;
        playbackSample.current = null;
        element.currentTime = 0;
      } else if (start !== undefined) element.currentTime = start;
      else if (accountId && element.paused && resume && !progressChanged.current) {
        listeningRun.current = resume.listeningRun ?? null;
        if (element.readyState) element.currentTime = resume.positionSeconds;
        else pendingSeek.current = resume.positionSeconds;
      }
      void element.play().catch((cause: unknown) => setError(errorMessage(cause)));
      return;
    }
    save();
    setError('');
    setPlaying(false);
    progressChanged.current = false;
    playbackSample.current = null;
    if (!sameChapter || resume) listeningRun.current = resume?.listeningRun ?? null;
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
    if (audio.current.paused) {
      if (accountId) play(track.novel, track.chapter, track.queue);
      else void audio.current.play().catch((cause: unknown) => setError(errorMessage(cause)));
    } else {
      audio.current.pause();
      if (progressScope.current === PROGRESS_KEY) save();
    }
  };
  const seek = (seconds: number) => {
    if (!audio.current) return;
    const next = Math.max(0, Math.min(seconds, duration || seconds));
    audio.current.currentTime = next;
    setPosition(next);
    progressChanged.current = true;
    save(false);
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
        refreshProgress,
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
          if (!event.currentTarget.paused) progressChanged.current = true;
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
          if (progressScope.current !== PROGRESS_KEY && pendingHistoryChapter.current) {
            progressChanged.current = true;
            save();
          }
        }}
        onSeeking={() => { playbackSample.current = null; }}
        onSeeked={(event) => {
          if (hasStartedListening) progressChanged.current = true;
          startListeningSample(event.currentTarget);
        }}
        onWaiting={(event) => {
          sampleListening(event.currentTarget);
          playbackSample.current = null;
        }}
        onPause={(event) => {
          sampleListening(event.currentTarget);
          playbackSample.current = null;
          setPlaying(false);
          if (progressScope.current !== PROGRESS_KEY) save();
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
          progressChanged.current = true;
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

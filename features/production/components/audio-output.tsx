/// <reference types="vite/client" />
'use client';
import { useEffect, useState } from 'react';
import { Notice } from '../../../components/feedback';
import Mp3Worker from '../client/mp3.worker?worker';

export function AudioOutput({ parts, fileName, complete }: { parts: Blob[]; fileName: string; complete: boolean }) {
  const [result, setResult] = useState<{ url: string; size: number; error: string }>({ url: '', size: 0, error: '' });

  useEffect(() => {
    let worker: Worker | undefined;
    let active = true, url = '';
    setResult({ url: '', size: 0, error: '' });
    const fail = (message: string) => {
      if (active) setResult({ url: '', size: 0, error: message });
      worker?.terminate();
    };
    try {
      worker = new Mp3Worker();
      worker.onerror = () => fail('Không chuẩn bị được file MP3. Hãy tải lại trang để thử lại.');
      worker.onmessage = ({ data }: MessageEvent<{ audio?: Blob; error?: string }>) => {
        if (!active) return;
        if (!data.audio?.size || data.audio.type !== 'audio/mpeg') {
          fail(data.error || 'File MP3 không hợp lệ. Hãy tải lại trang để thử lại.');
          return;
        }
        url = URL.createObjectURL(data.audio);
        setResult({ url, size: data.audio.size, error: '' });
        worker?.terminate();
      };
      worker.postMessage(parts);
    } catch {
      fail('Trình duyệt không mở được bộ xử lý MP3. Hãy tải lại trang để thử lại.');
    }
    return () => { active = false; worker?.terminate(); if (url) URL.revokeObjectURL(url); };
  }, [parts]);

  if (result.error) return <Notice>{result.error}</Notice>;
  if (!result.url) return <p role="status">Đang chuẩn bị file MP3…</p>;
  return <>
    <audio aria-label="Audio trên máy của bạn" controls preload="metadata" src={result.url} />
    <a className="button button-primary" href={result.url} download={fileName}>{complete ? 'Tải audio (.mp3)' : 'Tải phần đã tạo (.mp3)'}</a>
    <p className="cloud-admin-help">MP3 · {(result.size / 1024 / 1024).toFixed(1)} MB · {result.size > 50 * 1024 * 1024
      ? 'File vượt giới hạn đăng chương 50 MB. Bạn vẫn tải về được; chia nội dung ngắn hơn nếu muốn đăng trên web.'
      : 'Muốn đăng lên web: Quản lý truyện → Chỉnh sửa → Thêm chương → chọn file vừa tải.'}</p>
  </>;
}

'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Notice } from '../../../components/feedback';
import { errorMessage } from '../../../shared/api/client';
import { invalidatePublicResources } from '../../../shared/api/public-cache';
import { Cover } from '../../novels/components/cover';
import type { AdminNovel } from '../types';

export function AdminCover({ novel, image = 'cover', className = '', eager = false }: {
  novel: AdminNovel; image?: 'cover' | 'background'; className?: string; eager?: boolean;
}) {
  const field = image === 'background' ? 'backgroundUrl' : 'coverUrl';
  const url = novel[field]?.startsWith('/api/media/covers/')
    ? `/api/admin/novels/${novel.id}/${image}?revision=${novel.revision}`
    : novel[field];
  return <Cover novel={{ ...novel, [field]: url }} image={image} className={className} eager={eager} />;
}

export function NovelCoverUpload({ novel, image = 'cover', disabled, onBusyChange, onSaved }: {
  novel: AdminNovel;
  image?: 'cover' | 'background';
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onSaved: (novel: AdminNovel) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [failure, setFailure] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const label = image === 'background' ? 'ảnh bìa' : 'ảnh đại diện';

  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => () => request.current?.abort(), []);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] || null;
    setFailure('');
    if (selected && (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)
      || !selected.size || selected.size > 8 * 1024 * 1024)) {
      setFile(null);
      event.target.value = '';
      setFailure('Chọn ảnh JPEG, PNG hoặc WebP có dung lượng tối đa 8 MB.');
      return;
    }
    setFile(selected);
  }

  async function upload() {
    if (!file || disabled || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    onBusyChange(true);
    setFailure('');
    try {
      const response = await fetch(`/api/admin/novels/${novel.id}/${image}`, {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': file.type, 'X-Novel-Revision': String(novel.revision) },
        body: file,
      });
      const result = await response.json().catch(() => null) as {
        novel?: AdminNovel; error?: string | { message?: string }; message?: string;
      } | null;
      if (!response.ok) {
        const message = typeof result?.error === 'string' ? result.error : result?.error?.message;
        throw new Error(message || result?.message || `Không thể lưu ${label} (${response.status}).`);
      }
      if (!result?.novel) throw new Error(`Không nhận được kết quả lưu ${label}. Hãy thử lại.`);
      if (controller.signal.aborted) return;
      invalidatePublicResources();
      onSaved(result.novel);
      setFile(null);
      if (input.current) input.current.value = '';
    } catch (cause) {
      if (!controller.signal.aborted) setFailure(errorMessage(cause));
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        onBusyChange(false);
      }
    }
  }

  return <section className={`admin-cover-upload ${image === 'background' ? 'admin-background-upload' : ''}`} aria-label={image === 'background' ? 'Ảnh bìa truyện' : 'Ảnh đại diện truyện'}>
    <div className="admin-cover-preview">
      {preview
        ? <img src={preview} alt={`Xem trước ${label} của ${novel.title}`} />
        : <AdminCover novel={novel} image={image} eager />}
      {!preview && image === 'background' && !novel.backgroundUrl && <span className="admin-cover-empty">Chưa có ảnh bìa</span>}
    </div>
    <div className="admin-cover-fields">
      <label>{image === 'background' ? 'Ảnh bìa (ngang)' : 'Ảnh đại diện (dọc)'}
        <input ref={input} type="file" aria-label={`Chọn ${label}`} disabled={disabled}
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={choose} />
      </label>
      <p>{image === 'background'
        ? 'Dùng cho banner trang chủ và nền trang truyện. Chọn ảnh ngang, nên dùng 1600 × 900 px (16:9).'
        : 'Dùng cho thẻ truyện và ảnh đại diện trong trang truyện. Nên dùng 600 × 900 px (2:3).'}</p>
      <p>JPEG, PNG hoặc WebP · Tối đa 8 MB. Giữ nguyên ảnh, không tự thu nhỏ.</p>
      {file && <p>Đã chọn: {file.name}. Bấm lưu để cập nhật {label}.</p>}
      {failure && <Notice>{failure}</Notice>}
      <button type="button" className="button button-primary" disabled={disabled || !file} onClick={() => void upload()}>
        Lưu {label}
      </button>
    </div>
  </section>;
}

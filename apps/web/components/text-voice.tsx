'use client';

import { useState, type FormEvent } from 'react';
import { api, errorMessage, useResource, type Job, type Voice } from './api';
import { Icon } from './icons';
import { Loading, Notice, StatusBadge } from './ui';

export function TextVoiceView() {
  const resource = useResource<{
    items: (Job & { text?: string; audioUrl?: string })[];
    voices: Voice[];
  }>('/api/admin/voice', 8000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [text, setText] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    const form = new FormData(event.currentTarget);
    try {
      await api('/api/admin/voice', {
        text,
        voiceId: form.get('voiceId'),
        speed: Number(form.get('speed')),
      });
      setMessage('Đã đưa văn bản vào hàng đợi. Audio sẽ xuất hiện khi worker hoàn thành.');
      resource.reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page-stack">
      <header className="page-heading">
        <span className="eyebrow">MỘT ĐOẠN VĂN. MỘT GIỌNG KỂ.</span>
        <h1>Text → Voice</h1>
        <p>Thử giọng đọc, tạo lời mở đầu, trailer hoặc audio độc lập từ văn bản tiếng Việt.</p>
      </header>
      {resource.error && <Notice>{resource.error}</Notice>}
      <div className="voice-workspace">
        <form className="panel form-stack" onSubmit={(event) => void submit(event)}>
          <label>
            Văn bản tiếng Việt
            <textarea
              required
              minLength={2}
              maxLength={10000}
              rows={12}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Viết hoặc dán đoạn văn bạn muốn cất thành lời…"
            />
          </label>
          <span className="small muted">{text.length.toLocaleString('vi-VN')} / 10.000 ký tự</span>
          <div className="form-row">
            <label>
              Giọng đọc
              <select name="voiceId" required defaultValue="">
                <option value="" disabled>
                  Chọn một giọng đọc
                </option>
                {resource.data?.voices
                  .filter((voice) => voice.enabled)
                  .map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.name} · {voice.provider}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Tốc độ
              <select name="speed" defaultValue="1">
                {[0.75, 0.9, 1, 1.1, 1.25, 1.5].map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="field-help">
            Từ điển phát âm chung được áp dụng tự động. Tác vụ được xử lý bởi worker đã cấu hình,
            không cần gắn với một truyện.
          </p>
          {error && <Notice>{error}</Notice>}
          {message && <Notice kind="success">{message}</Notice>}
          <button
            className="button button-primary"
            type="submit"
            disabled={busy || !resource.data?.voices.some((voice) => voice.enabled)}
          >
            <Icon name="headphones" size={18} />
            {busy ? 'Đang tạo yêu cầu…' : 'Tạo audio'}
          </button>
        </form>
        <section className="voice-results">
          <h2>Audio của bạn</h2>
          {resource.loading && !resource.data ? (
            <Loading />
          ) : resource.data?.items.length ? (
            resource.data.items.map((item) => {
              const url = item.audioUrl || item.result?.audioUrl || item.result?.url;
              return (
                <article className="panel voice-result" key={item.id}>
                  <div>
                    <StatusBadge status={item.status} />
                    <span className="small muted">
                      {new Date(item.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <p>{item.text?.slice(0, 140) || 'Audio độc lập'}</p>
                  {url ? (
                    <>
                      <audio
                        controls
                        preload="metadata"
                        src={url}
                        aria-label="Audio được tạo từ văn bản"
                      />
                      <a className="text-link" href={url} download>
                        Tải audio
                        <Icon name="arrow" size={15} />
                      </a>
                    </>
                  ) : (
                    <p className="small muted">
                      {item.status === 'FAILED'
                        ? item.error ||
                          item.lastError ||
                          'Tác vụ thất bại. Kiểm tra hàng đợi để biết thêm.'
                        : 'Đang chờ worker xử lý…'}
                    </p>
                  )}
                </article>
              );
            })
          ) : (
            <div className="segment-empty">
              <Icon name="headphones" size={32} />
              <p>Audio được tạo sẽ xuất hiện ở đây. Chưa có kết quả lúc này.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

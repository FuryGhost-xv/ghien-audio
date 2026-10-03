'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  api,
  clock,
  errorMessage,
  useResource,
  type Job,
  type Segment,
  type StudioData,
} from './api';
import { Icon } from './icons';
import { Loading, Notice, StatusBadge } from './ui';

const stages = ['Nguồn', 'Dịch & biên tập', 'Duyệt văn bản', 'Tạo audio & QC', 'Phát hành'];
function stageIndex(status: string) {
  if (status === 'PUBLISHED') return 4;
  if (
    ['TTS_QUEUED', 'GENERATING_AUDIO', 'AUDIO_READY', 'AUDIO_REVIEW', 'READY_TO_PUBLISH'].includes(
      status,
    )
  )
    return 3;
  if (status === 'TEXT_APPROVED') return 2;
  if (['IMPORTED', 'CLEANED'].includes(status)) return 0;
  return 1;
}

export function StudioView({ chapterId }: { chapterId: string }) {
  const resource = useResource<StudioData>(`/api/admin/studio/${chapterId}`, 8000);
  const jobs = useResource<{ jobs: Job[] }>('/api/admin/jobs', 8000);
  const [text, setText] = useState('');
  const [dirty, setDirty] = useState(false);
  const [voiceId, setVoiceId] = useState('');
  const [speed, setSpeed] = useState(1);
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [previewId, setPreviewId] = useState('');
  const [qcChecked, setQcChecked] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const audioVersion = resource.data?.audio?.version;
  useEffect(() => setQcChecked(false), [audioVersion]);
  useEffect(() => {
    if (resource.data && !dirty)
      setText(
        resource.data.editedText ||
          resource.data.approvedText ||
          resource.data.translationText ||
          '',
      );
    if (!voiceId && resource.data)
      setVoiceId(
        resource.data.voiceId ||
          resource.data.novel.defaultVoiceId ||
          resource.data.voices.find((voice) => voice.enabled)?.id ||
          '',
      );
  }, [resource.data, dirty, voiceId]);
  if (resource.loading && !resource.data) return <Loading label="Đang mở Production Studio…" />;
  if (!resource.data) return <Notice>{resource.error || 'Không tìm thấy chương.'}</Notice>;
  const data = resource.data;
  const selected = data.segments.find((segment) => segment.id === selectedId);
  const stage = stageIndex(data.chapter.status);
  const approved = [
    'TEXT_APPROVED',
    'TTS_QUEUED',
    'GENERATING_AUDIO',
    'AUDIO_READY',
    'AUDIO_REVIEW',
    'READY_TO_PUBLISH',
  ].includes(data.chapter.status);
  const preview = jobs.data?.jobs.find((job) => job.id === previewId);
  const previewUrl = preview?.result?.audioUrl || preview?.result?.url;
  const activeJobs =
    jobs.data?.jobs.filter(
      (job) =>
        job.chapterId === chapterId &&
        ['QUEUED', 'CLAIMED', 'PROCESSING', 'UPLOADING', 'RETRY_WAIT'].includes(job.status),
    ) || [];
  async function run(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action);
    setError('');
    setMessage('');
    try {
      if (action === 'approve_text' && dirty) {
        await api(`/api/admin/studio/${chapterId}`, { action: 'save_text', text });
      }
      const result = await api<{ id?: string; job?: { id: string }; message?: string }>(
        `/api/admin/studio/${chapterId}`,
        { action, voiceId: voiceId || undefined, speed, ...extra },
      );
      if (action === 'preview') setPreviewId(result.job?.id || result.id || '');
      if (['save_text', 'approve_text'].includes(action)) setDirty(false);
      const messages: Record<string, string> = {
        translate: 'Đã đưa chương vào hàng đợi dịch. Worker sẽ xử lý khi trực tuyến.',
        save_text: 'Đã lưu bản biên tập.',
        approve_text: 'Đã duyệt văn bản tiếng Việt.',
        preview: 'Đã tạo yêu cầu nghe thử. Audio sẽ xuất hiện khi worker hoàn thành.',
        generate_audio: 'Đã đưa chương vào hàng đợi tạo audio.',
        regenerate_segment: 'Đã yêu cầu tạo lại phân đoạn đã chọn.',
        approve_audio: 'Đã duyệt audio. Chương đã sẵn sàng phát hành.',
        publish: 'Đã phát hành chương audio.',
      };
      setMessage(result.message || messages[action] || 'Đã cập nhật.');
      resource.reload();
      jobs.reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy('');
    }
  }
  function previewText() {
    const selection = editor.current
      ? text.slice(editor.current.selectionStart, editor.current.selectionEnd).trim()
      : '';
    return (selection || selected?.ttsText || text.slice(0, 500)).slice(0, 10000);
  }
  return (
    <div className="studio-page">
      <Link className="back-link" href="/admin">
        ← Quản lý nội dung
      </Link>
      <header className="studio-heading">
        <div>
          <span className="eyebrow">
            {data.novel.title} / CHƯƠNG {data.chapter.number}
          </span>
          <h1>{data.chapter.title}</h1>
        </div>
        <StatusBadge status={data.chapter.status} />
      </header>
      <ol className="production-progress">
        {stages.map((label, index) => (
          <li key={label} className={index < stage ? 'done' : index === stage ? 'current' : ''}>
            <span>{index < stage ? <Icon name="check" size={14} /> : index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {error && <Notice>{error}</Notice>}
      {message && <Notice kind="success">{message}</Notice>}
      {resource.error && <Notice>{resource.error}</Notice>}
      {activeJobs.length > 0 && (
        <Notice kind="info">
          {activeJobs.length} tác vụ của chương đang trong hàng đợi hoặc được xử lý.{' '}
          <Link href="/admin/jobs">Xem tiến độ →</Link>
        </Notice>
      )}
      <div className="studio-grid">
        <section className="studio-panel text-panel">
          <div className="studio-panel-heading">
            <div>
              <span className="eyebrow">01 / NỘI DUNG</span>
              <h2>Biên tập tiếng Việt</h2>
            </div>
            <span className="small muted">{text.length.toLocaleString('vi-VN')} ký tự</span>
          </div>
          <details className="raw-source">
            <summary>Xem nội dung nguồn · {data.novel.sourceLanguage.toUpperCase()}</summary>
            <pre>{data.rawText}</pre>
          </details>
          <div className="button-row editor-actions">
            <button
              className="button button-secondary button-small"
              disabled={Boolean(busy) || activeJobs.length > 0}
              onClick={() => void run('translate')}
            >
              <Icon name="refresh" size={14} />
              {data.translationText ? 'Dịch lại' : 'Dịch sang tiếng Việt'}
            </button>
            {dirty && <span className="unsaved-label">Chưa lưu thay đổi</span>}
          </div>
          <label className="editor-label" htmlFor="vi-editor">
            Bản biên tập cuối cùng
          </label>
          <textarea
            ref={editor}
            id="vi-editor"
            className="vi-editor"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setDirty(true);
            }}
            placeholder="Bản dịch từ worker sẽ xuất hiện tại đây. Bạn cũng có thể nhập bản tiếng Việt đã biên tập."
          />
          <p className="field-help">
            Bôi đen một đoạn trong trình soạn thảo để nghe thử đoạn đó. Chỉ văn bản đã duyệt mới
            được dùng để sản xuất audio.
          </p>
          <div className="button-row">
            <button
              className="button button-secondary button-small"
              disabled={Boolean(busy) || !text.trim()}
              onClick={() => void run('save_text', { text })}
            >
              Lưu bản biên tập
            </button>
            <button
              className="button button-primary button-small"
              disabled={Boolean(busy) || !text.trim()}
              onClick={() => void run('approve_text', { text })}
            >
              <Icon name="check" size={15} />
              Duyệt văn bản
            </button>
          </div>
        </section>
        <section className="studio-panel segments-panel">
          <div className="studio-panel-heading">
            <div>
              <span className="eyebrow">02 / PHÂN ĐOẠN</span>
              <h2>Audio segments</h2>
            </div>
            <span className="count-badge">{data.segments.length}</span>
          </div>
          <p className="field-help">
            Mỗi phân đoạn được tạo và lưu riêng. Chọn một đoạn để nghe và tạo lại khi cần.
          </p>
          <div className="segment-list">
            {data.segments.length ? (
              data.segments.map((segment) => (
                <SegmentItem
                  key={segment.id}
                  segment={segment}
                  selected={selectedId === segment.id}
                  onSelect={() => setSelectedId(segment.id)}
                />
              ))
            ) : (
              <div className="segment-empty">
                <Icon name="list" size={30} />
                <h3>Chưa có phân đoạn</h3>
                <p>
                  Duyệt văn bản, chọn giọng đọc rồi nhấn “Tạo audio chương”. Worker sẽ chia câu và
                  tạo từng đoạn.
                </p>
              </div>
            )}
          </div>
          {selected && (
            <div className="segment-preview">
              <span className="eyebrow">
                PHÂN ĐOẠN {String(selected.index + 1).padStart(3, '0')}
              </span>
              <p>{selected.ttsText}</p>
              {selected.audioUrl && (
                <audio
                  controls
                  preload="none"
                  src={selected.audioUrl}
                  aria-label={`Audio phân đoạn ${selected.index + 1}`}
                />
              )}
              <button
                className="button button-secondary button-small"
                disabled={Boolean(busy) || !voiceId || activeJobs.length > 0}
                onClick={() => void run('regenerate_segment', { segmentId: selected.id })}
              >
                <Icon name="refresh" size={14} />
                Tạo lại phân đoạn này
              </button>
            </div>
          )}
        </section>
        <section className="studio-panel settings-panel">
          <div className="studio-panel-heading">
            <div>
              <span className="eyebrow">03 / GIỌNG KỂ</span>
              <h2>Thiết lập TTS</h2>
            </div>
            <Icon name="settings" size={20} />
          </div>
          <div className="form-stack">
            <label>
              Giọng đọc
              <select value={voiceId} onChange={(event) => setVoiceId(event.target.value)}>
                <option value="">Chọn giọng đọc</option>
                {data.voices
                  .filter((voice) => voice.enabled)
                  .map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Provider
              <input
                readOnly
                value={
                  data.voices.find((voice) => voice.id === voiceId)?.provider || 'Chưa chọn giọng'
                }
              />
            </label>
            <label>
              Tốc độ
              <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                {[0.75, 0.9, 1, 1.1, 1.25, 1.5].map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
            </label>
            <p className="field-help">
              Quy tắc phát âm của truyện được ưu tiên hơn từ điển chung. Chọn giọng đã được cấu hình
              với local worker.
            </p>
            {!data.voices.length && (
              <Notice kind="info">
                Chưa có giọng đọc. Cấu hình giọng TTS trong database trước khi tạo audio.
              </Notice>
            )}
            <button
              className="button button-secondary"
              disabled={Boolean(busy) || !voiceId || !text.trim()}
              onClick={() => void run('preview', { text: previewText() })}
            >
              <Icon name="play" size={16} />
              Tạo bản nghe thử
            </button>
            <button
              className="button button-primary"
              disabled={Boolean(busy) || !voiceId || !approved || dirty || activeJobs.length > 0}
              onClick={() => void run('generate_audio')}
            >
              <Icon name="headphones" size={17} />
              Tạo audio chương
            </button>
            {(!approved || dirty) && (
              <p className="field-help">Duyệt bản văn bản hiện tại để mở bước tạo audio.</p>
            )}
            {preview && (
              <div className="preview-result">
                <StatusBadge status={preview.status} />
                {previewUrl ? (
                  <audio controls src={previewUrl} preload="metadata" aria-label="Audio nghe thử" />
                ) : (
                  <p className="field-help">
                    {preview.status === 'FAILED'
                      ? preview.error ||
                        preview.lastError ||
                        'Tạo bản nghe thử thất bại. Xem hàng đợi để biết chi tiết.'
                      : 'Bản nghe thử sẽ xuất hiện khi worker hoàn thành.'}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
      <section className="panel qc-panel">
        <div>
          <span className="eyebrow">KIỂM TRA CHẤT LƯỢNG & PHÁT HÀNH</span>
          <h2>Nghe lại trước khi đưa câu chuyện đi xa.</h2>
          <p className="muted">Kiểm tra phát âm, khoảng lặng, mức âm và thứ tự nội dung.</p>
        </div>
        {data.audio ? (
          <div className="qc-audio">
            <div>
              <StatusBadge status={data.audio.qcStatus} />
              <span className="small muted">
                Phiên bản {data.audio.version} · {clock(data.audio.durationMs / 1000)}
              </span>
            </div>
            <audio
              controls
              src={data.audio.url}
              preload="metadata"
              aria-label="Audio hoàn chỉnh để kiểm tra chất lượng"
            />
            <label className="check-label">
              <input
                type="checkbox"
                checked={qcChecked}
                onChange={(event) => setQcChecked(event.target.checked)}
              />
              Tôi đã nghe và kiểm tra audio hoàn chỉnh.
            </label>
            <div className="button-row">
              <button
                className="button button-secondary"
                disabled={
                  Boolean(busy) ||
                  !qcChecked ||
                  !['AUDIO_READY', 'AUDIO_REVIEW'].includes(data.chapter.status)
                }
                onClick={() => void run('approve_audio')}
              >
                <Icon name="check" size={17} />
                Duyệt audio
              </button>
              <button
                className="button button-primary"
                disabled={Boolean(busy) || data.chapter.status !== 'READY_TO_PUBLISH'}
                onClick={() => void run('publish')}
              >
                <Icon name="upload" size={17} />
                Phát hành chương
              </button>
              {data.chapter.status === 'PUBLISHED' && (
                <Link className="text-link" href={`/novels/${data.novel.id}`}>
                  Mở trang truyện
                  <Icon name="arrow" size={16} />
                </Link>
              )}
            </div>
          </div>
        ) : (
          <p className="muted">
            Audio hoàn chỉnh sẽ xuất hiện sau khi worker ghép đoạn và chuẩn hóa âm lượng.
          </p>
        )}
      </section>
    </div>
  );
}

function SegmentItem({
  segment,
  selected,
  onSelect,
}: {
  segment: Segment;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      className={`segment-item ${selected ? 'selected' : ''}`}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <div>
        <span className="segment-index">{String(segment.index + 1).padStart(3, '0')}</span>
        <StatusBadge status={segment.status} />
      </div>
      <p>{segment.ttsText || segment.sourceText}</p>
      <span className="segment-meta">
        v{segment.generationVersion} ·{' '}
        {segment.durationMs ? clock(segment.durationMs / 1000) : 'Chưa có audio'}
        <Icon name="play" size={13} />
      </span>
    </button>
  );
}

'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import { EmptyState, Loading, Notice, StatusBadge } from '../../../components/feedback';
import type { AdminNovel } from '../../admin/types';
import type {
  ProductionProject,
  ProductionResponse,
  ProductionSummary,
  TranslationProvider,
  TranslationProviderStatus,
} from '../types';

type ListResponse = {
  configured: boolean;
  voiceConfigured: boolean;
  translationProviders: TranslationProviderStatus;
  projects: ProductionSummary[];
};

export function ProductionStudio({ novels }: { novels: AdminNovel[] }) {
  const list = useResource<ListResponse>('/api/admin/production');
  const [selected, setSelected] = useState('');
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState('');
  const [novelId, setNovelId] = useState(novels[0]?.id || '');
  const [number, setNumber] = useState(1);
  const [title, setTitle] = useState('Chương 1');
  const [language, setLanguage] = useState('Tiếng Trung');
  const [source, setSource] = useState('');

  async function create() {
    setCreating(true);
    setFailure('');
    try {
      const result = await api<ProductionResponse>('/api/admin/production', {
        action: 'create', novelId, chapterNumber: number, title,
        sourceLanguage: language, sourceText: source,
      });
      setSource('');
      setSelected(result.project.id);
      list.reload();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setCreating(false);
    }
  }

  if (list.loading && !list.data) return <Loading label="Đang tải xưởng nội dung…" />;
  return (
    <div className="production-studio">
      {!list.data?.configured && (
        <Notice kind="info">
          Chưa cấu hình Groq hoặc Gemini trên Site. Bạn vẫn có thể tạo bản sản xuất, nhưng cần ít nhất một nhà cung cấp trước khi dịch.
        </Notice>
      )}
      {list.data?.configured && !list.data.voiceConfigured && (
        <Notice kind="info">
          Dịch thuật đã sẵn sàng. Cần cấu hình CosyVoice trước khi tạo audio.
        </Notice>
      )}
      {failure && <Notice>{failure}</Notice>}
      <div className="production-layout">
        <section className="panel cloud-admin-panel production-create">
          <h2>Tạo chương mới</h2>
          <p>Dán nguyên văn chương nguồn. Nội dung chỉ được gửi lên dịch vụ AI khi quản trị viên bấm dịch.</p>
          <div className="production-create-grid">
            <label>
              Truyện
              <select value={novelId} onChange={event => setNovelId(event.target.value)}>
                {novels.map(novel => <option key={novel.id} value={novel.id}>{novel.title}</option>)}
              </select>
            </label>
            <label>
              Số chương
              <input type="number" min="0" max="1000000" value={number} onChange={event => setNumber(Number(event.target.value))} />
            </label>
            <label>
              Tên chương
              <input value={title} maxLength={300} onChange={event => setTitle(event.target.value)} />
            </label>
            <label>
              Ngôn ngữ nguồn
              <select value={language} onChange={event => setLanguage(event.target.value)}>
                <option>Tiếng Trung</option><option>Tiếng Anh</option><option>Tiếng Nhật</option>
                <option>Tiếng Hàn</option><option>Khác</option>
              </select>
            </label>
          </div>
          <label>
            Nội dung nguồn
            <textarea
              rows={12}
              value={source}
              maxLength={20000}
              onChange={event => setSource(event.target.value)}
              placeholder="Dán nội dung chương cần dịch…"
            />
            <small>{source.length.toLocaleString('vi-VN')} / 20.000 ký tự</small>
          </label>
          <button
            className="button button-primary"
            disabled={creating || !novelId || !title.trim() || !source.trim()}
            onClick={() => void create()}
          >
            {creating ? 'Đang tạo…' : 'Tạo bản sản xuất'}
          </button>
        </section>
        <aside className="panel cloud-admin-panel production-list">
          <div className="cloud-admin-section-heading">
            <h2>Công việc gần đây</h2><span>{list.data?.projects.length || 0}</span>
          </div>
          {list.data?.projects.map(project => (
            <button
              key={project.id}
              className={'production-list-item ' + (selected === project.id ? 'is-selected' : '')}
              onClick={() => setSelected(project.id)}
            >
              <span><strong>{project.novelTitle}</strong><small>Chương {project.chapterNumber} · {project.title}</small></span>
              <StatusBadge status={project.status} />
            </button>
          ))}
          {!list.data?.projects.length && (
            <EmptyState title="Chưa có bản sản xuất">Tạo chương đầu tiên từ nội dung nguồn.</EmptyState>
          )}
        </aside>
      </div>
      {selected && (
        <ProductionEditor
          key={selected}
          projectId={selected}
          voiceConfigured={Boolean(list.data?.voiceConfigured)}
          translationProviders={list.data?.translationProviders || { groq: false, gemini: false }}
          onChanged={list.reload}
        />
      )}
    </div>
  );
}

function ProductionEditor({
  projectId, voiceConfigured, translationProviders, onChanged,
}: {
  projectId: string;
  voiceConfigured: boolean;
  translationProviders: TranslationProviderStatus;
  onChanged: () => void;
}) {
  const resource = useResource<{ configured: boolean; voiceConfigured: boolean; project: ProductionProject }>(
    '/api/admin/production?id=' + projectId,
  );
  const [project, setProject] = useState<ProductionProject | null>(null);
  const [translated, setTranslated] = useState('');
  const [instructions, setInstructions] = useState('Đọc truyện tự nhiên, rõ ràng, nhịp vừa phải.');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [provider, setProvider] = useState<TranslationProvider>(
    translationProviders.groq ? 'groq' : 'gemini',
  );

  useEffect(() => {
    if (!resource.data) return;
    setProject(resource.data.project);
    setTranslated(resource.data.project.translatedText);
    setInstructions(resource.data.project.voiceInstructions || 'Đọc truyện tự nhiên, rõ ràng, nhịp vừa phải.');
  }, [resource.data]);

  async function loop(action: 'translate_next' | 'voice_next') {
    setBusy(action);
    setFailure('');
    setMessage('');
    try {
      for (let step = 0; step < 100; step++) {
        const result = await api<ProductionResponse>('/api/admin/production', {
          action, projectId, ...(action === 'translate_next' ? { provider } : {}),
        });
        setProject(result.project);
        setTranslated(result.project.translatedText);
        setMessage(result.message || '');
        if (result.done || result.project.status === 'TRANSLATED' || result.project.status === 'AUDIO_READY') break;
      }
      onChanged();
    } catch (error) {
      setFailure(errorMessage(error));
      resource.reload();
    } finally {
      setBusy('');
    }
  }

  async function prepare() {
    setBusy('prepare');
    setFailure('');
    try {
      const result = await api<ProductionResponse>('/api/admin/production', {
        action: 'prepare_audio', projectId, translatedText: translated,
        voice: 'cosyvoice', voiceInstructions: instructions,
      });
      setProject(result.project);
      setMessage(result.message || '');
      onChanged();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy('');
    }
  }

  async function publish() {
    setBusy('publish');
    setFailure('');
    try {
      const result = await api<ProductionResponse>('/api/admin/production', { action: 'publish', projectId });
      setProject(result.project);
      setMessage(result.message || '');
      onChanged();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy('');
    }
  }

  if (resource.loading && !project) return <Loading label="Đang mở bản sản xuất…" />;
  if (resource.error) return <Notice>{resource.error}</Notice>;
  if (!project) return null;
  const translating = busy === 'translate_next';
  const voicing = busy === 'voice_next';

  return (
    <section className="panel cloud-admin-panel production-editor">
      <header>
        <div>
          <span className="eyebrow">XƯỞNG NỘI DUNG</span>
          <h2>{project.novelTitle} · Chương {project.chapterNumber}</h2>
          <p>{project.title}</p>
        </div>
        <StatusBadge status={project.status} />
      </header>
      {message && <Notice kind="success">{message}</Notice>}
      {failure && <Notice>{failure}</Notice>}
      {project.lastError && !failure && <Notice>{project.lastError}</Notice>}
      <div className="production-steps">
        <span className={project.translatedChunks === project.totalChunks ? 'is-done' : ''}>
          <strong>1</strong>Dịch {project.translatedChunks}/{project.totalChunks}
        </span>
        <span className={project.totalParts > 0 && project.voicedParts === project.totalParts ? 'is-done' : ''}>
          <strong>2</strong>Tạo giọng {project.voicedParts}/{project.totalParts}
        </span>
        <span className={project.audioReady ? 'is-done' : ''}><strong>3</strong>Nghe thử</span>
        <span className={project.status === 'PUBLISHED' ? 'is-done' : ''}><strong>4</strong>Phát hành</span>
      </div>
      <details><summary>Xem nội dung nguồn</summary><pre>{project.sourceText}</pre></details>
      {['DRAFT', 'TRANSLATING', 'FAILED'].includes(project.status) && !project.translatedText && (
        <div className="production-provider">
          <label>
            Dịch bằng
            <select
              value={provider}
              disabled={Boolean(busy)}
              onChange={event => setProvider(event.target.value as TranslationProvider)}
            >
              <option value="groq" disabled={!translationProviders.groq}>
                Qwen 3.8 qua Groq{translationProviders.groq ? '' : ' — chưa cấu hình'}
              </option>
              <option value="gemini" disabled={!translationProviders.gemini}>
                Gemini 3.8 Flash{translationProviders.gemini ? '' : ' — chưa cấu hình'}
              </option>
            </select>
          </label>
          <button
            className="button button-primary"
            disabled={!translationProviders[provider] || Boolean(busy)}
            onClick={() => void loop('translate_next')}
          >
            {translating ? `Đang dịch ${project.translatedChunks}/${project.totalChunks}…` : 'Dịch toàn bộ chương'}
          </button>
        </div>
      )}
      {project.translatedText && project.status !== 'PUBLISHED' && (
        <div className="production-translation">
          <label>
            Bản dịch tiếng Việt
            <textarea rows={18} value={translated} maxLength={30000} onChange={event => setTranslated(event.target.value)} />
            <small>Hãy đọc và sửa bản dịch trước khi tạo audio.</small>
          </label>
          <div className="production-voice">
            <p><strong>Giọng đọc:</strong> CosyVoice tiếng Việt đã cấu hình</p>
            <label>
              Cách đọc
              <input
                value={instructions}
                maxLength={100}
                onChange={event => setInstructions(event.target.value)}
                placeholder="Ví dụ: trầm, chậm và rõ…"
              />
            </label>
          </div>
          <button
            className="button button-primary"
            disabled={!voiceConfigured || Boolean(busy) || !translated.trim()}
            onClick={() => void prepare()}
          >
            {busy === 'prepare' ? 'Đang chuẩn bị…' : 'Lưu bản dịch và chuẩn bị tạo giọng'}
          </button>
        </div>
      )}
      {project.totalParts > 0 && !project.audioReady && project.status !== 'PUBLISHED' && (
        <button
          className="button button-primary"
          disabled={!voiceConfigured || Boolean(busy)}
          onClick={() => void loop('voice_next')}
        >
          {voicing ? `Đang tạo giọng ${project.voicedParts}/${project.totalParts}…` : 'Tạo toàn bộ audio'}
        </button>
      )}
      {project.audioReady && (
        <div className="production-audio">
          <strong>Audio do AI tạo · {Math.round(project.durationSeconds / 60)} phút</strong>
          <audio controls preload="metadata" src={'/api/admin/production/' + project.id + '/audio'} />
          {project.status !== 'PUBLISHED' && (
            <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void publish()}>
              {busy === 'publish' ? 'Đang phát hành…' : 'Phát hành chương'}
            </button>
          )}
        </div>
      )}
      <p className="cloud-admin-help">
        Giọng đọc được tạo bằng AI. Quản trị viên cần nghe lại nội dung và cách phát âm trước khi phát hành.
      </p>
    </section>
  );
}

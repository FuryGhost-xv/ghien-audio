'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import { EmptyState, Loading, Notice, StatusBadge } from '../../../components/feedback';
import type { AdminNovel } from '../../admin/types';
import { productionVoices, speechProviderLabels } from '../types';
import type {
  ProductionProject,
  ProductionResponse,
  ProductionSummary,
  TranslationProvider,
  TranslationProviderStatus,
  SpeechProvider,
  SpeechProviderStatus,
} from '../types';

type ListResponse = {
  configured: boolean;
  voiceProviders: SpeechProviderStatus;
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
  if (list.error && !list.data) return <Notice>{list.error}</Notice>;
  return (
    <div className="production-studio">
      {!list.data?.configured && (
        <Notice kind="info">
          Chưa cấu hình Groq hoặc Gemini trên Site. Bạn vẫn có thể tạo bản sản xuất, nhưng cần ít nhất một nhà cung cấp trước khi dịch.
        </Notice>
      )}
      <section className="panel cloud-admin-panel production-services" aria-label="Dịch vụ tạo giọng">
        <h2>Tạo giọng trực tuyến</h2>
        <p>Chọn Azure Speech hoặc Google Cloud TTS. Audio được tạo trên cloud và lưu trên website, không phụ thuộc máy của bạn.</p>
        <div className="production-service-status">
          {(['azure', 'google'] as const).map(service => (
            <div key={service}>
              <strong>{speechProviderLabels[service]}</strong>
              <span className={list.data?.voiceProviders[service] ? 'is-configured' : ''}>
                {list.data?.voiceProviders[service] ? 'Đã có cấu hình' : 'Chưa cấu hình'}
              </span>
            </div>
          ))}
        </div>
        <details>
          <summary>Cấu hình dịch vụ và hạn mức miễn phí</summary>
          <p>Trong phần biến môi trường của Site, thêm khóa ở chế độ Secret. Khóa được giữ trên máy chủ.</p>
          <ul>
            <li>Azure: <code>AZURE_SPEECH_KEY</code> và <code>AZURE_SPEECH_REGION</code>. Chọn gói F0 để dùng hạn mức miễn phí 500.000 ký tự/tháng.</li>
            <li>Google: <code>GOOGLE_TTS_API_KEY</code>, bật Cloud Text-to-Speech API và thanh toán. WaveNet có hạn mức miễn phí 4 triệu ký tự/tháng; vượt hạn mức có thể tính phí.</li>
          </ul>
          <p>Đã có cấu hình chưa có nghĩa là khóa đã được xác thực hoặc tài khoản còn hạn mức. Hệ thống chỉ gọi dịch vụ khi bạn bấm tạo audio.</p>
        </details>
      </section>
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
          voiceProviders={list.data?.voiceProviders || { azure: false, google: false }}
          translationProviders={list.data?.translationProviders || { groq: false, gemini: false }}
          onChanged={list.reload}
        />
      )}
    </div>
  );
}

function ProductionEditor({
  projectId, voiceProviders, translationProviders, onChanged,
}: {
  projectId: string;
  voiceProviders: SpeechProviderStatus;
  translationProviders: TranslationProviderStatus;
  onChanged: () => void;
}) {
  const resource = useResource<{ project: ProductionProject }>(
    '/api/admin/production?id=' + projectId,
  );
  const [project, setProject] = useState<ProductionProject | null>(null);
  const [translated, setTranslated] = useState('');
  const [voice, setVoice] = useState<string>(productionVoices[0].id);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [provider, setProvider] = useState<TranslationProvider>(
    translationProviders.groq ? 'groq' : 'gemini',
  );
  const preferredVoice = productionVoices.find(item => voiceProviders[item.provider]) || productionVoices[0];

  useEffect(() => {
    if (!resource.data) return;
    const loaded = resource.data.project;
    setProject(loaded);
    setTranslated(loaded.translatedText);
    const savedVoice = productionVoices.find(item => item.id === loaded.voice);
    const initialVoice = loaded.totalParts > 0 && savedVoice
      ? savedVoice
      : preferredVoice;
    setVoice(initialVoice.id);
  }, [resource.data, preferredVoice]);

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
        voice,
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
    if (changedVoice || changedText) {
      setFailure('Hãy lưu bản dịch, tạo lại audio và nghe thử các thay đổi trước khi phát hành.');
      return;
    }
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
  const selectedVoice = productionVoices.find(item => item.id === voice) || productionVoices[0];
  const savedVoice = productionVoices.find(item => item.id === project.voice);
  const changedVoice = project.totalParts > 0 && voice !== (savedVoice || preferredVoice).id;
  const changedText = project.totalParts > 0 && translated.trim() !== project.translatedText;
  const canVoice = savedVoice && voiceProviders[savedVoice.provider] && !changedVoice && !changedText;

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
            <textarea rows={18} value={translated} maxLength={30000} disabled={Boolean(busy)} onChange={event => setTranslated(event.target.value)} />
            <small>Hãy đọc và sửa bản dịch trước khi tạo audio.</small>
          </label>
          <div className="production-voice">
            <label>
              Dịch vụ tạo giọng
              <select
                value={selectedVoice.provider}
                disabled={Boolean(busy)}
                onChange={event => {
                  const service = event.target.value as SpeechProvider;
                  setVoice(productionVoices.find(item => item.provider === service)!.id);
                }}
              >
                {(['azure', 'google'] as const).map(service => (
                  <option key={service} value={service}>
                    {speechProviderLabels[service]}{voiceProviders[service] ? '' : ' — chưa cấu hình'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Giọng tiếng Việt
              <select value={voice} disabled={Boolean(busy)} onChange={event => setVoice(event.target.value)}>
                {productionVoices.filter(item => item.provider === selectedVoice.provider).map(item => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
          </div>
          {!voiceProviders[selectedVoice.provider] && (
            <Notice kind="info">
              {speechProviderLabels[selectedVoice.provider]} chưa có cấu hình. Bạn vẫn có thể lưu bản dịch; cần cấu hình dịch vụ trước khi tạo audio.
            </Notice>
          )}
          {changedVoice && (
            <Notice kind="info">Bạn đã đổi giọng. Bấm lưu và chuẩn bị lại để áp dụng; các đoạn audio cũ sẽ được tạo lại.</Notice>
          )}
          {changedText && !changedVoice && (
            <Notice kind="info">Bản dịch có thay đổi chưa lưu. Bấm lưu và chuẩn bị lại để audio dùng nội dung mới.</Notice>
          )}
          <button
            className="button button-primary"
            disabled={Boolean(busy) || !translated.trim()}
            onClick={() => void prepare()}
          >
            {busy === 'prepare' ? 'Đang chuẩn bị…' : 'Lưu bản dịch và chuẩn bị tạo giọng'}
          </button>
        </div>
      )}
      {project.totalParts > 0 && (
        <p className="production-saved-voice">
          <strong>Giọng đã lưu:</strong> {savedVoice
            ? `${speechProviderLabels[savedVoice.provider]} · ${savedVoice.label}`
            : 'Dịch vụ cũ'}
          {!savedVoice && !project.audioReady && project.status !== 'PUBLISHED' && (
            <span>Hãy chọn dịch vụ mới rồi lưu và chuẩn bị lại audio để tiếp tục.</span>
          )}
        </p>
      )}
      {project.totalParts > 0 && !project.audioReady && project.status !== 'PUBLISHED' && (
        <button
          className="button button-primary"
          disabled={!canVoice || Boolean(busy)}
          onClick={() => void loop('voice_next')}
        >
          {voicing ? `Đang tạo giọng ${project.voicedParts}/${project.totalParts}…` : project.status === 'FAILED' ? 'Tiếp tục tạo audio' : 'Tạo toàn bộ audio'}
        </button>
      )}
      {project.audioReady && (
        <div className="production-audio">
          <strong>Audio do AI tạo · {Math.round(project.durationSeconds / 60)} phút</strong>
          <audio controls preload="metadata" src={'/api/admin/production/' + project.id + '/audio'} />
          {project.status !== 'PUBLISHED' && (
            <button className="button button-primary" disabled={Boolean(busy) || changedVoice || changedText} onClick={() => void publish()}>
              {busy === 'publish' ? 'Đang phát hành…' : 'Phát hành chương'}
            </button>
          )}
        </div>
      )}
      <p className="cloud-admin-help">
        Giữ tab mở trong lúc tạo audio. Nếu bị ngắt, mở lại công việc để tiếp tục từ đoạn chưa xong.
        Giọng đọc được tạo bằng AI; cần nghe lại trước khi phát hành.
      </p>
    </section>
  );
}

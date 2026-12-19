'use client';
import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import { Loading, Notice } from '../../../components/feedback';
import { splitProductionText } from '../domain/text-chunks';
import { AudioOutput } from './audio-output';
import { readLocalDraft, saveLocalDraft, type LocalAudioDraft } from '../client/local-draft';
import { defaultProductionVoice, productionSourceLanguages, productionVoices, speechProviderLabels } from '../types';
import type { ProductionWorkspaceResponse, SpeechProvider, TranslationProvider } from '../types';

function emptyDraft(config: ProductionWorkspaceResponse): LocalAudioDraft {
  const preferred = productionVoices.find(voice => voice.provider === 'speechify' && config.voiceProviders.speechify)
    || productionVoices.find(voice => config.voiceProviders[voice.provider]) || defaultProductionVoice;
  return { title: 'Audio của tôi', sourceLanguage: 'Tiếng Việt', sourceText: '', text: '', voice: preferred.id,
    provider: config.translationProviders.groq ? 'groq' : 'gemini' };
}

async function requestProduction(body: unknown, signal: AbortSignal) {
  const response = await fetch('/api/admin/production', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(data?.error?.message || `Không xử lý được yêu cầu (${response.status}).`);
  }
  return response;
}

export function ProductionStudio() {
  const resource = useResource<ProductionWorkspaceResponse>('/api/admin/production');
  if (!resource.data) return resource.error ? <Notice>{resource.error}</Notice> : <Loading label="Đang mở công cụ tạo audio…" />;
  return <LocalStudio key={resource.data.viewerId} config={resource.data} />;
}

function LocalStudio({ config }: { config: ProductionWorkspaceResponse }) {
  const [draft, setDraft] = useState<LocalAudioDraft | null>(null);
  const [busy, setBusy] = useState<'translate' | 'audio' | ''>('');
  const [notice, setNotice] = useState<{ stage: 'translate' | 'audio' | 'local'; text: string; stopped?: boolean } | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const speech = draft?.speech;

  useEffect(() => {
    let active = true;
    readLocalDraft(config.viewerId).then(saved => { if (active) setDraft(saved || emptyDraft(config)); })
      .catch(error => { if (active) setNotice({ stage: 'local', text: errorMessage(error) }); });
    return () => { active = false; requestRef.current?.abort(); requestRef.current = null; };
  }, [config]);
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  async function persist(next: LocalAudioDraft) {
    setDraft(next);
    await saveLocalDraft(config.viewerId, next);
  }

  async function run(stage: 'translate' | 'audio') {
    if (!draft || requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller; setBusy(stage); setNotice(null);
    let next = { ...draft };
    const translating = stage === 'translate';
    const parts = splitProductionText(translating ? draft.sourceText : draft.text, translating ? 6_000 : 1_000);
    const oldTranslation = draft.translation, oldSpeech = draft.speech;
    if (translating) {
      const resume = oldTranslation?.sourceText === draft.sourceText && oldTranslation.sourceLanguage === draft.sourceLanguage
        && oldTranslation.provider === draft.provider && oldTranslation.parts.length < parts.length;
      next = { ...next, text: resume ? draft.text : '', translation: resume ? oldTranslation : {
        sourceText: draft.sourceText, sourceLanguage: draft.sourceLanguage, provider: draft.provider, parts: [],
      } };
    } else {
      const resume = oldSpeech?.text === draft.text && oldSpeech.voice === draft.voice && oldSpeech.parts.length < parts.length;
      next.speech = resume ? oldSpeech : { text: draft.text, voice: draft.voice, parts: [] };
    }
    try {
      await persist(next);
      const start = translating ? next.translation!.parts.length : next.speech!.parts.length;
      for (let index = start; index < parts.length; index++) {
        controller.signal.throwIfAborted();
        const response = await requestProduction(translating
          ? { action: 'translate', text: parts[index], sourceLanguage: draft.sourceLanguage, provider: draft.provider }
          : { action: 'synthesize', text: parts[index], voice: draft.voice }, controller.signal);
        if (translating) {
          const result = await response.json() as { text: string };
          controller.signal.throwIfAborted();
          if (typeof result.text !== 'string' || !result.text.trim()) throw new Error('Dịch vụ không trả về bản dịch.');
          const translated = [...next.translation!.parts, result.text];
          const text = translated.join('\n\n');
          if (text.length > 30_000) throw new Error('Bản dịch vượt 30.000 ký tự. Hãy xử lý phần nguồn ngắn hơn.');
          next = { ...next, text, translation: { ...next.translation!, parts: translated } };
        } else {
          const part = await response.blob();
          controller.signal.throwIfAborted();
          if (!part.size || part.size % 2) throw new Error('Đoạn audio trả về không hợp lệ. Hãy thử tiếp tục.');
          next = { ...next, speech: { ...next.speech!, parts: [...next.speech!.parts, part] } };
        }
        await persist(next);
      }
    } catch (error) {
      const stopped = error instanceof DOMException && error.name === 'AbortError';
      if (requestRef.current === controller) setNotice({ stage, stopped,
        text: stopped ? 'Đã dừng. Các đoạn hoàn tất được giữ lại để tiếp tục.' : errorMessage(error) });
    } finally {
      if (requestRef.current === controller) { requestRef.current = null; setBusy(''); }
    }
  }

  async function newDraft() {
    if (requestRef.current || !window.confirm('Tạo nội dung mới sẽ thay bản làm việc đang lưu trên trình duyệt. Bạn đã tải audio cần giữ về máy chưa?')) return;
    try { await persist(emptyDraft(config)); setNotice(null); }
    catch (error) { setNotice({ stage: 'local', text: errorMessage(error) }); }
  }

  if (!draft) return notice ? <Notice>{notice.text} Hãy tải lại trang để thử lại.</Notice> : <Loading label="Đang đọc bản làm việc trên máy…" />;
  const directAudio = draft.sourceLanguage === 'Tiếng Việt';
  const selectedVoice = productionVoices.find(voice => voice.id === draft.voice);
  const speechMatches = speech?.text === draft.text && speech.voice === draft.voice;
  const speechTotal = speech ? splitProductionText(speech.text, 1_000).length : 0;
  const audioComplete = Boolean(speechTotal && speech?.parts.length === speechTotal);
  const translationTotal = draft.translation ? splitProductionText(draft.translation.sourceText, 6_000).length : 0;
  const translationIncomplete = Boolean(draft.translation && draft.translation.parts.length < translationTotal);
  const translationMatches = draft.translation?.sourceText === draft.sourceText
    && draft.translation.sourceLanguage === draft.sourceLanguage && draft.translation.provider === draft.provider;
  const fileName = (draft.title.replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 80) || 'audio')
    + (audioComplete ? '' : '-chua-hoan-tat') + '.mp3';
  const savedVoice = productionVoices.find(voice => voice.id === speech?.voice);

  return <div className="production-studio">
    <section className="panel cloud-admin-panel production-services">
      <div className="cloud-admin-section-heading"><h2>Dịch và tạo audio</h2>
        <button className="button button-secondary" disabled={Boolean(busy)} onClick={() => void newDraft()}>Nội dung mới</button></div>
      <p>Không cần chọn truyện. Nhập văn bản, tạo audio rồi tải file MP3 về để đăng chương hoặc dùng ở nơi khác.</p>
      <p>Tiến độ và audio được lưu trên trình duyệt này khi bạn bấm Dịch hoặc Tạo audio. Dùng một tab để làm việc và tải file cần giữ về máy.</p>
      <details><summary>Dịch vụ và nơi lưu dữ liệu</summary>
        <ul>{(['speechify', 'gemini', 'google', 'azure'] as const).map(service =>
          <li key={service}>{speechProviderLabels[service]}: {config.voiceProviders[service] ? 'Đã có cấu hình' : 'Chưa cấu hình'}</li>)}</ul>
        <p>Văn bản được gửi đến dịch vụ AI đã chọn để xử lý.</p>
        <p>Bản làm việc thuộc tài khoản và trình duyệt hiện tại. Xóa dữ liệu trình duyệt hoặc đổi máy sẽ không mang theo bản này. Đóng tab sẽ dừng quá trình; mở lại để tiếp tục.</p>
        <a href="/licenses/lamejs/README.txt" target="_blank" rel="noreferrer">Giấy phép bộ mã hóa MP3</a>
      </details>
    </section>
    <section className="panel cloud-admin-panel production-editor" aria-label="Tạo audio độc lập">
      <fieldset className="production-fields" disabled={Boolean(busy)}>
        <label>Tên file<input value={draft.title} maxLength={100} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
        <fieldset className="production-mode"><legend>Nội dung của bạn</legend>
          <label><input type="radio" name="local-production-mode" checked={directAudio} onChange={() => setDraft({ ...draft, sourceLanguage: 'Tiếng Việt' })} />Có sẵn tiếng Việt</label>
          <label><input type="radio" name="local-production-mode" checked={!directAudio} onChange={() => setDraft({ ...draft, sourceLanguage: 'Tiếng Trung' })} />Cần dịch sang tiếng Việt</label>
        </fieldset>
        {!directAudio && <div className="production-translation">
          <div className="production-voice">
            <label>Ngôn ngữ nguồn<select value={draft.sourceLanguage} onChange={event => setDraft({ ...draft, sourceLanguage: event.target.value })}>
              {productionSourceLanguages.map(language => <option key={language}>{language}</option>)}</select></label>
            <label>Dịch bằng<select value={draft.provider} onChange={event => setDraft({ ...draft, provider: event.target.value as TranslationProvider })}>
              <option value="groq">Qwen qua Groq{config.translationProviders.groq ? '' : ' — chưa cấu hình'}</option>
              <option value="gemini">Gemini{config.translationProviders.gemini ? '' : ' — chưa cấu hình'}</option></select></label>
          </div>
          <label>Văn bản nguồn<textarea rows={8} maxLength={20000} value={draft.sourceText} onChange={event => setDraft({ ...draft, sourceText: event.target.value })} /></label>
          <button className="button button-primary" disabled={!draft.sourceText.trim() || !config.translationProviders[draft.provider]} onClick={() => void run('translate')}>
            {busy === 'translate' ? `Đang dịch ${draft.translation?.parts.length || 0}/${translationTotal}…`
              : translationMatches && translationIncomplete ? 'Tiếp tục dịch' : 'Dịch sang tiếng Việt'}</button>
          {notice?.stage === 'translate' && <Notice kind={notice.stopped ? 'info' : undefined}>{notice.text}</Notice>}
        </div>}
        <label>Nội dung tiếng Việt<textarea rows={12} maxLength={30000} value={draft.text}
          placeholder="Nhập hoặc dán nội dung tiếng Việt để tạo audio…"
          onChange={event => setDraft({ ...draft, text: event.target.value, translation: undefined })} /></label>
        {translationIncomplete && !directAudio && <p className="cloud-admin-help">Mới dịch {draft.translation!.parts.length}/{translationTotal} đoạn. Tiếp tục dịch hoặc sửa nội dung trước khi tạo audio.</p>}
        <div className="production-voice">
          <label>Dịch vụ tạo giọng<select value={selectedVoice?.provider || ''} onChange={event => {
            const service = event.target.value as SpeechProvider;
            setDraft({ ...draft, voice: productionVoices.find(voice => voice.provider === service)!.id });
          }}>{(['speechify', 'gemini', 'google', 'azure'] as const).map(service =>
            <option key={service} value={service}>{speechProviderLabels[service]}{config.voiceProviders[service] ? '' : ' — chưa cấu hình'}</option>)}</select></label>
          <label>Giọng tiếng Việt<select value={draft.voice} onChange={event => setDraft({ ...draft, voice: event.target.value })}>
            {productionVoices.filter(voice => voice.provider === selectedVoice?.provider).map(voice => <option key={voice.id} value={voice.id}>{voice.label}</option>)}</select></label>
        </div>
        {selectedVoice && !config.voiceProviders[selectedVoice.provider] && <Notice kind="info">{speechProviderLabels[selectedVoice.provider]} chưa có cấu hình. Hãy chọn dịch vụ đã cấu hình.</Notice>}
        {speech && !speechMatches && <p className="cloud-admin-help">Nội dung hoặc giọng đã đổi. Bấm Tạo audio để tạo bản mới.</p>}
        <button className="button button-primary" disabled={!draft.text.trim() || !selectedVoice || !config.voiceProviders[selectedVoice.provider] || (!directAudio && translationIncomplete)} onClick={() => void run('audio')}>
          {busy === 'audio' ? `Đang tạo audio ${speech?.parts.length || 0}/${speechTotal}…`
            : speechMatches && !audioComplete && speech?.parts.length ? 'Tiếp tục tạo audio' : speechMatches && audioComplete ? 'Tạo lại audio' : 'Tạo audio'}</button>
      </fieldset>
      {busy && <button className="button button-secondary" onClick={() => requestRef.current?.abort()}>Dừng xử lý</button>}
      {notice?.stage === 'audio' && <Notice kind={notice.stopped ? 'info' : undefined}>{notice.text}</Notice>}
      {notice?.stage === 'local' && <Notice>{notice.text}</Notice>}
      {!busy && Boolean(speech?.parts.length) && speechMatches && <div className="production-audio">
        <strong>{audioComplete ? 'Audio hoàn tất' : `Audio chưa hoàn tất · ${speech!.parts.length}/${speechTotal} đoạn`} · {savedVoice?.label}</strong>
        <AudioOutput parts={speech!.parts} fileName={fileName} complete={audioComplete} />
      </div>}
    </section>
    {config.legacyProjects.length > 0 && <details className="panel cloud-admin-panel production-legacy">
      <summary>Audio đã tạo bằng luồng cũ</summary>
      <p>Các file cũ vẫn được giữ. Tải về nếu muốn dùng lại; công cụ mới không ghi thêm vào kho này.</p>
      <ul>{config.legacyProjects.map(project => <li key={project.id}>
        <span>{project.novelTitle} · {project.title}</span>
        <a className="button button-secondary" href={'/api/admin/production/' + project.id + '/audio'} download={project.title + '.wav'}>Tải audio cũ</a>
      </li>)}</ul>
    </details>}
  </div>;
}

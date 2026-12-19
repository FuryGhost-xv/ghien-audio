'use client';

import { useState, type FormEvent } from 'react';
import { Loading, Notice } from '../../../components/feedback';
import { api, errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import type { ContactLinks, ContactSettings } from '../../contact/types';

export function AdminContact({ onSaved }: { onSaved: () => void }) {
  const { data, loading, error, reload } = useResource<ContactSettings>('/api/admin/contact');
  if (loading) return <Loading label="Đang tải cấu hình liên hệ…" />;
  if (error) return <Notice>{error} <button type="button" className="text-button" onClick={reload}>Tải lại cấu hình</button></Notice>;
  return data ? <ContactForm initial={data} reload={reload} onSaved={onSaved} /> : null;
}

function ContactForm({ initial, reload, onSaved }: { initial: ContactSettings; reload: () => void; onSaved: () => void }) {
  const [saved, setSaved] = useState(initial);
  const [config, setConfig] = useState(initial.config);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const dirty = config.phone !== saved.config.phone || config.zaloUrl !== saved.config.zaloUrl;
  function edit(field: keyof ContactLinks, value: string) {
    setConfig(current => ({ ...current, [field]: value }));
    setMessage('');
    setFailure('');
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !dirty) return;
    setBusy(true); setMessage(''); setFailure('');
    try {
      const result = await api<ContactSettings & { message: string }>('/api/admin/contact', { config, revision: saved.revision });
      setSaved(result); setConfig(result.config); setMessage(result.message);
      window.dispatchEvent(new Event('ghien-contact-updated'));
      onSaved();
    } catch (cause) { setFailure(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  return <section className="panel cloud-admin-panel admin-contact-panel">
    <h2>Liên hệ</h2>
    <p>Thông tin này xuất hiện ở chân trang và trang Liên hệ. Để trống mục nào để ẩn nút đó.</p>
    <form className="cloud-admin-form" onSubmit={submit}><fieldset disabled={busy}>
      <label>Số điện thoại<input type="tel" autoComplete="tel" maxLength={40} value={config.phone} onChange={event => edit('phone', event.target.value)} placeholder="Nhập số điện thoại hỗ trợ" /></label>
      <label>Liên kết nút Zalo<input type="url" maxLength={500} value={config.zaloUrl} onChange={event => edit('zaloUrl', event.target.value)} placeholder="Dán liên kết tại đây" aria-describedby="contact-zalo-help" /></label>
      <p id="contact-zalo-help" className="small muted">Dán liên kết bạn muốn mở khi bấm nút. Hỗ trợ http:// và https://, không giới hạn tên miền.</p>
      <div className="cloud-admin-form-actions"><button type="button" className="button button-secondary" disabled={!dirty} onClick={() => { setConfig(saved.config); setMessage(''); setFailure(''); }}>Bỏ thay đổi</button><button type="submit" className="button button-primary" disabled={!dirty}>{busy ? 'Đang lưu…' : 'Lưu liên hệ'}</button></div>
      {message && <Notice kind="success">{message}</Notice>}
      {failure && <Notice>{failure} <button type="button" className="text-button" onClick={reload}>Tải lại cấu hình</button></Notice>}
    </fieldset></form>
  </section>;
}

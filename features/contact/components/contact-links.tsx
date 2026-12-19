'use client';

import { useEffect } from 'react';
import { Phone } from 'lucide-react';
import { useResource } from '../../../shared/hooks/use-resource';
import type { ContactLinks as ContactConfig } from '../types';

export function ContactButtons({ config }: { config: ContactConfig }) {
  if (!config.phone && !config.zaloUrl) return <p className="contact-status">Thông tin liên hệ đang được cập nhật.</p>;
  return <div className="contact-buttons" aria-label="Các kênh liên hệ">
    {config.phone && <a className="contact-button contact-phone" href={`tel:${config.phone}`} aria-label={`Gọi điện ${config.phone}`} title={`Gọi điện ${config.phone}`}><Phone size={22} fill="currentColor" aria-hidden="true" /></a>}
    {config.zaloUrl && <a className="contact-button contact-zalo" href={config.zaloUrl} target="_blank" rel="noopener noreferrer" aria-label="Liên hệ qua Zalo (mở tab mới)" title="Liên hệ qua Zalo"><span aria-hidden="true">Zalo</span></a>}
  </div>;
}

export function ContactLinks() {
  const { data, error, loading, reload } = useResource<{ config: ContactConfig }>('/api/contact');
  useEffect(() => {
    window.addEventListener('ghien-contact-updated', reload);
    return () => window.removeEventListener('ghien-contact-updated', reload);
  }, [reload]);
  if (error) return <p className="contact-status">Chưa tải được thông tin liên hệ. <button className="text-button" type="button" onClick={reload}>Thử lại</button></p>;
  if (loading && !data) return <p className="contact-status" role="status">Đang tải liên hệ…</p>;
  return data ? <ContactButtons config={data.config} /> : null;
}

'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

export function EmptyState({
  icon = 'headphones',
  title,
  children,
  action,
}: {
  icon?: IconName;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={29} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Notice({
  children,
  kind = 'error',
}: {
  children: ReactNode;
  kind?: 'error' | 'success' | 'info';
}) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
export function Loading({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      {label}
    </div>
  );
}
export function SectionHeading({
  eyebrow,
  title,
  href,
  action = 'Xem tất cả',
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {href && (
        <Link className="text-link" href={href}>
          {action}
          <Icon name="arrow" size={16} />
        </Link>
      )}
    </div>
  );
}
export function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = {
    DRAFT: 'Bản nháp',
    VOICING: 'Đang tạo giọng',
    IMPORTED: 'Đã nhập nguồn',
    TRANSLATION_QUEUED: 'Chờ dịch',
    TRANSLATING: 'Đang dịch',
    TRANSLATED: 'Đã dịch',
    EDITING: 'Đang biên tập',
    TEXT_APPROVED: 'Văn bản đã duyệt',
    TTS_QUEUED: 'Chờ tạo audio',
    GENERATING_AUDIO: 'Đang tạo audio',
    AUDIO_READY: 'Audio sẵn sàng',
    AUDIO_REVIEW: 'Chờ QC',
    READY_TO_PUBLISH: 'Sẵn sàng phát hành',
    PUBLISHED: 'Đã phát hành',
    QUEUED: 'Trong hàng đợi',
    CLAIMED: 'Đã nhận',
    PROCESSING: 'Đang xử lý',
    UPLOADING: 'Đang tải lên',
    COMPLETED: 'Hoàn tất',
    FAILED: 'Thất bại',
    RETRY_WAIT: 'Chờ thử lại',
    CANCELLED: 'Đã hủy',
    READY: 'Sẵn sàng',
    STALE: 'Cần tạo lại',
    APPROVED: 'Đã duyệt',
    PENDING: 'Chưa duyệt',
  };
  return (
    <span className={`status-badge status-${status.toLowerCase()}`}>
      {labels[status] || status}
    </span>
  );
}

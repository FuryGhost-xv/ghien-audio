'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, dateLabel, errorMessage, useResource, type Job } from './api';
import { Icon } from './icons';
import { EmptyState, Loading, Notice, StatusBadge } from './ui';

export function JobsView() {
  const { data, loading, error, reload } = useResource<{ jobs: Job[] }>('/api/admin/jobs', 8000);
  const [filter, setFilter] = useState('all');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState('');
  const jobs = (data?.jobs || []).filter(
    (job) =>
      filter === 'all' ||
      (filter === 'active'
        ? ['QUEUED', 'CLAIMED', 'PROCESSING', 'UPLOADING', 'RETRY_WAIT'].includes(job.status)
        : filter === job.status),
  );
  async function action(jobId: string, value: string) {
    setBusy(jobId);
    setActionError('');
    try {
      await api('/api/admin/jobs', { action: value, jobId });
      reload();
    } catch (cause) {
      setActionError(errorMessage(cause));
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="page-stack">
      <header className="admin-heading">
        <div>
          <span className="eyebrow">LOCAL WORKER / PRODUCTION QUEUE</span>
          <h1>Hàng đợi sản xuất</h1>
          <p>
            Tác vụ vẫn nằm trong hàng đợi khi worker ngoại tuyến và tiếp tục khi worker trở lại.
          </p>
        </div>
        <button className="button button-secondary" onClick={reload}>
          <Icon name="refresh" size={17} />
          Làm mới
        </button>
      </header>
      <div className="filter-row">
        {[
          ['all', 'Tất cả'],
          ['active', 'Đang chờ & xử lý'],
          ['COMPLETED', 'Hoàn tất'],
          ['FAILED', 'Thất bại'],
        ].map(([value, label]) => (
          <button
            key={value}
            className={`chip ${filter === value ? 'selected' : ''}`}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
        <span className="small muted">Tự cập nhật mỗi 8 giây</span>
      </div>
      {actionError && <Notice>{actionError}</Notice>}
      {error && <Notice>{error}</Notice>}
      {loading && !data ? (
        <Loading />
      ) : jobs.length ? (
        <div className="job-list">
          {jobs.map((job) => (
            <article className="panel job-card" key={job.id}>
              <div className="job-card-heading">
                <div>
                  <span className="eyebrow">{job.type}</span>
                  <h3>
                    {job.chapterId ? (
                      <Link href={`/admin/studio/${job.chapterId}`}>
                        Mở chương trong Studio
                        <Icon name="arrow" size={16} />
                      </Link>
                    ) : (
                      'Text → Voice / Nghe thử'
                    )}
                  </h3>
                </div>
                <StatusBadge status={job.status} />
              </div>
              <div className="job-progress">
                <progress max={100} value={job.progress || 0} aria-label="Tiến độ tác vụ" />
                <span>{Math.round(job.progress || 0)}%</span>
              </div>
              <div className="job-meta">
                <code>{job.id}</code>
                <span>{dateLabel(job.createdAt)}</span>
                <span>Lần thực thi: {job.attempts}</span>
              </div>
              {(job.error || job.lastError) && <Notice>{job.error || job.lastError}</Notice>}
              {(job.result?.audioUrl || job.result?.url) && (
                <audio
                  controls
                  preload="none"
                  src={job.result.audioUrl || job.result.url}
                  aria-label="Kết quả audio"
                />
              )}
              <div className="button-row">
                {['FAILED', 'CANCELLED'].includes(job.status) && (
                  <button
                    className="button button-secondary button-small"
                    disabled={busy === job.id}
                    onClick={() => void action(job.id, 'retry')}
                  >
                    <Icon name="refresh" size={14} />
                    Thử lại
                  </button>
                )}
                {['QUEUED', 'CLAIMED', 'PROCESSING', 'RETRY_WAIT'].includes(job.status) && (
                  <button
                    className="button button-secondary button-small"
                    disabled={busy === job.id}
                    onClick={() => void action(job.id, 'cancel')}
                  >
                    Hủy tác vụ
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        !error && (
          <EmptyState icon="list" title="Hàng đợi đang trống">
            Các yêu cầu dịch và tạo audio sẽ xuất hiện ở đây sau khi được tạo trong Studio.
          </EmptyState>
        )
      )}
    </div>
  );
}

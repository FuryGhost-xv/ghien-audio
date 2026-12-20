'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Star } from 'lucide-react';
import { api, errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import type { NovelRating as Rating } from '../types';

const scores = [1, 2, 3, 4, 5];

export function NovelRating({ novelId }: { novelId: string }) {
  const path = `/api/novels/${novelId}/rating`;
  const resource = useResource<Rating>(path);
  const [saved, setSaved] = useState<Rating | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const rating = saved ?? resource.data;

  async function rate(score: number) {
    if (saving || score === rating?.myScore) return;
    setSaving(true);
    setError('');
    try {
      setSaved(await api<Rating>(path, { score }));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return <section className="story-rating" aria-label="Đánh giá truyện">
    <dl className="story-facts story-rating-summary">
      <div>
        <dt>Đánh giá truyện</dt>
        <dd aria-live="polite">
          {rating && (rating.average === null
            ? 'Chưa có đánh giá'
            : <>
              {rating.average.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}/5
              {' · '}
              {rating.count.toLocaleString('vi-VN')} lượt đánh giá
            </>)}
          {!rating && resource.loading && 'Đang tải đánh giá…'}
        </dd>
      </div>
    </dl>
    {rating?.authenticated ? <div className="story-rating-controls">
      <div className="story-rating-stars" role="group" aria-label="Chọn số sao" aria-busy={saving}>
        {scores.map(score => <button type="button" key={score} aria-label={`${score} sao`}
          aria-pressed={rating.myScore === score} disabled={saving}
          onClick={() => void rate(score)}>
          <Star aria-hidden="true" fill={score <= (rating.myScore ?? 0) ? 'currentColor' : 'none'} />
        </button>)}
      </div>
    </div> : rating && <Link prefetch={false} href="/account" className="story-rating-login">Đăng nhập để đánh giá</Link>}
    {(error || resource.error) && <p className="story-rating-error" role="alert">
      {error || resource.error}
      {!rating && <button type="button" className="text-link" onClick={resource.reload}>Thử lại</button>}
    </p>}
  </section>;
}

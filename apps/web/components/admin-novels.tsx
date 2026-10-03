'use client';

import Link from 'next/link';
import { AdminCover } from './admin-cover';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, errorMessage, useResource, type Chapter, type Novel, type Voice } from './api';
import { Icon } from './icons';
import { EmptyState, Loading, Notice, StatusBadge } from './ui';

type AdminNovel = Novel & { chapters: Chapter[] };
export function AdminDashboard() {
  const { data, loading, error, reload } = useResource<{ novels: AdminNovel[] }>(
    '/api/admin/novels',
  );
  const novels = data?.novels || [];
  const chapters = novels.flatMap((novel) => novel.chapters || []);
  return (
    <div className="page-stack">
      <header className="admin-heading">
        <div>
          <span className="eyebrow">TỪ BẢN THẢO ĐẾN NGƯỜI NGHE</span>
          <h1>Nội dung của bạn</h1>
          <p>Quản lý truyện và từng bước sản xuất chương audio.</p>
        </div>
        <Link href="/admin/novels/new" className="button button-primary">
          <Icon name="plus" size={18} />
          Thêm truyện
        </Link>
      </header>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <Notice>
          {error}
          <button className="text-button" onClick={reload}>
            Thử lại
          </button>
        </Notice>
      ) : (
        <>
          <div className="metrics-grid">
            <div>
              <span>TRUYỆN</span>
              <strong>{novels.length}</strong>
            </div>
            <div>
              <span>CHƯƠNG ĐÃ NHẬP</span>
              <strong>{chapters.length}</strong>
            </div>
            <div>
              <span>CHƯƠNG ĐÃ PHÁT HÀNH</span>
              <strong>{chapters.filter((chapter) => chapter.status === 'PUBLISHED').length}</strong>
            </div>
          </div>
          {novels.length ? (
            <div className="admin-novel-list">
              {novels.map((novel) => (
                <details key={novel.id} className="panel admin-novel">
                  <summary>
                    <div>
                      <span className="eyebrow">
                        {novel.sourceLanguage.toUpperCase()} → VI · {novel.author}
                      </span>
                      <h2>{novel.title}</h2>
                    </div>
                    <span>
                      {novel.chapters?.length || 0} chương
                      <Icon name="down" size={18} />
                    </span>
                  </summary>
                  <div className="admin-novel-body">
                    <AdminCover novel={novel} onSaved={reload} />
                    <div className="admin-chapter-list">
                      {novel.chapters?.length ? (
                        novel.chapters.map((chapter) => (
                          <Link key={chapter.id} href={`/admin/studio/${chapter.id}`}>
                            <span className="chapter-number">
                              {String(chapter.number).padStart(2, '0')}
                            </span>
                            <strong>{chapter.title}</strong>
                            <StatusBadge status={chapter.status} />
                            <Icon name="chevron" size={17} />
                          </Link>
                        ))
                      ) : (
                        <p className="muted">
                          Chưa có chương. Nhập nội dung nguồn bên dưới để bắt đầu.
                        </p>
                      )}
                    </div>
                    <RawImportForm
                      novelId={novel.id}
                      nextNumber={
                        Math.max(0, ...(novel.chapters || []).map((chapter) => chapter.number)) + 1
                      }
                      onImported={reload}
                    />
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="library"
              title="Thêm truyện đầu tiên"
              action={
                <Link href="/admin/novels/new" className="button button-primary">
                  <Icon name="plus" size={18} />
                  Tạo truyện
                </Link>
              }
            >
              Bắt đầu với truyện bạn có quyền sử dụng. Sau đó nhập một chương nguồn để dịch và tạo
              audio.
            </EmptyState>
          )}
        </>
      )}
    </div>
  );
}

function RawImportForm({
  novelId,
  nextNumber,
  onImported,
}: {
  novelId: string;
  nextNumber: number;
  onImported: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<{ chapter?: { id: string }; id?: string }>('/api/admin/chapters', {
        novelId,
        number: Number(form.get('number')),
        title: form.get('title'),
        rawText: form.get('rawText'),
      });
      const id = result.chapter?.id || result.id;
      onImported();
      if (id) router.push(`/admin/studio/${id}`);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="raw-import form-stack" onSubmit={(event) => void submit(event)}>
      <h3>
        <Icon name="upload" size={18} />
        Nhập chương nguồn
      </h3>
      <div className="form-row">
        <label className="number-field">
          Số chương
          <input type="number" name="number" min={1} step={1} defaultValue={nextNumber} required />
        </label>
        <label>
          Tên chương
          <input name="title" placeholder="Tên chương nguồn" required maxLength={300} />
        </label>
      </div>
      <label>
        Nội dung nguyên bản
        <textarea
          name="rawText"
          rows={7}
          required
          minLength={10}
          placeholder="Dán nội dung tiếng Anh hoặc tiếng Trung mà bạn có quyền sử dụng…"
        />
      </label>
      <p className="field-help">
        Văn bản nguồn chỉ hiển thị trong Studio. Nội dung công khai là audio đã được duyệt.
      </p>
      {error && <Notice>{error}</Notice>}
      <button className="button button-primary" disabled={busy} type="submit">
        <Icon name="upload" size={17} />
        {busy ? 'Đang nhập…' : 'Nhập và mở Studio'}
      </button>
    </form>
  );
}

export function NewNovelForm() {
  const router = useRouter();
  const [language, setLanguage] = useState('en');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const voices = useResource<{ voices: Voice[] }>('/api/admin/voices');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const split = (name: string) =>
      String(form.get(name) || '')
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
    try {
      await api('/api/admin/novels', {
        title: form.get('title'),
        alternativeTitle: form.get('alternativeTitle') || undefined,
        author: form.get('author'),
        sourceLanguage: language,
        description: form.get('description'),
        genres: split('genres'),
        tags: split('tags'),
        rightsStatus: form.get('rightsStatus'),
        sourceUrl: form.get('sourceUrl') || undefined,
        licenseType: form.get('licenseType') || undefined,
        attribution: form.get('attribution') || undefined,
        translationStyle: form.get('translationStyle'),
        defaultVoiceId: form.get('defaultVoiceId') || undefined,
      });
      router.push('/admin');
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page-stack">
      <header className="page-heading">
        <span className="eyebrow">BẮT ĐẦU MỘT CÂU CHUYỆN</span>
        <h1>Thêm truyện mới</h1>
        <p>Thiết lập nguồn, phong cách chuyển ngữ và quyền sử dụng trước khi sản xuất.</p>
      </header>
      <form className="form-stack novel-form" onSubmit={(event) => void submit(event)}>
        <section className="panel form-section">
          <h2>Thông tin truyện</h2>
          <div className="form-row">
            <label>
              Tên truyện
              <input name="title" required maxLength={300} placeholder="Tên hiển thị tiếng Việt" />
            </label>
            <label>
              Tên khác
              <input
                name="alternativeTitle"
                maxLength={300}
                placeholder="Tên nguyên bản hoặc tên khác"
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              Tác giả
              <input name="author" required maxLength={200} />
            </label>
            <label>
              Ngôn ngữ nguồn
              <select value={language} onChange={(event) => setLanguage(event.target.value)}>
                <option value="en">English — Tiếng Anh</option>
                <option value="zh">Chinese — Tiếng Trung</option>
              </select>
            </label>
          </div>
          <label>
            Giới thiệu
            <textarea
              name="description"
              rows={4}
              placeholder="Một lời giới thiệu dành cho người nghe…"
              maxLength={10000}
            />
          </label>
          <div className="form-row">
            <label>
              Thể loại
              <input name="genres" placeholder="Fantasy, Phiêu lưu…" />
              <span className="field-help">Ngăn cách bằng dấu phẩy.</span>
            </label>
            <label>
              Thẻ nội dung
              <input name="tags" placeholder="phép thuật, hành trình…" />
            </label>
          </div>
        </section>
        <section className="panel form-section">
          <h2>Chuyển ngữ & giọng đọc</h2>
          <div className="form-row">
            <label>
              Phong cách dịch
              <select name="translationStyle" key={language}>
                {(language === 'zh'
                  ? [
                      ['CHINESE_HANVIET', 'Tên Hán Việt'],
                      ['CHINESE_NATURAL_VIETNAMESE', 'Tiếng Việt tự nhiên'],
                      ['CHINESE_XIANXIA', 'Tiên hiệp'],
                      ['CHINESE_WUXIA', 'Kiếm hiệp'],
                      ['CHINESE_MODERN', 'Hiện đại'],
                    ]
                  : [
                      ['KEEP_PERSON_NAMES', 'Giữ nguyên tên nhân vật'],
                      ['TRANSLATE_LOCATION_NAMES', 'Dịch tên địa danh'],
                      ['TRANSLATE_SKILL_NAMES', 'Dịch tên kỹ năng'],
                      ['KEEP_ENGLISH_TERMS', 'Giữ thuật ngữ tiếng Anh'],
                      ['CUSTOM_GLOSSARY_RULES', 'Theo glossary riêng'],
                    ]
                ).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Giọng đọc mặc định
              <select name="defaultVoiceId">
                <option value="">Chọn sau trong TTS Studio</option>
                {voices.data?.voices
                  .filter((voice) => voice.enabled)
                  .map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {voices.error && (
            <p className="field-help">
              Chưa tải được thư viện giọng đọc. Bạn có thể chọn giọng khi tạo audio.
            </p>
          )}
        </section>
        <section className="panel form-section">
          <h2>Nguồn & quyền sử dụng</h2>
          <div className="form-row">
            <label>
              Cơ sở quyền sử dụng
              <select name="rightsStatus" required defaultValue="">
                <option value="" disabled>
                  Chọn cơ sở quyền sử dụng
                </option>
                <option value="OWNED">Tôi sở hữu nội dung</option>
                <option value="LICENSED">Đã được cấp phép</option>
                <option value="PUBLIC_DOMAIN">Thuộc phạm vi công cộng</option>
                <option value="UNKNOWN">Chưa xác minh — chưa được phát hành</option>
              </select>
            </label>
            <label>
              Loại giấy phép
              <input
                name="licenseType"
                placeholder="Tên giấy phép hoặc thỏa thuận"
                maxLength={200}
              />
            </label>
          </div>
          <label>
            Đường dẫn nguồn
            <input name="sourceUrl" type="url" placeholder="https://…" />
          </label>
          <label>
            Ghi công / Attribution
            <textarea name="attribution" rows={2} maxLength={2000} />
          </label>
          <label className="check-label">
            <input type="checkbox" required />
            Tôi đã kiểm tra cơ sở sử dụng, dịch và phát hành nội dung này.
          </label>
        </section>
        {error && <Notice>{error}</Notice>}
        <div className="button-row">
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? 'Đang tạo…' : 'Tạo truyện'}
            <Icon name="arrow" size={17} />
          </button>
          <Link href="/admin" className="button button-secondary">
            Hủy
          </Link>
        </div>
      </form>
    </div>
  );
}

import type { TranslationProvider } from '../types';

export type LocalAudioDraft = {
  title: string;
  sourceLanguage: string;
  sourceText: string;
  text: string;
  voice: string;
  provider: TranslationProvider;
  translation?: { sourceText: string; sourceLanguage: string; provider: TranslationProvider; parts: string[] };
  speech?: { text: string; voice: string; parts: Blob[] };
};

let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  if (!database) database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('ghien-audio-local-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); database = undefined; };
      resolve(request.result);
    };
    request.onerror = () => { database = undefined; reject(new Error('Không mở được bộ nhớ cục bộ của trình duyệt.')); };
  });
  return database;
}

export async function readLocalDraft(viewerId: string): Promise<LocalAudioDraft | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('drafts').objectStore('drafts').get(viewerId);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Không đọc được bản làm việc đã lưu trên máy.'));
  });
}

// ponytail: one workpad per account/browser; use one tab while generating audio.
export async function saveLocalDraft(viewerId: string, draft: LocalAudioDraft): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('drafts', 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(new Error('Không lưu được trên trình duyệt. Kiểm tra dung lượng và quyền lưu trữ; tải audio đang có về trước khi đóng trang.'));
    transaction.objectStore('drafts').put(draft, viewerId);
  });
}

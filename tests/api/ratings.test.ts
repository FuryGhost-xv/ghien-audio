import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET, POST } from '../../app/api/[...path]/route';
import { runtime, request } from '../support/runtime';
import { createBucket, createDatabase, NOVEL, OTHER_NOVEL, seedNovel, seedUser, signIn, USER_A, USER_B } from '../support/storage';

const ratingPath = (novelId = NOVEL) => `novels/${novelId}/rating`;
const rate = (score: number, novelId = NOVEL) => POST(request(ratingPath(novelId), 'POST', { score }));
let store: ReturnType<typeof createDatabase>;

beforeEach(() => {
  store = createDatabase();
  Object.assign(runtime.env, { DB: store.db, BUCKET: createBucket().bucket });
  seedNovel(store.sql);
  seedNovel(store.sql, OTHER_NOVEL, 0);
  seedUser(store.sql);
  seedUser(store.sql, USER_B);
  signIn(store.sql);
});
afterEach(() => store.close());

describe('Đánh giá truyện', () => {
  it('mỗi tài khoản một điểm, cập nhật điểm và tính trung bình khi có nhiều người', async () => {
    expect(await (await GET(request(ratingPath()))).json()).toEqual({
      count: 0, average: null, myScore: null, authenticated: true,
    });

    const retries = await Promise.all([rate(5), rate(5)]);
    for (const response of retries) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ count: 1, average: 5, myScore: 5, authenticated: true });
    }

    signIn(store.sql, USER_B);
    expect(await (await rate(2)).json()).toEqual({ count: 2, average: 3.5, myScore: 2, authenticated: true });
    signIn(store.sql, USER_A);
    expect(await (await rate(4)).json()).toEqual({ count: 2, average: 3, myScore: 4, authenticated: true });
    signIn(store.sql, USER_B);
    expect(await (await GET(request(ratingPath()))).json()).toEqual({
      count: 2, average: 3, myScore: 2, authenticated: true,
    });

    runtime.cookies.clear();
    const guest = await GET(request(ratingPath()));
    expect(guest.headers.get('cache-control')).toBe('private, no-store');
    expect(await guest.json()).toEqual({ count: 2, average: 3, myScore: null, authenticated: false });
    expect((await rate(5)).status).toBe(401);
  });

  it('từ chối điểm sai, truyện ẩn và gửi chấm điểm từ trang ngoài', async () => {
    for (const score of [0, 6, 3.5, '5']) {
      const response = await POST(request(ratingPath(), 'POST', { score }));
      expect(response.status).toBe(400);
    }
    expect((await POST(request(ratingPath(), 'POST', { score: 5, userId: USER_B }))).status).toBe(400);
    expect((await GET(request(ratingPath(OTHER_NOVEL)))).status).toBe(404);
    expect((await rate(5, OTHER_NOVEL)).status).toBe(404);
    expect((await rate(5, 'not-an-id')).status).toBe(400);
    expect((await POST(request(ratingPath(), 'POST', { score: 5 }, { 'sec-fetch-site': 'cross-site' }))).status).toBe(403);
    expect(store.sql.prepare('SELECT COUNT(*) AS count FROM novel_ratings').get()?.count).toBe(0);
  });

  it('chỉ ghi bảng đánh giá và dọn điểm của tài khoản đã xóa', async () => {
    const before = store.sql.prepare('SELECT * FROM novels WHERE id=?').get(NOVEL);
    expect((await rate(5)).ok).toBe(true);
    expect(store.sql.prepare('SELECT * FROM novels WHERE id=?').get(NOVEL)).toEqual(before);
    store.sql.prepare('DELETE FROM users WHERE id=?').run(USER_A);
    expect(await (await GET(request(ratingPath()))).json()).toEqual({
      count: 0, average: null, myScore: null, authenticated: false,
    });
  });
});

import { describe, expect, it } from 'vitest';
import { normalizeDisplayName, displayNameLength, displayNameError } from '../../features/accounts/domain/display-name';
import { catalogPage } from '../../features/catalog/domain/catalog-pagination';
import { recentPriorities, selectRecent } from '../../features/catalog/domain/home-recent';
import { audioReleaseStatus, hasNovelAudio, novelStatusLabel } from '../../features/novels/domain/novel-status';
import { memberBadge, MEMBER_BADGES } from '../../features/accounts/domain/member-badges';
import { standardGenres } from '../../features/catalog/domain/genres';
import { cn } from '../../lib/utils';
import { profileImageUrl } from '../../features/accounts/domain/profile-image';
import { hashPassword, verifyPassword } from '../../features/accounts/server/password-crypto';

describe('U-NAME: Vietnamese names and visible character rules', () => {
  it('normalizes decomposed Vietnamese to NFC and trims boundaries', () => {
    expect(normalizeDisplayName('  Ha\u0300 An  ')).toBe('Hà An');
    expect(displayNameLength('  Hà   An  ')).toBe(4);
  });
  it('counts an emoji family as one grapheme and excludes whitespace', () => {
    expect(displayNameLength('👨‍👩‍👧‍👦 A')).toBe(2);
    expect(displayNameLength(' \t\n ')).toBe(0);
  });
  it.each([['a', true], ['an', false], ['a'.repeat(16), false], ['a'.repeat(17), true]])('checks boundary %s', (name, invalid) => {
    expect(Boolean(displayNameError(name))).toBe(invalid);
  });
});
describe('U-PAGE: catalog bounds', () => {
  it.each([[0,1,1,1,0],[45,1,1,1,0],[46,2,2,2,45],[91,500,3,3,90],[91,-1,1,3,0],[91,1.5,1,3,0],[91,NaN,1,3,0]])('paginates total=%s requested=%s', (total, requested, page, pages, offset) => {
    expect(catalogPage(total, requested)).toEqual({ total, page, pages, offset, pageSize: 45 });
  });
});
describe('U-CATALOG: truthful availability and recent selection', () => {
  it('does not advertise previews with no audio as completed', () => {
    expect(hasNovelAudio({chapterCount:0})).toBe(false);
    expect(novelStatusLabel({chapterCount:0,isPreview:true,status:'COMPLETED'})).toBe('Sắp ra mắt');
    expect(novelStatusLabel({chapterCount:0,audioReleaseStatus:'UPDATING',status:'COMPLETED'})).toBe('Đang cập nhật');
    expect(audioReleaseStatus({isPreview:false})).toBe('UPDATING');
  });
  it.each([['COMPLETED','Trọn bộ'],['ONGOING','Đang ra'],['PAUSED','Tạm dừng'],['CUSTOM','CUSTOM']])('maps %s once audio exists', (status, expected) => {
    expect(novelStatusLabel({chapterCount:1,status})).toBe(expected);
  });
  it('selects eight, keeps source intact, sorts priorities then date then id', () => {
    const items = Array.from({length:10}, (_, i) => ({id:String(i),updatedAt:i===1?'invalid':`2026-01-${String(i+1).padStart(2,'0')}`}));
    const original = [...items];
    expect(selectRecent(items,{mode:'priority',ids:['0']}).map(item=>item.id)).toEqual(['0','9','8','7','6','5','4','3']);
    expect(items).toEqual(original);
    expect(recentPriorities({mode:'auto',ids:['0']})).toEqual([]);
    expect(recentPriorities()).toEqual([]);
    expect(selectRecent([{id:'b'},{id:'a'}]).map(item=>item.id)).toEqual(['a','b']);
  });
  it('uses known badges and a safe fallback; standard genres have no duplicate', () => {
    for (const badge of MEMBER_BADGES) expect(memberBadge(badge.id)).toEqual(badge);
    expect(memberBadge('invented').id).toBe('newbie'); expect(memberBadge(null).id).toBe('newbie');
    expect(new Set(standardGenres).size).toBe(standardGenres.length);
    expect(standardGenres).toContain('Tiên hiệp');
  });
  it('merges styling conflicts and rejects arbitrary profile image keys', () => {
    expect(cn('p-2', { 'p-4': true, hidden: false })).toBe('p-4');
    const key = `profiles/30000000-0000-4000-8000-000000000001/avatar/${'a'.repeat(64)}.webp`;
    expect(profileImageUrl(key)).toBe('/api/profile/media/'+key);
    expect(profileImageUrl('https://evil.invalid/a.webp')).toBeNull(); expect(profileImageUrl(null)).toBeNull();
  });
});
describe('U-KDF: password verification', () => {
  it('salts each stored password and rejects an incorrect value', async () => {
    const one = await hashPassword('Qa-only-password-2026'), two = await hashPassword('Qa-only-password-2026');
    expect(one).not.toBe(two); expect(one).not.toContain('Qa-only-password');
    expect(await verifyPassword('Qa-only-password-2026', one)).toBe(true);
    expect(await verifyPassword('wrong', one)).toBe(false);
  });
  it.each(['plain', 'scrypt$16384$8$5$wrong$wrong', 'scrypt$8192$8$5$'+'0'.repeat(32)+'$'+'0'.repeat(64)])('rejects malformed encoded password %s', async encoded => {
    expect(await verifyPassword('anything', encoded)).toBe(false);
  });
});

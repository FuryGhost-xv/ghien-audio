const segments=new Intl.Segmenter('vi',{granularity:'grapheme'});
export const DISPLAY_NAME_LIMIT=16;
export function normalizeDisplayName(value:string){return value.normalize('NFC').trim();}
export function displayNameLength(value:string){return Array.from(segments.segment(normalizeDisplayName(value))).filter(({segment})=>!/^\s+$/u.test(segment)).length;}
export function displayNameError(value:string){const length=displayNameLength(value);if(length<2)return 'Tên hiển thị cần ít nhất 2 ký tự, không tính dấu cách.';if(length>DISPLAY_NAME_LIMIT)return 'Tên hiển thị tối đa 16 ký tự, không tính dấu cách.';return '';}

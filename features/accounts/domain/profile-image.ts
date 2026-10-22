export const profileKey = /^profiles\/([a-f0-9-]{36})\/(avatar|banner)\/[a-f0-9]{64}\.webp$/;
export function profileImageUrl(key: string | null | undefined) { return key && profileKey.test(key) ? '/api/profile/media/' + key : null; }

export function clock(seconds: number) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(value / 3600);
  return hours
    ? `${hours}:${String(Math.floor((value % 3600) / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
    : `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}
export function durationLabel(seconds: number) {
  if (seconds < 60) return `${Math.max(0, Math.round(seconds))} giây`;
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)} giờ ${Math.floor((seconds % 3600) / 60)} phút`
    : `${Math.ceil(seconds / 60)} phút`;
}
export function dateLabel(date?: string | null) {
  return date ? new Date(date).toLocaleDateString('vi-VN') : '—';
}

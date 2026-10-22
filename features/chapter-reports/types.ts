export const reportReasons = {
  NO_SOUND: 'Không phát được / không có tiếng',
  WRONG_AUDIO: 'Sai nội dung hoặc sai chương',
  CUT_AUDIO: 'Audio bị thiếu / ngắt giữa chừng',
  VOICE: 'Lỗi giọng đọc / âm lượng',
  OTHER: 'Lỗi khác',
} as const;
export type ReportReason = keyof typeof reportReasons;
export type ChapterReport = {
  chapterId: string; slot: number; reason: ReportReason; details: string;
  createdAt: string; resolvedAt: string | null; reporter: string | null;
  novelId: string; novelTitle: string; chapterNumber: number; chapterTitle: string;
};
export type ReportPage = { items: ChapterReport[]; total: number; pending: number; page: number; pages: number };

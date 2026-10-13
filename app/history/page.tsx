import type { Metadata } from 'next';
import { HistoryView } from '../../features/listening/components/history';
export const metadata: Metadata = { title: 'Lịch sử nghe' };
export default function HistoryPage() {
  return <HistoryView />;
}

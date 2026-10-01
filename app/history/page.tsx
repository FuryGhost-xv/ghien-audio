import type { Metadata } from 'next';
import { HistoryView } from '../../components/collection';
export const metadata: Metadata = { title: 'Lịch sử nghe' };
export default function HistoryPage() {
  return <HistoryView />;
}

import type { Metadata } from 'next';
import { LibraryView } from '../../features/library/components/reading-lists';
export const metadata: Metadata = { title: 'Thư viện của bạn' };
export default function LibraryPage() {
  return <LibraryView />;
}

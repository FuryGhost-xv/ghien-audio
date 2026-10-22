import type { Metadata } from 'next';
import { CollectionView } from '../../features/library/components/collection';
export const metadata: Metadata = { title: 'Thư viện của bạn' };
export default function LibraryPage() {
  return <CollectionView kind="library" />;
}

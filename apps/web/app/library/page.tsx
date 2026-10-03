import type { Metadata } from 'next';
import { CollectionView } from '../../components/collection';
export const metadata: Metadata = { title: 'Thư viện của bạn' };
export default function LibraryPage() {
  return <CollectionView kind="library" />;
}

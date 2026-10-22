import type { Metadata } from 'next';
import { CollectionView } from '../../features/library/components/collection';
export const metadata: Metadata = { title: 'Truyện đang theo dõi' };
export default function FollowingPage() {
  return <CollectionView kind="following" />;
}

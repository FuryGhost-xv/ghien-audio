import type { Metadata } from 'next';
import { CollectionView } from '../../components/collection';
export const metadata: Metadata = { title: 'Truyện đang theo dõi' };
export default function FollowingPage() {
  return <CollectionView kind="following" />;
}

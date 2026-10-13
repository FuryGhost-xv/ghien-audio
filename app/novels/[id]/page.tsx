import { NovelDetailView } from '../../../features/novels/components/novel-detail';
export default async function NovelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <NovelDetailView novelId={id} />;
}

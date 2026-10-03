import { StudioView } from '../../../../components/studio';
export default async function StudioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudioView chapterId={id} />;
}

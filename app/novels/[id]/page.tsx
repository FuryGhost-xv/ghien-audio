import { NovelDetailView } from '../../../features/novels/components/novel-detail';
import { readNovelDetail } from '../../../features/novels/server/read-model';
import { catalogStore } from '../../../db/storage';
import { ensureCompactData } from '../../../db/compact-data';
export default async function NovelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let initialData = null;
  try { const { db } = catalogStore(); await ensureCompactData(db); initialData = await readNovelDetail(db, id); } catch {}
  return <NovelDetailView key={id} novelId={id} initialData={initialData} />;
}

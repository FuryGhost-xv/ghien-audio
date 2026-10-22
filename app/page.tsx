import { HomeView } from '../features/catalog/components/home';
import { readHomePage } from '../features/catalog/server/read-model';
import { catalogStore } from '../db/storage';
import { ensureCompactData } from '../db/compact-data';

export default async function HomePage() {
  let initialData = null;
  try { const { db, audio } = catalogStore(); await ensureCompactData(db); initialData = await readHomePage(db, audio); }
  catch { /* Keep the existing client retry/error UI if storage is unavailable. */ }
  return <HomeView initialData={initialData} />;
}

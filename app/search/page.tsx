import type { Metadata } from 'next';
import { SearchView } from '../../features/catalog/components/search';
export const metadata: Metadata = { title: 'Khám phá truyện audio' };
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; browse?: string; genre?: string; status?: string; sort?: string }>;
}) {
  const params = await searchParams;
  return <SearchView status={['ONGOING','COMPLETED','PAUSED'].includes(params.status || '') ? params.status : ''} initialSort={['recent','popular','title'].includes(params.sort || '') ? params.sort : 'recent'} genre={params.genre || ''} query={params.q || ''} browseGenres={params.browse === 'genres'} />;
}

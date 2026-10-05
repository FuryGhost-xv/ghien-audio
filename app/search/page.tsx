import type { Metadata } from 'next';
import { SearchView } from '../../components/search';
export const metadata: Metadata = { title: 'Khám phá truyện audio' };
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; browse?: string; genre?: string }>;
}) {
  const params = await searchParams;
  return <SearchView genre={params.genre || ''} query={params.q || ''} browseGenres={params.browse === 'genres'} />;
}

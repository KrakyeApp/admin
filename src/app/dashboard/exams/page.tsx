import { redirect } from 'next/navigation';

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ExamsRedirectPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string') {
      query.set(key, value);
    } else {
      value?.forEach(item => query.append(key, item));
    }
  }

  const queryString = query.toString();
  redirect(`/dashboard/assessment${queryString ? `?${queryString}` : ''}`);
}

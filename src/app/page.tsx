'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BootLoader } from '@/components/boot-loader';
import { getAccessToken } from '@/lib/auth-storage';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    const token = getAccessToken();
    router.replace(token ? '/dashboard' : '/login');
  }, [router]);

  // The same animated logo as the dashboard's first load, so the hand-off doesn't flash blank.
  return <BootLoader />;
}

'use client';

import { useEffect, useState } from 'react';
import { getAdmissionsStatus } from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

/**
 * Whether pupils can still be admitted into a year's classes. Admitting stops once every term of
 * the year, or the year itself, is closed; until the answer arrives it's treated as open.
 */
export function useAdmissionsStatus(academicYearId: string | undefined): { open: boolean; closedReason: string | null } {
  const [status, setStatus] = useState<{ yearId: string; open: boolean; closedReason: string | null } | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !academicYearId) return;
    let active = true;
    getAdmissionsStatus(token, academicYearId)
      .then((res) => {
        if (active) setStatus({ yearId: academicYearId, ...res });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [academicYearId]);

  return status && status.yearId === academicYearId
    ? { open: status.open, closedReason: status.closedReason }
    : { open: true, closedReason: null };
}

'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getBootstrap, type BootstrapResponse } from '@/lib/api-client';
import { clearTokens, getAccessToken } from '@/lib/auth-storage';

interface AdminContextValue {
  bootstrap: BootstrapResponse | null;
  loading: boolean;
  refreshBootstrap: () => Promise<void>;
  signOut: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshBootstrap = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      router.replace('/login');
      return;
    }
    try {
      const data = await getBootstrap(token);
      setBootstrap(data);
    } catch {
      clearTokens();
      router.replace('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (!token) {
      router.replace('/login');
      return;
    }
    getBootstrap(token).then(
      (data) => {
        if (!cancelled) setBootstrap(data);
      },
      () => {
        if (!cancelled) {
          clearTokens();
          router.replace('/login');
        }
      },
    ).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [router]);

  function signOut() {
    clearTokens();
    router.replace('/login');
  }

  return (
    <AdminContext.Provider value={{ bootstrap, loading, refreshBootstrap, signOut }}>
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error('useAdmin must be used inside AdminProvider');
  }
  return ctx;
}

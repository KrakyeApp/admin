'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  ApiClientError,
  getBootstrap,
  SUBSCRIPTION_REQUIRED_EVENT,
  type BootstrapResponse,
} from '@/lib/api-client';
import { adminAccessProblem } from '@/lib/admin-access';
import { clearTokens, getAccessToken, saveAuthRedirectError } from '@/lib/auth-storage';

function getBootstrapErrorMessage(error: unknown): string {
  const detail = error instanceof ApiClientError ? error.message : 'Please try again.';
  return `Your school workspace could not be loaded. ${detail}`;
}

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

  // A role can be removed or paused (e.g. a downgrade) while someone is signed in.
  const rejectWithoutAccess = useCallback(
    (data: BootstrapResponse): boolean => {
      const problem = adminAccessProblem(data.access, data.user.role);
      if (!problem) return false;
      saveAuthRedirectError(problem);
      clearTokens();
      router.replace('/login?reason=workspace');
      return true;
    },
    [router],
  );

  const refreshBootstrap = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      router.replace('/login');
      return;
    }
    try {
      const data = await getBootstrap(token);
      if (rejectWithoutAccess(data)) return;
      setBootstrap(data);
    } catch (error) {
      saveAuthRedirectError(getBootstrapErrorMessage(error));
      clearTokens();
      router.replace('/login?reason=workspace');
    } finally {
      setLoading(false);
    }
  }, [router, rejectWithoutAccess]);

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (!token) {
      router.replace('/login');
      return;
    }
    getBootstrap(token).then(
      (data) => {
        if (cancelled || rejectWithoutAccess(data)) return;
        setBootstrap(data);
      },
      (error) => {
        if (!cancelled) {
          saveAuthRedirectError(getBootstrapErrorMessage(error));
          clearTokens();
          router.replace('/login?reason=workspace');
        }
      },
    ).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [router, rejectWithoutAccess]);

  // A 402 from any page means the subscription just lapsed: reload status so the
  // shell's read-only banner appears without a page refresh.
  useEffect(() => {
    function handleSubscriptionRequired() {
      void refreshBootstrap();
    }
    window.addEventListener(SUBSCRIPTION_REQUIRED_EVENT, handleSubscriptionRequired);
    return () => window.removeEventListener(SUBSCRIPTION_REQUIRED_EVENT, handleSubscriptionRequired);
  }, [refreshBootstrap]);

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

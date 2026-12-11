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

/** The session itself is no good (expired, removed): only then is the person sent back to sign in. */
function isSessionProblem(error: unknown): boolean {
  return error instanceof ApiClientError && (error.status === 401 || error.status === 403 || error.status === 404);
}

/** A server hiccup or a dropped connection: worth one quiet retry. */
function isTransient(error: unknown): boolean {
  return !(error instanceof ApiClientError) || error.status >= 500;
}

const RETRY_DELAY_MS = 2500;

async function fetchBootstrap(token: string): Promise<BootstrapResponse> {
  try {
    return await getBootstrap(token);
  } catch (error) {
    if (!isTransient(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return getBootstrap(token);
  }
}

interface AdminContextValue {
  bootstrap: BootstrapResponse | null;
  loading: boolean;
  /** Set when the workspace could not be loaded for a reason other than the session (server or network). */
  loadError: string | null;
  refreshBootstrap: () => Promise<void>;
  signOut: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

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

  const handleFailure = useCallback(
    (error: unknown, hadWorkspace: boolean) => {
      if (isSessionProblem(error)) {
        saveAuthRedirectError('Your session has ended. Please sign in again.');
        clearTokens();
        router.replace('/login?reason=workspace');
        return;
      }
      // Keep the person signed in: the server or connection failed, not their session.
      if (!hadWorkspace) {
        setLoadError(
          error instanceof ApiClientError
            ? 'Krakye is having trouble loading your school right now.'
            : 'Krakye could not be reached. Check your connection.',
        );
      }
    },
    [router],
  );

  const refreshBootstrap = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      router.replace('/login');
      return;
    }
    const hadWorkspace = bootstrap !== null;
    if (!hadWorkspace) {
      setLoading(true);
      setLoadError(null);
    }
    try {
      const data = await fetchBootstrap(token);
      if (rejectWithoutAccess(data)) return;
      setBootstrap(data);
      setLoadError(null);
    } catch (error) {
      handleFailure(error, hadWorkspace);
    } finally {
      setLoading(false);
    }
  }, [router, rejectWithoutAccess, handleFailure, bootstrap]);

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (!token) {
      router.replace('/login');
      return;
    }
    fetchBootstrap(token).then(
      (data) => {
        if (cancelled || rejectWithoutAccess(data)) return;
        setBootstrap(data);
      },
      (error) => {
        if (!cancelled) handleFailure(error, false);
      },
    ).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [router, rejectWithoutAccess, handleFailure]);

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
    <AdminContext.Provider value={{ bootstrap, loading, loadError, refreshBootstrap, signOut }}>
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

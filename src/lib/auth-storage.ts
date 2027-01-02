const ACCESS_TOKEN_KEY = 'krakye_admin_access_token';
const REFRESH_TOKEN_KEY = 'krakye_admin_refresh_token';
const PERIOD_KEY = 'krakye_admin_period';
const AUTH_REDIRECT_ERROR_KEY = 'krakye_admin_auth_redirect_error';
const AUTH_REDIRECT_ERROR_EVENT = 'krakye-admin-auth-redirect-error';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

export function saveTokens(tokens: StoredTokens): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function clearTokens(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  clearStoredPeriod();
}

/** The academic year and term chosen in the top bar, kept until sign-out. */
export interface StoredPeriod {
  yearId: string;
  termId?: string;
}

export function getStoredPeriod(): StoredPeriod | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = JSON.parse(localStorage.getItem(PERIOD_KEY) ?? 'null') as StoredPeriod | null;
    return typeof stored?.yearId === 'string' ? stored : null;
  } catch {
    return null;
  }
}

export function saveStoredPeriod(period: StoredPeriod): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(PERIOD_KEY, JSON.stringify(period));
}

export function clearStoredPeriod(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(PERIOD_KEY);
}

export function saveAuthRedirectError(message: string): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(AUTH_REDIRECT_ERROR_KEY, message);
  window.dispatchEvent(new Event(AUTH_REDIRECT_ERROR_EVENT));
}

export function getAuthRedirectError(): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(AUTH_REDIRECT_ERROR_KEY);
}

export function subscribeToAuthRedirectError(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(AUTH_REDIRECT_ERROR_EVENT, callback);
  return () => window.removeEventListener(AUTH_REDIRECT_ERROR_EVENT, callback);
}

export function clearAuthRedirectError(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(AUTH_REDIRECT_ERROR_KEY);
  window.dispatchEvent(new Event(AUTH_REDIRECT_ERROR_EVENT));
}

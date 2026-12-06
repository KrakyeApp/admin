'use client';

import { ArrowRight, Building2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { AuthBrandLogo } from '@/components/auth-brand-logo';
import { AuthBackgroundPattern } from '@/components/auth-background-pattern';
import { adminAccessProblem } from '@/lib/admin-access';
import { ApiClientError, login } from '@/lib/api-client';
import {
  clearAuthRedirectError,
  getAuthRedirectError,
  saveTokens,
  subscribeToAuthRedirectError,
} from '@/lib/auth-storage';

function getLoginRedirectError(): string | null {
  if (typeof window === 'undefined') return null;
  const isWorkspaceRedirect =
    new URLSearchParams(window.location.search).get('reason') === 'workspace';
  return isWorkspaceRedirect ? getAuthRedirectError() : null;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [showSchoolCode, setShowSchoolCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const redirectError = useSyncExternalStore(
    subscribeToAuthRedirectError,
    getLoginRedirectError,
    () => null,
  );

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reason') !== 'workspace') {
      clearAuthRedirectError();
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    clearAuthRedirectError();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await login({
        email: email.trim(),
        password,
        ...(schoolCode.trim() ? { schoolCode: schoolCode.trim().toUpperCase() } : {}),
      });

      const accessProblem = adminAccessProblem(res.access, res.user.role);
      if (accessProblem) {
        setError(accessProblem);
        setIsSubmitting(false);
        return;
      }

      saveTokens({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      });

      router.replace('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'SCHOOL_CODE_REQUIRED') {
          setShowSchoolCode(true);
          setError('Your email belongs to multiple schools. Please enter your School Code.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Unable to reach the Krakye API. Make sure the backend server is running.');
      }
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-8 bg-[var(--krakye-bg)]">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 bg-[var(--krakye-surface)] rounded-3xl shadow-xl shadow-purple-950/5 overflow-hidden border border-purple-100/60">
        {/* Left Brand Panel */}
        <section className="md:col-span-5 p-8 sm:p-10 flex flex-col justify-between text-[var(--krakye-text)] bg-white relative overflow-hidden border-b border-[var(--krakye-border)] md:border-b-0 md:border-r">
          <AuthBackgroundPattern />

          <AuthBrandLogo />

          <div className="relative z-10 my-10 md:my-0 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--krakye-purple)]">
              Administration Portal
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
              Run your school with clarity.
            </h1>
            <p className="text-sm text-[var(--krakye-muted)] leading-relaxed">
              Manage admissions, attendance, fees, and academics from one modular workspace.
            </p>
          </div>

          <div className="relative z-10 text-xs text-[var(--krakye-muted)]">
            Modular SaaS · Built for modern schools
          </div>
        </section>

        {/* Right Login Form */}
        <section className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-7">
            <h2 className="text-2xl font-bold text-[var(--krakye-text)]">Welcome back</h2>
            <p className="text-sm text-[var(--krakye-muted)] mt-1">
              Sign in to your school account.
            </p>
          </div>

          {(error || redirectError) && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
            >
              {error || redirectError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@yourschool.edu"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="block text-xs font-semibold text-[var(--krakye-text)]">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-[var(--krakye-purple)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {showSchoolCode ? (
              <div>
                <label
                  htmlFor="schoolCode"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  School Code
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="schoolCode"
                    type="text"
                    value={schoolCode}
                    onChange={(e) => setSchoolCode(e.target.value)}
                    placeholder="e.g. KRA001"
                    className="w-full pl-10 pr-4 py-2.5 text-sm uppercase rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowSchoolCode(true)}
                className="text-xs font-medium text-[var(--krakye-purple)] hover:underline"
              >
                Belong to multiple schools? Enter School Code
              </button>
            )}

            {showSchoolCode && (
              <button
                type="button"
                onClick={() => { setShowSchoolCode(false); setSchoolCode(''); }}
                className="text-xs font-medium text-[var(--krakye-purple)] hover:text-[var(--krakye-purple-deep)] hover:underline cursor-pointer"
              >
                ← Back, I only belong to one school
              </button>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 py-2.5 px-4 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer shadow-sm shadow-purple-600/20"
            >
              {isSubmitting ? 'Signing in...' : 'Sign in'}
              {!isSubmitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-7 pt-5 border-t border-[var(--krakye-border)] text-center text-xs text-[var(--krakye-muted)]">
            Setting up a new school?{' '}
            <Link
              href="/register-school"
              className="font-semibold text-[var(--krakye-purple)] hover:underline"
            >
              Register your school
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

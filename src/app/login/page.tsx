'use client';

import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import {
  AccountTypePicker,
  readSavedSignIn,
  saveSignIn,
  SchoolCodeField,
  type AccountType,
} from '@/components/auth-account-type';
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
import { toast } from '@/lib/toast';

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
  const [accountType, setAccountType] = useState<AccountType>('owner');
  const [showPassword, setShowPassword] = useState(false);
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
    const saved = readSavedSignIn();
    if (saved) {
      Promise.resolve().then(() => {
        setAccountType(saved.accountType);
        setSchoolCode(saved.schoolCode);
      });
    }
  }, []);

  // Messages from being sent back here (session ended, access removed) show as a toast, like every other message.
  const shownRedirectError = useRef<string | null>(null);
  useEffect(() => {
    if (!redirectError || shownRedirectError.current === redirectError) return;
    shownRedirectError.current = redirectError;
    toast.error(redirectError);
    clearAuthRedirectError();
    router.replace('/login');
  }, [redirectError, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    clearAuthRedirectError();
    setIsSubmitting(true);

    try {
      const code = schoolCode.trim().toUpperCase();
      const res = await login({
        email: email.trim(),
        password,
        accountType,
        ...(accountType === 'staff' && code ? { schoolCode: code } : {}),
      });

      const accessProblem = adminAccessProblem(res.access, res.user.role);
      if (accessProblem) {
        toast.error(accessProblem);
        setIsSubmitting(false);
        return;
      }

      saveTokens({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      });
      saveSignIn(accountType, code);

      router.replace('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'SCHOOL_CODE_REQUIRED') {
          setAccountType('staff');
          toast.error('This email is used at more than one school. Enter the school code to choose one.');
        } else if (err.code === 'NOT_SCHOOL_OWNER') {
          setAccountType('staff');
          toast.error("This isn't a school owner account. Enter your school code to sign in as staff.");
        } else if (err.code === 'SCHOOL_NOT_FOUND') {
          toast.error('No school uses that code. Check it with your school administrator.');
        } else {
          toast.error(err.message);
        }
      } else {
        toast.error('Unable to reach the Krakye API. Make sure the backend server is running.');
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

          <form onSubmit={handleSubmit} className="space-y-4">
            <AccountTypePicker value={accountType} onChange={setAccountType} />

            {accountType === 'staff' && <SchoolCodeField value={schoolCode} onChange={setSchoolCode} />}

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
                  placeholder={accountType === 'owner' ? 'owner@yourschool.edu' : 'you@yourschool.edu'}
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
                  href={accountType === 'staff' ? '/forgot-password?as=staff' : '/forgot-password'}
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

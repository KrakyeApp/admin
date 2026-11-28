'use client';

import { ArrowRight, Building2, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ApiClientError, login } from '@/lib/api-client';
import { saveTokens } from '@/lib/auth-storage';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [showSchoolCode, setShowSchoolCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await login({
        email: email.trim(),
        password,
        ...(schoolCode.trim() ? { schoolCode: schoolCode.trim().toUpperCase() } : {}),
      });

      if (res.user.role !== 'school_admin') {
        setError('This portal is for school administrators. Please use the Teacher or Parent app.');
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
        <section className="md:col-span-5 p-8 sm:p-10 flex flex-col justify-between text-white bg-gradient-to-br from-[#7B2FF7] via-[#6E2CF2] to-[#5E17EB] relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
          <div className="absolute -bottom-16 -left-10 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />

          <div className="relative z-10 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" strokeWidth={1.8} />
            </div>
            <span className="text-xl font-bold tracking-tight">krakye</span>
          </div>

          <div className="relative z-10 my-10 md:my-0 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-200">
              Administration Portal
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
              Run your school with clarity.
            </h1>
            <p className="text-sm text-purple-100/90 leading-relaxed">
              Manage admissions, attendance, fees, and academics from one modular workspace.
            </p>
          </div>

          <div className="relative z-10 text-xs text-purple-200/90">
            Modular SaaS · Built for modern schools
          </div>
        </section>

        {/* Right Login Form */}
        <section className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-7">
            <h2 className="text-2xl font-bold text-[var(--krakye-text)]">Welcome back</h2>
            <p className="text-sm text-[var(--krakye-muted)] mt-1">
              Sign in to your school administrator account.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
            >
              {error}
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
              className="w-full mt-2 py-2.5 px-4 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer shadow-sm shadow-purple-600/20"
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

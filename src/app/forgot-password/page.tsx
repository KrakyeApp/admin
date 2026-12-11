'use client';

import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AccountTypePicker,
  readSavedSignIn,
  SchoolCodeField,
  type AccountType,
} from '@/components/auth-account-type';
import { AuthBrandLogo } from '@/components/auth-brand-logo';
import { AuthBackgroundPattern } from '@/components/auth-background-pattern';
import { ApiClientError, forgotPassword } from '@/lib/api-client';
import { toast } from '@/lib/toast';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('owner');
  const [schoolCode, setSchoolCode] = useState('');

  useEffect(() => {
    const saved = readSavedSignIn();
    const fromLink = new URLSearchParams(window.location.search).get('as') === 'staff' ? 'staff' : null;
    Promise.resolve().then(() => {
      if (fromLink || saved) setAccountType(fromLink ?? saved!.accountType);
      if (saved?.schoolCode) setSchoolCode(saved.schoolCode);
    });
  }, []);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await forgotPassword(
        email.trim(),
        accountType === 'staff' ? schoolCode.trim().toUpperCase() : undefined,
      );
      setSent(true);
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(err.message);
      } else {
        toast.error('Unable to reach the Krakye API. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-8 bg-[var(--krakye-bg)]">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 bg-[var(--krakye-surface)] rounded-3xl shadow-xl shadow-purple-950/5 overflow-hidden border border-purple-100/60">
        <section className="md:col-span-5 p-8 sm:p-10 flex flex-col justify-between text-[var(--krakye-text)] bg-white relative overflow-hidden border-b border-[var(--krakye-border)] md:border-b-0 md:border-r">
          <AuthBackgroundPattern />

          <AuthBrandLogo />

          <div className="relative z-10 my-10 md:my-0 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--krakye-purple)]">
              Account Recovery
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
              Reset your password securely.
            </h1>
            <p className="text-sm text-[var(--krakye-muted)] leading-relaxed">
              Each school has its own account and password. Staff give their school code so we reset the right one.
            </p>
          </div>

          <div className="relative z-10 text-xs text-[var(--krakye-muted)]">
            Modular SaaS · Built for modern schools
          </div>
        </section>

        <section className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-7">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] mb-4"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to sign in
            </Link>
            <h2 className="text-2xl font-bold text-[var(--krakye-text)]">Forgot password?</h2>
            <p className="text-sm text-[var(--krakye-muted)] mt-1">
              We will email instructions to reset your password.
            </p>
          </div>

          {sent ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-3">
              <div className="flex items-center gap-2.5 text-emerald-800 font-semibold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                Check your inbox
              </div>
              <p className="text-sm text-emerald-700 leading-relaxed">
                If an account exists for <span className="font-semibold">{email}</span>, we sent a password reset link. It expires in 1 hour.
              </p>
              <div className="pt-1">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
                >
                  Return to sign in
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ) : (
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
                    placeholder="admin@yourschool.edu"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-2 py-2.5 px-4 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer shadow-sm shadow-purple-600/20"
              >
                {isSubmitting ? 'Sending link...' : 'Send reset link'}
                {!isSubmitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

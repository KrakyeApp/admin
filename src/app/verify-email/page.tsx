'use client';

import { ArrowRight, CheckCircle2, Mail, Sparkles, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiClientError, resendVerification, verifyEmail } from '@/lib/api-client';

export default function VerifyEmailPage() {
  const [status, setStatus] = useState<'loading' | 'verified' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [resendEmail, setResendEmail] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSent, setResendSent] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');

    if (!token) {
      Promise.resolve().then(() => {
        setStatus('error');
        setErrorMessage('Verification token is missing. Request a new verification link below.');
      });
      return;
    }

    let cancelled = false;

    verifyEmail(token)
      .then(() => {
        if (!cancelled) {
          setStatus('verified');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatus('error');
          if (err instanceof ApiClientError) {
            setErrorMessage(err.message);
          } else {
            setErrorMessage('Unable to verify your email. Please try again.');
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleResend(e: FormEvent) {
    e.preventDefault();
    setResendLoading(true);
    try {
      await resendVerification(resendEmail.trim());
      setResendSent(true);
    } finally {
      setResendLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-8 bg-[var(--krakye-bg)]">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 bg-[var(--krakye-surface)] rounded-3xl shadow-xl shadow-purple-950/5 overflow-hidden border border-purple-100/60">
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
              Email Verification
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
              Confirm your school email.
            </h1>
            <p className="text-sm text-purple-100/90 leading-relaxed">
              Verifying your email secures password recovery and important school notifications.
            </p>
          </div>

          <div className="relative z-10 text-xs text-purple-200/90">
            Modular SaaS · Built for modern schools
          </div>
        </section>

        <section className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          {status === 'loading' && (
            <div className="space-y-3">
              <h2 className="text-2xl font-bold text-[var(--krakye-text)]">Verifying your email...</h2>
              <p className="text-sm text-[var(--krakye-muted)]">
                Please wait a moment while we confirm your verification link.
              </p>
            </div>
          )}

          {status === 'verified' && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-emerald-800 font-semibold text-base">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                Email verified
              </div>
              <p className="text-sm text-emerald-700 leading-relaxed">
                Your email address has been verified. You can continue to your school workspace.
              </p>
              <div className="pt-2 flex items-center gap-4">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
                >
                  Go to dashboard
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/login"
                  className="text-xs font-medium text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]"
                >
                  Sign in
                </Link>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-red-50 border border-red-200 p-5 space-y-2">
                <div className="flex items-center gap-2 text-red-800 font-semibold text-sm">
                  <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                  Verification failed
                </div>
                <p className="text-sm text-red-700">{errorMessage}</p>
              </div>

              {resendSent ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800">
                  If an unverified account matches <span className="font-semibold">{resendEmail}</span>, a new verification link has been sent.
                </div>
              ) : (
                <form onSubmit={handleResend} className="space-y-3">
                  <label htmlFor="resendEmail" className="block text-xs font-semibold text-[var(--krakye-text)]">
                    Resend verification email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="resendEmail"
                      type="email"
                      required
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="admin@yourschool.edu"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={resendLoading}
                    className="w-full py-2.5 px-4 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    {resendLoading ? 'Sending...' : 'Send new verification link'}
                    {!resendLoading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

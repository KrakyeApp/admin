'use client';

import { CheckCircle2, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AuthBrandLogo } from '@/components/auth-brand-logo';

/** The Krakye Parent app's link scheme (app.json "scheme"). */
const PARENT_APP_SCHEME = 'krakyeparent';

/**
 * Where Paystack sends a parent after they pay fees. It hands them straight back to the
 * Parent app, which then confirms the payment with the API. Nothing is recorded here.
 */
export default function PaymentCompletePage() {
  const [appUrl, setAppUrl] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get('reference') ?? params.get('trxref') ?? '';
    const url = `${PARENT_APP_SCHEME}://payment-complete${
      /^KFP-[A-Z0-9-]{4,60}$/.test(reference) ? `?reference=${encodeURIComponent(reference)}` : ''
    }`;
    Promise.resolve().then(() => setAppUrl(url));
    // The app's own link scheme, not a page of this site.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = url;
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-[var(--krakye-bg)]">
      <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl border border-purple-100/60 shadow-xl shadow-purple-950/5 p-8 text-center space-y-4">
        <div className="flex justify-center">
          <AuthBrandLogo />
        </div>
        <CheckCircle2 className="mx-auto w-12 h-12 text-emerald-600" />
        <h1 className="text-xl font-bold text-[var(--krakye-text)]">Payment Sent</h1>
        <p className="text-sm text-[var(--krakye-muted)] leading-relaxed">
          Go back to the Krakye Parent app to see your receipt. It can take a moment for the payment
          to be confirmed.
        </p>
        {appUrl && (
          <a
            href={appUrl}
            className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-sm font-semibold transition"
          >
            <Smartphone className="w-4 h-4" />
            Return to the App
          </a>
        )}
      </div>
    </main>
  );
}

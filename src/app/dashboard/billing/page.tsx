'use client';

import {
  BadgeCheck,
  CalendarClock,
  Check,
  CircleCheck,
  Clock3,
  Crown,
  Loader2,
  Lock,
  Receipt,
  ShieldCheck,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { KpiCard } from '@/components/kpi-card';
import { useAdmin } from '@/lib/admin-context';
import {
  ApiClientError,
  getBillingPayments,
  getBillingPlans,
  getBillingSubscription,
  startBillingCheckout,
  verifyBillingPayment,
  type PlanKey,
  type PlanQuote,
  type SubscriptionInfo,
  type SubscriptionPayment,
  type SubscriptionPlan,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type Notice = { tone: 'success' | 'info' | 'error'; message: string };

const STATUS_LABELS: Record<SubscriptionInfo['status'], { label: string; className: string }> = {
  trialing: { label: 'Free trial', className: 'bg-[var(--krakye-tint)] text-[var(--krakye-purple)]' },
  active: { label: 'Active', className: 'bg-emerald-50 text-emerald-700' },
  past_due: { label: 'Grace period', className: 'bg-amber-50 text-amber-700' },
  expired: { label: 'Read-only', className: 'bg-red-50 text-red-700' },
  canceled: { label: 'Canceled', className: 'bg-gray-100 text-gray-600' },
};

const PAYMENT_STATUS_CLASSES: Record<SubscriptionPayment['status'], string> = {
  paid: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-700',
  failed: 'bg-red-50 text-red-700',
};

const KIND_LABELS: Record<SubscriptionPayment['kind'], string> = {
  new: 'New subscription',
  renewal: 'Renewal',
  upgrade: 'Upgrade',
};

/** After returning from Paystack, how often (and how many times) to re-check a pending payment. */
const PENDING_RECHECK_MS = 4000;
const PENDING_RECHECK_ATTEMPTS = 5;

function formatMoney(amount: number, currency = 'GHS'): string {
  return new Intl.NumberFormat('en-GH', { style: 'currency', currency }).format(amount);
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatChannel(channel: string | null): string {
  if (!channel) return '—';
  if (channel === 'mobile_money') return 'Mobile money';
  return channel.charAt(0).toUpperCase() + channel.slice(1).replace(/_/g, ' ');
}

/** The date full access currently runs to (trial end or paid period end). */
function accessEndsAt(sub: SubscriptionInfo): string | null {
  return sub.isTrial ? sub.trialEndsAt : sub.currentPeriodEnd;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function BillingPage() {
  const { bootstrap, refreshBootstrap } = useAdmin();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [graceDays, setGraceDays] = useState(7);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [quotes, setQuotes] = useState<PlanQuote[]>([]);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [payingKey, setPayingKey] = useState<PlanKey | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const verifyStarted = useRef(false);

  const loadBilling = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [plansRes, subRes, paymentsRes] = await Promise.all([
        getBillingPlans(),
        getBillingSubscription(token),
        getBillingPayments(token),
      ]);
      setPlans(plansRes.plans);
      setGraceDays(plansRes.graceDays);
      setSubscription(subRes.subscription);
      setQuotes(subRes.quotes);
      setPayments(paymentsRes.payments);
    } catch (error) {
      setNotice({
        tone: 'error',
        message:
          error instanceof ApiClientError ? error.message : 'Billing details could not be loaded.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // Paystack sends the admin back here with ?reference=… (and ?trxref=…).
  const confirmReturnedPayment = useCallback(
    async (reference: string) => {
      const token = getAccessToken();
      if (!token) return;
      setVerifying(true);
      try {
        for (let attempt = 0; attempt < PENDING_RECHECK_ATTEMPTS; attempt += 1) {
          const result = await verifyBillingPayment(token, reference);
          if (result.payment.status === 'paid') {
            setNotice({
              tone: 'success',
              message: `Payment received. ${result.payment.planName} is active until ${formatDate(
                result.subscription?.currentPeriodEnd ?? result.payment.periodEnd,
              )}.`,
            });
            await refreshBootstrap();
            return;
          }
          if (result.payment.status === 'failed') {
            setNotice({
              tone: 'error',
              message: 'The payment did not go through, and you were not charged. Please try again.',
            });
            return;
          }
          await sleep(PENDING_RECHECK_MS);
        }
        setNotice({
          tone: 'info',
          message:
            'Paystack has not confirmed your payment yet. If you completed it, your plan will update automatically within a few minutes.',
        });
      } catch (error) {
        setNotice({
          tone: 'error',
          message:
            error instanceof ApiClientError
              ? error.message
              : 'We could not confirm your payment. Refresh this page to try again.',
        });
      } finally {
        setVerifying(false);
        await loadBilling();
      }
    },
    [loadBilling, refreshBootstrap],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get('reference') ?? params.get('trxref');
    if (reference && !verifyStarted.current) {
      verifyStarted.current = true;
      window.history.replaceState(null, '', window.location.pathname);
      void Promise.resolve().then(() => confirmReturnedPayment(reference));
      return;
    }
    void Promise.resolve().then(() => loadBilling());
  }, [confirmReturnedPayment, loadBilling]);

  async function handlePay(planKey: PlanKey) {
    const token = getAccessToken();
    if (!token || payingKey) return;
    setNotice(null);
    setPayingKey(planKey);
    try {
      const { authorizationUrl } = await startBillingCheckout(token, planKey);
      window.location.assign(authorizationUrl);
    } catch (error) {
      setNotice({
        tone: 'error',
        message:
          error instanceof ApiClientError ? error.message : 'Could not start the payment. Please try again.',
      });
      setPayingKey(null);
    }
  }

  if (!bootstrap) return null;

  const sub = subscription ?? bootstrap.subscription ?? null;
  const status = sub ? STATUS_LABELS[sub.status] : null;

  return (
    <div className="w-full space-y-6">
      {/* Hero */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <Wallet className="w-3.5 h-3.5" />
                Subscription
              </span>
              {sub && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {sub.isTrial ? 'Pro trial' : sub.planName}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Billing</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Manage the Krakye plan for{' '}
              <span className="font-semibold text-white">{bootstrap.school.name}</span>. Pay
              securely with mobile money or card through Paystack.
            </p>
          </div>
        </div>
        <BrandBannerIllustration />
      </div>

      {(notice || verifying) && (
        <div
          role={notice?.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            verifying
              ? 'bg-[var(--krakye-tint)] border-purple-100 text-[var(--krakye-text)]'
              : notice?.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : notice?.tone === 'info'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {verifying ? (
            <Loader2 className="w-4 h-4 mt-0.5 shrink-0 animate-spin text-[var(--krakye-purple)]" />
          ) : notice?.tone === 'success' ? (
            <CircleCheck className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <TriangleAlert className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <p>{verifying ? 'Confirming your payment with Paystack…' : notice?.message}</p>
        </div>
      )}

      {/* Current status */}
      {sub && status && (
        <div className="flex flex-wrap gap-4">
          <KpiCard
            label="Current plan"
            value={sub.isTrial ? 'Free trial' : sub.planName}
            icon={<Crown />}
            description={sub.isTrial ? 'Every module is unlocked during the trial.' : 'Billed yearly'}
          />
          <KpiCard
            label="Status"
            value={
              <span className={`inline-block rounded-full px-3 py-1 text-base ${status.className}`}>
                {status.label}
              </span>
            }
            icon={sub.accessMode === 'read_only' ? <Lock /> : <ShieldCheck />}
            accent={sub.accessMode === 'read_only' ? 'rose' : sub.status === 'past_due' ? 'amber' : 'green'}
            description={
              sub.status === 'past_due'
                ? `Read-only in ${sub.graceDaysRemaining} day${sub.graceDaysRemaining === 1 ? '' : 's'} unless you pay.`
                : sub.accessMode === 'read_only'
                  ? 'Records can be viewed, but not changed.'
                  : 'Full access for admins, teachers and parents.'
            }
          />
          <KpiCard
            label={sub.isTrial ? 'Trial ends' : 'Paid until'}
            value={formatDate(accessEndsAt(sub))}
            icon={<CalendarClock />}
            accent="blue"
            description={
              sub.daysRemaining > 0
                ? `${sub.daysRemaining} day${sub.daysRemaining === 1 ? '' : 's'} left`
                : 'Ended'
            }
          />
        </div>
      )}

      {/* Plans */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-[var(--krakye-text)]">Plans</h2>
          <p className="text-xs text-[var(--krakye-muted)]">
            Prices are per school, per year. If a payment is late, you keep full access for{' '}
            {graceDays} days before the school becomes read-only.
          </p>
        </div>

        {loading ? (
          <div className="rounded-3xl bg-white p-8 text-center text-sm text-[var(--krakye-muted)]">
            Loading plans…
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((plan) => (
              <PlanCard
                key={plan.key}
                plan={plan}
                quote={quotes.find((q) => q.planKey === plan.key)}
                subscription={sub}
                paying={payingKey === plan.key}
                disabled={Boolean(payingKey) || verifying}
                onPay={() => void handlePay(plan.key)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Payment history */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[var(--krakye-text)]">Payment history</h2>
        <div className="rounded-3xl bg-white border border-[var(--krakye-border)]/70 overflow-hidden">
          {payments.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <Receipt className="w-6 h-6 text-[var(--krakye-muted)]" />
              <p className="text-sm text-[var(--krakye-muted)]">No payments yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-600">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Plan</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-left">Covers</th>
                    <th className="px-4 py-3 text-left">Method</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--krakye-border)]/60">
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDate(payment.paidAt ?? payment.createdAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{payment.planName}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{KIND_LABELS[payment.kind]}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--krakye-muted)]">
                        {payment.periodStart
                          ? `${formatDate(payment.periodStart)} – ${formatDate(payment.periodEnd)}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatChannel(payment.channel)}</td>
                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                        {formatMoney(payment.amount, payment.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${PAYMENT_STATUS_CLASSES[payment.status]}`}
                        >
                          {payment.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--krakye-muted)]">
                        {payment.reference}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

interface PlanCardProps {
  plan: SubscriptionPlan;
  quote?: PlanQuote;
  subscription: SubscriptionInfo | null;
  paying: boolean;
  disabled: boolean;
  onPay: () => void;
}

function PlanCard({ plan, quote, subscription, paying, disabled, onPay }: PlanCardProps) {
  const isCurrent = Boolean(
    subscription && !subscription.isTrial && subscription.planKey === plan.key,
  );

  let actionLabel = `Choose ${plan.name}`;
  let note: string | null = null;
  if (quote) {
    const amount = formatMoney(quote.amount, quote.currency);
    if (!quote.allowed) {
      actionLabel = 'Available at renewal';
      note = `You can switch to ${plan.name} when your current year ends on ${formatDate(quote.periodStart)}.`;
    } else if (quote.kind === 'upgrade') {
      actionLabel = `Upgrade for ${amount}`;
      note = `Prorated for the rest of your current year (until ${formatDate(quote.periodEnd)}).`;
    } else if (isCurrent) {
      actionLabel = `Renew for ${amount}`;
      note = `Adds a year: ${formatDate(quote.periodStart)} – ${formatDate(quote.periodEnd)}.`;
    } else {
      actionLabel = `Choose ${plan.name} · ${amount}`;
      note = `Covers ${formatDate(quote.periodStart)} – ${formatDate(quote.periodEnd)}.`;
    }
  }

  return (
    <div
      className={`relative flex flex-col rounded-3xl bg-white p-6 border transition ${
        plan.highlighted ? 'border-[var(--krakye-purple)]/40 shadow-sm' : 'border-[var(--krakye-border)]/70'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--krakye-text)]">{plan.name}</h3>
          <p className="mt-1 text-xs text-[var(--krakye-muted)]">{plan.tagline}</p>
        </div>
        {isCurrent ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
            <BadgeCheck className="w-3 h-3" />
            Current plan
          </span>
        ) : plan.highlighted ? (
          <span className="shrink-0 rounded-full bg-[var(--krakye-tint)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--krakye-purple)]">
            Most complete
          </span>
        ) : null}
      </div>

      <p className="mt-5 flex items-baseline gap-1">
        <span className="text-3xl font-bold tracking-tight text-[var(--krakye-text)] tabular-nums">
          {formatMoney(plan.priceGhs)}
        </span>
        <span className="text-xs text-[var(--krakye-muted)]">/ year</span>
      </p>

      <ul className="mt-5 flex-1 space-y-2">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-xs text-gray-700">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check className="w-2.5 h-2.5" />
            </span>
            {feature}
          </li>
        ))}
      </ul>

      <div className="mt-6 space-y-2">
        <button
          type="button"
          onClick={onPay}
          disabled={disabled || !quote?.allowed}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
            plan.highlighted || isCurrent
              ? 'bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white shadow-sm shadow-purple-600/20'
              : 'border border-[var(--krakye-purple)]/40 text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)]'
          }`}
        >
          {paying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : !quote?.allowed ? <Clock3 className="w-3.5 h-3.5" /> : null}
          {paying ? 'Processing...' : actionLabel}
        </button>
        {note && <p className="text-center text-[11px] text-[var(--krakye-muted)]">{note}</p>}
      </div>
    </div>
  );
}

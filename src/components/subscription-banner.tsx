'use client';

import { Clock3, Lock, TriangleAlert, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { SubscriptionInfo } from '@/lib/api-client';

/** Days before the end of a trial or paid year when the reminder banner appears. */
const TRIAL_REMINDER_DAYS = 7;
const RENEWAL_REMINDER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

type Tone = 'info' | 'warning' | 'danger';

const TONE_CLASSES: Record<Tone, { bar: string; icon: string; button: string }> = {
  info: {
    bar: 'bg-[var(--krakye-tint)] border-purple-100 text-[var(--krakye-text)]',
    icon: 'text-[var(--krakye-purple)]',
    button: 'bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white',
  },
  warning: {
    bar: 'bg-amber-50 border-amber-200 text-amber-900',
    icon: 'text-amber-600',
    button: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  danger: {
    bar: 'bg-red-50 border-red-200 text-red-900',
    icon: 'text-red-600',
    button: 'bg-red-600 hover:bg-red-700 text-white',
  },
};

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** "Library", "Library and Clubs", "Library, Clubs and HR", "Library, Clubs, HR and 2 more". */
function moduleList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'Pro modules';
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
}

interface BannerContent {
  tone: Tone;
  message: string;
  cta: string;
  dismissible: boolean;
}

export function getBannerContent(sub: SubscriptionInfo, now: number): BannerContent | null {
  switch (sub.status) {
    case 'trialing':
      if (sub.daysRemaining > TRIAL_REMINDER_DAYS) return null;
      return {
        tone: 'info',
        message:
          sub.daysRemaining === 0
            ? 'Your free trial ends today. Choose a plan to keep everything running.'
            : `Your free trial ends in ${plural(sub.daysRemaining, 'day')}. Choose a plan to keep everything running.`,
        cta: 'Choose a plan',
        dismissible: true,
      };
    case 'active':
      if (sub.proModulesUntil) {
        // Paid for Standard during the trial. Lead with what is paid, so it never reads as if
        // the school still owes money; then say exactly which modules switch off, and when.
        const lockAt = new Date(sub.proModulesUntil);
        const daysLeft = Math.max(0, Math.ceil((lockAt.getTime() - now) / DAY_MS));
        if (daysLeft > TRIAL_REMINDER_DAYS) return null;
        const names = sub.proModulesLocking ?? [];
        const day = lockAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        const one = names.length === 1;
        return {
          tone: 'info',
          message: `Your ${sub.planName} plan is paid and starts on ${day}. That day, ${moduleList(names)} ${one ? 'switches' : 'switch'} off, because ${sub.planName} doesn't include ${one ? 'it' : 'them'}. Nothing is deleted.`,
          cta: 'Upgrade to Pro',
          dismissible: true,
        };
      }
      if (sub.daysRemaining > RENEWAL_REMINDER_DAYS) return null;
      return {
        tone: 'info',
        message: `Your ${sub.planName} subscription ends in ${plural(sub.daysRemaining, 'day')}. Renew now so nothing is interrupted.`,
        cta: 'Renew',
        dismissible: true,
      };
    case 'past_due':
      return {
        tone: 'warning',
        message: `Your ${sub.isTrial ? 'free trial' : 'subscription'} has ended. The school becomes read-only in ${plural(sub.graceDaysRemaining, 'day')} unless you pay.`,
        cta: 'Pay now',
        dismissible: false,
      };
    case 'expired':
    case 'canceled':
      return {
        tone: 'danger',
        message:
          'Your school is in read-only mode. Everyone can still view records, but no changes can be saved until you renew.',
        cta: 'Renew now',
        dismissible: false,
      };
    default:
      return null;
  }
}

export function SubscriptionBanner({ subscription }: { subscription?: SubscriptionInfo }) {
  const pathname = usePathname();
  const [dismissedStatus, setDismissedStatus] = useState<string | null>(null);
  // Read once per mount: the banner only needs the day, not a ticking clock.
  const [now] = useState(() => Date.now());

  if (!subscription) return null;
  const content = getBannerContent(subscription, now);
  if (!content) return null;
  if (content.dismissible && dismissedStatus === subscription.status) return null;

  const tone = TONE_CLASSES[content.tone];
  const Icon = content.tone === 'danger' ? Lock : content.tone === 'warning' ? TriangleAlert : Clock3;
  const onBillingPage = pathname === '/dashboard/billing';

  return (
    <div
      role={content.tone === 'info' ? 'status' : 'alert'}
      className={`flex items-center gap-3 border-b px-6 py-2.5 text-xs font-medium ${tone.bar}`}
    >
      <Icon className={`w-4 h-4 shrink-0 ${tone.icon}`} strokeWidth={2} />
      <p className="flex-1 leading-relaxed">{content.message}</p>
      {!onBillingPage && (
        <Link
          href="/dashboard/billing"
          className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${tone.button}`}
        >
          {content.cta}
        </Link>
      )}
      {content.dismissible && (
        <button
          type="button"
          onClick={() => setDismissedStatus(subscription.status)}
          aria-label="Dismiss"
          className="shrink-0 rounded-full p-1 opacity-60 hover:opacity-100 transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

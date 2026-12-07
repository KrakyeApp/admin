'use client';

import { CheckCircle2, CreditCard, Landmark, Lock, Plus, Smartphone, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
  activatePayoutAccount,
  addPayoutAccount,
  getPayoutAccounts,
  getPayoutBanks,
  removePayoutAccount,
  type OnlinePaymentCharges,
  type PayoutAccount,
  type PayoutAccountType,
  type PayoutAccountsResponse,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { Loader } from '@/components/loader';
import { toast } from '@/lib/toast';

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)]';
const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer shadow-sm shadow-purple-600/20';
const SECONDARY_BUTTON =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-sm font-semibold text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)] disabled:opacity-60 transition cursor-pointer';

function money(amount: number): string {
  return `GHS ${amount.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : fallback;
}

/** What the administrator is confirming in the dialog. */
type Pending = { kind: 'activate'; account: PayoutAccount } | { kind: 'remove'; account: PayoutAccount };

/**
 * Settings tab for the accounts Paystack pays online fee payments into. A school can connect up to
 * a few accounts and switch between them; one is active at a time, and new payments go there.
 */
export function OnlinePaymentsSettings() {
  const [data, setData] = useState<PayoutAccountsResponse | null>(null);
  const [charges, setCharges] = useState<OnlinePaymentCharges | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  /** The card whose actions are showing; clicking a card shows them, clicking it again hides them. */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    getPayoutAccounts(token)
      .then((res) => {
        setData({ accounts: res.accounts, limit: res.limit });
        setCharges(res.charges);
      })
      .catch((err) => setError(errorText(err, 'Online payments could not be loaded.')))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <Loader block />;
  }

  const accounts = data?.accounts ?? [];
  const limit = data?.limit ?? 5;
  const atLimit = accounts.length >= limit;

  return (
    <div className="bg-[var(--krakye-surface)] rounded-2xl border border-[var(--krakye-border)] p-6 space-y-5">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center shrink-0">
          <CreditCard className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-[var(--krakye-text)]">Online Fee Payments</h2>
          <p className="text-sm text-[var(--krakye-muted)] mt-0.5 leading-relaxed">
            Parents can pay fees from the Parent app with mobile money or card. Paystack pays the money straight into
            your school&apos;s active account, usually the next working day. Parents can&apos;t pay online until you
            connect an account.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--krakye-text)]">Payout Accounts</h3>
              <p className="text-xs text-[var(--krakye-muted)]">
                {accounts.length} of {limit} · New payments go into the active account
              </p>
            </div>
          </div>

          <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(230px,270px))] items-start">
            {accounts.map((account) => (
              <div key={account.id} className="space-y-3">
                {/* A div, not a button: the card holds block content. */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId((current) => (current === account.id ? null : account.id))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId((current) => (current === account.id ? null : account.id));
                    }
                  }}
                  aria-expanded={selectedId === account.id}
                  aria-label={`${account.bankName} ending ${account.accountNumberLast4}: show actions`}
                  className={`rounded-xl cursor-pointer transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--krakye-purple)]/40 ${
                    selectedId === account.id ? 'scale-[1.03]' : 'hover:-translate-y-0.5'
                  }`}
                >
                  <PayoutAccountCard account={account} selected={selectedId === account.id} />
                </div>
                {selectedId === account.id && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {!account.active && (
                      <button
                        type="button"
                        onClick={() => setPending({ kind: 'activate', account })}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[var(--krakye-purple)]/40 text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] text-[11px] font-semibold transition cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Activate
                      </button>
                    )}
                    {account.active && accounts.length > 1 ? (
                      <p className="text-[11px] text-center text-[var(--krakye-muted)]">
                        To remove this account, make another one active first.
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPending({ kind: 'remove', account })}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold transition cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
            {!atLimit && (
              <button
                type="button"
                onClick={() => {
                  setAdding(true);
                  setError(null);
                }}
                className="w-full aspect-[1.7] rounded-xl border-2 border-dashed border-[var(--krakye-border)] hover:border-[var(--krakye-purple)]/50 hover:bg-[var(--krakye-tint)]/40 text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] flex flex-col items-center justify-center gap-2 transition cursor-pointer"
              >
                <span className="w-9 h-9 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center">
                  <Plus className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold">Add Account</span>
              </button>
            )}
          </div>
          {atLimit && (
            <p className="text-xs text-[var(--krakye-muted)]">
              You have the most accounts a school can keep. Remove one to add another.
            </p>
          )}
        </div>

        {charges && (
          <div className="rounded-2xl bg-[var(--krakye-tint)]/50 p-4 text-sm text-[var(--krakye-text)] space-y-1">
            <p className="font-semibold">Your school always receives the full amount.</p>
            <p className="text-[var(--krakye-muted)] leading-relaxed">
              Parents pay a service charge of about{' '}
              {((charges.example.serviceCharge / charges.example.amount) * 100).toFixed(1)}% on top, which covers
              transactional fees. For {money(charges.example.amount)} of fees, a parent pays{' '}
              {money(charges.example.total)}.
            </p>
          </div>
        )}
      </div>

      {adding && (
        <AddAccountForm
          willBeActive={accounts.length === 0}
          onCancel={() => setAdding(false)}
          onAdded={(res, becameActive) => {
            setData(res);
            setAdding(false);
            setError(null);
            toast.success(
              becameActive
                ? 'Account connected. Parents can now pay fees online.'
                : 'Account connected. Make it active when you want new payments to go there.',
            );
          }}
        />
      )}

      {pending && (
        <ConfirmDialog
          pending={pending}
          isLast={accounts.length === 1}
          onClose={() => setPending(null)}
          onDone={(res, message) => {
            setData(res);
            setPending(null);
            setSelectedId(null);
            setError(null);
            toast.success(message);
          }}
        />
      )}
    </div>
  );
}

// ─── Adding an account ────────────────────────────────────────────────────────

function AddAccountForm({
  willBeActive,
  onCancel,
  onAdded,
}: {
  willBeActive: boolean;
  onCancel: () => void;
  onAdded: (res: PayoutAccountsResponse, becameActive: boolean) => void;
}) {
  const [type, setType] = useState<PayoutAccountType>('mobile_money');
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  /** Which list `banks` holds; while it isn't the chosen type, the list is loading. */
  const [banksFor, setBanksFor] = useState<PayoutAccountType | null>(null);
  const loadingBanks = banksFor !== type;
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    getPayoutBanks(token, type)
      .then((res) => {
        if (cancelled) return;
        setBanks(res.banks);
        setBanksFor(type);
        setBankCode((current) => (res.banks.some((bank) => bank.code === current) ? current : ''));
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err, 'The list of banks could not be loaded.'));
      });
    return () => {
      cancelled = true;
    };
  }, [type]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    if (!bankCode) {
      toast.error(type === 'mobile_money' ? 'Choose the mobile money network.' : 'Choose the bank.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await addPayoutAccount(token, {
        type,
        bankCode,
        accountNumber: accountNumber.replace(/\s+/g, ''),
        password,
      });
      onAdded(res, willBeActive);
    } catch (err) {
      toast.error(errorText(err, 'The account could not be connected.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/50 p-4" onClick={onCancel}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[var(--krakye-text)]">Connect an Account</h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-1 p-1 bg-gray-50 rounded-full border border-gray-100 w-fit">
          {(
            [
              { id: 'mobile_money', label: 'Mobile Money', icon: Smartphone },
              { id: 'bank', label: 'Bank Account', icon: Landmark },
            ] as Array<{ id: PayoutAccountType; label: string; icon: typeof Smartphone }>
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setType(option.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                type === option.id ? 'bg-purple-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <option.icon className="w-3.5 h-3.5" />
              {option.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
              {type === 'mobile_money' ? 'Network' : 'Bank'}
              {loadingBanks && <Loader size="sm" />}
            </span>
            <StyledSelect
              value={bankCode}
              disabled={loadingBanks}
              onChange={(e) => setBankCode(e.target.value)}
              className={`${INPUT_CLASS} disabled:opacity-60`}
            >
              <option value="">Choose...</option>
              {banks.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </StyledSelect>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
              {type === 'mobile_money' ? 'Mobile Money Number' : 'Account Number'}
            </span>
            <input
              required
              inputMode="numeric"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder={type === 'mobile_money' ? 'e.g. 0241234567' : 'Account number'}
              className={INPUT_CLASS}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">Your Password</span>
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="To confirm it's you"
              className={INPUT_CLASS}
            />
          </label>
        </div>
        <p className="text-xs text-[var(--krakye-muted)] leading-relaxed">
          Use an account in the school&apos;s name. Paystack checks the account before it&apos;s used, and every school
          administrator gets an email about the change.
          {!willBeActive && ' The new account stays inactive until you make it active.'}
        </p>

        {error && (
          <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={SECONDARY_BUTTON}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={PRIMARY_BUTTON}>
            {saving ? 'Connecting...' : 'Connect Account'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Switching and removing ───────────────────────────────────────────────────

function ConfirmDialog({
  pending,
  isLast,
  onClose,
  onDone,
}: {
  pending: Pending;
  isLast: boolean;
  onClose: () => void;
  onDone: (res: PayoutAccountsResponse, message: string) => void;
}) {
  const [password, setPassword] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { account } = pending;
  const name = `${account.bankName} ending ${account.accountNumberLast4}`;
  const activating = pending.kind === 'activate';
  const turnsOff = !activating && account.active && isLast;

  async function confirm(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setWorking(true);
    setError(null);
    try {
      if (activating) {
        const res = await activatePayoutAccount(token, account.id, password);
        onDone(res, `New online payments now go into ${name}.`);
      } else {
        const res = await removePayoutAccount(token, account.id, password);
        onDone(
          res,
          turnsOff ? 'Account removed. Online fee payments are off until you connect an account.' : 'Account removed.',
        );
      }
    } catch (err) {
      toast.error(
        errorText(err, activating ? 'The account could not be made active.' : 'The account could not be removed.'),
      );
      setWorking(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/50 p-4" onClick={onClose}>
      <form
        onSubmit={confirm}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-[var(--krakye-text)]">
            {activating
              ? 'Make This the Active Account?'
              : turnsOff
                ? 'Turn Off Online Payments?'
                : 'Remove This Account?'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-[var(--krakye-muted)] leading-relaxed">
          {activating ? (
            <>
              New online fee payments will go into <strong className="text-[var(--krakye-text)]">{name}</strong>.
              Payments parents have already started finish in the current account. Every school administrator gets an
              email about the change.
            </>
          ) : turnsOff ? (
            <>
              <strong className="text-[var(--krakye-text)]">{name}</strong> is the only payout account. Removing it
              stops parents paying fees online until you connect an account again.
            </>
          ) : (
            <>
              <strong className="text-[var(--krakye-text)]">{name}</strong> will no longer be available for payouts.
              Money already paid into it isn&apos;t affected.
            </>
          )}
        </p>

        <label className="block">
          <span className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">Your Password</span>
          <div className="relative">
            <Lock className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              required
              autoFocus
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>
        </label>

        {error && (
          <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={working}
            className={
              activating
                ? PRIMARY_BUTTON
                : 'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer'
            }
          >
            {working
              ? activating
                ? 'Switching...'
                : 'Removing...'
              : activating
                ? 'Make Active'
                : turnsOff
                  ? 'Remove and Turn Off'
                  : 'Remove Account'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── The account card ─────────────────────────────────────────────────────────

/** Each provider's main colour and short name. Paystack's bank list has no logos. */
const PROVIDERS: { match: RegExp; color: string; initials: string }[] = [
  { match: /mtn/i, color: '#FFCB05', initials: 'MTN' },
  { match: /vodafone|telecel/i, color: '#E60000', initials: 'T' },
  { match: /airtel|tigo/i, color: '#0B3D91', initials: 'AT' },
  { match: /absa|barclays/i, color: '#AF0000', initials: 'ABSA' },
  { match: /access/i, color: '#E31837', initials: 'ACB' },
  { match: /agricultural|\badb\b/i, color: '#00843D', initials: 'ADB' },
  { match: /bank of africa|\bboa\b/i, color: '#E31B23', initials: 'BOA' },
  { match: /cal ?bank/i, color: '#F58220', initials: 'CAL' },
  { match: /consolidated|\bcbg\b/i, color: '#00A859', initials: 'CBG' },
  { match: /ecobank/i, color: '#00577A', initials: 'ECO' },
  { match: /fidelity/i, color: '#E31C3D', initials: 'FBL' },
  { match: /first atlantic/i, color: '#0072BC', initials: 'FAB' },
  { match: /first national|\bfnb\b/i, color: '#0095D9', initials: 'FNB' },
  { match: /first ?bank|\bfbn\b/i, color: '#F5A623', initials: 'FBN' },
  { match: /\bgcb\b|ghana commercial/i, color: '#F4C400', initials: 'GCB' },
  { match: /guaranty|gt ?bank|\bgtb\b/i, color: '#F36F21', initials: 'GTB' },
  { match: /national investment|\bnib\b/i, color: '#00529B', initials: 'NIB' },
  { match: /omni ?bsic/i, color: '#006B3F', initials: 'OMNI' },
  { match: /prudential/i, color: '#0066A4', initials: 'PBL' },
  { match: /republic/i, color: '#00529B', initials: 'RB' },
  { match: /soci[eé]t[eé] g[eé]n[eé]rale|societe generale|\bsg\b/i, color: '#E60000', initials: 'SG' },
  { match: /stanbic/i, color: '#003DA5', initials: 'SBG' },
  { match: /standard chartered/i, color: '#0081C6', initials: 'SC' },
  { match: /united bank for africa|\buba\b/i, color: '#E31B23', initials: 'UBA' },
  { match: /universal merchant|\bumb\b/i, color: '#F4C400', initials: 'UMB' },
  { match: /zenith/i, color: '#E31837', initials: 'ZB' },
];

/** The colour mixed toward black by `amount` (0 to 1). */
function darken(hex: string, amount: number): string {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => Math.round(((value >> shift) & 255) * (1 - amount));
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

/** Light colours (GCB yellow, MTN yellow) need dark text. */
function isLight(hex: string): boolean {
  const value = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 165;
}

function providerLook(account: PayoutAccount): { background: string; text: string; initials: string } {
  const provider = PROVIDERS.find((item) => item.match.test(account.bankName));
  if (provider) {
    return {
      background: `linear-gradient(135deg, ${provider.color} 0%, ${darken(provider.color, 0.28)} 100%)`,
      text: isLight(provider.color) ? '#1f2937' : '#ffffff',
      initials: provider.initials,
    };
  }
  const initials =
    account.bankName
      .replace(/\b(bank|of|the|limited|ltd|plc|ghana)\b/gi, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((word) => word[0]!.toUpperCase())
      .join('') || account.bankName.slice(0, 2).toUpperCase();
  return {
    background: 'linear-gradient(135deg, var(--krakye-purple) 0%, var(--krakye-purple-deep) 100%)',
    text: '#ffffff',
    initials,
  };
}

/** A payout account, drawn as a card in the bank's or network's colour. */
function PayoutAccountCard({ account, selected = false }: { account: PayoutAccount; selected?: boolean }) {
  const look = providerLook(account);
  const isMobileMoney = account.type === 'mobile_money';
  const Icon = isMobileMoney ? Smartphone : Landmark;
  const connected = new Date(account.connectedAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return (
    <div
      className={`relative w-full aspect-[1.7] rounded-xl p-3.5 flex flex-col justify-between overflow-hidden shadow-sm shadow-black/10 ${
        selected
          ? 'ring-2 ring-offset-1 ring-[var(--krakye-purple)]/35 shadow-lg'
          : account.active
            ? 'ring-2 ring-offset-1 ring-emerald-500/40 shadow-md'
            : 'opacity-90'
      }`}
      style={{ background: look.background, color: look.text }}
    >
      <div aria-hidden="true" className="absolute -right-8 -top-10 w-32 h-32 rounded-full bg-white/10" />
      <div aria-hidden="true" className="absolute -right-4 bottom-[-56px] w-36 h-36 rounded-full bg-black/5" />

      <div className="relative flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[9px] font-extrabold tracking-tight shrink-0 bg-white/20 ring-1 ring-white/30">
            {look.initials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold leading-tight truncate">{account.bankName}</p>
            <p className="text-[10px] opacity-80 flex items-center gap-1 mt-0.5">
              <Icon className="w-3 h-3" />
              {isMobileMoney ? 'Mobile Money' : 'Bank Account'}
            </p>
          </div>
        </div>
        {account.active ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
            <CheckCircle2 className="w-3 h-3" />
            Active
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-black/15 px-2 py-0.5 text-[10px] font-semibold shrink-0">
            Not Active
          </span>
        )}
      </div>

      <p className="relative font-mono text-sm tracking-[0.18em] tabular-nums">
        •••• •••• {account.accountNumberLast4}
      </p>

      <div className="relative flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] opacity-75">Account Name</p>
          <p className="text-xs font-semibold truncate">{account.accountName ?? '—'}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[10px] opacity-75">Since</p>
          <p className="text-[11px] font-semibold">{connected}</p>
        </div>
      </div>
    </div>
  );
}

'use client';

import { AlertTriangle, Globe, Receipt, Search, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
  getPayments,
  type InvoiceStudentRef,
  type PaymentListResponse,
  type PaymentSource,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { PAYMENT_METHOD_LABELS, formatMoney, formatMoneyCompact, type ReceiptTarget } from './student-fee-account';
import { Loader } from '@/components/loader';

const SOURCES: { id: PaymentSource; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'online', label: 'Online' },
  { id: 'in_person', label: 'In Person' },
];

function studentOf(ref: string | InvoiceStudentRef): { name: string; number: string } {
  if (typeof ref === 'string') return { name: 'Student', number: '' };
  return { name: `${ref.firstName} ${ref.lastName}`.trim(), number: ref.studentNumber ?? '' };
}

/**
 * Every payment in one table, whether made at the school or online. The filter narrows the
 * rows and the totals together.
 */
export function PaymentsTab({
  initialSource = 'all',
  onSelectStudent,
  onViewReceipt,
}: {
  initialSource?: PaymentSource;
  onSelectStudent: () => void;
  onViewReceipt: (target: ReceiptTarget) => void;
}) {
  const [source, setSource] = useState<PaymentSource>(initialSource);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState<PaymentListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search after typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setLoading(true);
    });
    getPayments(token, { source, search: search || undefined, page, limit: pageSize })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : 'Payments could not be loaded.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [source, search, page, pageSize]);

  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const mainTotals = data?.totals[0];
  // What the Fees page KPIs above don't show: how money is arriving. Billed, collected and
  // outstanding live there; these follow the source and search filters below.
  const currency = mainTotals?.currency ?? 'GHS';
  const countLabel = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;
  const tiles: { label: string; amount?: number; value?: string; hint?: string; tone?: 'warn' }[] = [
    { label: 'Today', amount: mainTotals?.todayAmount ?? 0, hint: countLabel(mainTotals?.todayCount ?? 0) },
    { label: 'This Month', amount: mainTotals?.monthAmount ?? 0, hint: countLabel(mainTotals?.monthCount ?? 0) },
  ];
  if (source === 'all') {
    const share = mainTotals && mainTotals.amount > 0 ? (mainTotals.onlineAmount / mainTotals.amount) * 100 : 0;
    const shareLabel = share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`;
    tiles.push({
      label: 'Paid Online',
      amount: mainTotals?.onlineAmount ?? 0,
      hint: `${shareLabel} of payments · ${countLabel(mainTotals?.onlineCount ?? 0)}`,
    });
  }
  if (data?.online && source !== 'in_person') {
    if (data.online.reversedCount > 0) {
      tiles.push({
        label: 'Reversed',
        amount: data.online.reversedAmount,
        hint: `${data.online.reversedCount} taken back by Paystack`,
      });
    }
    if (data.online.disputedCount > 0) {
      tiles.push({
        label: 'Disputed',
        value: String(data.online.disputedCount),
        hint: 'A parent asked their bank to reverse it',
        tone: 'warn',
      });
    }
  }
  const otherCurrencies = data?.totals.slice(1) ?? [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className={`rounded-xl border bg-white px-4 py-3 ${tile.tone === 'warn' ? 'border-amber-200' : 'border-gray-200'}`}
          >
            <p className="text-xs font-medium text-gray-500">{tile.label}</p>
            <p
              className={`mt-1 text-base sm:text-lg font-bold tabular-nums ${tile.tone === 'warn' ? 'text-amber-700' : 'text-gray-900'}`}
              title={tile.amount !== undefined ? formatMoney(tile.amount, currency) : undefined}
            >
              {tile.amount !== undefined ? formatMoneyCompact(tile.amount, currency) : tile.value}
            </p>
            {tile.hint && <p className="mt-0.5 text-[11px] text-gray-500">{tile.hint}</p>}
          </div>
        ))}
      </div>
      {otherCurrencies.length > 0 && (
        <p className="text-xs text-gray-500">
          Also collected: {otherCurrencies.map((row) => formatMoney(row.amount, row.currency)).join(', ')}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-4 py-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">Payments</h3>
            <p className="mt-1 text-xs text-gray-500">
              Payments from every term, made at the school and online. Online payments go to the bills the parent chose.
            </p>
          </div>
          <button
            type="button"
            onClick={onSelectStudent}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--krakye-purple-deep)]"
          >
            <Wallet className="h-3.5 w-3.5" />
            Select Student
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-b border-gray-200 px-4 py-4">
          <div className="flex gap-1 rounded-full border border-gray-100 bg-gray-50 p-1" role="group" aria-label="Payment source">
            {SOURCES.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={source === option.id}
                onClick={() => {
                  setSource(option.id);
                  setPage(1);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  source === option.id ? 'bg-purple-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-600">
            Show
            <StyledSelect
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
              aria-label="Payments per page"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </StyledSelect>
            entries
          </label>
          <label className="ml-auto flex items-center gap-2 text-xs text-gray-600">
            Search:
            <span className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Student, receipt or reference"
                className="w-56 rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs"
                aria-label="Search payments"
              />
            </span>
          </label>
        </div>

        {error && <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
            <thead className="bg-gray-50 text-gray-700">
              <tr>
                <th className="border border-gray-200 px-3 py-3 font-semibold">No.</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Transaction Date</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Student</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Description</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Amount</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Payment Method</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Paid Into</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Status</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={9} className="border border-gray-200 px-4 py-10">
                    <Loader className="mx-auto" />
                  </td>
                </tr>
              ) : (data?.payments.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={9} className="border border-gray-200 px-4 py-10 text-center text-gray-500">
                    {search
                      ? 'No payments match your search.'
                      : source === 'online'
                        ? 'No online payments yet.'
                        : 'No payments recorded yet.'}
                  </td>
                </tr>
              ) : (
                data!.payments.map((payment, index) => {
                  const { name, number } = studentOf(payment.studentId);
                  const currency = payment.currency ?? 'GHS';
                  return (
                    <tr key={payment._id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50/70'}>
                      <td className="border border-gray-200 px-3 py-3 text-gray-700">{(page - 1) * pageSize + index + 1}</td>
                      <td className="whitespace-nowrap border border-gray-200 px-3 py-3 text-gray-700">
                        {new Date(payment.paidAt).toLocaleString('en-GB', {
                          day: 'numeric',
                          month: 'numeric',
                          year: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="border border-gray-200 px-3 py-3 text-gray-700">
                        <span className="font-medium">{name}</span>
                        {number && <span className="ml-1 text-gray-500">({number})</span>}
                      </td>
                      <td className="border border-gray-200 px-3 py-3 text-gray-700">
                        <span className="font-medium">{payment.notes || 'No description provided'}</span>
                        <span className="mt-0.5 block text-[10px] text-gray-500">
                          {payment.receiptNumber}
                          {payment.online && ` · Paystack ${payment.online.reference}`}
                        </span>
                      </td>
                      <td className="whitespace-nowrap border border-gray-200 px-3 py-3 font-medium tabular-nums text-gray-800">
                        {formatMoney(payment.amount, currency)}
                        {payment.online && (
                          <span className="mt-0.5 block text-[10px] font-normal text-gray-500">
                            Parent paid {formatMoney(payment.online.parentPaid, currency)}
                          </span>
                        )}
                      </td>
                      <td className="border border-gray-200 px-3 py-3 text-gray-700">
                        <span className="whitespace-nowrap">{PAYMENT_METHOD_LABELS[payment.method]}</span>
                        {payment.isOnline && (
                          <span className="mt-1 flex w-fit items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                            <Globe className="h-3 w-3" />
                            Online
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap border border-gray-200 px-3 py-3 text-gray-700">
                        {payment.online?.paidInto
                          ? `${payment.online.paidInto.bankName} •••• ${payment.online.paidInto.accountNumberLast4}`
                          : '—'}
                      </td>
                      <td className="border border-gray-200 px-3 py-3">
                        {payment.online?.disputed ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700">
                            <AlertTriangle className="h-3 w-3" />
                            Disputed
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Success</span>
                        )}
                      </td>
                      <td className="border border-gray-200 px-3 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            onViewReceipt({
                              receiptNumber: payment.receiptNumber,
                              amount: payment.amount,
                              currency,
                              method: payment.method,
                              reference: payment.reference,
                              notes: payment.notes,
                              paidAt: payment.paidAt,
                              studentName: name,
                              studentNumber: number,
                            })
                          }
                          className="whitespace-nowrap rounded-full bg-purple-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-purple-800"
                        >
                          <Receipt className="mr-1 inline h-3 w-3" />
                          View Receipt
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-gray-600">
          <span>
            Showing {total === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total} entries
          </span>
          <div className="flex items-center">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="rounded-l-md border border-gray-200 px-3 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
            >
              Previous
            </button>
            <span className="border-y border-gray-200 bg-purple-700 px-3 py-2 font-semibold text-white">{page}</span>
            <button
              type="button"
              disabled={page >= pageCount}
              onClick={() => setPage(page + 1)}
              className="rounded-r-md border border-gray-200 px-3 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

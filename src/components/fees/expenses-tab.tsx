'use client';

import { Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker, getTodayYmd } from '@/components/date-picker';
import { Loader } from '@/components/loader';
import { ChoiceChips, Modal, ModalAction, ModalCancel } from '@/components/modal';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
  EXPENSE_CATEGORIES,
  createExpense,
  deleteExpense,
  getExpenses,
  updateExpense,
  type Expense,
  type ExpenseCategory,
  type ExpenseListResponse,
  type PaymentMethod,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { PAYMENT_METHOD_LABELS, formatMoney, formatMoneyCompact } from './student-fee-account';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  salaries: 'Salaries & Wages',
  utilities: 'Utilities',
  feeding: 'Food & Feeding',
  teaching_materials: 'Teaching Materials',
  stationery: 'Stationery & Printing',
  repairs: 'Repairs & Maintenance',
  transport: 'Transport & Fuel',
  rent: 'Rent',
  cleaning: 'Cleaning & Sanitation',
  events: 'Events',
  other: 'Other',
};

type Period = 'this_month' | 'last_month' | 'this_year' | 'all';
const PERIODS: { id: Period; label: string }[] = [
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'this_year', label: 'This Year' },
  { id: 'all', label: 'All Time' },
];

const ymd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function periodRange(period: Period): { from?: string; to?: string } {
  const now = new Date();
  if (period === 'this_month') return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) };
  if (period === 'last_month') {
    return {
      from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  if (period === 'this_year') return { from: ymd(new Date(now.getFullYear(), 0, 1)), to: ymd(now) };
  return {};
}

function formatDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const METHODS: PaymentMethod[] = ['cash', 'mobile_money', 'bank_transfer', 'card', 'other'];

/**
 * What the school spends, set against the fees it received over the same days.
 * The period sets the tiles and the list; category and search narrow only the list.
 */
export function ExpensesTab() {
  const [period, setPeriod] = useState<Period>('this_month');
  const [category, setCategory] = useState<ExpenseCategory | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState<ExpenseListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    getExpenses(token, {
      ...periodRange(period),
      category: category || undefined,
      search: search || undefined,
      page,
      limit: pageSize,
    })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : 'Expenses could not be loaded.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period, category, search, page, pageSize, reloadKey]);

  const currency = data?.currency ?? 'GHS';
  const summary = data?.summary;
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const periodLabel = PERIODS.find((p) => p.id === period)!.label.toLowerCase();
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const balance = summary?.balance ?? 0;
  const tiles: { label: string; amount: number; hint: string; tone?: 'good' | 'bad' }[] = [
    { label: 'Fees In', amount: summary?.feesIn ?? 0, hint: count(summary?.paymentCount ?? 0, 'payment') },
    { label: 'Spent', amount: summary?.spent ?? 0, hint: count(summary?.expenseCount ?? 0, 'expense') },
    {
      label: 'Balance',
      amount: balance,
      hint: balance < 0 ? 'Spent more than came in' : 'Fees in less spending',
      tone: balance < 0 ? 'bad' : 'good',
    },
  ];
  const biggest = summary?.byCategory[0];

  const handleDelete = async () => {
    const token = getAccessToken();
    if (!token || !deleteTarget) return;
    setDeleting(true);
    try {
      await deleteExpense(token, deleteTarget._id);
      toast.success('Expense deleted.');
      setDeleteTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'The expense could not be deleted.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex w-fit gap-1 rounded-full border border-gray-100 bg-white p-1" role="group" aria-label="Period">
        {PERIODS.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={period === option.id}
            onClick={() => {
              setPeriod(option.id);
              setPage(1);
            }}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              period === option.id ? 'bg-purple-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-gray-200 bg-white px-4 py-3">
            <p className="text-xs font-medium text-gray-500">{tile.label}</p>
            <p
              className={`mt-1 text-base sm:text-lg font-bold tabular-nums ${
                tile.tone === 'bad' ? 'text-red-600' : tile.tone === 'good' ? 'text-emerald-700' : 'text-gray-900'
              }`}
              title={formatMoney(tile.amount, currency)}
            >
              {formatMoneyCompact(tile.amount, currency)}
            </p>
            <p className="mt-0.5 text-[11px] text-gray-500">{tile.hint}</p>
          </div>
        ))}
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
          <p className="text-xs font-medium text-gray-500">Biggest Spend</p>
          <p className="mt-1 truncate text-base sm:text-lg font-bold text-gray-900">
            {biggest ? EXPENSE_CATEGORY_LABELS[biggest.category] : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-gray-500">
            {biggest ? formatMoney(biggest.amount, currency) : `Nothing spent ${periodLabel === 'all time' ? 'yet' : periodLabel}`}
          </p>
        </div>
      </div>

      {summary && summary.byCategory.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-4">
          <h3 className="text-sm font-semibold text-gray-800">Spending by Category</h3>
          <div className="mt-3 space-y-2.5">
            {summary.byCategory.map((row) => {
              const share = summary.spent > 0 ? (row.amount / summary.spent) * 100 : 0;
              return (
                <div key={row.category} className="grid grid-cols-[9rem_1fr_auto] items-center gap-3 text-xs sm:grid-cols-[12rem_1fr_auto]">
                  <span className="truncate text-gray-700">{EXPENSE_CATEGORY_LABELS[row.category]}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-gray-100">
                    <span className="block h-full rounded-full bg-purple-500" style={{ width: `${Math.max(share, 1)}%` }} />
                  </span>
                  <span className="whitespace-nowrap font-semibold tabular-nums text-gray-800">
                    {formatMoney(row.amount, currency)}
                    <span className="ml-1.5 font-normal text-gray-500">{share < 1 ? '<1' : Math.round(share)}%</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-4 py-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">Expenses</h3>
            <p className="mt-1 text-xs text-gray-500">Money the school spent. Record each payment the day it was made.</p>
          </div>
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--krakye-purple-deep)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Expense
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-b border-gray-200 px-4 py-4">
          <label className="flex items-center gap-2 text-xs text-gray-600">
            Category
            <StyledSelect
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as ExpenseCategory | '');
                setPage(1);
              }}
              className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
              aria-label="Category"
            >
              <option value="">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{EXPENSE_CATEGORY_LABELS[c]}</option>
              ))}
            </StyledSelect>
          </label>
          <label className="flex items-center gap-2 text-xs text-gray-600">
            Show
            <StyledSelect
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
              aria-label="Expenses per page"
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
                placeholder="Description, paid to or reference"
                className="w-60 rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs"
                aria-label="Search expenses"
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
                <th className="border border-gray-200 px-3 py-3 font-semibold">Date</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Category</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Description</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Paid To</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Amount</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Payment Method</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Reference</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Recorded By</th>
                <th className="border border-gray-200 px-3 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={10} className="border border-gray-200 px-4 py-10">
                    <Loader className="mx-auto" />
                  </td>
                </tr>
              ) : (data?.expenses.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={10} className="border border-gray-200 px-4 py-10 text-center text-gray-500">
                    {search || category
                      ? 'No expenses match your filter.'
                      : period === 'all'
                        ? 'No expenses recorded yet.'
                        : `No expenses recorded ${periodLabel}.`}
                  </td>
                </tr>
              ) : (
                data!.expenses.map((expense, index) => (
                  <tr key={expense._id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50/70'}>
                    <td className="border border-gray-200 px-3 py-3 text-gray-700">{(page - 1) * pageSize + index + 1}</td>
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-3 text-gray-700">{formatDay(expense.spentOn)}</td>
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-3 text-gray-700">
                      {EXPENSE_CATEGORY_LABELS[expense.category]}
                    </td>
                    <td className="border border-gray-200 px-3 py-3 font-medium text-gray-800">{expense.description}</td>
                    <td className="border border-gray-200 px-3 py-3 text-gray-700">{expense.paidTo || '—'}</td>
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-3 font-medium tabular-nums text-gray-800">
                      {formatMoney(expense.amount, expense.currency)}
                    </td>
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-3 text-gray-700">
                      {PAYMENT_METHOD_LABELS[expense.method]}
                    </td>
                    <td className="border border-gray-200 px-3 py-3 text-gray-700">{expense.reference || '—'}</td>
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-3 text-gray-700">{expense.recordedBy || '—'}</td>
                    <td className="border border-gray-200 px-3 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditing(expense)}
                          className="rounded-full p-1.5 text-gray-500 hover:bg-purple-50 hover:text-purple-700 cursor-pointer"
                          aria-label={`Edit ${expense.description}`}
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(expense)}
                          className="rounded-full p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          aria-label={`Delete ${expense.description}`}
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-gray-600">
          <span>
            Showing {total === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total} entries
            {(search || category) && total > 0 && ` · ${formatMoney(data?.listAmount ?? 0, currency)} in total`}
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

      {editing && (
        <ExpenseModal
          expense={editing === 'new' ? null : editing}
          currency={currency}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete this expense?"
        description={
          deleteTarget
            ? `${deleteTarget.description}, ${formatMoney(deleteTarget.amount, deleteTarget.currency)} on ${formatDay(deleteTarget.spentOn)}. It will be removed from the totals.`
            : ''
        }
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

function ExpenseModal({
  expense,
  currency,
  onClose,
  onSaved,
}: {
  expense: Expense | null;
  currency: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const today = getTodayYmd();
  const [category, setCategory] = useState<ExpenseCategory | ''>(expense?.category ?? '');
  const [description, setDescription] = useState(expense?.description ?? '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? today);
  const [paidTo, setPaidTo] = useState(expense?.paidTo ?? '');
  const [method, setMethod] = useState<PaymentMethod>(expense?.method ?? 'cash');
  const [reference, setReference] = useState(expense?.reference ?? '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const value = Number(amount);
  const ready = category !== '' && description.trim() !== '' && value > 0 && spentOn !== '';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = getAccessToken();
    if (!token || !ready) return;
    setSaving(true);
    setFormError(null);
    const payload = {
      category: category as ExpenseCategory,
      description: description.trim(),
      amount: Math.round(value * 100) / 100,
      spentOn,
      method,
      paidTo: paidTo.trim(),
      reference: reference.trim(),
    };
    try {
      if (expense) await updateExpense(token, expense._id, payload);
      else await createExpense(token, payload);
      toast.success(expense ? 'Expense updated.' : 'Expense recorded.');
      onSaved();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'The expense could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm';
  const labelClass = 'block text-xs font-semibold text-[var(--krakye-text)] mb-1';

  return (
    <Modal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={handleSubmit}
      icon={Receipt}
      size="lg"
      title={expense ? 'Edit Expense' : 'Record Expense'}
      subtitle="What was bought or paid for, how much, and when."
      footer={
        <>
          <ModalCancel onClick={onClose} disabled={saving} />
          <ModalAction disabled={saving || !ready}>{saving ? 'Saving...' : expense ? 'Save' : 'Record'}</ModalAction>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="expense-category">Category</label>
          <StyledSelect
            id="expense-category"
            required
            value={category}
            onChange={(event) => setCategory(event.target.value as ExpenseCategory)}
            className={inputClass}
          >
            <option value="" disabled>Choose a category</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{EXPENSE_CATEGORY_LABELS[c]}</option>
            ))}
          </StyledSelect>
        </div>
        <div>
          <label className={labelClass} htmlFor="expense-date">Date</label>
          <DatePicker id="expense-date" value={spentOn} onChange={setSpentOn} maxDate={today} required />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="expense-description">Description</label>
          <input
            id="expense-description"
            required
            maxLength={200}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="e.g. Electricity for March"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="expense-amount">Amount ({currency})</label>
          <input
            id="expense-amount"
            required
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={`${inputClass} tabular-nums`}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="expense-paid-to">Paid To (Optional)</label>
          <input
            id="expense-paid-to"
            maxLength={120}
            value={paidTo}
            onChange={(event) => setPaidTo(event.target.value)}
            placeholder="A shop, person or company"
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-2">
          <ChoiceChips
            label="Payment Method"
            options={METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))}
            value={method}
            onChange={setMethod}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="expense-reference">Reference (Optional)</label>
          <input
            id="expense-reference"
            maxLength={80}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Receipt, invoice or transaction number"
            className={inputClass}
          />
        </div>
        {formError && (
          <p className="sm:col-span-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>
        )}
      </div>
    </Modal>
  );
}

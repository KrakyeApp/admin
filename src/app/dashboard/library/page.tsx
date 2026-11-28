'use client';

import { BookMarked, CheckCircle2, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DatePicker } from '@/components/date-picker';
import {
  ApiClientError,
  borrowLibraryBook,
  createLibraryBook,
  deleteLibraryBook,
  getLibraryBooks,
  getLibraryLoans,
  getStudents,
  returnLibraryBook,
  type LibraryBook,
  type LibraryLoan,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export default function LibraryPage() {
  const [tab, setTab] = useState<'books' | 'loans'>('books');
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loans, setLoans] = useState<LibraryLoan[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add book
  const [showBookForm, setShowBookForm] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [category, setCategory] = useState('');
  const [totalCopies, setTotalCopies] = useState(1);

  // Borrow book
  const [showBorrowForm, setShowBorrowForm] = useState(false);
  const [borrowBookId, setBorrowBookId] = useState('');
  const [borrowStudentId, setBorrowStudentId] = useState('');
  const [dueDate, setDueDate] = useState('');

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [bRes, lRes, sRes] = await Promise.all([
        getLibraryBooks(token),
        getLibraryLoans(token),
        getStudents(token),
      ]);
      setBooks(bRes.books);
      setLoans(lRes.loans);
      setStudents(sRes.students);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load library');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function handleAddBook(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    try {
      await createLibraryBook(token, {
        title: title.trim(),
        author: author.trim(),
        isbn: isbn.trim() || undefined,
        category: category.trim() || undefined,
        totalCopies,
      });
      setTitle('');
      setAuthor('');
      setIsbn('');
      setCategory('');
      setTotalCopies(1);
      setShowBookForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add book');
    }
  }

  async function handleBorrow(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !borrowBookId || !borrowStudentId || !dueDate) return;
    setError(null);
    try {
      await borrowLibraryBook(token, {
        bookId: borrowBookId,
        studentId: borrowStudentId,
        dueDate,
      });
      setBorrowBookId('');
      setBorrowStudentId('');
      setDueDate('');
      setShowBorrowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to borrow book');
    }
  }

  async function handleReturn(loanId: string) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await returnLibraryBook(token, loanId);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to return book');
    }
  }

  async function handleDeleteBook(bookId: string) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await deleteLibraryBook(token, bookId);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete book');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <BookMarked className="w-3.5 h-3.5" />
              School Library
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Library</h1>
            <p className="text-sm text-white/80">
              Manage book inventory and student borrowing records.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowBorrowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 text-white border border-white/20 text-xs font-semibold cursor-pointer"
            >
              {showBorrowForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              Issue Book
            </button>
            <button
              type="button"
              onClick={() => setShowBookForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[var(--krakye-purple)] text-xs font-bold cursor-pointer"
            >
              {showBookForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showBookForm ? 'Close' : 'Add Book'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showBookForm && (
        <form
          onSubmit={handleAddBook}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-5 gap-4 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Book Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Author</label>
            <input
              required
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Copies</label>
            <input
              type="number"
              min={1}
              required
              value={totalCopies}
              onChange={(e) => setTotalCopies(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBookForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Save Book
            </button>
          </div>
        </form>
      )}

      {showBorrowForm && (
        <form
          onSubmit={handleBorrow}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Book</label>
            <select
              required
              value={borrowBookId}
              onChange={(e) => setBorrowBookId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose book...</option>
              {books
                .filter((b) => b.availableCopies > 0)
                .map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.title} ({b.availableCopies} avail)
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Student</label>
            <select
              required
              value={borrowStudentId}
              onChange={(e) => setBorrowStudentId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose student...</option>
              {students.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.firstName} {s.lastName} ({s.studentNumber})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Due Date</label>
            <DatePicker value={dueDate} onChange={setDueDate} required />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBorrowForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Issue Loan
            </button>
          </div>
        </form>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('books')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
            tab === 'books'
              ? 'bg-[var(--krakye-purple)] text-white'
              : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)]'
          }`}
        >
          Catalog ({books.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('loans')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
            tab === 'loans'
              ? 'bg-[var(--krakye-purple)] text-white'
              : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)]'
          }`}
        >
          Loans ({loans.length})
        </button>
      </div>

      {loading ? (
        <div className="h-40 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      ) : tab === 'books' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {books.map((b) => (
            <div
              key={b._id}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-[var(--krakye-text)]">{b.title}</p>
                <p className="text-xs text-[var(--krakye-muted)]">{b.author}</p>
                <p className="text-xs font-semibold text-[var(--krakye-purple)] mt-2">
                  {b.availableCopies} / {b.totalCopies} available
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDeleteBook(b._id)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-gray-100">
          {loans.map((l) => {
            const bookTitle = typeof l.bookId === 'object' ? l.bookId.title : l.bookId;
            const st = typeof l.studentId === 'object' ? l.studentId : null;
            return (
              <div key={l._id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">{bookTitle}</p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {st ? (
                      <Link
                        href={`/dashboard/people/students/${st._id}`}
                        className="text-[var(--krakye-purple)] hover:underline font-semibold"
                      >
                        {st.firstName} {st.lastName}
                      </Link>
                    ) : (
                      String(l.studentId)
                    )}{' '}
                    · Due {new Date(l.dueDate).toLocaleDateString()}
                  </p>
                </div>
                {l.status === 'returned' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Returned
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleReturn(l._id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Mark Returned
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

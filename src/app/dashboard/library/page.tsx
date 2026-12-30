'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  BookMarked,
  CheckCircle2,
  ImagePlus,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
  updateLibraryBook,
  uploadImage,
  type LibraryBook,
  type LibraryLoan,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { useClassRosterOptions } from '@/hooks/use-class-roster';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';
import { ListSkeleton } from '@/components/loading-states';

export default function LibraryPage() {
  const [tab, setTab] = useState<'books' | 'loans'>('books');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loans, setLoans] = useState<LibraryLoan[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit book
  const [showBookForm, setShowBookForm] = useState(false);
  const [editingBook, setEditingBook] = useState<LibraryBook | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [category, setCategory] = useState('');
  const [totalCopies, setTotalCopies] = useState(1);
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverImagePreview, setCoverImagePreview] = useState<string | null>(null);
  const [coverImageInputKey, setCoverImageInputKey] = useState(0);
  const [savingBook, setSavingBook] = useState(false);

  // Borrow book
  const [showBorrowForm, setShowBorrowForm] = useState(false);
  const [borrowBookId, setBorrowBookId] = useState('');
  const [borrowStudentId, setBorrowStudentId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const {
    classes: studentClasses,
    classSectionId: borrowClassId,
    setClassSectionId: setBorrowClassId,
    students: classStudents,
    loadingClasses,
    loadingStudents: loadingClassStudents,
    error: classRosterError,
  } = useClassRosterOptions();
  const availableBooks = books.filter((book) => book.availableCopies > 0);

  const filteredBooks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return books;
    return books.filter(
      (b) =>
        b.title.toLowerCase().includes(query) ||
        b.author.toLowerCase().includes(query) ||
        (b.category && b.category.toLowerCase().includes(query)) ||
        (b.isbn && b.isbn.toLowerCase().includes(query)),
    );
  }, [books, searchQuery]);

  const filteredLoans = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return loans;
    return loans.filter((l) => {
      const bookTitle = typeof l.bookId === 'object' ? l.bookId.title : l.bookId;
      const studentName =
        typeof l.studentId === 'object'
          ? `${l.studentId.firstName} ${l.studentId.lastName} ${l.studentId.studentNumber}`
          : String(l.studentId);
      return (
        bookTitle.toLowerCase().includes(query) ||
        studentName.toLowerCase().includes(query)
      );
    });
  }, [loans, searchQuery]);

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

  useEffect(() => {
    return () => {
      if (coverImagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(coverImagePreview);
      }
    };
  }, [coverImagePreview]);

  function openAddBookModal() {
    setEditingBook(null);
    setTitle('');
    setAuthor('');
    setIsbn('');
    setCategory('');
    setTotalCopies(1);
    setCoverImage(null);
    setCoverImagePreview(null);
    setCoverImageInputKey((k) => k + 1);
    setShowBookForm(true);
  }

  function openEditBookModal(book: LibraryBook) {
    setEditingBook(book);
    setTitle(book.title);
    setAuthor(book.author);
    setIsbn(book.isbn ?? '');
    setCategory(book.category ?? '');
    setTotalCopies(book.totalCopies);
    setCoverImage(null);
    setCoverImagePreview(book.imageUrl ?? null);
    setCoverImageInputKey((k) => k + 1);
    setShowBookForm(true);
  }

  async function handleSaveBook(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSavingBook(true);
    setError(null);
    try {
      const uploadedUrl = coverImage ? (await uploadImage(token, coverImage)).url : undefined;
      if (editingBook) {
        await updateLibraryBook(token, editingBook._id, {
          title: title.trim(),
          author: author.trim(),
          imageUrl: uploadedUrl ?? coverImagePreview ?? null,
          isbn: isbn.trim() || null,
          category: category.trim() || null,
          totalCopies,
        });
      } else {
        await createLibraryBook(token, {
          title: title.trim(),
          author: author.trim(),
          ...(uploadedUrl ? { imageUrl: uploadedUrl } : {}),
          isbn: isbn.trim() || undefined,
          category: category.trim() || undefined,
          totalCopies,
        });
      }
      setEditingBook(null);
      setTitle('');
      setAuthor('');
      setIsbn('');
      setCategory('');
      setTotalCopies(1);
      setCoverImage(null);
      setCoverImagePreview(null);
      setCoverImageInputKey((k) => k + 1);
      setShowBookForm(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save book');
    } finally {
      setSavingBook(false);
    }
  }

  async function handleBorrow(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !borrowBookId || !borrowClassId || !borrowStudentId || !dueDate) return;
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
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to borrow book');
    }
  }

  async function handleReturn(loanId: string) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await returnLibraryBook(token, loanId);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to return book');
    }
  }

  async function handleDeleteBook(bookId: string) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await deleteLibraryBook(token, bookId);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete book');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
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
              disabled={availableBooks.length === 0}
              onClick={() => setShowBorrowForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-text)] border border-[var(--krakye-border)] text-xs font-semibold cursor-pointer transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4 text-[var(--krakye-purple)]" />
              Loan Book
            </button>
            <button
              type="button"
              onClick={openAddBookModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold cursor-pointer transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Add Book
            </button>
          </div>
        </div>

  <BrandBannerIllustration />
</div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showBookForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-book-modal-title"
          onClick={() => setShowBookForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSaveBook}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="add-book-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  {editingBook ? 'Edit Book' : 'Add Book'}
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {editingBook
                    ? 'Update book details, copies, or cover image.'
                    : 'Add a new book title to the school library catalog.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBookForm(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Book Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Things Fall Apart"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Author</label>
                <input
                  required
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="e.g. Chinua Achebe"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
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
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category (optional)</label>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Literature"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">ISBN (optional)</label>
                <input
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="e.g. 978-0385474542"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <span className="block text-xs font-semibold">Book Cover (optional)</span>
                <input
                  id="book-cover-upload"
                  key={coverImageInputKey}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/svg+xml"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0] ?? null;
                    setCoverImage(file);
                    setCoverImagePreview(file ? URL.createObjectURL(file) : null);
                  }}
                  className="peer sr-only"
                />
                <div className="flex items-center gap-4">
                  <label
                    htmlFor="book-cover-upload"
                    className="relative flex h-28 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--krakye-border)] bg-[#faf9fc] hover:border-[var(--krakye-purple)] hover:bg-purple-50/40 transition"
                  >
                    {coverImagePreview ? (
                      <Image
                        src={coverImagePreview}
                        alt="Book cover preview"
                        fill
                        unoptimized={!canOptimizeImage(coverImagePreview)}
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-[var(--krakye-purple)]" />
                    )}
                  </label>
                  <div className="space-y-1.5 text-xs">
                    <label
                      htmlFor="book-cover-upload"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] bg-white px-3.5 py-1.5 font-semibold text-[var(--krakye-text)] hover:bg-gray-50 cursor-pointer transition"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--krakye-purple)]" />
                      {coverImagePreview ? 'Change cover' : 'Upload cover'}
                    </label>
                    {coverImagePreview ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCoverImage(null);
                          setCoverImagePreview(null);
                          setCoverImageInputKey((k) => k + 1);
                        }}
                        className="block text-[11px] font-medium text-[var(--krakye-muted)] underline hover:text-red-600 cursor-pointer"
                      >
                        Remove cover
                      </button>
                    ) : (
                      <p className="text-[11px] text-[var(--krakye-muted)]">
                        PNG, JPG, or WebP portrait cover recommended.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBookForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBook}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {savingBook ? 'Saving...' : 'Save Book'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showBorrowForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="loan-book-modal-title"
          onClick={() => setShowBorrowForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleBorrow}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="loan-book-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Loan Book
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Issue an available library book to a student.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBorrowForm(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Book</label>
                <StyledSelect
                  required
                  disabled={availableBooks.length === 0}
                  value={borrowBookId}
                  onChange={(e) => setBorrowBookId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">{availableBooks.length ? 'Choose book...' : 'No books available'}</option>
                  {availableBooks.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.title} ({b.availableCopies} avail)
                    </option>
                  ))}
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Class</label>
                <StyledSelect
                  required
                  value={borrowClassId}
                  onChange={(e) => {
                    setBorrowClassId(e.target.value);
                    setBorrowStudentId('');
                  }}
                  disabled={loadingClasses || studentClasses.length === 0}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white disabled:opacity-60"
                >
                  <option value="">
                    {loadingClasses ? 'Loading classes...' : studentClasses.length ? 'Choose class...' : 'No classes available'}
                  </option>
                  {studentClasses.map((classSection) => (
                    <option key={classSection._id} value={classSection._id}>{classSection.name}</option>
                  ))}
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Student</label>
                <StyledSelect
                  required
                  disabled={!borrowClassId || loadingClassStudents}
                  value={borrowStudentId}
                  onChange={(e) => setBorrowStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white disabled:opacity-60"
                >
                  <option value="">
                    {!borrowClassId ? 'Choose a class first...' : loadingClassStudents ? 'Loading students...' : classStudents.length ? 'Choose student...' : 'No enrolled students'}
                  </option>
                  {classStudents.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.firstName} {s.lastName} ({s.studentNumber})
                    </option>
                  ))}
                </StyledSelect>
              </div>
              {classRosterError ? <p className="sm:col-span-2 text-xs text-red-600">{classRosterError}</p> : null}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Due Date</label>
                <DatePicker value={dueDate} onChange={setDueDate} required />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBorrowForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!availableBooks.length || !borrowClassId || !borrowStudentId || !dueDate}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Issue Loan
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('books')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
              tab === 'books'
                ? 'bg-[var(--krakye-purple)] text-white'
                : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
            }`}
          >
            Catalog ({books.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('loans')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
              tab === 'loans'
                ? 'bg-[var(--krakye-purple)] text-white'
                : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
            }`}
          >
            Loans ({loans.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--krakye-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tab === 'books' ? 'Search books, author, ISBN...' : 'Search loans...'}
              className="w-full rounded-full border border-[var(--krakye-border)] bg-white pl-9 pr-4 py-2 text-xs text-[var(--krakye-text)] placeholder:text-[var(--krakye-muted)] focus:outline-none focus:border-[var(--krakye-purple)]"
            />
          </div>

          {tab === 'books' && (
            <div className="inline-flex items-center rounded-full border border-[var(--krakye-border)] bg-white p-1">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                title="Grid view"
                className={`p-1.5 rounded-full transition cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[var(--krakye-purple)] text-white'
                    : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                title="List view"
                className={`p-1.5 rounded-full transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[var(--krakye-purple)] text-white'
                    : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <ListSkeleton view={viewMode} label="Loading the library..." />
      ) : tab === 'books' ? (
        filteredBooks.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-10 text-center space-y-2">
            <BookMarked className="w-8 h-8 text-[var(--krakye-purple)] mx-auto" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              {searchQuery.trim() ? 'No matching books found' : 'No books in the catalog yet'}
            </p>
            <p className="text-xs text-[var(--krakye-muted)]">
              {searchQuery.trim()
                ? 'Try searching with a different title, author, category, or ISBN.'
                : 'Click Add Book to add your first title.'}
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {filteredBooks.map((b) => (
              <div
                key={b._id}
                className="group relative aspect-[4/5] w-full rounded-2xl overflow-hidden bg-white border border-[var(--krakye-border)] shadow-sm hover:shadow-md transition-shadow"
              >
                {b.imageUrl ? (
                  <Image
                    src={b.imageUrl}
                    alt={`${b.title} cover`}
                    fill
                    unoptimized={!canOptimizeImage(b.imageUrl)}
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 16vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-purple-100 via-indigo-50 to-purple-50 flex items-center justify-center">
                    <div className="flex flex-col items-center gap-1.5 text-center px-3">
                      <div className="h-12 w-12 rounded-2xl bg-white/90 border border-purple-200/70 shadow-xs flex items-center justify-center">
                        <BookMarked className="w-6 h-6 text-[var(--krakye-purple)]" />
                      </div>
                    </div>
                  </div>
                )}

                <span
                  className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold shadow-xs ${
                    b.availableCopies > 0
                      ? 'bg-emerald-500/95 text-white'
                      : 'bg-rose-500/95 text-white'
                  }`}
                >
                  {b.availableCopies > 0 ? `${b.availableCopies} in stock` : 'Out of stock'}
                </span>

                <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition">
                  <button
                    type="button"
                    onClick={() => openEditBookModal(b)}
                    aria-label={`Edit ${b.title}`}
                    className="p-1.5 rounded-full bg-white/90 text-gray-600 hover:text-[var(--krakye-purple)] shadow-xs cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBook(b._id)}
                    aria-label={`Delete ${b.title}`}
                    className="p-1.5 rounded-full bg-white/90 text-gray-600 hover:text-red-600 shadow-xs cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 pt-10">
                  <p
                    title={b.title}
                    className="text-xs font-bold text-white line-clamp-2 leading-snug"
                  >
                    {b.title}
                  </p>
                  <p className="text-[11px] text-white/80 truncate mt-0.5">{b.author}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Book</th>
                    <th className="px-4 py-3 font-semibold">Author</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">ISBN</th>
                    <th className="px-4 py-3 font-semibold">Stock</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredBooks.map((b) => (
                    <tr key={b._id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="relative h-11 w-8 shrink-0 rounded-md overflow-hidden border border-[var(--krakye-border)] bg-purple-50 flex items-center justify-center">
                            {b.imageUrl ? (
                              <Image
                                src={b.imageUrl}
                                alt={`${b.title} cover`}
                                fill
                                unoptimized={!canOptimizeImage(b.imageUrl)}
                                sizes="32px"
                                className="object-cover"
                              />
                            ) : (
                              <BookMarked className="w-3.5 h-3.5 text-[var(--krakye-purple)]" />
                            )}
                          </div>
                          <span className="font-semibold text-[var(--krakye-text)] line-clamp-1">
                            {b.title}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {b.author}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {b.category || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {b.isbn || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            b.availableCopies > 0
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {b.availableCopies > 0
                            ? `${b.availableCopies} / ${b.totalCopies} in stock`
                            : 'Out of stock'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditBookModal(b)}
                            aria-label={`Edit ${b.title}`}
                            className="p-1.5 rounded-full text-gray-500 hover:bg-purple-50 hover:text-[var(--krakye-purple)] cursor-pointer transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteBook(b._id)}
                            aria-label={`Delete ${b.title}`}
                            className="p-1.5 rounded-full text-gray-500 hover:bg-red-50 hover:text-red-600 cursor-pointer transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : filteredLoans.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-10 text-center space-y-2">
          <BookMarked className="w-8 h-8 text-[var(--krakye-purple)] mx-auto" />
          <p className="text-sm font-semibold text-[var(--krakye-text)]">
            {searchQuery.trim() ? 'No matching loans found' : 'No book loans recorded yet'}
          </p>
          <p className="text-xs text-[var(--krakye-muted)]">
            {searchQuery.trim()
              ? 'Try searching with a different book title or student name.'
              : 'Click Loan Book to issue a book to a student.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Book</th>
                  <th className="px-4 py-3 font-semibold">Author</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Borrowed</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredLoans.map((l) => {
                  const bookTitle = typeof l.bookId === 'object' ? l.bookId.title : l.bookId;
                  const bookAuthor = typeof l.bookId === 'object' ? l.bookId.author : null;
                  const st = typeof l.studentId === 'object' ? l.studentId : null;
                  const isOverdue = l.status === 'overdue';
                  return (
                    <tr key={l._id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3 font-semibold text-[var(--krakye-text)]">
                        {bookTitle}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {bookAuthor || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {st ? (
                          <Link
                            href={`/dashboard/people/students/${st._id}`}
                            className="text-[var(--krakye-purple)] hover:underline font-semibold"
                          >
                            {st.firstName} {st.lastName}
                          </Link>
                        ) : (
                          <span className="text-[var(--krakye-muted)]">{String(l.studentId)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {new Date(l.borrowedAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {new Date(l.dueDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {l.status === 'returned' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> Returned
                          </span>
                        ) : isOverdue ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold">
                            Overdue
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-semibold">
                            Borrowed
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {l.status === 'returned' ? (
                          <span className="text-xs text-[var(--krakye-muted)]">
                            {l.returnedAt ? new Date(l.returnedAt).toLocaleDateString() : '—'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleReturn(l._id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--krakye-tint)] hover:bg-purple-100 text-[var(--krakye-purple)] text-xs font-semibold cursor-pointer transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Mark Returned
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

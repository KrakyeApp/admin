'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  File,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileType2,
  Image,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  ApiClientError,
  createDocumentRecord,
  deleteDocumentRecord,
  getDocuments,
  getMembers,
  getStudents,
  uploadDocument,
  verifyDocumentRecord,
  type DocumentOwnerType,
  type DocumentRecord,
  type DocumentUploadResult,
  type SchoolMember,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { useClassRosterOptions } from '@/hooks/use-class-roster';

const CATEGORIES = [
  'Birth Certificate',
  'Academic Transcript',
  'Medical Record',
  'Admission Letter',
  'Staff Contract',
  'ID / Passport',
  'Guardian Consent',
  'Other',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function mimeIcon(mimeType?: string) {
  if (!mimeType) return <File className="w-4 h-4" />;
  if (mimeType.startsWith('image/')) return <Image className="w-4 h-4" />;
  if (mimeType === 'application/pdf') return <FileType2 className="w-4 h-4" />;
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType === 'text/csv')
    return <FileSpreadsheet className="w-4 h-4" />;
  return <FileText className="w-4 h-4" />;
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);

  // Form fields
  const [ownerType, setOwnerType] = useState<DocumentOwnerType>('student');
  const [ownerId, setOwnerId] = useState('');
  const {
    classes: studentClasses,
    classSectionId,
    setClassSectionId,
    students: classStudents,
    loadingClasses,
    loadingStudents: loadingClassStudents,
    error: classRosterError,
  } = useClassRosterOptions();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Birth Certificate');

  // Upload state
  const [file, setFile] = useState<File | null>(null);
  const [uploadResult, setUploadResult] = useState<DocumentUploadResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<'idle' | 'uploading' | 'done'>('idle');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [dRes, sRes, tRes] = await Promise.all([
        getDocuments(token),
        getStudents(token),
        getMembers(token, 'teacher'),
      ]);
      setDocuments(dRes.documents);
      setStudents(sRes.students);
      setTeachers(tRes.members);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  function resetForm() {
    setOwnerType('student');
    setOwnerId('');
    setTitle('');
    setCategory('Birth Certificate');
    setFile(null);
    setUploadResult(null);
    setUploadProgress('idle');
    setUploadError(null);
    setShowForm(false);
  }

  async function handleFileSelect(selected: File) {
    setFile(selected);
    setUploadResult(null);
    setUploadError(null);
    setUploadProgress('uploading');
    setUploading(true);

    // Auto-fill title from filename if empty
    if (!title) {
      setTitle(selected.name.replace(/\.[^.]+$/, ''));
    }

    const token = getAccessToken();
    if (!token) return;

    try {
      const result = await uploadDocument(token, selected);
      setUploadResult(result);
      setUploadProgress('done');
    } catch (err) {
      setUploadError(err instanceof ApiClientError ? err.message : 'Upload failed. Try again.');
      setUploadProgress('idle');
      setFile(null);
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) void handleFileSelect(dropped);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!uploadResult || (ownerType === 'student' && (!classSectionId || !ownerId))) return;

    const token = getAccessToken();
    if (!token) return;

    setError(null);
    setSubmitting(true);
    try {
      await createDocumentRecord(token, {
        ownerType,
        ownerId: ownerId || undefined,
        title: title.trim(),
        category: category.trim(),
        fileUrl: uploadResult.url,
        publicId: uploadResult.publicId,
        originalName: uploadResult.originalName,
        mimeType: uploadResult.mimeType,
        sizeBytes: uploadResult.sizeBytes,
      });
      resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save document');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <FileCheck2 className="w-3.5 h-3.5" />
              Document Repository
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Documents</h1>
            <p className="text-sm text-white/80">
              Upload, categorize, and verify student, staff, and school documents.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (showForm ? resetForm() : setShowForm(true))}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold cursor-pointer self-start sm:self-auto transition shadow-sm"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? 'Close' : 'Upload Document'}
          </button>
        </div>

  <BrandBannerIllustration />
</div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
          {error}
        </div>
      )}

      {/* Upload form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-[var(--krakye-surface)] border border-[var(--krakye-border)] p-6 space-y-5"
        >
          <h2 className="text-sm font-bold text-[var(--krakye-text)]">New Document</h2>

          {/* File drop zone */}
          <div>
            <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-2">
              File <span className="text-red-500">*</span>
            </label>

            {uploadProgress === 'done' && uploadResult ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-emerald-800 truncate">
                    {uploadResult.originalName}
                  </p>
                  <p className="text-xs text-emerald-600">
                    {formatBytes(uploadResult.sizeBytes)} · uploaded successfully
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setUploadResult(null);
                    setUploadProgress('idle');
                  }}
                  className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
                  aria-label="Remove file"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => !uploading && fileInputRef.current?.click()}
                className={`relative rounded-2xl border-2 border-dashed transition cursor-pointer ${
                  isDragging
                    ? 'border-[var(--krakye-purple)] bg-[var(--krakye-tint)]'
                    : 'border-[var(--krakye-border)] hover:border-[var(--krakye-purple)]/50 hover:bg-[var(--krakye-tint)]/40'
                } ${uploading ? 'pointer-events-none opacity-70' : ''} p-8 text-center`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleFileSelect(f);
                  }}
                />

                {uploading ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="w-8 h-8 text-[var(--krakye-purple)] animate-spin" />
                    <p className="text-sm font-medium text-[var(--krakye-text)]">
                      Uploading {file?.name}...
                    </p>
                    <p className="text-xs text-[var(--krakye-muted)]">
                      Large files may take a moment on Cloudinary free tier.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <Upload className="w-8 h-8 text-[var(--krakye-purple)]/60" />
                    <p className="text-sm font-semibold text-[var(--krakye-text)]">
                      Drop a file here or click to browse
                    </p>
                    <p className="text-xs text-[var(--krakye-muted)]">
                      PDF, Word, Excel, PowerPoint, text, CSV, JPEG, PNG, WebP · Max 10 MB
                    </p>
                    <p className="text-[11px] text-amber-600 mt-1">
                      Note: Cloudinary free plan may reject files above ~10 MB or certain formats.
                    </p>
                  </div>
                )}
              </div>
            )}

            {uploadError && (
              <div className="mt-2 flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                {uploadError}
              </div>
            )}
          </div>

          {/* Metadata fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                Owner Type
              </label>
              <StyledSelect
                value={ownerType}
                onChange={(e) => {
                  setOwnerType(e.target.value as DocumentOwnerType);
                  setOwnerId('');
                  setClassSectionId('');
                }}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2.5 text-sm bg-[var(--krakye-tint)]/40 focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
              >
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
                <option value="school">School</option>
              </StyledSelect>
            </div>

            {ownerType === 'student' && (
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                  Class <span className="text-red-500">*</span>
                </label>
                <StyledSelect
                  required
                  value={classSectionId}
                  onChange={(e) => {
                    setClassSectionId(e.target.value);
                    setOwnerId('');
                  }}
                  disabled={loadingClasses || studentClasses.length === 0}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2.5 text-sm bg-[var(--krakye-tint)]/40 disabled:opacity-60"
                >
                  <option value="">
                    {loadingClasses ? 'Loading classes...' : studentClasses.length ? 'Choose class...' : 'No classes available'}
                  </option>
                  {studentClasses.map((classSection) => (
                    <option key={classSection._id} value={classSection._id}>{classSection.name}</option>
                  ))}
                </StyledSelect>
              </div>
            )}

            {ownerType !== 'school' && (
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                  Person {ownerType === 'student' ? <span className="text-red-500">*</span> : <span className="font-normal text-[var(--krakye-muted)]">(optional)</span>}
                </label>
                <StyledSelect
                  required={ownerType === 'student'}
                  disabled={ownerType === 'student' && (!classSectionId || loadingClassStudents)}
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2.5 text-sm bg-[var(--krakye-tint)]/40 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                >
                  <option value="">
                    {ownerType === 'student'
                      ? !classSectionId ? 'Choose a class first...' : loadingClassStudents ? 'Loading students...' : classStudents.length ? 'Select student...' : 'No enrolled students'
                      : 'Select person...'}
                  </option>
                  {ownerType === 'student'
                    ? classStudents.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.firstName} {s.lastName}
                        </option>
                      ))
                    : teachers.map((t) => (
                        <option key={t.userId} value={t.userId}>
                          {t.firstName} {t.lastName}
                        </option>
                      ))}
                </StyledSelect>
              </div>
            )}
            {ownerType === 'student' && classRosterError ? (
              <p className="sm:col-span-2 text-xs text-red-600">{classRosterError}</p>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. John's Birth Certificate"
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2.5 text-sm bg-[var(--krakye-tint)]/40 focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                Category <span className="text-red-500">*</span>
              </label>
              <StyledSelect
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2.5 text-sm bg-[var(--krakye-tint)]/40 focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </StyledSelect>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!uploadResult || submitting}
              className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save Document'}
            </button>
            {!uploadResult && !uploading && (
              <span className="text-xs text-[var(--krakye-muted)]">Upload a file first</span>
            )}
          </div>
        </form>
      )}

      {/* Documents list */}
      {loading ? (
        <div className="h-40 rounded-3xl bg-[var(--krakye-surface)] border border-[var(--krakye-border)] animate-pulse" />
      ) : documents.length === 0 ? (
        <div className="rounded-3xl bg-[var(--krakye-surface)] border border-dashed border-[var(--krakye-border)] p-14 text-center space-y-3">
          <FileCheck2 className="w-9 h-9 text-[var(--krakye-purple)]/50 mx-auto" />
          <p className="text-sm font-bold text-[var(--krakye-text)]">No documents yet</p>
          <p className="text-xs text-[var(--krakye-muted)]">
            Upload student certificates, staff contracts, or school records.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--krakye-surface)] border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]/60">
          {documents.map((doc) => (
            <div key={doc._id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--krakye-tint)] flex items-center justify-center text-[var(--krakye-purple)] shrink-0">
                  {mimeIcon(doc.mimeType)}
                </div>
                <div className="min-w-0">
                  <a
                    href={doc.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-bold text-[var(--krakye-purple)] hover:underline truncate block"
                  >
                    {doc.title}
                    <ExternalLink className="inline w-3 h-3 ml-1 opacity-60" />
                  </a>
                  <p className="text-xs text-[var(--krakye-muted)] capitalize truncate">
                    {doc.ownerType} · {doc.category}
                    {doc.originalName && ` · ${doc.originalName}`}
                    {doc.sizeBytes !== undefined && ` · ${formatBytes(doc.sizeBytes)}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void verifyDocumentRecord(
                      getAccessToken()!,
                      doc._id,
                      doc.status === 'verified' ? 'pending' : 'verified',
                    ).then(loadData)
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                    doc.status === 'verified'
                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {doc.status}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void deleteDocumentRecord(getAccessToken()!, doc._id).then(loadData)
                  }
                  className="p-1.5 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

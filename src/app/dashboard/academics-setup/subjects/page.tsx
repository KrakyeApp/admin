'use client';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import { BookOpen, LayoutGrid, List, Pencil, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import {
  ApiClientError,
  createSubject,
  deleteSubject,
  getSubjects,
  updateSubject,
  type Subject,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { ListSkeleton } from '@/components/loading-states';

interface SubjectTemplateItem {
  name: string;
  code: string;
  description?: string;
}

const CURRICULUM_TEMPLATES: Array<{
  id: string;
  label: string;
  description: string;
  items: SubjectTemplateItem[];
}> = [
  {
    id: 'ghana-nacca-basic',
    label: 'Ghana Basic & JHS (NaCCA)',
    description: 'Core and elective subjects for Primary 1–6 and JHS 1–3',
    items: [
      { name: 'Mathematics', code: 'MATH', description: 'Numeracy, algebra, geometry, and data' },
      { name: 'English Language', code: 'ENG', description: 'Reading, writing, grammar, and comprehension' },
      { name: 'Science', code: 'SCI', description: 'Integrated natural and physical sciences' },
      { name: 'Social Studies', code: 'SOC', description: 'Civics, history, geography, and society' },
      { name: 'Computing', code: 'ICT', description: 'Digital literacy and computing fundamentals' },
      { name: 'Religious & Moral Education', code: 'RME', description: 'Ethics, values, and religious studies' },
      { name: 'Creative Arts & Design', code: 'CAD', description: 'Visual arts, music, dance, and design' },
      { name: 'Ghanaian Language', code: 'GHL', description: 'Local language literacy and culture' },
      { name: 'Career Technology', code: 'CTECH', description: 'Pre-technical skills and home economics' },
      { name: 'Physical & Health Education', code: 'PHE', description: 'Physical fitness and health' },
      { name: 'Our World Our People', code: 'OWOP', description: 'Integrated civic, environmental, and moral learning' },
      { name: 'French', code: 'FRE', description: 'French language communication' },
    ],
  },
  {
    id: 'ghana-early-years',
    label: 'Ghana Early Years (Nursery & KG)',
    description: 'Foundational learning areas for Nursery 1–2 and KG 1–2',
    items: [
      { name: 'Language & Literacy', code: 'LIT', description: 'Phonics, storytelling, and early reading' },
      { name: 'Numeracy', code: 'NUM', description: 'Counting, shapes, and early number sense' },
      { name: 'Our World Our People', code: 'OWOP', description: 'Social, environmental, and personal awareness' },
      { name: 'Creative Arts', code: 'CART', description: 'Drawing, songs, rhythm, and crafts' },
      { name: 'Psychomotor & Physical Play', code: 'PLAY', description: 'Gross and fine motor coordination' },
    ],
  },
  {
    id: 'ghana-shs-core',
    label: 'Ghana Senior High (SHS Core)',
    description: 'Compulsory core subjects for SHS 1–3',
    items: [
      { name: 'Core Mathematics', code: 'CMATH', description: 'SHS core mathematics curriculum' },
      { name: 'English Language', code: 'ENG', description: 'SHS core English language and literature' },
      { name: 'Integrated Science', code: 'ISCI', description: 'Biology, chemistry, physics, and agriculture' },
      { name: 'Social Studies', code: 'SOC', description: 'National development, governance, and society' },
    ],
  },
  {
    id: 'british-cambridge',
    label: 'British / Cambridge',
    description: 'Standard Primary and Secondary Cambridge subjects',
    items: [
      { name: 'Mathematics', code: 'MATH' },
      { name: 'English', code: 'ENG' },
      { name: 'Science', code: 'SCI' },
      { name: 'Computing', code: 'COMP' },
      { name: 'History', code: 'HIST' },
      { name: 'Geography', code: 'GEOG' },
      { name: 'Art & Design', code: 'ART' },
      { name: 'Music', code: 'MUS' },
      { name: 'Physical Education', code: 'PE' },
      { name: 'Modern Foreign Languages', code: 'MFL' },
    ],
  },
  {
    id: 'international-k12',
    label: 'International K–12',
    description: 'Core K–12 academic subjects',
    items: [
      { name: 'Mathematics', code: 'MATH' },
      { name: 'English Language Arts', code: 'ELA' },
      { name: 'Science', code: 'SCI' },
      { name: 'Social Studies', code: 'SOC' },
      { name: 'Computer Science', code: 'CS' },
      { name: 'Fine Arts', code: 'ARTS' },
      { name: 'Physical Education', code: 'PE' },
      { name: 'World Languages', code: 'LANG' },
    ],
  },
];

export default function SubjectsPage() {
  const router = useRouter();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);

  const [confirmDeleteSubject, setConfirmDeleteSubject] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSubjects = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const res = await getSubjects(token);
      setSubjects(res.subjects);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load subjects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadSubjects());
  }, [loadSubjects]);

  function openCreate() {
    setError(null);
    setEditingId(null);
    setName('');
    setCode('');
    setDescription('');
    setModalOpen(true);
  }

  function openEdit(subj: Subject) {
    setError(null);
    setEditingId(subj._id);
    setName(subj.name);
    setCode(subj.code);
    setDescription(subj.description ?? '');
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setSaving(true);

    try {
      if (editingId) {
        await updateSubject(token, editingId, {
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim() ? description.trim() : null,
        });
      } else {
        await createSubject(token, {
          name: name.trim(),
          code: code.trim().toUpperCase(),
          ...(description.trim() ? { description: description.trim() } : {}),
        });
      }
      setModalOpen(false);
      await loadSubjects();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : editingId
            ? 'Failed to update subject.'
            : 'Failed to create subject.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirmed() {
    if (!confirmDeleteSubject) return;
    const token = getAccessToken();
    if (!token) return;

    setError(null);
    setDeleting(true);
    try {
      await deleteSubject(token, confirmDeleteSubject._id);
      setConfirmDeleteSubject(null);
      await loadSubjects();
    } catch (err) {
      setConfirmDeleteSubject(null);
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete subject.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleImportCurriculum(templateId: string) {
    const token = getAccessToken();
    if (!token) return;
    const template = CURRICULUM_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;

    setError(null);
    setImportingId(templateId);

    try {
      const existingCodes = new Set(subjects.map((s) => s.code.toUpperCase()));
      for (const item of template.items) {
        if (existingCodes.has(item.code.toUpperCase())) continue;
        await createSubject(token, {
          name: item.name,
          code: item.code.toUpperCase(),
          ...(item.description ? { description: item.description } : {}),
        });
        existingCodes.add(item.code.toUpperCase());
      }
      setTemplateModalOpen(false);
      await loadSubjects();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to import curriculum.');
    } finally {
      setImportingId(null);
    }
  }

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...subjects].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.description && s.description.toLowerCase().includes(q)),
    );
  }, [subjects, searchQuery]);

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
<div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <BookOpen className="w-3.5 h-3.5" />
                Curriculum Subjects
              </span>
              {subjects.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {subjects.length} Subject{subjects.length === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Subjects</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Manage courses and learning areas taught across your school.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setTemplateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 text-xs font-semibold transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Import Curriculum
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Subject
            </button>
          </div>
        </div>

  <BrandBannerIllustration />
</div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="bg-[var(--krakye-surface)] rounded-3xl p-5 sm:p-6 border border-[var(--krakye-border)]/70 shadow-sm">
        {loading ? (
          <ListSkeleton view={viewMode} label="Loading subjects..." />
        ) : subjects.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <BookOpen className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">No subjects yet</p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1 mb-4">
              Import a standard curriculum or add subjects individually.
            </p>
            <button
              type="button"
              onClick={() => setTemplateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-tint)] hover:bg-[var(--krakye-purple)]/15 text-xs font-semibold text-[var(--krakye-purple)] transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Import Curriculum
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Toolbar: Search + Grid/List toggle */}
            <div className="flex items-center justify-between gap-3">
              <div className="relative min-w-0 flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search subjects by name or code..."
                  className="w-full pl-8.5 pr-3 py-2 bg-gray-50 border border-gray-200/80 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                />
              </div>

              <div className="inline-flex shrink-0 items-center p-1 rounded-xl bg-gray-100/90 border border-gray-200/70">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
              </div>
            </div>

            {filteredSubjects.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--krakye-muted)]">
                No subjects match &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2.5">
                {filteredSubjects.map((subj, idx) => (
                  <div key={subj._id} className="relative pl-4">
                    {/* Vertical Timeline Rail */}
                    <div className="absolute left-[11px] top-3 bottom-3 w-px bg-gray-200/80" />

                    <div className="group relative flex items-center gap-3 rounded-2xl px-3.5 py-3.5 bg-gray-100/75 hover:bg-white border border-transparent hover:border-[var(--krakye-purple)] hover:shadow-xs transition-all duration-150 cursor-pointer">
                      <Link
                        href={`/dashboard/academics-setup/subjects/${subj._id}`}
                        aria-label={`Open ${subj.name} subject`}
                        className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--krakye-purple)]"
                      />

                      {/* Timeline Node */}
                      <span className="relative z-10 pointer-events-none -ml-6.5 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ring-4 ring-[var(--krakye-surface)] bg-gray-200/90 text-gray-500 group-hover:bg-gradient-to-br group-hover:from-[var(--krakye-purple)] group-hover:to-violet-500 group-hover:text-white transition-all group-hover:scale-110">
                        {idx + 1}
                      </span>

                      <div className="relative z-10 pointer-events-none flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-700 group-hover:text-[var(--krakye-purple)] truncate transition">
                              {subj.name}
                            </p>
                            <span className="px-1.5 py-px rounded bg-gray-200/70 text-[9px] font-semibold text-gray-500 shrink-0 leading-tight">
                              {subj.code}
                            </span>
                          </div>

                          {/* Hover-reveal Edit & Delete */}
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEdit(subj)}
                              aria-label={`Edit ${subj.name}`}
                              className="pointer-events-auto p-1 rounded-full text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSubject(subj)}
                              aria-label={`Delete ${subj.name}`}
                              className="pointer-events-auto p-1 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {subj.description && (
                          <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5 truncate">
                            {subj.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* List View */
              <div className="rounded-2xl border border-gray-200/70 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                    <tr>
                      <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                      <th className="px-4 py-2.5 font-semibold">Subject</th>
                      <th className="px-4 py-2.5 font-semibold">Code</th>
                      <th className="px-4 py-2.5 font-semibold">Description</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredSubjects.map((subj, idx) => {
                      const href = `/dashboard/academics-setup/subjects/${subj._id}`;
                      return (
                        <tr
                          key={subj._id}
                          onClick={() => router.push(href)}
                          className="group bg-white hover:bg-[var(--krakye-tint)]/35 transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-3">
                            <span className="flex w-6 h-6 rounded-full bg-gray-100 group-hover:bg-[var(--krakye-purple)] text-gray-500 group-hover:text-white text-[11px] font-bold items-center justify-center transition-colors">
                              {idx + 1}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              href={href}
                              onClick={(e) => e.stopPropagation()}
                              className="whitespace-nowrap text-sm font-medium text-gray-800 group-hover:text-[var(--krakye-purple)] transition"
                            >
                              {subj.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <span className="whitespace-nowrap px-2 py-0.5 rounded-md bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold">
                              {subj.code}
                            </span>
                          </td>
                          <td className="max-w-[360px] px-4 py-3 text-xs text-[var(--krakye-muted)]">
                            <span className="line-clamp-2">{subj.description || '—'}</span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1 opacity-70 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEdit(subj);
                                }}
                                aria-label={`Edit ${subj.name}`}
                                className="p-1.5 rounded-full text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteSubject(subj);
                                }}
                                aria-label={`Delete ${subj.name}`}
                                className="p-1.5 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Create / Edit Subject Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editingId ? 'Edit Subject' : 'New Subject'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="subjectName" className="block text-xs font-semibold mb-1.5">
                  Subject Name
                </label>
                <input
                  id="subjectName"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Mathematics"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>

              <div>
                <label htmlFor="subjectCode" className="block text-xs font-semibold mb-1.5">
                  Subject Code
                </label>
                <input
                  id="subjectCode"
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. MATH101"
                  className="w-full px-3.5 py-2.5 text-sm uppercase rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="subjectDesc" className="block text-xs font-semibold mb-1.5">
                  Description (Optional)
                </label>
                <textarea
                  id="subjectDesc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short curriculum note..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Curriculum Modal */}
      {templateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Import Curriculum
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--krakye-muted)] mb-4">
              Select a curriculum to import its subjects. Any subject code that already exists in
              your school will be skipped.
            </p>

            <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {CURRICULUM_TEMPLATES.map((tpl) => {
                const isImporting = importingId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={importingId !== null}
                    onClick={() => void handleImportCurriculum(tpl.id)}
                    className="w-full text-left p-4 rounded-2xl bg-[var(--krakye-bg)]/60 hover:bg-[var(--krakye-tint)] border border-[var(--krakye-border)]/70 hover:border-[var(--krakye-purple)]/40 transition cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[var(--krakye-text)]">{tpl.label}</p>
                      <span className="text-[11px] font-semibold text-[var(--krakye-purple)] shrink-0">
                        {isImporting ? 'Importing...' : `${tpl.items.length} subjects`}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--krakye-muted)] mt-1">{tpl.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={confirmDeleteSubject !== null}
        title="Delete Subject"
        description={
          confirmDeleteSubject
            ? `Are you sure you want to delete "${confirmDeleteSubject.name}" (${confirmDeleteSubject.code})? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Subject"
        busy={deleting}
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setConfirmDeleteSubject(null)}
      />
    </div>
  );
}

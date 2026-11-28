'use client';

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Layers3,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import {
  ApiClientError,
  createGradeLevel,
  deleteGradeLevel,
  getGradeLevels,
  updateGradeLevel,
  type GradeLevel,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

interface GradeTemplateItem {
  name: string;
  code: string;
  order: number;
}

const GRADE_TEMPLATES: Array<{
  id: string;
  label: string;
  description: string;
  items: GradeTemplateItem[];
}> = [
  {
    id: 'ghana-basic-jhs',
    label: 'Ghana Basic (Nursery 1 – JHS 3)',
    description: 'Nursery 1–2, KG 1–2, Primary 1–6, and JHS 1–3',
    items: [
      { name: 'Nursery 1', code: 'N1', order: 1 },
      { name: 'Nursery 2', code: 'N2', order: 2 },
      { name: 'KG 1', code: 'KG1', order: 3 },
      { name: 'KG 2', code: 'KG2', order: 4 },
      { name: 'Primary 1', code: 'P1', order: 5 },
      { name: 'Primary 2', code: 'P2', order: 6 },
      { name: 'Primary 3', code: 'P3', order: 7 },
      { name: 'Primary 4', code: 'P4', order: 8 },
      { name: 'Primary 5', code: 'P5', order: 9 },
      { name: 'Primary 6', code: 'P6', order: 10 },
      { name: 'JHS 1', code: 'JHS1', order: 11 },
      { name: 'JHS 2', code: 'JHS2', order: 12 },
      { name: 'JHS 3', code: 'JHS3', order: 13 },
    ],
  },
  {
    id: 'ghana-shs',
    label: 'Ghana Senior High (SHS 1 – 3)',
    description: 'SHS 1, SHS 2, and SHS 3',
    items: [
      { name: 'SHS 1', code: 'SHS1', order: 1 },
      { name: 'SHS 2', code: 'SHS2', order: 2 },
      { name: 'SHS 3', code: 'SHS3', order: 3 },
    ],
  },
  {
    id: 'k12',
    label: 'International K–12 (Grade 1 – 12)',
    description: 'Kindergarten through Grade 12',
    items: [
      { name: 'Kindergarten', code: 'KG', order: 0 },
      ...Array.from({ length: 12 }, (_, i) => ({
        name: `Grade ${i + 1}`,
        code: `G${i + 1}`,
        order: i + 1,
      })),
    ],
  },
  {
    id: 'british',
    label: 'British / Cambridge (Year 1 – 13)',
    description: 'Reception and Year 1 through Year 13',
    items: [
      { name: 'Reception', code: 'REC', order: 0 },
      ...Array.from({ length: 13 }, (_, i) => ({
        name: `Year ${i + 1}`,
        code: `Y${i + 1}`,
        order: i + 1,
      })),
    ],
  },
];

export default function GradeLevelsPage() {
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateStep, setTemplateStep] = useState<1 | 2 | 3>(1);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(GRADE_TEMPLATES[0].id);
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [order, setOrder] = useState('1');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteGrade, setConfirmDeleteGrade] = useState<GradeLevel | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadGrades = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const res = await getGradeLevels(token);
      setGrades(res.gradeLevels);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load grade levels.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadGrades());
  }, [loadGrades]);

  function openCreate() {
    setError(null);
    setEditingId(null);
    setName('');
    setOrder(String(grades.length + 1));
    setModalOpen(true);
  }

  function openEdit(grade: GradeLevel) {
    setError(null);
    setEditingId(grade._id);
    setName(grade.name);
    setOrder(String(grade.order));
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
        await updateGradeLevel(token, editingId, {
          name: name.trim(),
          order: Number(order),
        });
      } else {
        await createGradeLevel(token, {
          name: name.trim(),
          order: Number(order),
        });
      }
      setModalOpen(false);
      await loadGrades();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : editingId
            ? 'Failed to update grade level.'
            : 'Failed to create grade level.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteGrade) return;
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setDeleting(true);

    try {
      await deleteGradeLevel(token, confirmDeleteGrade._id);
      setConfirmDeleteGrade(null);
      await loadGrades();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete grade level.');
      setConfirmDeleteGrade(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleApplyTemplate(templateId: string, items: GradeTemplateItem[]) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setApplyingTemplateId(templateId);

    const existingCodes = new Set(grades.map((g) => g.code.toUpperCase()));
    const missing = items.filter((item) => !existingCodes.has(item.code.toUpperCase()));

    try {
      for (const item of missing) {
        await createGradeLevel(token, item);
      }
      setTemplateModalOpen(false);
      await loadGrades();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to apply grade template.');
    } finally {
      setApplyingTemplateId(null);
    }
  }

  const sortedGrades = [...grades].sort((a, b) => a.order - b.order);

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
<div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <Layers3 className="w-3.5 h-3.5" />
                Curriculum Tiers
              </span>
              {grades.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {grades.length} Grade Level{grades.length === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Grade Levels</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Define your school&apos;s progression tiers — from Early Years through Senior High.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                setTemplateStep(1);
                setTemplateModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 text-xs font-semibold transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Use Template
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Grade Level
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-sm">
          <p className="text-xs text-[var(--krakye-muted)]">Loading grade levels...</p>
        </div>
      ) : grades.length === 0 ? (
        <section className="bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-sm">
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <Layers3 className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">No grade levels yet</p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1 max-w-md mx-auto">
              Pick a standard curriculum structure (Ghana Basic, SHS, K–12, or British) or add
              custom grade levels.
            </p>
            <button
              type="button"
              onClick={() => {
                setTemplateStep(1);
                setTemplateModalOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-semibold hover:bg-purple-100 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Choose Standard Structure
            </button>
          </div>
        </section>
      ) : (
        <section className="bg-[var(--krakye-surface)] rounded-3xl p-5 sm:p-6 border border-[var(--krakye-border)]/70 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-2.5">
            {sortedGrades.map((grade) => (
              <div key={grade._id} className="relative pl-4">
                {/* Vertical Timeline Rail */}
                <div className="absolute left-[11px] top-3 bottom-3 w-px bg-gray-200/80" />

                <div className="group relative flex items-center gap-3 rounded-2xl px-3.5 py-3.5 bg-gray-100/75 hover:bg-white border border-transparent hover:border-[var(--krakye-purple)] hover:shadow-xs transition-all duration-150">
                  {/* Timeline Node */}
                  <span className="relative z-10 -ml-6.5 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ring-4 ring-[var(--krakye-surface)] bg-gray-200/90 text-gray-500 group-hover:bg-gradient-to-br group-hover:from-[var(--krakye-purple)] group-hover:to-violet-500 group-hover:text-white transition-all group-hover:scale-110">
                    {grade.order}
                  </span>

                  {/* Full-width content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-gray-700 group-hover:text-[var(--krakye-text)] truncate">
                        {grade.name}
                      </p>

                      {/* Hover-reveal Edit & Delete */}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(grade)}
                          aria-label={`Edit ${grade.name}`}
                          className="p-1 rounded-lg text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGrade(grade)}
                          aria-label={`Delete ${grade.name}`}
                          className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* New Grade Level Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Layers3 className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editingId ? 'Edit Grade Level' : 'New Grade Level'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="gradeName" className="block text-xs font-semibold mb-1.5">
                  Name
                </label>
                <input
                  id="gradeName"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Grade 1"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>

              <div>
                <label htmlFor="gradeOrder" className="block text-xs font-semibold mb-1.5">
                  Sort Order
                </label>
                <input
                  id="gradeOrder"
                  type="number"
                  min={0}
                  required
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Grade Level'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Standard Grade Templates Guided Modal */}
      {templateModalOpen && (() => {
        const selectedTpl =
          GRADE_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? GRADE_TEMPLATES[0];
        const existingNames = new Set(grades.map((g) => g.name.trim().toLowerCase()));
        const existingCodes = new Set(
          grades.map((g) => (g.code ?? '').trim().toLowerCase()).filter(Boolean),
        );
        const newItems = selectedTpl.items.filter(
          (item) =>
            !existingNames.has(item.name.trim().toLowerCase()) &&
            !existingCodes.has(item.code.trim().toLowerCase()),
        );
        const skippedCount = selectedTpl.items.length - newItems.length;
        const busy = applyingTemplateId === selectedTpl.id;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
            <div className="w-full max-w-xl bg-[var(--krakye-surface)] rounded-3xl overflow-hidden shadow-2xl border border-purple-100">
              {/* Visual Hero Header */}
              <div className="relative h-40 bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white p-6 flex flex-col justify-between overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/academic-year-banner.jpg"
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none"
                />
                <div className="absolute -top-14 -left-14 w-44 h-44 rounded-full border-[16px] border-white/10 pointer-events-none" />
                <div className="absolute -bottom-16 right-8 w-36 h-36 rounded-full border-[14px] border-white/10 pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    Curriculum Guide · Step {templateStep} of 3
                  </span>
                  <button
                    type="button"
                    onClick={() => setTemplateModalOpen(false)}
                    aria-label="Close modal"
                    className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative z-10">
                  <h2 className="text-lg sm:text-xl font-bold leading-snug">
                    {templateStep === 1 && 'Choose a Grade Structure'}
                    {templateStep === 2 && `Preview: ${selectedTpl.label}`}
                    {templateStep === 3 && 'Ready to Apply Structure'}
                  </h2>
                  <p className="text-xs text-purple-100/90 mt-0.5">
                    {templateStep === 1 &&
                      'Select the standard curriculum framework that best matches your school.'}
                    {templateStep === 2 &&
                      'Review the grade levels and sort order that will be added to your school.'}
                    {templateStep === 3 &&
                      'Confirm your selection below. You can still edit or reorder any grade afterward.'}
                  </p>
                </div>
              </div>

              {/* Step Progress Bar */}
              <div className="px-6 pt-4 pb-2 flex items-center gap-2">
                {[
                  { step: 1 as const, label: 'Select' },
                  { step: 2 as const, label: 'Preview' },
                  { step: 3 as const, label: 'Apply' },
                ].map(({ step, label }, idx) => (
                  <div key={step} className="flex items-center gap-2 flex-1">
                    <div
                      className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 transition ${
                        templateStep > step
                          ? 'bg-emerald-500 text-white'
                          : templateStep === step
                            ? 'bg-[var(--krakye-purple)] text-white'
                            : 'bg-gray-100 text-[var(--krakye-muted)]'
                      }`}
                    >
                      {templateStep > step ? <Check className="w-3.5 h-3.5" /> : step}
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        templateStep >= step
                          ? 'text-[var(--krakye-text)]'
                          : 'text-[var(--krakye-muted)]'
                      }`}
                    >
                      {label}
                    </span>
                    {idx < 2 && (
                      <div
                        className={`h-px flex-1 ${
                          templateStep > step ? 'bg-emerald-400' : 'bg-gray-200'
                        }`}
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* Step Body */}
              <div className="p-6 pt-3">
                {templateStep === 1 && (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {GRADE_TEMPLATES.map((tpl) => {
                      const active = tpl.id === selectedTemplateId;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setSelectedTemplateId(tpl.id)}
                          className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-4 ${
                            active
                              ? 'border-[var(--krakye-purple)] bg-[var(--krakye-tint)]/70 shadow-xs'
                              : 'border-[var(--krakye-border)] hover:border-[var(--krakye-purple)]/40 hover:bg-[var(--krakye-tint)]/30'
                          }`}
                        >
                          <div>
                            <p className="text-sm font-bold text-[var(--krakye-text)]">{tpl.label}</p>
                            <p className="text-xs text-[var(--krakye-muted)] mt-0.5">
                              {tpl.description}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                              active
                                ? 'bg-[var(--krakye-purple)] text-white'
                                : 'bg-[var(--krakye-tint)] text-[var(--krakye-purple)]'
                            }`}
                          >
                            {tpl.items.length} levels
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {templateStep === 2 && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                      {selectedTpl.items.map((item) => {
                        const exists =
                          existingNames.has(item.name.trim().toLowerCase()) ||
                          existingCodes.has(item.code.trim().toLowerCase());
                        return (
                          <div
                            key={item.code}
                            className={`rounded-xl px-3 py-2 border flex items-center gap-2 ${
                              exists
                                ? 'bg-gray-50 border-gray-200 opacity-60'
                                : 'bg-[var(--krakye-tint)]/40 border-purple-100'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full bg-[var(--krakye-purple)]/15 text-[var(--krakye-purple)] text-[10px] font-bold flex items-center justify-center shrink-0">
                              {item.order}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--krakye-text)] truncate">
                                {item.name}
                              </p>
                              <p className="text-[10px] text-[var(--krakye-muted)]">
                                {exists ? 'Already exists' : item.code}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {templateStep === 3 && (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-[var(--krakye-tint)]/50 border border-purple-100 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-sm font-bold text-[var(--krakye-text)]">
                        <CheckCircle2 className="w-4 h-4 text-[var(--krakye-purple)] shrink-0" />
                        {selectedTpl.label}
                      </div>
                      <p className="text-xs text-[var(--krakye-muted)] leading-relaxed">
                        <span className="font-semibold text-[var(--krakye-text)]">
                          {newItems.length} new grade level{newItems.length === 1 ? '' : 's'}
                        </span>{' '}
                        will be created
                        {skippedCount > 0
                          ? ` (${skippedCount} existing level${skippedCount === 1 ? '' : 's'} will be skipped).`
                          : '.'}
                      </p>
                      <p className="text-xs text-[var(--krakye-muted)]">
                        Once applied, you can create classes under each grade level, adjust names, or
                        remove any level you don&apos;t need.
                      </p>
                    </div>
                  </div>
                )}

                {/* Footer Controls */}
                <div className="mt-6 pt-4 border-t border-[var(--krakye-border)]/70 flex items-center justify-between gap-3">
                  {templateStep > 1 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setTemplateStep((s) => (s === 3 ? 2 : 1))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:bg-[var(--krakye-bg)] transition cursor-pointer disabled:opacity-50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTemplateModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}

                  {templateStep < 3 ? (
                    <button
                      type="button"
                      onClick={() => setTemplateStep((s) => (s === 1 ? 2 : 3))}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold transition cursor-pointer shadow-sm shadow-purple-600/20"
                    >
                      Next
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || newItems.length === 0}
                      onClick={() => void handleApplyTemplate(selectedTpl.id, selectedTpl.items)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer shadow-sm shadow-purple-600/20"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {busy ? 'Applying...' : `Apply (${newItems.length})`}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <ConfirmModal
        open={Boolean(confirmDeleteGrade)}
        title={`Delete "${confirmDeleteGrade?.name ?? ''}"?`}
        description="This grade level will be permanently removed. Grade levels linked to existing classes or fee structures cannot be deleted."
        busy={deleting}
        onCancel={() => setConfirmDeleteGrade(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

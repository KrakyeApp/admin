'use client';

import {
  Award,
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker } from '@/components/date-picker';
import {
  ApiClientError,
  createAssessment,
  deleteExamResult,
  getAcademicYears,
  getAssessments,
  getClassRoster,
  getClasses,
  getExamResults,
  getStudentReportCard,
  getStudents,
  getSubjects,
  getTerms,
  saveAssessmentGrades,
  updateExamResult,
  type AcademicYear,
  type Assessment,
  type AssessmentType,
  type ClassSection,
  type GradeEntryResult,
  type ReportCardSubjectGroup,
  type Student,
  type Subject,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type ExamsTab = 'assessments' | 'results' | 'report-cards';

const TYPE_LABELS: Record<AssessmentType, string> = {
  class_test: 'Class Test',
  quiz: 'Quiz',
  assignment: 'Assignment',
  midterm: 'Midterm',
  final_exam: 'Final Exam',
};

function computeLetterGrade(percentage: number): string {
  if (percentage >= 90) return 'A+';
  if (percentage >= 80) return 'A';
  if (percentage >= 75) return 'B+';
  if (percentage >= 70) return 'B';
  if (percentage >= 60) return 'C';
  if (percentage >= 50) return 'D';
  return 'F';
}

function gradeBadgeColor(letter: string): string {
  if (letter.startsWith('A')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (letter.startsWith('B')) return 'bg-blue-50 text-blue-700 border-blue-200';
  if (letter === 'C') return 'bg-amber-50 text-amber-700 border-amber-200';
  if (letter === 'D') return 'bg-orange-50 text-orange-700 border-orange-200';
  return 'bg-red-50 text-red-700 border-red-200';
}

export default function ExamsPage() {
  const [activeTab, setActiveTab] = useState<ExamsTab>('assessments');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Reference data
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [terms, setTerms] = useState<Term[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);

  // Filters
  const [filterTermId, setFilterTermId] = useState('');
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Tab data
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [results, setResults] = useState<GradeEntryResult[]>([]);

  // Report card state
  const [rcStudentId, setRcStudentId] = useState('');
  const [rcTermId, setRcTermId] = useState('');
  const [rcSubjects, setRcSubjects] = useState<ReportCardSubjectGroup[]>([]);
  const [loadingRc, setLoadingRc] = useState(false);

  // Modals
  const [showCreateAssessment, setShowCreateAssessment] = useState(false);
  const [gradeTarget, setGradeTarget] = useState<Assessment | null>(null);
  const [editResultTarget, setEditResultTarget] = useState<GradeEntryResult | null>(null);
  const [deleteResultTarget, setDeleteResultTarget] = useState<GradeEntryResult | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const showSuccess = (text: string) => {
    setBanner({ type: 'success', text });
    setTimeout(() => setBanner(null), 4000);
  };

  const showError = (err: unknown) => {
    const msg =
      err instanceof ApiClientError || err instanceof Error ? err.message : 'Something went wrong';
    setBanner({ type: 'error', text: msg });
  };

  const loadReferenceData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [yrRes, subRes, stuRes] = await Promise.all([
        getAcademicYears(token),
        getSubjects(token),
        getStudents(token),
      ]);
      setYears(yrRes.academicYears);
      if (yrRes.academicYears.length > 0) {
        const search =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const paramYearId = search?.get('yearId');
        const paramTermId = search?.get('termId');
        const paramClassId = search?.get('classId');
        const paramTab = search?.get('tab');
        if (paramTab === 'assessments' || paramTab === 'results' || paramTab === 'report-cards') {
          setActiveTab(paramTab);
        }
        if (paramTermId) {
          setFilterTermId(paramTermId);
          setRcTermId(paramTermId);
        }
        if (paramClassId) {
          setFilterClassId(paramClassId);
        }
        const matched = paramYearId
          ? yrRes.academicYears.find((y) => y._id === paramYearId)
          : undefined;
        const current =
          matched ?? yrRes.academicYears.find((y) => y.isCurrent) ?? yrRes.academicYears[0];
        setSelectedYearId((prev) => prev || current._id);
      }
      setSubjects(subRes.subjects);
      setStudents(stuRes.students);
      if (stuRes.students.length > 0 && !rcStudentId) {
        setRcStudentId(stuRes.students[0]._id);
      }
    } catch (err) {
      showError(err);
    }
  }, [rcStudentId]);

  useEffect(() => {
    if (!selectedYearId) return;
    const token = getAccessToken();
    if (!token) return;
    Promise.all([
      getTerms(token, selectedYearId),
      getClasses(token, { academicYearId: selectedYearId }),
    ])
      .then(([trmRes, clsRes]) => {
        setTerms(trmRes.terms);
        setClasses(clsRes.classes);
        setFilterTermId((prev) =>
          prev && trmRes.terms.some((t) => t._id === prev) ? prev : '',
        );
        setFilterClassId((prev) =>
          prev && clsRes.classes.some((c) => c._id === prev) ? prev : '',
        );
        setRcTermId((prev) =>
          prev && trmRes.terms.some((t) => t._id === prev) ? prev : '',
        );
      })
      .catch(showError);
  }, [selectedYearId]);

  const loadExamsData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    try {
      const [assRes, resRes] = await Promise.all([
        getAssessments(token, {
          termId: filterTermId || undefined,
          classSectionId: filterClassId || undefined,
          subjectId: filterSubjectId || undefined,
        }),
        getExamResults(token, {
          termId: filterTermId || undefined,
          classSectionId: filterClassId || undefined,
          subjectId: filterSubjectId || undefined,
          search: searchQuery.trim() || undefined,
        }),
      ]);
      setAssessments(assRes.assessments);
      setResults(resRes.results);
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  }, [filterTermId, filterClassId, filterSubjectId, searchQuery]);

  useEffect(() => {
    void Promise.resolve().then(() => loadReferenceData());
  }, [loadReferenceData]);

  useEffect(() => {
    void Promise.resolve().then(() => loadExamsData());
  }, [loadExamsData]);

  const loadReportCard = useCallback(async () => {
    if (!rcStudentId) {
      setRcSubjects([]);
      return;
    }
    const token = getAccessToken();
    if (!token) return;
    setLoadingRc(true);
    try {
      const res = await getStudentReportCard(token, rcStudentId, rcTermId || undefined);
      setRcSubjects(res.subjects);
    } catch (err) {
      showError(err);
    } finally {
      setLoadingRc(false);
    }
  }, [rcStudentId, rcTermId]);

  useEffect(() => {
    if (activeTab === 'report-cards') {
      void Promise.resolve().then(() => loadReportCard());
    }
  }, [activeTab, loadReportCard]);

  const termMap = useMemo(() => new Map(terms.map((t) => [t._id, t.name])), [terms]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c._id, c.name])), [classes]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s._id, s.name])), [subjects]);

  async function handleDeleteResult() {
    if (!deleteResultTarget) return;
    const token = getAccessToken();
    if (!token) return;
    setBusyDelete(true);
    try {
      await deleteExamResult(token, deleteResultTarget._id);
      setDeleteResultTarget(null);
      showSuccess('Exam result deleted.');
      await loadExamsData();
    } catch (err) {
      showError(err);
    } finally {
      setBusyDelete(false);
    }
  }

  const resultStats = useMemo(() => {
    if (results.length === 0) return null;
    const avg = Math.round(
      results.reduce((s, r) => s + r.percentage, 0) / results.length,
    );
    const passed = results.filter((r) => r.percentage >= 50).length;
    const passRate = Math.round((passed / results.length) * 100);
    const buckets = { A: 0, B: 0, C: 0, DF: 0 };
    for (const r of results) {
      if (r.letterGrade.startsWith('A')) buckets.A += 1;
      else if (r.letterGrade.startsWith('B')) buckets.B += 1;
      else if (r.letterGrade === 'C') buckets.C += 1;
      else buckets.DF += 1;
    }
    return { avg, passRate, total: results.length, buckets };
  }, [results]);

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
<div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <BookOpen className="w-3.5 h-3.5" />
                Academics &amp; Grading
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                {assessments.length} Assessment{assessments.length === 1 ? '' : 's'}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Exams &amp; Report Cards
            </h1>
            <p className="text-sm text-white/80 max-w-xl">
              Create assessments, record student grades, and generate term report cards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            {years.length > 0 && (
              <select
                value={selectedYearId}
                onChange={(e) => setSelectedYearId(e.target.value)}
                aria-label="Academic Year"
                className="px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-white/25 bg-white/15 backdrop-blur-md text-white focus:outline-none cursor-pointer [&>option]:text-gray-900"
              >
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name} {y.isCurrent ? '(Current)' : ''}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setShowCreateAssessment(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Assessment
            </button>
          </div>
        </div>
      </div>

      {/* Grade Distribution & Performance Strip */}
      {resultStats && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="grid grid-cols-2 gap-3.5">
            <div className="bg-[var(--krakye-surface)] rounded-2xl p-4 border border-[var(--krakye-border)]/70 shadow-xs">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide">
                Average Score
              </p>
              <p className="text-2xl font-bold text-[var(--krakye-purple)] mt-1.5">
                {resultStats.avg}%
              </p>
              <p className="text-[11px] text-gray-400 mt-0.5">{resultStats.total} graded</p>
            </div>
            <div className="bg-[var(--krakye-surface)] rounded-2xl p-4 border border-[var(--krakye-border)]/70 shadow-xs">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide">
                Pass Rate
              </p>
              <p className="text-2xl font-bold text-emerald-600 mt-1.5">
                {resultStats.passRate}%
              </p>
              <p className="text-[11px] text-gray-400 mt-0.5">Score ≥ 50%</p>
            </div>
          </div>

          <div className="lg:col-span-2 bg-[var(--krakye-surface)] rounded-2xl p-4 border border-[var(--krakye-border)]/70 shadow-xs flex flex-col justify-center gap-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[var(--krakye-text)]">Grade Distribution</p>
              <div className="flex flex-wrap gap-3 text-[10px] font-semibold text-[var(--krakye-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  A+/A ({resultStats.buckets.A})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  B+/B ({resultStats.buckets.B})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  C ({resultStats.buckets.C})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-400" />
                  D/F ({resultStats.buckets.DF})
                </span>
              </div>
            </div>
            <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden flex">
              <div
                className="bg-emerald-500"
                style={{ width: `${(resultStats.buckets.A / resultStats.total) * 100}%` }}
              />
              <div
                className="bg-blue-500"
                style={{ width: `${(resultStats.buckets.B / resultStats.total) * 100}%` }}
              />
              <div
                className="bg-amber-400"
                style={{ width: `${(resultStats.buckets.C / resultStats.total) * 100}%` }}
              />
              <div
                className="bg-rose-400"
                style={{ width: `${(resultStats.buckets.DF / resultStats.total) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Banner */}
        {banner && (
          <div
            className={`flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-medium border ${
              banner.type === 'success'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-white rounded-2xl shadow-sm border border-gray-100 w-fit">
          {(
            [
              { id: 'assessments', label: 'Assessments', icon: ClipboardCheck, count: assessments.length },
              { id: 'results', label: 'Exam Results', icon: FileSpreadsheet, count: results.length },
              { id: 'report-cards', label: 'Report Cards', icon: Award },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === t.id
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
                {'count' in t && (
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full ${
                      activeTab === t.id ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Filters for Assessments & Results */}
        {activeTab !== 'report-cards' && (
          <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={filterTermId}
              onChange={(e) => setFilterTermId(e.target.value)}
              className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-medium text-gray-700"
            >
              <option value="">All Terms</option>
              {terms.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={filterClassId}
              onChange={(e) => setFilterClassId(e.target.value)}
              className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-medium text-gray-700"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
              className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-medium text-gray-700"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>

            {activeTab === 'results' ? (
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Student name or #..."
                  className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>
            ) : (
              <div />
            )}
          </div>
        )}

        {/* Tab Content */}
        {activeTab === 'assessments' ? (
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
              </div>
            ) : assessments.length === 0 ? (
              <div className="text-center py-16">
                <ClipboardCheck className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-500 font-medium">No assessments yet</p>
                <p className="text-xs text-gray-400 mt-1">
                  Create a test, quiz, or exam to start entering student grades
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {assessments.map((a) => (
                  <div
                    key={a._id}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-gray-50/50 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-gray-900">{a.name}</h3>
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700">
                          {TYPE_LABELS[a.type]}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                          Max: {a.maxScore}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500">
                        {classMap.get(a.classSectionId) ?? 'Class'} ·{' '}
                        {subjectMap.get(a.subjectId) ?? 'Subject'} ·{' '}
                        {termMap.get(a.termId) ?? 'Term'} · {a.date}
                      </p>
                    </div>

                    <button
                      onClick={() => setGradeTarget(a)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-xl transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Enter Grades
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'results' ? (
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
              </div>
            ) : results.length === 0 ? (
              <div className="text-center py-16">
                <FileSpreadsheet className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-500">No exam results found</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {results.map((r) => {
                  const stu =
                    typeof r.studentId === 'string'
                      ? { firstName: r.studentId, lastName: '', studentNumber: '' }
                      : r.studentId;
                  const ass =
                    typeof r.assessmentId === 'string'
                      ? { name: r.assessmentId, type: 'class_test' as AssessmentType }
                      : r.assessmentId;
                  const subj =
                    typeof r.subjectId === 'string' ? r.subjectId : r.subjectId.name;
                  const cls =
                    typeof r.classSectionId === 'string'
                      ? r.classSectionId
                      : r.classSectionId.name;
                  return (
                    <div
                      key={r._id}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-gray-50/50 transition-colors"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-gray-900">
                            {stu.firstName} {stu.lastName}
                          </span>
                          {stu.studentNumber && (
                            <span className="text-xs text-gray-400">({stu.studentNumber})</span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold border ${gradeBadgeColor(r.letterGrade)}`}
                          >
                            {r.letterGrade}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500">
                          {ass.name} · {subj} · {cls}
                          {r.remarks ? ` · "${r.remarks}"` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-sm font-bold text-gray-900">
                            {r.score} / {r.maxScore}
                          </p>
                          <p className="text-xs text-gray-400">{r.percentage}%</p>
                        </div>

                        <button
                          onClick={() => setEditResultTarget(r)}
                          title="Edit result"
                          className="p-2 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-xl transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleteResultTarget(r)}
                          title="Delete result"
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Report Cards Tab */
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">
                  Student
                </label>
                <select
                  value={rcStudentId}
                  onChange={(e) => setRcStudentId(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-medium text-gray-700"
                >
                  <option value="">— Select student —</option>
                  {students.map((st) => (
                    <option key={st._id} value={st._id}>
                      {st.firstName} {st.lastName} ({st.studentNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">
                  Term
                </label>
                <select
                  value={rcTermId}
                  onChange={(e) => setRcTermId(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-medium text-gray-700"
                >
                  <option value="">All Terms</option>
                  {terms.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              {loadingRc ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
                </div>
              ) : rcSubjects.length === 0 ? (
                <div className="text-center py-16">
                  <Award className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                  <p className="text-sm text-gray-500">No grades recorded for this student yet</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {rcSubjects.map((group) => (
                    <div key={group.subject._id} className="p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-gray-900">
                            {group.subject.name}{' '}
                            <span className="text-xs font-normal text-gray-400">
                              ({group.subject.code})
                            </span>
                          </h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-gray-900">
                            {group.averagePercentage}%
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${gradeBadgeColor(group.letterGrade)}`}
                          >
                            {group.letterGrade}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {group.assessments.map((a) => (
                          <div
                            key={a._id}
                            className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-gray-700">{a.assessmentId.name}</p>
                              <p className="text-gray-400">
                                {TYPE_LABELS[a.assessmentId.type]} · {a.assessmentId.date}
                              </p>
                            </div>
                            <span className="font-bold text-gray-900">
                              {a.score}/{a.maxScore} ({a.letterGrade})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

      {/* Create Assessment Modal */}
      {showCreateAssessment && (
        <CreateAssessmentModal
          terms={terms}
          classes={classes}
          subjects={subjects}
          onClose={() => setShowCreateAssessment(false)}
          onCreated={async () => {
            setShowCreateAssessment(false);
            showSuccess('Assessment created.');
            await loadExamsData();
          }}
          onError={showError}
        />
      )}

      {/* Bulk Grade Entry Modal */}
      {gradeTarget && (
        <GradeEntryModal
          assessment={gradeTarget}
          onClose={() => setGradeTarget(null)}
          onSaved={async () => {
            setGradeTarget(null);
            showSuccess('Grades saved.');
            await loadExamsData();
          }}
          onError={showError}
        />
      )}

      {/* Edit Result Modal */}
      {editResultTarget && (
        <EditResultModal
          result={editResultTarget}
          onClose={() => setEditResultTarget(null)}
          onSaved={async () => {
            setEditResultTarget(null);
            showSuccess('Result updated.');
            await loadExamsData();
          }}
          onError={showError}
        />
      )}

      {/* Confirm Delete Result */}
      <ConfirmModal
        open={Boolean(deleteResultTarget)}
        title="Delete Exam Result"
        description="Delete this grade entry? You can re-enter it anytime."
        confirmLabel="Delete"
        busy={busyDelete}
        onCancel={() => setDeleteResultTarget(null)}
        onConfirm={() => void handleDeleteResult()}
      />
    </div>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function CreateAssessmentModal({
  terms,
  classes,
  subjects,
  onClose,
  onCreated,
  onError,
}: {
  terms: Term[];
  classes: ClassSection[];
  subjects: Subject[];
  onClose: () => void;
  onCreated: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<AssessmentType>('class_test');
  const [termId, setTermId] = useState(terms[0]?._id ?? '');
  const [classSectionId, setClassSectionId] = useState(classes[0]?._id ?? '');
  const [subjectId, setSubjectId] = useState(subjects[0]?._id ?? '');
  const [maxScore, setMaxScore] = useState(100);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSubmitting(true);
    try {
      await createAssessment(token, {
        name: name.trim(),
        type,
        termId,
        classSectionId,
        subjectId,
        maxScore: Number(maxScore) || 100,
        date,
      });
      await onCreated();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">New Assessment</h2>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Assessment Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Midterm Mathematics"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AssessmentType)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {Object.entries(TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Term</label>
              <select
                required
                value={termId}
                onChange={(e) => setTermId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {terms.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Class</label>
              <select
                required
                value={classSectionId}
                onChange={(e) => setClassSectionId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Subject</label>
              <select
                required
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {subjects.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Max Score</label>
              <input
                required
                type="number"
                min={1}
                value={maxScore}
                onChange={(e) => setMaxScore(Number(e.target.value))}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Date</label>
              <DatePicker required value={date} onChange={setDate} placeholder="Select date" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
            >
              {submitting ? 'Creating…' : 'Create Assessment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface GradeRow {
  studentId: string;
  name: string;
  studentNumber: string;
  score: string;
  remarks: string;
}

function GradeEntryModal({
  assessment,
  onClose,
  onSaved,
  onError,
}: {
  assessment: Assessment;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [rows, setRows] = useState<GradeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.resolve().then(() => {
      setLoading(true);
      Promise.all([
        getClassRoster(token, assessment.classSectionId),
        getExamResults(token, {
          termId: assessment.termId,
          classSectionId: assessment.classSectionId,
          subjectId: assessment.subjectId,
        }),
      ])
      .then(([rosterRes, resRes]) => {
        const existingMap = new Map<string, GradeEntryResult>();
        for (const r of resRes.results) {
          const aid = typeof r.assessmentId === 'string' ? r.assessmentId : r.assessmentId._id;
          if (aid === assessment._id) {
            const sid = typeof r.studentId === 'string' ? r.studentId : r.studentId._id;
            existingMap.set(sid, r);
          }
        }
        setRows(
          rosterRes.roster.map((item) => {
            const existing = existingMap.get(item.student._id);
            return {
              studentId: item.student._id,
              name: `${item.student.firstName} ${item.student.lastName}`,
              studentNumber: item.student.studentNumber,
              score: existing ? String(existing.score) : '',
              remarks: existing?.remarks ?? '',
            };
          }),
        );
      })
      .catch(onError)
      .finally(() => setLoading(false));
    });
  }, [assessment, onError]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const toSave = rows.filter((r) => r.score.trim() !== '');
    if (toSave.length === 0) {
      onError(new Error('Enter at least one student score before saving.'));
      return;
    }
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    try {
      await saveAssessmentGrades(
        token,
        assessment._id,
        toSave.map((r) => ({
          studentId: r.studentId,
          score: Number(r.score),
          remarks: r.remarks.trim() || undefined,
        })),
      );
      await onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Enter Grades — {assessment.name}</h2>
            <p className="text-xs text-gray-500">Max Score: {assessment.maxScore}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-500 py-8 text-center">
            No students enrolled in this class section.
          </p>
        ) : (
          <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0 space-y-4">
            <div className="overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-2xl">
              {rows.map((row) => {
                const numeric = Number(row.score);
                const hasScore = row.score.trim() !== '' && !Number.isNaN(numeric);
                const pct = hasScore
                  ? Math.round((numeric / assessment.maxScore) * 1000) / 10
                  : null;
                const letter = pct !== null ? computeLetterGrade(pct) : null;
                return (
                  <div key={row.studentId} className="flex items-center gap-3 px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{row.name}</p>
                      <p className="text-xs text-gray-400">{row.studentNumber}</p>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={assessment.maxScore}
                      step="0.01"
                      value={row.score}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r) =>
                            r.studentId === row.studentId ? { ...r, score: e.target.value } : r,
                          ),
                        )
                      }
                      placeholder={`/ ${assessment.maxScore}`}
                      className="w-24 bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-right"
                    />
                    <span className="w-12 text-center text-xs font-bold text-gray-600">
                      {letter ?? '—'}
                    </span>
                    <input
                      type="text"
                      value={row.remarks}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r) =>
                            r.studentId === row.studentId ? { ...r, remarks: e.target.value } : r,
                          ),
                        )
                      }
                      placeholder="Remark…"
                      className="w-36 bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs"
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
              >
                {saving ? 'Saving…' : 'Save Grades'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function EditResultModal({
  result,
  onClose,
  onSaved,
  onError,
}: {
  result: GradeEntryResult;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [score, setScore] = useState(result.score);
  const [remarks, setRemarks] = useState(result.remarks ?? '');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    try {
      await updateExamResult(token, result._id, {
        score: Number(score),
        remarks: remarks.trim() || undefined,
      });
      await onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Edit Exam Result</h2>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Score (Max {result.maxScore})
            </label>
            <input
              required
              type="number"
              min={0}
              max={result.maxScore}
              step="0.01"
              value={score}
              onChange={(e) => setScore(Number(e.target.value))}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Remarks</label>
            <input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional remarks..."
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

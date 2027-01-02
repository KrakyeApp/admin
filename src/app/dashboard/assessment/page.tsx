'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  AlertTriangle,
  Award,
  BookOpen,
  ChevronRight,
  BellRing,
  ClipboardCheck,
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import NextImage from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DatePicker } from '@/components/date-picker';
import { KpiCard } from '@/components/kpi-card';
import { ConfirmModal } from '@/components/confirm-modal';
import { Modal, ModalAction } from '@/components/modal';
import { ApproveClassModal, SendBackModal } from '@/components/grade-signoff-modals';
import { ReportCardRoster } from '@/components/academics/report-card-roster';
import {
  ApiClientError,
  createAssessment,
  deleteAssessment,
  getAssessments,
  getClassResults,
  getClassRoster,
  getClasses,
  getExamResults,
  getGradeSignoffs,
  getNextTermBills,
  getSubjectAssignments,
  getSubjects,
  releaseAllGradeSignoffs,
  releaseGradeSignoff,
  remindGradeSignoffs,
  type Assessment,
  type AssessmentType,
  type ClassResultsResponse,
  type ClassRosterItem,
  type ClassSection,
  type GradeEntryResult,
  type GradeSignoffWorkflow,
  type NextTermBillCoverage,
  type Subject,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { availableAssessmentTypes, isExamType } from '@/lib/assessment-types';
import { toast } from '@/lib/toast';
import { useAdmin } from '@/lib/admin-context';
import { usePeriod } from '@/lib/period-context';
import { NextTermFeesModal } from '@/components/academics/next-term-fees-modal';
import { HeadteacherRemarks } from '@/components/academics/headteacher-remarks';
import { canOptimizeImage } from '@/lib/images';
import { GradeText } from '@/components/grade-text';
import { LoadingCap } from '@/components/loading-states';

type AssessmentTab = 'assessments' | 'results' | 'report-cards' | 'sign-offs';

const TYPE_LABELS: Record<AssessmentType, string> = {
  class_test: 'Class Test',
  quiz: 'Quiz',
  assignment: 'Assignment',
  midterm: 'Mid-Term',
  exam: 'Exam',
  final_exam: 'Exam',
};

const WORKFLOW_STATUS_LABELS: Record<string, string> = {
  awaiting_subject_signoffs: 'Awaiting Subject Sign-offs',
  awaiting_class_teacher: 'Awaiting Class Teacher',
  awaiting_admin: 'Awaiting Approval',
  pending_release: 'Pending Release',
  released: 'Released',
};

const RESULT_STATUS_COPY: Record<ClassResultsResponse['status'], string> = {
  in_progress: 'Grades are still being entered and signed off.',
  awaiting_admin: 'Signed off by the class teacher, waiting for your approval.',
  pending_release: 'Approved, not yet released to parents.',
  released: 'Released.',
};

function errorText(err: unknown) {
  return err instanceof ApiClientError || err instanceof Error ? err.message : 'Something went wrong';
}

export default function AssessmentPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AssessmentTab>('assessments');
  const { bootstrap } = useAdmin();
  const isFullAdmin = bootstrap?.user.role === 'school_admin';
  const [remindOpen, setRemindOpen] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Reference data
  const { year, term, yearTerms: terms, ready: periodReady, error: periodError, setPeriod } = usePeriod();
  const selectedYearId = year?._id ?? '';
  const termId = term?._id ?? '';
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classSubjects, setClassSubjects] = useState<Array<Pick<Subject, '_id' | 'name' | 'code'>>>([]);
  const [classSubjectsLoadedFor, setClassSubjectsLoadedFor] = useState('');
  const [classSubjectsError, setClassSubjectsError] = useState<string | null>(null);

  // Filters
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [assessmentDate, setAssessmentDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Tab data
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [results, setResults] = useState<GradeEntryResult[]>([]);
  // Weighted results, positions and status come from the API, the same numbers every app shows.
  const [classResults, setClassResults] = useState<ClassResultsResponse | null>(null);
  const [resultsRosterLoading, setResultsRosterLoading] = useState(false);
  const [resultsRosterError, setResultsRosterError] = useState<string | null>(null);
  const [gradeWorkflows, setGradeWorkflows] = useState<GradeSignoffWorkflow[]>([]);
  const [sendBackTarget, setSendBackTarget] = useState<{
    workflow: GradeSignoffWorkflow;
    subject: GradeSignoffWorkflow['subjects'][number];
  } | null>(null);
  const [approveTarget, setApproveTarget] = useState<GradeSignoffWorkflow | null>(null);
  const [releaseAllOpen, setReleaseAllOpen] = useState(false);
  const [releasingAll, setReleasingAll] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Assessment | null>(null);
  /** A subject's last Exam stays; an extra one (from before one per subject) can go. */
  const hasOtherExam = (assessment: Assessment) =>
    assessments.some(
      (other) =>
        other._id !== assessment._id
        && isExamType(other.type)
        && other.termId === assessment.termId
        && other.classSectionId === assessment.classSectionId
        && other.subjectId === assessment.subjectId,
    );
  const [deleting, setDeleting] = useState(false);
  /** Classes opened on the Sign-offs tab. A lone class (e.g. from a notification) is always open. */
  const [openClassIds, setOpenClassIds] = useState<Set<string>>(new Set());
  const toggleClass = (classSectionId: string) =>
    setOpenClassIds((current) => {
      const next = new Set(current);
      if (next.has(classSectionId)) next.delete(classSectionId);
      else next.add(classSectionId);
      return next;
    });
  const [signoffLoading, setSignoffLoading] = useState(false);
  const [signoffBusyClassId, setSignoffBusyClassId] = useState('');
  /** Who in each class has been billed for next term: report cards carry it, so release warns without it. */
  const [billCoverage, setBillCoverage] = useState<NextTermBillCoverage | null>(null);
  /** The class being released: its next-term fees are shown first. */
  const [releaseTarget, setReleaseTarget] = useState<GradeSignoffWorkflow | null>(null);
  /** Classes whose release was refused, with the items still open in each. */
  const [releaseBlocked, setReleaseBlocked] = useState<{ className: string; issues: string[] }[] | null>(null);

  // Report card state
  const [rcClassId, setRcClassId] = useState('');
  const [rcRoster, setRcRoster] = useState<ClassRosterItem['student'][]>([]);
  const [rcSearchQuery, setRcSearchQuery] = useState('');
  const [rcView, setRcView] = useState<'cards' | 'remarks'>('cards');
  const [loadingRcRoster, setLoadingRcRoster] = useState(false);

  // Modals
  const [showCreateAssessment, setShowCreateAssessment] = useState(false);
  const classSubjectsKey = `${selectedYearId}:${filterClassId}`;
  const classSubjectsLoading = Boolean(filterClassId && selectedYearId)
    && classSubjectsLoadedFor !== classSubjectsKey;

  // Gradebooks still waiting on a teacher: subjects to sign off, and signed-off ones the class
  // teacher has not reviewed. Classes the office has approved are done.
  const readyToRelease = useMemo(
    () => gradeWorkflows.filter((w) => w.status === 'pending_release').length,
    [gradeWorkflows],
  );
  const pendingGradebooks = useMemo(
    () =>
      gradeWorkflows
        .filter((w) => w.status === 'awaiting_subject_signoffs' || w.status === 'awaiting_class_teacher')
        .reduce(
          (total, w) => total + w.subjects.filter((s) => !s.signedOff || !s.classTeacherSignedOff).length,
          0,
        ),
    [gradeWorkflows],
  );

  const showSuccess = (text: string) => toast.success(text);

  /** A load that failed: shown inline, above the page. */
  const showError = useCallback((err: unknown) => setLoadError(errorText(err)), []);
  /** An action that failed: a toast. */
  const showActionError = (err: unknown) => toast.error(errorText(err));

  // A link opens its tab and class; the top bar's selector opens its year and term.
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const tab = search.get('tab');
    const classId = search.get('classId');
    void Promise.resolve().then(() => {
      if (tab === 'assessments' || tab === 'results' || tab === 'report-cards' || tab === 'sign-offs') {
        setActiveTab(tab);
      }
      if (classId) {
        setFilterClassId(classId);
        setRcClassId(classId);
      }
    });
  }, []);

  const loadReferenceData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const subRes = await getSubjects(token);
      setSubjects(subRes.subjects);
    } catch (err) {
      showError(err);
    }
  }, [showError]);

  useEffect(() => {
    if (!selectedYearId) return;
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    getClasses(token, { academicYearId: selectedYearId })
      .then((clsRes) => {
        if (!active) return;
        setClasses(clsRes.classes);
        setFilterClassId((prev) =>
          prev && clsRes.classes.some((c) => c._id === prev) ? prev : '',
        );
        setRcClassId((prev) =>
          prev && clsRes.classes.some((c) => c._id === prev) ? prev : '',
        );
      })
      .catch((err: unknown) => {
        if (active) showError(err);
      });
    return () => {
      active = false;
    };
  }, [selectedYearId, showError]);

  useEffect(() => {
    if (!filterClassId || !selectedYearId) return;
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    const subjectsById = new Map(subjects.map((subject) => [subject._id, subject]));

    getSubjectAssignments(token, {
      academicYearId: selectedYearId,
      classSectionId: filterClassId,
    })
      .then(({ assignments }) => {
        if (!active) return;
        const options = assignments.flatMap((assignment) => {
          const subject = typeof assignment.subjectId === 'string'
            ? subjectsById.get(assignment.subjectId)
            : assignment.subjectId;
          return subject
            ? [{ _id: subject._id, name: subject.name, code: subject.code }]
            : [];
        });
        setClassSubjects([...new Map(options.map((subject) => [subject._id, subject])).values()]);
        setClassSubjectsLoadedFor(classSubjectsKey);
        setClassSubjectsError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setClassSubjects([]);
          setClassSubjectsLoadedFor(classSubjectsKey);
          setClassSubjectsError(
            err instanceof Error ? err.message : 'Could not load this class\'s subjects.',
          );
          showError(err);
        }
      });

    return () => {
      active = false;
    };
  }, [classSubjectsKey, filterClassId, selectedYearId, showError, subjects]);

  /** Only the latest request may fill the lists: the term can change while one is loading. */
  const assessmentRequest = useRef(0);
  const signoffRequest = useRef(0);
  const loadAssessmentData = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !periodReady) return;
    const request = ++assessmentRequest.current;
    setLoading(true);
    try {
      const [assRes, resRes] = await Promise.all([
        filterClassId
          ? getAssessments(token, {
              termId: termId || undefined,
              classSectionId: filterClassId,
              subjectId: filterSubjectId || undefined,
            })
          : Promise.resolve({ assessments: [] as Assessment[] }),
        termId && filterClassId
          ? getExamResults(token, {
              termId: termId,
              classSectionId: filterClassId,
            })
          : Promise.resolve({ results: [] as GradeEntryResult[] }),
      ]);
      if (request !== assessmentRequest.current) return;
      setAssessments(assRes.assessments);
      setResults(resRes.results);
    } catch (err) {
      if (request === assessmentRequest.current) showError(err);
    } finally {
      if (request === assessmentRequest.current) setLoading(false);
    }
  }, [periodReady, termId, filterClassId, filterSubjectId, showError]);

  useEffect(() => {
    void Promise.resolve().then(() => loadReferenceData());
  }, [loadReferenceData]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAssessmentData());
  }, [loadAssessmentData]);

  useEffect(() => {
    if (activeTab !== 'results' || !filterClassId || !termId) {
      return;
    }
    const token = getAccessToken();
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (!token) {
        setResultsRosterError('Sign in again to view results.');
        return;
      }
      setResultsRosterLoading(true);
      setResultsRosterError(null);
      return getClassResults(token, {
        termId: termId,
        classSectionId: filterClassId,
        subjectId: filterSubjectId || undefined,
      })
        .then((response) => {
          if (active) setClassResults(response);
        })
        .catch((error: unknown) => {
          if (!active) return;
          const message = error instanceof Error ? error.message : 'Could not load results.';
          setResultsRosterError(message);
          showError(error);
        })
        .finally(() => {
          if (active) setResultsRosterLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [activeTab, filterClassId, termId, filterSubjectId, results, showError]);

  const loadGradeWorkflows = useCallback(async () => {
    if (!termId) {
      setGradeWorkflows([]);
      return;
    }
    const token = getAccessToken();
    if (!token) return;
    const request = ++signoffRequest.current;
    setSignoffLoading(true);
    try {
      const [response, coverage] = await Promise.all([
        getGradeSignoffs(token, {
          termId: termId,
          ...(filterClassId ? { classSectionId: filterClassId } : {}),
        }),
        // Only the school admin releases results, so only they need the bill check.
        isFullAdmin ? getNextTermBills(token, termId).catch(() => null) : Promise.resolve(null),
      ]);
      if (request !== signoffRequest.current) return;
      setGradeWorkflows(response.workflows);
      setBillCoverage(coverage);
    } catch (err) {
      if (request === signoffRequest.current) showError(err);
    } finally {
      if (request === signoffRequest.current) setSignoffLoading(false);
    }
  }, [filterClassId, termId, isFullAdmin, showError]);

  useEffect(() => {
    if (activeTab === 'sign-offs') {
      void Promise.resolve().then(() => loadGradeWorkflows());
    }
  }, [activeTab, loadGradeWorkflows]);


  useEffect(() => {
    if (!rcClassId) return;
    let active = true;

    async function loadRoster() {
      try {
        await Promise.resolve();
        if (!active) return;
        setLoadingRcRoster(true);
        const token = getAccessToken();
        if (!token) throw new Error('Sign in again to load this class roster.');
        const response = await getClassRoster(token, rcClassId);
        if (active) {
          setRcRoster(response.roster.map((item) => item.student));
          setLoadingRcRoster(false);
        }
      } catch (err) {
        if (active) {
          setRcRoster([]);
          setLoadingRcRoster(false);
          showError(err);
        }
      }
    }

    void loadRoster();
    return () => {
      active = false;
    };
  }, [rcClassId, showError]);

  const termMap = useMemo(() => new Map(terms.map((t) => [t._id, t.name])), [terms]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c._id, c.name])), [classes]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s._id, s.name])), [subjects]);
  const subjectCodeMap = useMemo(() => new Map(subjects.map((s) => [s._id, s.code])), [subjects]);
  const filteredRcRoster = useMemo(() => {
    const query = rcSearchQuery.trim().toLowerCase();
    if (!query) return rcRoster;
    return rcRoster.filter((student) =>
      `${student.firstName} ${student.lastName}`
        .toLowerCase()
        .includes(query),
    );
  }, [rcRoster, rcSearchQuery]);

  /** A class's next-term fees; undefined when the school doesn't use fees (or they didn't load). */
  const nextTermFeesFor = (classSectionId: string) =>
    billCoverage?.feesEnabled ? billCoverage.classes.find((c) => c.classSectionId === classSectionId) : undefined;

  function requestRelease(workflow: GradeSignoffWorkflow) {
    if (nextTermFeesFor(workflow.classSectionId)) setReleaseTarget(workflow);
    else void handleReleaseGradebook(workflow);
  }

  const classesWithoutFees = gradeWorkflows
    .filter((w) => w.status === 'pending_release' && nextTermFeesFor(w.classSectionId)?.ready === false)
    .map((w) => w.className);
  const releaseTargetFees = releaseTarget ? nextTermFeesFor(releaseTarget.classSectionId) : undefined;

  async function handleReleaseGradebook(workflow: GradeSignoffWorkflow) {
    const token = getAccessToken();
    if (!token) return;
    setSignoffBusyClassId(workflow.classSectionId);
    try {
      await releaseGradeSignoff(token, {
        termId: workflow.termId,
        classSectionId: workflow.classSectionId,
      });
      showSuccess(`${workflow.className} results released.`);
      await loadGradeWorkflows();
    } catch (err) {
      const issues = err instanceof ApiClientError && err.code === 'RELEASE_BLOCKED'
        ? (err.details as { issues?: string[] } | undefined)?.issues
        : undefined;
      if (issues) setReleaseBlocked([{ className: workflow.className, issues }]);
      else showActionError(err);
    } finally {
      setSignoffBusyClassId('');
    }
  }

  const resultSubjectIds = useMemo(
    () => (classResults?.subjects ?? []).map((subject) => subject.subjectId),
    [classResults],
  );

  const weightedResultRows = useMemo(
    () => (classResults?.rows ?? []).map((row) => ({
      studentId: row.student._id,
      studentName: `${row.student.firstName} ${row.student.lastName}`,
      studentNumber: row.student.studentNumber,
      photoUrl: row.student.photoUrl,
      resultsBySubject: new Map(row.results.map((result) => [result.subjectId, result])),
      totalScore: row.total,
      percentage: row.average ?? 0,
      average: row.average,
      letterGrade: row.letterGrade,
      provisional: row.provisional,
      hasAnyScore: row.total !== null,
      position: row.position,
    })),
    [classResults],
  );

  const filteredWeightedResultRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return weightedResultRows;
    return weightedResultRows.filter((row) =>
      `${row.studentName} ${row.studentNumber}`.toLowerCase().includes(query),
    );
  }, [searchQuery, weightedResultRows]);

  const filteredAssessments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return assessments.filter((a) => {
      if (assessmentDate && a.date.slice(0, 10) !== assessmentDate) return false;
      if (!query) return true;
      const hay = [
        a.name,
        a.createdByName ?? '',
        TYPE_LABELS[a.type],
        a.date,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(query);
    });
  }, [assessments, assessmentDate, searchQuery]);

  const resultStats = useMemo(() => {
    // Only complete results: a half-graded term has no average to compare.
    const scoredRows = weightedResultRows.filter((row) => row.average !== null);
    if (scoredRows.length === 0) return null;
    const avg = Math.round(
      scoredRows.reduce((total, row) => total + row.percentage, 0)
        / scoredRows.length,
    );
    const passed = scoredRows.filter((row) => row.percentage >= 50).length;
    const passRate = Math.round((passed / scoredRows.length) * 100);
    return { avg, passRate, total: scoredRows.length };
  }, [weightedResultRows]);

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
<div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <BookOpen className="w-3.5 h-3.5" />
                Academics &amp; Grading
              </span>
              {filterClassId && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {assessments.length} Assessment{assessments.length === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Assessment &amp; Report Cards
            </h1>
            <p className="text-xs sm:text-sm text-white/80 max-w-xl">
              Review assessments and results, manage approvals, and view term report cards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setShowCreateAssessment(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Assessment
            </button>
          </div>
        </div>

  <BrandBannerIllustration />
</div>

      {/* Grade Distribution & Performance Strip */}
      {activeTab === 'results' && resultStats && (
        <div className="grid grid-cols-2 gap-4">
          <KpiCard
            label="Average weighted score"
            value={`${resultStats.avg}%`}
            icon={<Award />}
            description={`${resultStats.total} students`}
            className="min-w-0"
          />
          <KpiCard
            label="Weighted pass rate"
            value={`${resultStats.passRate}%`}
            icon={<ClipboardCheck />}
            accent="green"
            description="Weighted score ≥ 50%"
            className="min-w-0"
          />
        </div>
      )}

      {/* Banner */}
        {(loadError ?? periodError) && (
          <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            <span>{loadError ?? periodError}</span>
            <button onClick={() => setLoadError(null)} className="opacity-70 hover:opacity-100" aria-label="Dismiss">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex max-w-full gap-1 overflow-x-auto p-1 bg-white rounded-2xl shadow-sm border border-gray-100 sm:w-fit [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              {
                id: 'assessments',
                label: 'Assessments',
                icon: ClipboardCheck,
                ...(filterClassId ? { count: assessments.length } : {}),
              },
              { id: 'results', label: 'Results', icon: FileSpreadsheet, count: weightedResultRows.length },
              { id: 'report-cards', label: 'Report Cards', icon: Award },
              {
                id: 'sign-offs',
                label: 'Result Sign-offs',
                shortLabel: 'Sign-offs',
                icon: ClipboardCheck,
                count: gradeWorkflows.reduce((total, workflow) => total + workflow.signedSubjectCount, 0),
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setActiveTab(t.id);
                }}
                className={`flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-1.5 sm:gap-2 sm:px-4 sm:py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Icon className="hidden w-4 h-4 sm:block" />
                {'shortLabel' in t ? (
                  <>
                    <span className="sm:hidden">{t.shortLabel}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                  </>
                ) : (
                  t.label
                )}
                {'count' in t && (
                  <span
                    className={`text-[10px] sm:text-xs px-1.5 py-0.5 rounded-full ${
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
        {(activeTab === 'assessments' || activeTab === 'results') && (
          <div className="bg-white rounded-2xl p-3.5 border border-gray-100 shadow-sm flex flex-wrap items-center gap-2">
            <StyledSelect
              value={filterClassId}
              onChange={(e) => {
                setFilterClassId(e.target.value);
                setFilterSubjectId('');
                setAssessments([]);
                setResults([]);
                setClassSubjects([]);
                setClassSubjectsLoadedFor('');
                setClassSubjectsError(null);
              }}
              className="bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-xs font-semibold text-gray-700"
            >
              <option value="">Select class...</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </StyledSelect>

            <StyledSelect
              value={filterSubjectId}
              onChange={(e) => {
                setFilterSubjectId(e.target.value);
                setAssessments([]);
                setResults([]);
              }}
              disabled={!filterClassId || classSubjectsLoading || Boolean(classSubjectsError)}
              aria-label="Filter by subject"
              className="min-w-[200px] bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-xs font-semibold text-gray-700"
            >
              <option value="">
                {!filterClassId
                  ? 'Select a class first...'
                  : classSubjectsLoading
                    ? 'Loading subjects...'
                    : classSubjectsError
                      ? 'Could not load subjects'
                    : classSubjects.length
                      ? 'All Subjects'
                      : 'No subjects assigned'}
              </option>
              {classSubjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </StyledSelect>

            {activeTab === 'assessments' && (
              <>
                <div className="min-w-[165px]">
                  <DatePicker
                    value={assessmentDate}
                    onChange={setAssessmentDate}
                    placeholder="All dates"
                    allowClear
                  />
                </div>
                <div className="relative min-w-[210px]">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search assessment or teacher..."
                    className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-full text-xs focus:outline-none focus:border-[var(--krakye-purple)]"
                  />
                </div>
              </>
            )}

            {activeTab === 'results' && (
              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Student name..."
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-full text-xs focus:outline-none focus:border-[var(--krakye-purple)]"
                />
              </div>
            )}
          </div>
        )}
        {activeTab === 'sign-offs' && (
          <div className="bg-white rounded-2xl p-3.5 border border-gray-100 shadow-sm flex flex-wrap items-center gap-2">
            <StyledSelect
              value={filterClassId}
              onChange={(e) => {
                setFilterClassId(e.target.value);
                setFilterSubjectId('');
                setClassSubjects([]);
                setClassSubjectsLoadedFor('');
                setClassSubjectsError(null);
                setAssessments([]);
                setResults([]);
              }}
              aria-label="Filter sign-offs by class"
              className="bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-xs font-semibold text-gray-700"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </StyledSelect>
          </div>
        )}

        {/* Tab Content */}
        {activeTab === 'assessments' ? (
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            {!filterClassId ? (
              <div className="text-center py-16">
                <ClipboardCheck className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-600 font-medium">Select a class to view assessments</p>
              </div>
            ) : loading ? (
              <div className="flex items-center justify-center py-16">
                <LoadingCap className="py-0" />
              </div>
            ) : assessments.length === 0 ? (
              <div className="text-center py-16">
                <ClipboardCheck className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-500 font-medium">No assessments yet</p>
                <p className="text-xs text-gray-400 mt-1">
                  Create a test, quiz, or exam for the assigned teachers to grade
                </p>
              </div>
            ) : filteredAssessments.length === 0 ? (
              <div className="text-center py-16">
                <Search className="w-8 h-8 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-500 font-medium">
                  No assessments match your search or date filter
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                    <tr>
                      <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                      <th className="px-4 py-2.5 font-semibold">Assessment</th>
                      <th className="px-4 py-2.5 font-semibold">Type</th>
                      <th className="px-4 py-2.5 font-semibold">Subject / Class</th>
                      <th className="px-4 py-2.5 font-semibold">Term / Date</th>
                      <th className="px-4 py-2.5 font-semibold">Max / Weight</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredAssessments.map((a, index) => (
                      <tr key={a._id} className="transition-colors hover:bg-[var(--krakye-tint)]/35">
                        <td className="px-4 py-3">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500">
                            {index + 1}
                          </span>
                        </td>
                        <td className="max-w-[260px] px-4 py-3">
                          <p className="truncate text-sm font-semibold text-gray-900">{a.name}</p>
                          <p className="truncate text-[11px] text-[var(--krakye-muted)]">
                            {a.createdByName ?? 'Creator unavailable'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex whitespace-nowrap rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--krakye-purple)]">
                            {TYPE_LABELS[a.type]}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <p className="whitespace-nowrap text-xs font-semibold text-gray-800">
                            {subjectMap.get(a.subjectId) ?? 'Subject'}
                          </p>
                          <p className="whitespace-nowrap text-[11px] text-[var(--krakye-muted)]">
                            {classMap.get(a.classSectionId) ?? 'Class'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="whitespace-nowrap text-xs font-medium text-gray-800">
                            {termMap.get(a.termId) ?? 'Term'}
                          </p>
                          <p className="whitespace-nowrap text-[11px] text-[var(--krakye-muted)]">{a.date}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="whitespace-nowrap text-xs font-semibold text-gray-800 tabular-nums">
                            Max: {a.maxScore}
                          </p>
                          <p className="whitespace-nowrap text-[11px] text-amber-700 tabular-nums">
                            Weight: {a.weight === undefined ? 'Not set' : `${a.weight}%`}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-3">
                            <Link
                              href={`/dashboard/assessment/${a._id}`}
                              className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline whitespace-nowrap"
                            >
                              View Scores →
                            </Link>
                            {isExamType(a.type) && !hasOtherExam(a) ? null : (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(a)}
                                aria-label={`Delete ${a.name}`}
                                title="Delete"
                                className="rounded-full p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === 'results' ? (
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            {loading || classSubjectsLoading || resultsRosterLoading ? (
              <div className="flex items-center justify-center py-16">
                <LoadingCap className="py-0" />
              </div>
            ) : !termId || !filterClassId ? (
              <div className="text-center py-16">
                <FileSpreadsheet className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-600 font-medium">Select a term and class</p>
                <p className="text-xs text-gray-400 mt-1">Results appear after both filters are selected.</p>
              </div>
            ) : classSubjectsError ? (
              <div className="text-center py-16">
                <FileSpreadsheet className="w-10 h-10 mx-auto text-red-300 mb-3" />
                <p className="text-sm text-gray-600 font-medium">Could not load subjects for this class</p>
                <p className="text-xs text-gray-400 mt-1">{classSubjectsError}</p>
              </div>
            ) : resultsRosterError ? (
              <div className="text-center py-16">
                <FileSpreadsheet className="w-10 h-10 mx-auto text-red-300 mb-3" />
                <p className="text-sm text-gray-600 font-medium">Could not load students</p>
                <p className="text-xs text-gray-400 mt-1">{resultsRosterError}</p>
              </div>
            ) : weightedResultRows.length === 0 ? (
              <div className="text-center py-16">
                <FileSpreadsheet className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-500">No results found</p>
              </div>
            ) : filteredWeightedResultRows.length === 0 ? (
              <div className="text-center py-16">
                <Search className="w-8 h-8 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-500">No students match your search</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                {classResults && !classResults.final ? (
                  <p className="border-b border-amber-100 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-800">
                    <span className="font-semibold">Provisional.</span>{' '}
                    {RESULT_STATUS_COPY[classResults.status]} Greyed figures are the weighted marks of the assessments graded to date;
                    averages and grades appear once a subject is fully graded with weights at 100%.
                  </p>
                ) : null}
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-[11px] text-gray-500">
                    <tr>
                      <th className="sticky left-0 z-10 bg-gray-50 px-4 py-3 font-semibold">Student</th>
                      {resultSubjectIds.map((subjectId) => (
                        <th
                          key={subjectId}
                          title={subjectMap.get(subjectId) ?? 'Subject'}
                          className="whitespace-nowrap px-4 py-3 text-right font-semibold"
                        >
                          {subjectCodeMap.get(subjectId) ||
                            subjectMap.get(subjectId)?.slice(0, 3).toUpperCase() ||
                            'SUB'}
                        </th>
                      ))}
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">Total</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">Average</th>
                      <th className="px-4 py-3 text-right font-semibold">Grade</th>
                      <th className="px-4 py-3 text-right font-semibold">Position</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredWeightedResultRows.map((row) => (
                      <tr key={row.studentId} className="hover:bg-gray-50/50">
                        <td className="sticky left-0 z-10 bg-white px-4 py-3">
                          <div className="flex min-w-40 items-center gap-2">
                            {row.photoUrl ? (
                              <NextImage
                                src={row.photoUrl}
                                alt=""
                                width={28}
                                height={28}
                                unoptimized={!canOptimizeImage(row.photoUrl)}
                                className="h-7 w-7 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-purple-50 text-[10px] font-bold text-purple-700">
                                {row.studentName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}
                              </span>
                            )}
                            <span className="font-semibold text-gray-900">{row.studentName}</span>
                          </div>
                        </td>
                        {resultSubjectIds.map((subjectId) => {
                          const result = row.resultsBySubject.get(subjectId);
                          return (
                            <td
                              key={subjectId}
                              title={result?.provisional && result.score !== null
                                ? `Provisional: ${result.gradedCount} of ${result.assessmentCount} assessments graded`
                                : undefined}
                              className={`whitespace-nowrap px-4 py-3 text-right tabular-nums ${
                                result?.provisional ? 'text-gray-400' : 'text-gray-700'
                              }`}
                            >
                              {result?.percentage != null
                                ? result.percentage.toFixed(2)
                                : result?.score != null
                                  ? result.score
                                  : '—'}
                            </td>
                          );
                        })}
                        <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-gray-900">
                          {row.totalScore != null ? row.totalScore.toFixed(2) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-gray-700">
                          {row.average != null ? `${row.average.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {row.letterGrade ? (
                            <GradeText grade={row.letterGrade} className="text-gray-900" />
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-gray-700">
                          {row.position ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === 'sign-offs' ? (
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-4 py-4 sm:px-6 sm:py-5 border-b border-gray-100">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-gray-900">Term Grade Approvals</h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Review subject-by-subject sign-offs, approve completed gradebooks, then release results when ready.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                {isFullAdmin && termId && !signoffLoading && readyToRelease > 1 ? (
                  <button
                    type="button"
                    onClick={() => setReleaseAllOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--krakye-purple-deep)] transition cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    Release All Results ({readyToRelease})
                  </button>
                ) : null}
                {isFullAdmin && termId && !signoffLoading && pendingGradebooks > 0 ? (
                  <button
                    type="button"
                    onClick={() => setRemindOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-white px-4 py-2 text-xs font-semibold text-[var(--krakye-purple)] hover:border-[var(--krakye-purple)] hover:bg-purple-50 transition cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    Remind Teachers
                  </button>
                ) : null}
                </div>
              </div>
            </div>
            {signoffLoading ? (
              <div className="flex items-center justify-center py-16">
                <LoadingCap className="py-0" />
              </div>
            ) : !termId ? (
              <div className="text-center py-14">
                <ClipboardCheck className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-600 font-medium">Select a term to review sign-offs</p>
              </div>
            ) : gradeWorkflows.length === 0 ? (
              <div className="text-center py-14">
                <ClipboardCheck className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-600 font-medium">No classes found for this term</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {gradeWorkflows.map((workflow) => {
                  const isOpen = gradeWorkflows.length === 1 || openClassIds.has(workflow.classSectionId);
                  // Signed-off subjects first (reviewed ones ahead of those awaiting review), then by name.
                  const orderedSubjects = [...workflow.subjects].sort(
                    (a, b) =>
                      Number(b.signedOff) - Number(a.signedOff)
                      || Number(b.classTeacherSignedOff) - Number(a.classTeacherSignedOff)
                      || a.subjectName.localeCompare(b.subjectName),
                  );
                  return (
                  <div key={workflow.classSectionId} className="px-4 py-4 sm:px-6 sm:py-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleClass(workflow.classSectionId)}
                        aria-expanded={isOpen}
                        disabled={gradeWorkflows.length === 1}
                        className="flex min-w-0 flex-1 items-start gap-2 text-left disabled:cursor-default"
                      >
                        <ChevronRight
                          className={`mt-0.5 h-4 w-4 shrink-0 text-gray-400 transition-transform ${isOpen ? 'rotate-90' : ''} ${
                            gradeWorkflows.length === 1 ? 'hidden' : ''
                          }`}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-bold text-gray-900">{workflow.className}</span>
                          <span className="mt-1 block text-xs text-gray-500">
                            {workflow.termName} · {workflow.signedSubjectCount}/{workflow.subjectCount} subjects signed off
                            {' · '}{workflow.classTeacherSignedSubjectCount}/{workflow.subjectCount} class reviews
                          </span>
                        </span>
                      </button>
                      <div className="flex w-40 shrink-0 flex-col items-end gap-1.5 sm:w-48">
                        {workflow.status === 'pending_release' ? (
                          <button
                            type="button"
                            onClick={() => requestRelease(workflow)}
                            disabled={signoffBusyClassId === workflow.classSectionId}
                            title={RESULT_STATUS_COPY.pending_release}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 transition cursor-pointer disabled:cursor-wait"
                          >
                            {signoffBusyClassId === workflow.classSectionId ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ClipboardCheck className="w-3.5 h-3.5" />
                            )}
                            Release Results
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                              workflow.status === 'released'
                                ? 'text-emerald-700'
                                : workflow.status === 'awaiting_admin'
                                  ? 'text-[var(--krakye-purple)]'
                                  : 'text-amber-700'
                            }`}
                          >
                            <span
                              aria-hidden
                              className={`h-1.5 w-1.5 rounded-full ${
                                workflow.status === 'released'
                                  ? 'bg-emerald-500'
                                  : workflow.status === 'awaiting_admin'
                                    ? 'bg-[var(--krakye-purple)]'
                                    : 'bg-amber-500'
                              }`}
                            />
                            {WORKFLOW_STATUS_LABELS[workflow.status] ?? workflow.status}
                          </span>
                        )}
                        {workflow.status === 'awaiting_subject_signoffs' || workflow.status === 'awaiting_class_teacher' ? (() => {
                          const done = workflow.status === 'awaiting_subject_signoffs'
                            ? workflow.signedSubjectCount
                            : workflow.classTeacherSignedSubjectCount;
                          const total = workflow.subjectCount;
                          const percent = total > 0 ? Math.round((done / total) * 100) : 0;
                          return (
                            <div className="w-full">
                              <div
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={total}
                                aria-valuenow={done}
                                aria-label={`${done} of ${total} ${workflow.status === 'awaiting_subject_signoffs' ? 'subjects signed off' : 'subjects reviewed'}`}
                                className="h-2 w-full overflow-hidden rounded-full bg-gray-100"
                              >
                                <div
                                  className="h-full rounded-full bg-emerald-500 transition-[width] duration-500"
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                              <p className="mt-1 text-right text-[11px] font-semibold tabular-nums text-gray-600">
                                {done}/{total} {workflow.status === 'awaiting_subject_signoffs' ? 'Signed Off' : 'Reviewed'}
                              </p>
                            </div>
                          );
                        })() : null}
                      </div>
                    </div>

                    {!isOpen ? null : workflow.subjects.length > 0 ? (
                      <div className="overflow-x-auto rounded-2xl border border-gray-100">
                        <table className="w-full min-w-[720px] text-left text-xs">
                          <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                            <tr>
                              <th className="px-4 py-2.5 font-semibold">Subject</th>
                              <th className="px-4 py-2.5 font-semibold">Teacher</th>
                              <th className="px-4 py-2.5 text-right font-semibold">Grades</th>
                              <th className="px-4 py-2.5 text-right font-semibold">Weight</th>
                              <th className="px-4 py-2.5 font-semibold">Subject Sign-off</th>
                              <th className="px-4 py-2.5 font-semibold">Class Review</th>
                              <th className="px-4 py-2.5 text-right font-semibold">
                                <span className="sr-only">Actions</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {orderedSubjects.map((subject) => {
                              const detailHref = `/dashboard/assessment/sign-offs/${workflow.classSectionId}/${subject.subjectId}?termId=${encodeURIComponent(workflow.termId)}`;
                              return (
                              <tr
                                key={subject.subjectId}
                                onClick={subject.signedOff ? () => router.push(detailHref) : undefined}
                                className={subject.signedOff ? 'cursor-pointer transition hover:bg-purple-50/40' : undefined}
                              >
                                <td className="whitespace-nowrap px-4 py-3 font-semibold text-gray-800">
                                  {subject.signedOff ? (
                                    <Link
                                      href={detailHref}
                                      onClick={(event) => event.stopPropagation()}
                                      className="hover:text-[var(--krakye-purple)] hover:underline"
                                    >
                                      {subject.subjectName}
                                    </Link>
                                  ) : (
                                    subject.subjectName
                                  )}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-gray-600">{subject.teacherName}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-gray-700">
                                  {subject.gradesEntered}/{subject.gradesExpected}
                                </td>
                                <td
                                  className={`whitespace-nowrap px-4 py-3 text-right tabular-nums ${
                                    subject.weightTotal === 100 ? 'text-gray-700' : 'text-amber-700'
                                  }`}
                                >
                                  {subject.weightTotal}%
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`whitespace-nowrap px-2 py-1 rounded-full text-[10px] font-semibold ${
                                      subject.signedOff
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : subject.complete
                                          ? 'bg-purple-50 text-purple-700'
                                          : 'bg-gray-100 text-gray-600'
                                    }`}
                                  >
                                    {subject.signedOff ? 'Signed Off' : subject.complete ? 'Ready to Sign Off' : 'In Progress'}
                                  </span>
                                  {!subject.signedOff && subject.sentBack ? (
                                    <span
                                      title={subject.sentBack.note}
                                      className="ml-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700"
                                    >
                                      Sent Back
                                    </span>
                                  ) : null}
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`whitespace-nowrap px-2 py-1 rounded-full text-[10px] font-semibold ${
                                      subject.classTeacherSignedOff
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : subject.signedOff
                                          ? 'bg-purple-50 text-purple-700'
                                          : 'bg-gray-100 text-gray-600'
                                    }`}
                                  >
                                    {subject.classTeacherSignedOff
                                      ? 'Class Reviewed'
                                      : subject.signedOff
                                        ? 'Review Pending'
                                        : 'Awaiting Subject Teacher'}
                                  </span>
                                  {subject.returnedToClassTeacher ? (
                                    <span
                                      title={subject.returnedToClassTeacher.note}
                                      className="ml-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700"
                                    >
                                      Returned
                                    </span>
                                  ) : null}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-right">
                                  {subject.canSendBack ? (
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        setSendBackTarget({ workflow, subject });
                                      }}
                                      className="rounded-full border border-amber-200 px-3 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-50"
                                    >
                                      Send Back
                                    </button>
                                  ) : null}
                                </td>
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-amber-700">No subjects are assigned to this class.</p>
                    )}

                    {!isOpen ? null : workflow.canAdminSignOff ? (
                      <button
                        type="button"
                        onClick={() => setApproveTarget(workflow)}
                        disabled={signoffBusyClassId === workflow.classSectionId}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors"
                      >
                        {signoffBusyClassId === workflow.classSectionId ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ClipboardCheck className="w-4 h-4" />
                        )}
                        Admin Sign-off
                      </button>
                    ) : workflow.status === 'pending_release' ? (
                      <p className="text-xs text-gray-500">{RESULT_STATUS_COPY.pending_release}</p>
                    ) : workflow.status === 'released' ? (
                      <p className="text-xs font-semibold text-emerald-700">Results released.</p>
                    ) : workflow.status === 'awaiting_subject_signoffs' ? (
                      <p className="text-xs text-gray-500">Waiting for subject teachers to sign off.</p>
                    ) : workflow.status === 'awaiting_class_teacher' ? (
                      <p className="text-xs text-gray-500">Waiting for the class teacher to review each signed-off subject.</p>
                    ) : (
                      <p className="text-xs text-gray-500">Waiting for administrator approval.</p>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Report Cards Tab */
          <div className="space-y-4">
            {isFullAdmin ? (
              <div role="tablist" aria-label="Report cards view" className="inline-flex rounded-full bg-gray-100 p-1">
                {(
                  [
                    ['cards', 'Report Cards'],
                    ['remarks', "Headteacher's Remarks"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={rcView === key}
                    onClick={() => setRcView(key)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      rcView === key ? 'bg-white text-[var(--krakye-purple)] shadow-sm' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="bg-white rounded-2xl p-3.5 border border-gray-100 shadow-sm flex flex-wrap items-center gap-2">
              <StyledSelect
                value={rcClassId}
                onChange={(e) => {
                  const classId = e.target.value;
                  setRcClassId(classId);
                  setRcRoster([]);
                  setLoadingRcRoster(Boolean(classId));
                }}
                aria-label="Class for report cards"
                className="bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-xs font-semibold text-gray-700"
              >
                <option value="">Select class...</option>
                {classes.map((classSection) => (
                  <option key={classSection._id} value={classSection._id}>
                    {classSection.name}
                  </option>
                ))}
              </StyledSelect>
              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={rcSearchQuery}
                  onChange={(e) => setRcSearchQuery(e.target.value)}
                  disabled={!rcClassId}
                  placeholder="Search students..."
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-full text-xs focus:outline-none focus:border-[var(--krakye-purple)] disabled:opacity-50"
                />
              </div>
            </div>

            {isFullAdmin && rcView === 'remarks' ? (
              <HeadteacherRemarks
                classId={rcClassId}
                termId={termId}
                students={filteredRcRoster}
                rosterSize={rcRoster.length}
                loading={loadingRcRoster}
              />
            ) : (
              <ReportCardRoster
                classId={rcClassId}
                termId={termId}
                academicYearName={year?.name ?? ''}
                students={filteredRcRoster}
                rosterSize={rcRoster.length}
                loading={loadingRcRoster}
              />
            )}
          </div>
        )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name ?? 'Assessment'}?`}
        description={
          deleteTarget?.type === 'midterm'
            ? 'Do this only if the class isn’t sitting a mid-term in this subject this term. You can add the Mid-Term back later from New Assessment.'
            : 'It will be removed from this subject. Assessments that already have scores can’t be deleted.'
        }
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const token = getAccessToken();
          if (!token || !deleteTarget) return;
          setDeleting(true);
          try {
            await deleteAssessment(token, deleteTarget._id);
            toast.success(`${deleteTarget.name} deleted.`);
            setDeleteTarget(null);
            await loadAssessmentData();
          } catch (err) {
            showActionError(err);
          } finally {
            setDeleting(false);
          }
        }}
      />

      <ConfirmModal
        open={releaseAllOpen}
        title="Release All Results?"
        description={`Results for the ${readyToRelease} approved ${readyToRelease === 1 ? 'class' : 'classes'} in ${term?.name ?? 'this term'} go out to parents, who get a notification on their phone. This can't be undone.${
          classesWithoutFees.length > 0
            ? ` Not every pupil has been billed for next term in ${classesWithoutFees.join(', ')}, so their report cards go out without those fees.`
            : ''
        }`}
        confirmLabel={classesWithoutFees.length > 0 ? 'Release Without Fees' : 'Release All'}
        busyLabel="Releasing..."
        busy={releasingAll}
        onCancel={() => setReleaseAllOpen(false)}
        onConfirm={async () => {
          const token = getAccessToken();
          if (!token || !termId) return;
          setReleasingAll(true);
          try {
            const { released, blocked } = await releaseAllGradeSignoffs(token, { termId: termId });
            setReleaseAllOpen(false);
            if (released.length > 0) {
              showSuccess(`Results released for ${released.length} ${released.length === 1 ? 'class' : 'classes'}.`);
            } else if (blocked.length === 0) {
              showSuccess('No approved results were waiting to be released.');
            }
            if (blocked.length > 0) setReleaseBlocked(blocked);
            await loadGradeWorkflows();
          } catch (err) {
            showActionError(err);
          } finally {
            setReleasingAll(false);
          }
        }}
      />

      {releaseTarget && releaseTargetFees && billCoverage ? (
        <NextTermFeesModal
          className={releaseTarget.className}
          termName={releaseTarget.termName}
          coverage={billCoverage}
          fees={releaseTargetFees}
          releasing={signoffBusyClassId === releaseTarget.classSectionId}
          onClose={() => setReleaseTarget(null)}
          onRelease={async () => {
            await handleReleaseGradebook(releaseTarget);
            setReleaseTarget(null);
          }}
        />
      ) : null}

      <Modal
        open={Boolean(releaseBlocked)}
        onClose={() => setReleaseBlocked(null)}
        size="lg"
        icon={AlertTriangle}
        title="Some Results Weren't Released"
        subtitle="These classes still have open items. Their report cards stay unreleased until they're done."
        footer={
          <>
            {termId ? (
              <Link
                href={`/dashboard/academics-setup/terms/${termId}`}
                className="rounded-full border border-purple-200 bg-white px-4 py-2 text-xs font-semibold text-[var(--krakye-purple)] hover:border-[var(--krakye-purple)]"
              >
                Open Term Completion
              </Link>
            ) : null}
            <ModalAction onClick={() => setReleaseBlocked(null)}>Got It</ModalAction>
          </>
        }
      >
        <div className="space-y-4 pb-1">
          {releaseBlocked?.map((item) => (
            <div key={item.className}>
              <p className="mb-1.5 text-sm font-bold text-gray-900">{item.className}</p>
              <ul className="space-y-1">
                {item.issues.map((issue) => (
                  <li key={issue} className="flex gap-2 text-xs text-amber-900">
                    <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                    {issue}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Modal>

      <ConfirmModal
        open={remindOpen}
        title="Remind Teachers?"
        description={`Teachers with grades still to enter, sign off or review for ${term?.name ?? 'this term'} get a reminder on their phone and in their notifications. ${pendingGradebooks} ${pendingGradebooks === 1 ? 'gradebook is' : 'gradebooks are'} still waiting on a teacher.`}
        confirmLabel="Send Reminders"
        busyLabel="Sending..."
        busy={reminding}
        onCancel={() => setRemindOpen(false)}
        onConfirm={async () => {
          const token = getAccessToken();
          if (!token || !termId) return;
          setReminding(true);
          try {
            const result = await remindGradeSignoffs(token, { termId: termId });
            const count = result.reminded.length;
            const noPhone = result.reminded.filter((r) => r.phonesReached === 0).length;
            const unassigned = result.subjectsWithoutTeacher
              ? ` ${result.subjectsWithoutTeacher} ${result.subjectsWithoutTeacher === 1 ? 'subject has' : 'subjects have'} no teacher, so no one was reminded about ${result.subjectsWithoutTeacher === 1 ? 'it' : 'them'}.`
              : '';
            if (count === 0 && result.skipped.length > 0) {
              toast.info(`Those teachers were reminded in the last hour. Try again later.${unassigned}`);
            } else if (count === 0) {
              toast.info(unassigned.trim() || 'Every gradebook is already signed off.');
            } else {
              const phoneNote = noPhone
                ? ` ${noPhone} ${noPhone === 1 ? 'has' : 'have'} no phone with notifications on, so they will see it in the app.`
                : '';
              toast.success(`Reminded ${count} ${count === 1 ? 'teacher' : 'teachers'}.${phoneNote}${unassigned}`);
            }
            setRemindOpen(false);
          } catch (err) {
            showActionError(err);
          } finally {
            setReminding(false);
          }
        }}
      />

      <SendBackModal
        target={sendBackTarget}
        onClose={() => setSendBackTarget(null)}
        onDone={async () => {
          setSendBackTarget(null);
          await loadGradeWorkflows();
        }}
      />
      <ApproveClassModal
        workflow={approveTarget}
        onClose={() => setApproveTarget(null)}
        onDone={async () => {
          setApproveTarget(null);
          await loadGradeWorkflows();
        }}
      />

      {/* Create Assessment Modal */}
      {showCreateAssessment && (
        <CreateAssessmentModal
          terms={terms}
          defaultTermId={termId}
          classes={classes}
          subjects={subjects}
          onClose={() => setShowCreateAssessment(false)}
          onCreated={async (createdTermId) => {
            setShowCreateAssessment(false);
            showSuccess('Assessment created.');
            // Show the term it was added to, so it can be seen.
            if (createdTermId !== termId) setPeriod(selectedYearId, createdTermId);
            else await loadAssessmentData();
          }}
          onError={showActionError}
        />
      )}

    </div>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function CreateAssessmentModal({
  terms,
  defaultTermId,
  classes,
  subjects,
  onClose,
  onCreated,
  onError,
}: {
  terms: Term[];
  /** The term chosen in the top bar. */
  defaultTermId: string;
  classes: ClassSection[];
  subjects: Subject[];
  onClose: () => void;
  onCreated: (termId: string) => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<AssessmentType>('class_test');
  const [termId, setTermId] = useState(defaultTermId);
  const [classSectionId, setClassSectionId] = useState(classes[0]?._id ?? '');
  const [subjectId, setSubjectId] = useState(subjects[0]?._id ?? '');
  const [maxScore, setMaxScore] = useState(100);
  const [weight, setWeight] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  // Mid-Term and Exam are offered only if this class subject doesn't already have one that term.
  const [typeOptions, setTypeOptions] = useState<AssessmentType[]>(() => availableAssessmentTypes([{ type: 'midterm' }, { type: 'exam' }]));
  useEffect(() => {
    const token = getAccessToken();
    if (!token || !termId || !classSectionId || !subjectId) return;
    let active = true;
    getAssessments(token, { termId, classSectionId, subjectId })
      .then((response) => {
        if (!active) return;
        const options = availableAssessmentTypes(response.assessments);
        setTypeOptions(options);
        setType((current) => (options.includes(current) ? current : 'class_test'));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [termId, classSectionId, subjectId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    const assessmentWeight = weight.trim() ? Number(weight) : undefined;
    if (
      assessmentWeight !== undefined
      && (!Number.isFinite(assessmentWeight) || assessmentWeight < 0 || assessmentWeight > 100)
    ) {
      onError(new Error('Assessment weight must be between 0 and 100.'));
      return;
    }
    setSubmitting(true);
    try {
      await createAssessment(token, {
        name: name.trim(),
        type,
        termId,
        classSectionId,
        subjectId,
        maxScore: Number(maxScore) || 100,
        ...(assessmentWeight !== undefined ? { weight: assessmentWeight } : {}),
        date,
      });
      await onCreated(termId);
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
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100">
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
              placeholder="e.g. Class Test 1"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Type</label>
              <StyledSelect
                value={type}
                onChange={(e) => setType(e.target.value as AssessmentType)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {typeOptions.map((option) => (
                  <option key={option} value={option}>
                    {TYPE_LABELS[option]}
                  </option>
                ))}
              </StyledSelect>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Term</label>
              <StyledSelect
                required
                value={termId}
                onChange={(e) => setTermId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                <option value="" disabled>Select an active term</option>
                {terms.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </StyledSelect>
              <p className="mt-1 text-[11px] text-gray-500">
                Assessments are linked to the selected term. Future or ended terms require an admin correction override.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Class</label>
              <StyledSelect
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
              </StyledSelect>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Subject</label>
              <StyledSelect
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
              </StyledSelect>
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
              <label className="block text-xs font-semibold text-gray-600 mb-1">Weight (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="Set now or later"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
          <p className="text-[11px] text-gray-500">
            Set weights now or after grades are entered. Subject weights must total 100% before sign-off.
          </p>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Date</label>
            <DatePicker required value={date} onChange={setDate} placeholder="Select date" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-full"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold rounded-full"
            >
              {submitting ? 'Creating…' : 'Create Assessment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


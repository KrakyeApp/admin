'use client';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { KpiCard } from '@/components/kpi-card';
import {
  getAssessments,
  getClassRoster,
  getClasses,
  getExamResults,
  getSubjects,
  getTerms,
  type Assessment,
  type AssessmentType,
  type GradeEntryResult,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import {
  ArrowLeft,
  Award,
  ClipboardCheck,
  Search,
  Users,
} from 'lucide-react';
import NextImage from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { canOptimizeImage } from '@/lib/images';
import { LoadingCap } from '@/components/loading-states';

const TYPE_LABELS: Record<AssessmentType, string> = {
  class_test: 'Class Test',
  quiz: 'Quiz',
  assignment: 'Assignment',
  midterm: 'Mid-Term',
  exam: 'Exam',
  final_exam: 'Exam',
};

interface ScoreRow {
  studentId: string;
  studentNumber: string;
  name: string;
  photoUrl?: string;
  score: string;
}

export default function AssessmentScoresPage() {
  const params = useParams<{ assessmentId: string }>();
  const assessmentId = params?.assessmentId ?? '';

  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [className, setClassName] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [termName, setTermName] = useState('');
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const token = getAccessToken();
    let active = true;

    Promise.resolve().then(() => {
      if (!active) return;
      if (!token || !assessmentId) {
        setLoading(false);
        setError('Sign in again to view assessment scores.');
        return;
      }

      setLoading(true);
      setError(null);

      return Promise.all([
        getAssessments(token),
        getClasses(token),
        getSubjects(token),
        getTerms(token),
      ])
        .then(async ([assessRes, clsRes, subRes, termRes]) => {
          if (!active) return;
          const found = assessRes.assessments.find((a) => a._id === assessmentId) ?? null;
          if (!found) {
            setError('Assessment not found.');
            setLoading(false);
            return;
          }
          setAssessment(found);
          setClassName(
            clsRes.classes.find((c) => c._id === found.classSectionId)?.name ?? '',
          );
          setSubjectName(
            subRes.subjects.find((s) => s._id === found.subjectId)?.name ?? '',
          );
          setTermName(
            termRes.terms.find((t) => t._id === found.termId)?.name ?? '',
          );

          const [rosterRes, resultsRes] = await Promise.all([
            getClassRoster(token, found.classSectionId),
            getExamResults(token, {
              termId: found.termId,
              classSectionId: found.classSectionId,
              subjectId: found.subjectId,
            }),
          ]);

          if (!active) return;
          const existingMap = new Map<string, GradeEntryResult>();
          for (const r of resultsRes.results) {
            const aid = typeof r.assessmentId === 'string' ? r.assessmentId : r.assessmentId._id;
            if (aid === found._id) {
              const sid = typeof r.studentId === 'string' ? r.studentId : r.studentId._id;
              existingMap.set(sid, r);
            }
          }

          setRows(
            rosterRes.roster.map((item) => {
              const existing = existingMap.get(item.student._id);
              return {
                studentId: item.student._id,
                studentNumber: item.student.studentNumber,
                name: `${item.student.firstName} ${item.student.lastName}`,
                photoUrl: item.student.photoUrl,
                score: existing ? String(existing.score) : '',
              };
            }),
          );
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Failed to load assessment scores.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });

    return () => {
      active = false;
    };
  }, [assessmentId]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      `${row.name} ${row.studentNumber}`.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const stats = useMemo(() => {
    const numeric = rows
      .map((r) => (r.score.trim() !== '' ? Number(r.score) : NaN))
      .filter((n) => Number.isFinite(n));
    const graded = numeric.length;
    const avg =
      graded > 0
        ? Math.round((numeric.reduce((sum, n) => sum + n, 0) / graded) * 10) / 10
        : null;
    const highest = graded > 0 ? Math.max(...numeric) : null;
    return { graded, avg, highest };
  }, [rows]);

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/dashboard/assessment"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Assessments
        </Link>
      </div>

      {/* Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
              <ClipboardCheck className="w-3.5 h-3.5" />
              {assessment ? TYPE_LABELS[assessment.type] : 'Assessment Scores'}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              {assessment?.name ?? 'Assessment Scores'}
            </h1>
            {assessment && (
              <p className="text-xs sm:text-sm text-white/80">
                {[className, subjectName, termName, assessment.date]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
          {assessment && (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <span className="px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-md text-xs font-semibold">
                Max Score: {assessment.maxScore}
              </span>
              <span className="px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-md text-xs font-semibold">
                Weight: {assessment.weight === undefined ? 'Not set' : `${assessment.weight}%`}
              </span>
            </div>
          )}
        </div>
        <BrandBannerIllustration />
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-3xl bg-white border border-gray-100 py-20">
          <LoadingCap className="py-0" />
        </div>
      ) : error || !assessment ? (
        <div className="rounded-3xl bg-white border border-red-200 p-8 text-center text-sm text-red-600">
          {error ?? 'Assessment not found.'}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <KpiCard
              label="Class roster"
              value={rows.length}
              icon={<Users />}
              description="Enrolled students"
              className="min-w-0"
            />
            <KpiCard
              label="Graded"
              value={stats.graded}
              icon={<ClipboardCheck />}
              accent="green"
              description={`of ${rows.length} students`}
              className="min-w-0"
            />
            <KpiCard
              label="Average score"
              value={stats.avg !== null ? `${stats.avg} / ${assessment.maxScore}` : '—'}
              icon={<Award />}
              accent="blue"
              description="Mean raw score"
              className="min-w-0"
            />
            <KpiCard
              label="Highest score"
              value={stats.highest !== null ? `${stats.highest} / ${assessment.maxScore}` : '—'}
              icon={<Award />}
              accent="amber"
              description="Top performance"
              className="min-w-0"
            />
          </div>

          <div className="bg-white rounded-2xl p-3.5 border border-gray-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full flex-1 sm:min-w-[240px] sm:max-w-sm">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name or number..."
                aria-label="Search assessment scores by student"
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-full text-xs focus:outline-none focus:border-[var(--krakye-purple)]"
              />
            </div>
            <span className="text-xs text-[var(--krakye-muted)]">
              Showing {filteredRows.length} of {rows.length} students
            </span>
          </div>

          {rows.length === 0 ? (
            <div className="rounded-2xl bg-white border border-gray-100 p-12 text-center text-sm text-gray-500">
              No students enrolled in this class section.
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="rounded-2xl bg-white border border-gray-100 p-12 text-center text-sm text-gray-500">
              No students match your search.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-gray-200/70 bg-white">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                  <tr>
                    <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                    <th className="px-4 py-2.5 font-semibold">Student</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Raw Score</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Weighted Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredRows.map((row, index) => {
                    const hasScore = row.score.trim() !== '' && Number.isFinite(Number(row.score));
                    const weightedScore =
                      hasScore && assessment.weight !== undefined
                        ? Math.round((Number(row.score) / assessment.maxScore) * assessment.weight * 100) / 100
                        : null;

                    return (
                      <tr key={row.studentId} className="transition-colors hover:bg-[var(--krakye-tint)]/35">
                        <td className="px-4 py-3">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500">
                            {index + 1}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            {row.photoUrl ? (
                              <NextImage
                                src={row.photoUrl}
                                alt=""
                                width={34}
                                height={34}
                                unoptimized={!canOptimizeImage(row.photoUrl)}
                                className="h-8 w-8 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-50 text-[10px] font-bold text-[var(--krakye-purple)]">
                                {row.name
                                  .split(/\s+/)
                                  .map((part) => part[0])
                                  .slice(0, 2)
                                  .join('')
                                  .toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <Link
                                href={`/dashboard/people/students/${row.studentId}`}
                                className="block whitespace-nowrap text-sm font-semibold text-gray-900 hover:text-[var(--krakye-purple)]"
                              >
                                {row.name}
                              </Link>
                              <p className="whitespace-nowrap text-[11px] text-[var(--krakye-muted)]">
                                {row.studentNumber}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium tabular-nums text-gray-800">
                          {hasScore ? `${row.score} / ${assessment.maxScore}` : '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-semibold tabular-nums text-gray-900">
                          {weightedScore === null ? '—' : `${weightedScore.toFixed(2)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

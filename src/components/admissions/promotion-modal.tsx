'use client';

import { AlertTriangle, ArrowRight, GraduationCap, Loader2, Plus, RotateCcw, School, Users } from 'lucide-react';
import NextImage from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, ModalAction, ModalCancel } from '@/components/modal';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
  createClassSection,
  getAcademicYears,
  getClassRoster,
  getClasses,
  getEnrollments,
  getGradeLevels,
  getPromotionOverview,
  promoteStudents,
  type AcademicYear,
  type ClassRosterItem,
  type ClassSection,
  type Enrollment,
  type GradeLevel,
  type PromotionClass,
  type PromotionDecision,
  type PromotionOverview,
  type PromotionResult,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { canOptimizeImage } from '@/lib/images';
import { toast } from '@/lib/toast';
import { LoadingCap } from '@/components/loading-states';

type Student = ClassRosterItem['student'];
/** A target-class choice: a class id, or graduating. */
type Target = string;
const GRADUATE = '__graduate';
const CREATE = '__create';

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : err instanceof Error ? err.message : fallback;
}

function resultMessage(result: PromotionResult): string {
  const parts = [
    result.promoted ? `${result.promoted} promoted` : '',
    result.repeated ? `${result.repeated} repeated` : '',
    result.graduated ? `${result.graduated} graduated` : '',
  ].filter(Boolean);
  return parts.length ? `${parts.join(', ')}.` : 'Nobody was moved.';
}

/**
 * Promote pupils into the next academic year: the whole school, one class, or chosen pupils.
 * Opened from Admissions (whole school) or from a class's page (that class).
 */
export function PromotionModal({
  open,
  onClose,
  yearId,
  classId,
  studentId,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  /** The year to promote out of; the current year when left out. */
  yearId?: string;
  /** Opens on this class in One Class view. */
  classId?: string;
  /** With `classId`: this pupil starts ticked. */
  studentId?: string;
  /** After pupils were moved, so the screen behind can refresh. */
  onChanged?: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="2xl"
      banner
      icon={GraduationCap}
      title="Promotion"
      subtitle="Move pupils into the next academic year: the whole school, a class, or chosen pupils."
    >
      {open ? <Promotion linkedYearId={yearId ?? ''} linkedClassId={classId ?? ''} linkedStudentId={studentId ?? ''} onChanged={onChanged} /> : null}
    </Modal>
  );
}

function Promotion({
  linkedYearId,
  linkedClassId,
  linkedStudentId,
  onChanged,
}: {
  linkedYearId: string;
  linkedClassId: string;
  linkedStudentId: string;
  onChanged?: () => void;
}) {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [sourceYearId, setSourceYearId] = useState('');
  const [overview, setOverview] = useState<PromotionOverview | null>(null);
  const [targetYearId, setTargetYearId] = useState('');
  const [targetClasses, setTargetClasses] = useState<ClassSection[]>([]);
  /** Where each pupil already sits in the target year. */
  const [placements, setPlacements] = useState<Map<string, Enrollment>>(new Map());
  const [mode, setMode] = useState<'school' | 'class'>(linkedClassId ? 'class' : 'school');
  const [loading, setLoading] = useState(true);
  /** A class being created from a target picker; `onCreated` gets the new class's id. */
  const [creating, setCreating] = useState<{ gradeLevelId: string; onCreated: (id: string) => void } | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.all([getAcademicYears(token), getGradeLevels(token)])
      .then(([yearRes, levelRes]) => {
        setYears(yearRes.academicYears);
        setGradeLevels(levelRes.gradeLevels);
        const current =
          yearRes.academicYears.find((y) => y._id === linkedYearId)
          ?? yearRes.academicYears.find((y) => y.isCurrent)
          ?? yearRes.academicYears[0];
        setSourceYearId(current?._id ?? '');
        if (!current) setLoading(false);
      })
      .catch((err) => {
        toast.error(errorMessage(err, 'Could not load academic years.'));
        setLoading(false);
      });
  }, [linkedYearId]);

  const loadOverview = useCallback(async (yearId: string) => {
    const token = getAccessToken();
    if (!token || !yearId) return;
    setLoading(true);
    try {
      const res = await getPromotionOverview(token, yearId);
      setOverview(res);
      setTargetYearId((current) =>
        res.targetYears.some((y) => y.id === current) ? current : res.targetYears[0]?.id ?? '',
      );
    } catch (err) {
      toast.error(errorMessage(err, 'Could not load classes.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadOverview(sourceYearId));
  }, [sourceYearId, loadOverview]);

  const loadTargetYear = useCallback(async (yearId: string) => {
    const token = getAccessToken();
    if (!token || !yearId) {
      setTargetClasses([]);
      setPlacements(new Map());
      return;
    }
    try {
      const [classRes, enrollmentRes] = await Promise.all([
        getClasses(token, { academicYearId: yearId }),
        getEnrollments(token, { academicYearId: yearId }),
      ]);
      setTargetClasses(classRes.classes);
      setPlacements(new Map(enrollmentRes.enrollments.map((e) => [e.studentId, e])));
    } catch (err) {
      toast.error(errorMessage(err, 'Could not load the new year’s classes.'));
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadTargetYear(targetYearId));
  }, [targetYearId, loadTargetYear]);

  const levelOrder = useMemo(() => new Map(gradeLevels.map((l) => [l._id, l.order])), [gradeLevels]);
  const targetYear = overview?.targetYears.find((y) => y.id === targetYearId) ?? null;
  const className = useMemo(() => new Map(targetClasses.map((c) => [c._id, c.name])), [targetClasses]);

  /** New-year classes one level up from this class, and the level to create one at if none. */
  const promotionOptions = useCallback(
    (cls: PromotionClass) => {
      const higher = targetClasses
        .filter((c) => (levelOrder.get(c.gradeLevelId) ?? 0) > cls.gradeLevelOrder)
        .sort((a, b) => (levelOrder.get(a.gradeLevelId) ?? 0) - (levelOrder.get(b.gradeLevelId) ?? 0) || a.name.localeCompare(b.name));
      const nextLevel = [...gradeLevels].sort((a, b) => a.order - b.order).find((l) => l.order > cls.gradeLevelOrder);
      return { options: higher, nextLevelId: nextLevel?._id ?? '' };
    },
    [targetClasses, gradeLevels, levelOrder],
  );

  /** The class a pupil of this class goes to by default: the next level's, same section if there is one. */
  const defaultTarget = useCallback(
    (cls: PromotionClass): Target => {
      if (cls.isTopLevel) return GRADUATE;
      const { options, nextLevelId } = promotionOptions(cls);
      const nextLevelClasses = options.filter((c) => c.gradeLevelId === nextLevelId);
      return (nextLevelClasses.find((c) => c.section === cls.section) ?? nextLevelClasses[0])?._id ?? '';
    },
    [promotionOptions],
  );

  const sameLevelOptions = useCallback(
    (cls: PromotionClass) => targetClasses.filter((c) => c.gradeLevelId === cls.gradeLevelId),
    [targetClasses],
  );

  const afterCreate = useCallback(async () => {
    await loadTargetYear(targetYearId);
  }, [loadTargetYear, targetYearId]);

  return (
    <div className="space-y-4 pb-6">
      {/* Years */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
        <label className="space-y-1">
          <span className="block text-[11px] font-semibold text-gray-500">From</span>
          <StyledSelect
            value={sourceYearId}
            onChange={(e) => setSourceYearId(e.target.value)}
            aria-label="Academic year to promote from"
            className="rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-700"
          >
            {years.map((y) => (
              <option key={y._id} value={y._id}>
                {y.name} {y.isCurrent ? '(Current)' : ''}
              </option>
            ))}
          </StyledSelect>
        </label>
        <ArrowRight className="mb-2.5 h-4 w-4 text-gray-400" />
        <label className="space-y-1">
          <span className="block text-[11px] font-semibold text-gray-500">To</span>
          <StyledSelect
            value={targetYearId}
            onChange={(e) => setTargetYearId(e.target.value)}
            disabled={!overview?.targetYears.length}
            aria-label="Academic year to promote into"
            className="rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-700"
          >
            {overview?.targetYears.length ? (
              overview.targetYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))
            ) : (
              <option value="">No year to promote into</option>
            )}
          </StyledSelect>
        </label>
        <div className="ml-auto inline-flex rounded-full bg-gray-100/90 p-1">
          {([
            ['school', 'Whole School', School],
            ['class', 'One Class', Users],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              aria-pressed={mode === key}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === key ? 'bg-white text-[var(--krakye-purple)] shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center rounded-3xl border border-gray-100 bg-white py-16">
          <LoadingCap className="py-0" />
        </div>
      ) : !overview ? null : overview.targetYears.length === 0 ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" />
            There&apos;s no academic year to promote into yet.
          </p>
          <p className="mt-1.5">
            Create the next academic year first. It has to start after {overview.sourceYear.name} ends on{' '}
            {formatDate(overview.sourceYear.endDate)}.
          </p>
          <Link
            href="/dashboard/academics-setup"
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--krakye-purple-deep)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Academic Year
          </Link>
        </div>
      ) : (
        <>
          {!overview.allTermsClosed ? (
            <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                {overview.terms.length === 0
                  ? `${overview.sourceYear.name} has no terms yet.`
                  : `Pupils can be promoted once every term of ${overview.sourceYear.name} is closed.`}
              </p>
              {overview.openTerms.length > 0 ? (
                <p className="mt-1.5">Still open: {overview.openTerms.join(', ')}.</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {overview.terms
                  .filter((t) => !t.closed)
                  .map((t) => (
                    <Link
                      key={t.id}
                      href={`/dashboard/academics-setup/terms/${t.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--krakye-purple-deep)]"
                    >
                      Close {t.name}
                    </Link>
                  ))}
              </div>
            </div>
          ) : (
          <>
          <p className="text-xs text-[var(--krakye-muted)]">
            Every term of {overview.sourceYear.name} is closed. Not the end of the year?{' '}
            <Link href="/dashboard/academics-setup" className="font-semibold text-[var(--krakye-purple)] underline">
              Add another term
            </Link>{' '}
            instead of promoting.
          </p>
          {mode === 'school' ? (
            <WholeSchool
              key={`${overview.sourceYear.id}:${targetYearId}`}
              overview={overview}
              targetYearName={targetYear?.name ?? ''}
              targetYearId={targetYearId}
              className={className}
              promotionOptions={promotionOptions}
              defaultTarget={defaultTarget}
              onCreate={setCreating}
              onDone={async () => {
                await Promise.all([loadOverview(sourceYearId), loadTargetYear(targetYearId)]);
                onChanged?.();
              }}
            />
          ) : (
            <OneClass
              key={`${overview.sourceYear.id}:${targetYearId}`}
              overview={overview}
              initialClassId={linkedClassId}
              initialStudentId={linkedStudentId}
              targetYearName={targetYear?.name ?? ''}
              targetYearId={targetYearId}
              className={className}
              placements={placements}
              promotionOptions={promotionOptions}
              sameLevelOptions={sameLevelOptions}
              defaultTarget={defaultTarget}
              onCreate={setCreating}
              onDone={async () => {
                await Promise.all([loadOverview(sourceYearId), loadTargetYear(targetYearId)]);
                onChanged?.();
              }}
            />
          )}
          </>
          )}
        </>
      )}

      <CreateClassModal
        request={creating}
        gradeLevels={gradeLevels}
        academicYearId={targetYearId}
        academicYearName={targetYear?.name ?? ''}
        onClose={() => setCreating(null)}
        onCreated={async (id) => {
          await afterCreate();
          creating?.onCreated(id);
          setCreating(null);
        }}
      />
    </div>
  );
}

/** A picker of new-year classes, with Graduate for the top class and a way to create a class. */
function TargetSelect({
  value,
  options,
  allowGraduate,
  onChange,
  onCreate,
  label,
  disabled,
}: {
  value: Target;
  options: ClassSection[];
  allowGraduate: boolean;
  onChange: (value: Target) => void;
  onCreate: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <StyledSelect
      value={value}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => {
        if (e.target.value === CREATE) onCreate();
        else onChange(e.target.value);
      }}
      className="min-w-[180px] rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-700"
    >
      <option value="">Choose a class...</option>
      {allowGraduate ? <option value={GRADUATE}>Graduate</option> : null}
      {options.map((c) => (
        <option key={c._id} value={c._id}>
          {c.name}
          {c.section && !c.name.endsWith(c.section) ? ` ${c.section}` : ''}
        </option>
      ))}
      <option value={CREATE}>+ Create a Class...</option>
    </StyledSelect>
  );
}

function SkippedList({ result, names }: { result: PromotionResult | null; names: Map<string, string> }) {
  if (!result || result.skipped.length === 0) return null;
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
      <p className="mb-2 font-semibold">{result.skipped.length} not moved:</p>
      <ul className="space-y-1">
        {result.skipped.map((s) => (
          <li key={`${s.studentId}-${s.reason}`}>
            <span className="font-semibold">{names.get(s.studentId) ?? 'A pupil'}</span>: {s.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface SharedProps {
  overview: PromotionOverview;
  targetYearId: string;
  targetYearName: string;
  className: Map<string, string>;
  promotionOptions: (cls: PromotionClass) => { options: ClassSection[]; nextLevelId: string };
  defaultTarget: (cls: PromotionClass) => Target;
  onCreate: (request: { gradeLevelId: string; onCreated: (id: string) => void }) => void;
  onDone: () => Promise<void>;
}

function WholeSchool({ overview, targetYearId, targetYearName, className, promotionOptions, defaultTarget, onCreate, onDone }: SharedProps) {
  const [overrides, setOverrides] = useState<Record<string, Target>>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PromotionResult | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const rows = overview.classes.filter((c) => c.students > 0);
  const targetFor = (cls: PromotionClass) => overrides[cls.classSectionId] ?? defaultTarget(cls);
  const ready = rows.filter((c) => targetFor(c));
  const noTarget = rows.filter((c) => !targetFor(c));
  const pupils = ready.reduce((sum, c) => sum + c.students, 0);

  async function run() {
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    try {
      const rosters = await Promise.all(ready.map((c) => getClassRoster(token, c.classSectionId)));
      const nameMap = new Map<string, string>();
      const decisions: PromotionDecision[] = ready.flatMap((cls, index) => {
        const target = targetFor(cls);
        return rosters[index].roster.map(({ student }) => {
          nameMap.set(student._id, `${student.firstName} ${student.lastName}`);
          return target === GRADUATE
            ? { studentId: student._id, action: 'graduate' as const }
            : { studentId: student._id, action: 'promote' as const, targetClassSectionId: target };
        });
      });
      const res = await promoteStudents(token, {
        sourceAcademicYearId: overview.sourceYear.id,
        targetAcademicYearId: targetYearId,
        decisions,
      });
      setNames(nameMap);
      setResult(res);
      toast.success(resultMessage(res));
      setConfirming(false);
      await onDone();
    } catch (err) {
      toast.error(errorMessage(err, 'The promotion could not be done.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-gray-900">Whole School</h2>
            <p className="mt-0.5 text-xs text-gray-500">
              Each class moves to the next level in {targetYearName}; the top class graduates. Change any class&apos;s
              target before promoting.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={ready.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--krakye-purple-deep)] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Promote Whole School
          </button>
        </div>
        {rows.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-500">No class has pupils this year.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-left text-[11px] text-gray-500">
                  <th className="px-5 py-2.5 font-semibold">Class</th>
                  <th className="px-3 py-2.5 font-semibold">Pupils</th>
                  <th className="px-5 py-2.5 font-semibold">Promote To</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((cls) => {
                  const { options, nextLevelId } = promotionOptions(cls);
                  return (
                    <tr key={cls.classSectionId}>
                      <td className="px-5 py-3 font-semibold text-gray-900">{cls.name}</td>
                      <td className="px-3 py-3 tabular-nums text-gray-700">{cls.students}</td>
                      <td className="px-5 py-2">
                        <TargetSelect
                          value={targetFor(cls)}
                          options={options}
                          allowGraduate={cls.isTopLevel}
                          label={`Where ${cls.name} goes`}
                          onChange={(value) => setOverrides((o) => ({ ...o, [cls.classSectionId]: value }))}
                          onCreate={() =>
                            onCreate({
                              gradeLevelId: nextLevelId,
                              onCreated: (id) => setOverrides((o) => ({ ...o, [cls.classSectionId]: id })),
                            })
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SkippedList result={result} names={names} />

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        busy={busy}
        icon={GraduationCap}
        title="Promote Whole School?"
        subtitle={`${overview.sourceYear.name} to ${targetYearName}`}
        footer={
          <>
            <ModalCancel onClick={() => setConfirming(false)} disabled={busy} />
            <ModalAction onClick={() => void run()} disabled={busy}>
              {busy ? 'Promoting...' : `Promote ${pupils} Pupils`}
            </ModalAction>
          </>
        }
      >
        <div className="space-y-3 text-sm text-gray-700">
          <ul className="space-y-1">
            {ready.map((cls) => {
              const target = targetFor(cls);
              return (
                <li key={cls.classSectionId}>
                  <span className="font-semibold">{cls.name}</span> ({cls.students}) →{' '}
                  {target === GRADUATE ? 'Graduate' : className.get(target) ?? 'Chosen class'}
                </li>
              );
            })}
          </ul>
          {noTarget.length > 0 ? (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Left out because no class is chosen: {noTarget.map((c) => c.name).join(', ')}.
            </p>
          ) : null}
          <p className="text-xs text-gray-500">Pupils can still be repeated or moved one by one afterwards.</p>
        </div>
      </Modal>
    </div>
  );
}

function OneClass({
  overview,
  initialClassId,
  initialStudentId,
  targetYearId,
  targetYearName,
  className,
  placements,
  promotionOptions,
  sameLevelOptions,
  defaultTarget,
  onCreate,
  onDone,
}: SharedProps & {
  initialClassId: string;
  initialStudentId: string;
  placements: Map<string, Enrollment>;
  sameLevelOptions: (cls: PromotionClass) => ClassSection[];
}) {
  const withPupils = overview.classes.filter((c) => c.students > 0);
  const opensOnLinkedClass = withPupils.some((c) => c.classSectionId === initialClassId);
  const [classId, setClassId] = useState(opensOnLinkedClass ? initialClassId : withPupils[0]?.classSectionId ?? '');
  const cls = overview.classes.find((c) => c.classSectionId === classId) ?? null;
  const [roster, setRoster] = useState<{ classId: string; students: Student[] } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(opensOnLinkedClass && initialStudentId ? [initialStudentId] : []),
  );
  const [targetOverride, setTargetOverride] = useState<{ classId: string; value: Target } | null>(null);
  const [confirm, setConfirm] = useState<{ studentIds: string[] } | null>(null);
  const [repeatFor, setRepeatFor] = useState<Student | null>(null);
  const [repeatTarget, setRepeatTarget] = useState<Target>('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PromotionResult | null>(null);
  const [rosterVersion, setRosterVersion] = useState(0);

  useEffect(() => {
    if (!classId) return;
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    getClassRoster(token, classId)
      .then((res) => {
        if (active) setRoster({ classId, students: res.roster.map((r) => r.student) });
      })
      .catch((err) => toast.error(errorMessage(err, 'Could not load the class.')));
    return () => {
      active = false;
    };
  }, [classId, rosterVersion]);

  const students = roster?.classId === classId ? roster.students : null;
  const names = useMemo(
    () => new Map((students ?? []).map((s) => [s._id, `${s.firstName} ${s.lastName}`])),
    [students],
  );
  const target = cls ? (targetOverride?.classId === classId ? targetOverride.value : defaultTarget(cls)) : '';
  const { options, nextLevelId } = cls ? promotionOptions(cls) : { options: [], nextLevelId: '' };

  function pickClass(id: string) {
    setClassId(id);
    setSelected(new Set());
    setResult(null);
  }

  async function submit(decisions: PromotionDecision[]) {
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    try {
      const res = await promoteStudents(token, {
        sourceAcademicYearId: overview.sourceYear.id,
        targetAcademicYearId: targetYearId,
        decisions,
      });
      setResult(res);
      toast.success(resultMessage(res));
      setConfirm(null);
      setRepeatFor(null);
      setSelected(new Set());
      setRosterVersion((v) => v + 1);
      await onDone();
    } catch (err) {
      toast.error(errorMessage(err, 'The promotion could not be done.'));
    } finally {
      setBusy(false);
    }
  }

  function placementLabel(studentId: string): string {
    const placed = placements.get(studentId);
    if (!placed) return 'Not placed yet';
    const name = className.get(placed.classSectionId) ?? 'A class';
    if (placed.status === 'withdrawn') return `${name} · Withdrawn`;
    return placed.notes === 'Repeated class' ? `${name} · Repeated` : `${name} · Promoted`;
  }

  const allSelected = Boolean(students?.length) && selected.size === students?.length;
  const canAct = Boolean(cls && target);
  const targetLabel = target === GRADUATE ? 'Graduate' : className.get(target) ?? '';

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-end gap-3 border-b border-gray-100 px-5 py-4">
          <label className="space-y-1">
            <span className="block text-[11px] font-semibold text-gray-500">Class</span>
            <StyledSelect
              value={classId}
              onChange={(e) => pickClass(e.target.value)}
              aria-label="Class to promote"
              className="rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-700"
            >
              {withPupils.map((c) => (
                <option key={c.classSectionId} value={c.classSectionId}>
                  {c.name}
                </option>
              ))}
            </StyledSelect>
          </label>
          {cls ? (
            <>
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-gray-500">Promote To ({targetYearName})</span>
                <TargetSelect
                  value={target}
                  options={options}
                  allowGraduate={cls.isTopLevel}
                  label={`Where ${cls.name} goes`}
                  onChange={(value) => setTargetOverride({ classId, value })}
                  onCreate={() =>
                    onCreate({ gradeLevelId: nextLevelId, onCreated: (id) => setTargetOverride({ classId, value: id }) })
                  }
                />
              </label>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirm({ studentIds: [...selected] })}
                  disabled={!canAct || selected.size === 0 || allSelected}
                  className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-white px-4 py-2 text-xs font-semibold text-[var(--krakye-purple)] hover:border-[var(--krakye-purple)] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {cls.isTopLevel && target === GRADUATE ? 'Graduate' : 'Promote'} Selected ({selected.size})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm({ studentIds: (students ?? []).map((s) => s._id) })}
                  disabled={!canAct || !students?.length}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--krakye-purple-deep)] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  {cls.isTopLevel && target === GRADUATE ? 'Graduate' : 'Promote'} Whole Class
                </button>
              </div>
            </>
          ) : null}
        </div>

        {!cls ? (
          <p className="py-12 text-center text-sm text-gray-500">No class has pupils this year.</p>
        ) : !students ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--krakye-purple)]" />
          </div>
        ) : students.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-500">No pupils left in this class.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-left text-[11px] text-gray-500">
                  <th className="w-10 px-5 py-2.5">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(students.map((s) => s._id)))}
                      aria-label="Select all pupils"
                      className="h-4 w-4 cursor-pointer accent-[var(--krakye-purple)]"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Pupil</th>
                  <th className="px-3 py-2.5 font-semibold">Student ID</th>
                  <th className="px-3 py-2.5 font-semibold">{targetYearName}</th>
                  <th className="px-5 py-2.5 text-right font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {students.map((student) => (
                  <tr key={student._id} className={selected.has(student._id) ? 'bg-purple-50/50' : undefined}>
                    <td className="px-5 py-2.5">
                      <input
                        type="checkbox"
                        checked={selected.has(student._id)}
                        onChange={() =>
                          setSelected((current) => {
                            const next = new Set(current);
                            if (next.has(student._id)) next.delete(student._id);
                            else next.add(student._id);
                            return next;
                          })
                        }
                        aria-label={`Select ${student.firstName} ${student.lastName}`}
                        className="h-4 w-4 cursor-pointer accent-[var(--krakye-purple)]"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        {student.photoUrl ? (
                          <NextImage
                            src={student.photoUrl}
                            alt=""
                            width={32}
                            height={32}
                            unoptimized={!canOptimizeImage(student.photoUrl)}
                            className="h-8 w-8 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)]">
                            {student.firstName.charAt(0)}
                            {student.lastName.charAt(0)}
                          </span>
                        )}
                        <span className="font-semibold text-gray-900">
                          {student.firstName} {student.lastName}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-gray-600">{student.studentNumber}</td>
                    <td className="px-3 py-2.5 text-gray-700">{placementLabel(student._id)}</td>
                    <td className="px-5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const same = sameLevelOptions(cls);
                          setRepeatTarget((same.find((c) => c.section === cls.section) ?? same[0])?._id ?? '');
                          setRepeatFor(student);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-200 px-3 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Repeat
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SkippedList result={result} names={names} />

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        busy={busy}
        icon={GraduationCap}
        title={target === GRADUATE ? 'Graduate Pupils?' : 'Promote Pupils?'}
        subtitle={cls ? `${cls.name} · ${overview.sourceYear.name}` : undefined}
        footer={
          <>
            <ModalCancel onClick={() => setConfirm(null)} disabled={busy} />
            <ModalAction
              disabled={busy}
              onClick={() =>
                confirm &&
                void submit(
                  confirm.studentIds.map((studentId) =>
                    target === GRADUATE
                      ? { studentId, action: 'graduate' }
                      : { studentId, action: 'promote', targetClassSectionId: target },
                  ),
                )
              }
            >
              {busy ? 'Saving...' : target === GRADUATE ? 'Graduate' : 'Promote'}
            </ModalAction>
          </>
        }
      >
        <p className="text-sm text-gray-700">
          {confirm?.studentIds.length === students?.length ? 'The whole class' : `${confirm?.studentIds.length ?? 0} pupils`}{' '}
          {target === GRADUATE ? (
            <>will be marked as graduated.</>
          ) : (
            <>
              will move to <span className="font-semibold">{targetLabel}</span> in {targetYearName}. Anyone already placed
              there is moved to this class.
            </>
          )}
        </p>
      </Modal>

      <Modal
        open={Boolean(repeatFor)}
        onClose={() => setRepeatFor(null)}
        busy={busy}
        icon={RotateCcw}
        title={`Repeat ${repeatFor?.firstName ?? ''} ${repeatFor?.lastName ?? ''}?`}
        subtitle={cls ? `Stays at ${cls.gradeLevelName} in ${targetYearName}` : undefined}
        footer={
          <>
            <ModalCancel onClick={() => setRepeatFor(null)} disabled={busy} />
            <ModalAction
              disabled={busy || !repeatTarget}
              onClick={() =>
                repeatFor &&
                void submit([{ studentId: repeatFor._id, action: 'repeat', targetClassSectionId: repeatTarget }])
              }
            >
              {busy ? 'Saving...' : 'Repeat'}
            </ModalAction>
          </>
        }
      >
        {cls ? (
          <div className="space-y-2">
            <p className="text-sm text-gray-700">Choose their class in {targetYearName}.</p>
            <TargetSelect
              value={repeatTarget}
              options={sameLevelOptions(cls)}
              allowGraduate={false}
              label="Class to repeat in"
              onChange={setRepeatTarget}
              onCreate={() => onCreate({ gradeLevelId: cls.gradeLevelId, onCreated: setRepeatTarget })}
            />
            {repeatFor && placements.get(repeatFor._id) ? (
              <p className="text-xs text-gray-500">
                They&apos;re now in {placementLabel(repeatFor._id)}; this moves them.
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function CreateClassModal({
  request,
  gradeLevels,
  academicYearId,
  academicYearName,
  onClose,
  onCreated,
}: {
  request: { gradeLevelId: string } | null;
  gradeLevels: GradeLevel[];
  academicYearId: string;
  academicYearName: string;
  onClose: () => void;
  onCreated: (id: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<{ key: string; gradeLevelId: string; name: string; section: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const key = request ? `${request.gradeLevelId}:${academicYearId}` : '';
  const sorted = [...gradeLevels].sort((a, b) => a.order - b.order);
  const fallbackLevel = sorted.find((l) => l._id === request?.gradeLevelId) ?? sorted[0];
  const form = draft?.key === key
    ? draft
    : { key, gradeLevelId: fallbackLevel?._id ?? '', name: fallbackLevel?.name ?? '', section: 'A' };

  async function save() {
    const token = getAccessToken();
    if (!token || !form.gradeLevelId || !form.name.trim()) return;
    setSaving(true);
    try {
      const { classSection } = await createClassSection(token, {
        academicYearId,
        gradeLevelId: form.gradeLevelId,
        name: form.name.trim(),
        section: form.section.trim() || 'A',
      });
      toast.success(`${classSection.name} created in ${academicYearName}.`);
      setDraft(null);
      await onCreated(classSection._id);
    } catch (err) {
      toast.error(errorMessage(err, 'The class could not be created.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(request)}
      onClose={onClose}
      busy={saving}
      icon={Plus}
      title="Create a Class"
      subtitle={`In ${academicYearName}`}
      footer={
        <>
          <ModalCancel onClick={onClose} disabled={saving} />
          <ModalAction onClick={() => void save()} disabled={saving || !form.name.trim()}>
            {saving ? 'Creating...' : 'Create Class'}
          </ModalAction>
        </>
      }
    >
      <div className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-gray-700">Level</span>
          <StyledSelect
            value={form.gradeLevelId}
            onChange={(e) => {
              const level = gradeLevels.find((l) => l._id === e.target.value);
              setDraft({ ...form, gradeLevelId: e.target.value, name: level?.name ?? form.name });
            }}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
          >
            {sorted.map((l) => (
              <option key={l._id} value={l._id}>
                {l.name}
              </option>
            ))}
          </StyledSelect>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-gray-700">Class Name</span>
          <input
            value={form.name}
            onChange={(e) => setDraft({ ...form, name: e.target.value })}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:border-[var(--krakye-purple)] focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-gray-700">Section</span>
          <input
            value={form.section}
            maxLength={10}
            onChange={(e) => setDraft({ ...form, section: e.target.value })}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:border-[var(--krakye-purple)] focus:outline-none"
          />
        </label>
        <p className="text-xs text-gray-500">You can add the class teacher and subjects later under Academic Setup.</p>
      </div>
    </Modal>
  );
}

'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import { Clock, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { TimePicker } from '@/components/time-picker';
import {
  ApiClientError,
  createTimetableSlot,
  deleteTimetableSlot,
  getAcademicYears,
  getClasses,
  getSubjects,
  getSubjectAssignments,
  getTerms,
  getTimetableSlots,
  type AcademicYear,
  type ClassSection,
  type Subject,
  type SubjectAssignment,
  type Term,
  type TimetableSlot,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { LoadingCap } from '@/components/loading-states';

function relatedId(value: string | { _id: string }): string {
  return typeof value === 'string' ? value : value._id;
}

const DAYS = [
  { id: 1, label: 'Monday' },
  { id: 2, label: 'Tuesday' },
  { id: 3, label: 'Wednesday' },
  { id: 4, label: 'Thursday' },
  { id: 5, label: 'Friday' },
];

const HOUR_HEIGHT = 120;

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

const SUBJECT_CARD_PALETTES = [
  {
    card: 'bg-purple-50/95 border-purple-200/80',
    pill: 'bg-purple-100/80 text-purple-800',
  },
  {
    card: 'bg-emerald-50/95 border-emerald-200/80',
    pill: 'bg-emerald-100/80 text-emerald-800',
  },
  {
    card: 'bg-amber-50/95 border-amber-200/80',
    pill: 'bg-amber-100/80 text-amber-800',
  },
  {
    card: 'bg-sky-50/95 border-sky-200/80',
    pill: 'bg-sky-100/80 text-sky-800',
  },
  {
    card: 'bg-rose-50/95 border-rose-200/80',
    pill: 'bg-rose-100/80 text-rose-800',
  },
  {
    card: 'bg-indigo-50/95 border-indigo-200/80',
    pill: 'bg-indigo-100/80 text-indigo-800',
  },
];

function getSubjectCardPalette(subjectId: string) {
  let hash = 0;
  for (let i = 0; i < subjectId.length; i += 1) {
    hash = (hash * 31 + subjectId.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_CARD_PALETTES[hash % SUBJECT_CARD_PALETTES.length];
}

export default function TimetablePage() {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [terms, setTerms] = useState<Term[]>([]);
  const [selectedTermId, setSelectedTermId] = useState('');
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectAssignments, setSubjectAssignments] = useState<SubjectAssignment[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [filterClassId, setFilterClassId] = useState('');

  const [setupLoading, setSetupLoading] = useState(true);
  // The year whose timetable is on screen: until it matches the selected year, it is still loading.
  const [slotsYearId, setSlotsYearId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [classSectionId, setClassSectionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('08:45');
  const [room, setRoom] = useState('');
  const [saving, setSaving] = useState(false);
  const initializedClassFilter = useRef(false);

  const loadInitial = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [yrRes, subRes] = await Promise.all([
        getAcademicYears(token),
        getSubjects(token),
      ]);
      setYears(yrRes.academicYears);
      setSubjects(subRes.subjects);
      if (yrRes.academicYears.length > 0) {
        const cur =
          yrRes.academicYears.find((y) => y.isCurrent) ?? yrRes.academicYears[0];
        setSelectedYearId(cur._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load timetable');
    } finally {
      setSetupLoading(false);
    }
  }, []);

  const loadYearSlots = useCallback(async (yearId: string) => {
    const token = getAccessToken();
    if (!token || !yearId) return;
    try {
      const [clsRes, slotRes, assignmentRes, termRes] = await Promise.all([
        getClasses(token, { academicYearId: yearId }),
        getTimetableSlots(token, { academicYearId: yearId }),
        getSubjectAssignments(token, { academicYearId: yearId }),
        getTerms(token, yearId),
      ]);
      setClasses(clsRes.classes);
      setSlots(slotRes.slots);
      setSubjectAssignments(assignmentRes.assignments);
      setTerms(termRes.terms);
      setSelectedTermId((current) =>
        termRes.terms.some((term) => term._id === current)
          ? current
          : termRes.terms.find((term) => term.isCurrent)?._id ?? termRes.terms[0]?._id ?? '',
      );
      setClassSectionId((current) =>
        clsRes.classes.some((cls) => cls._id === current)
          ? current
          : clsRes.classes[0]?._id ?? '',
      );
      setSubjectId('');
      setFilterClassId((current) => {
        if (!initializedClassFilter.current) {
          initializedClassFilter.current = true;
          return clsRes.classes[0]?._id ?? '';
        }
        return current && clsRes.classes.some((cls) => cls._id === current)
          ? current
          : clsRes.classes[0]?._id ?? '';
      });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load slots');
    } finally {
      setSlotsYearId(yearId);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadInitial());
  }, [loadInitial]);

  useEffect(() => {
    if (selectedYearId) void Promise.resolve().then(() => loadYearSlots(selectedYearId));
  }, [selectedYearId, loadYearSlots]);

  const loading = setupLoading || (Boolean(selectedYearId) && slotsYearId !== selectedYearId);
  const classById = useMemo(() => new Map(classes.map((c) => [c._id, c])), [classes]);
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s._id, s])), [subjects]);
  const classAssignments = useMemo(
    () => subjectAssignments.filter((assignment) => relatedId(assignment.classSectionId) === classSectionId),
    [classSectionId, subjectAssignments],
  );
  const assignmentByClassSubject = useMemo(
    () => new Map(subjectAssignments.map((assignment) => [
      `${relatedId(assignment.classSectionId)}:${relatedId(assignment.subjectId)}`,
      assignment,
    ])),
    [subjectAssignments],
  );
  const selectedAssignment = classAssignments.find(
    (assignment) => relatedId(assignment.subjectId) === subjectId,
  );

  async function handleCreateSlot(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !selectedYearId || !selectedTermId || !classSectionId || !subjectId) return;
    if (!selectedAssignment?.teacherUserId) {
      toast.error('Assign a teacher to this subject for the selected class before scheduling it.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createTimetableSlot(token, {
        academicYearId: selectedYearId,
        termId: selectedTermId,
        classSectionId,
        subjectId,
        dayOfWeek,
        startTime,
        endTime,
        ...(room.trim() ? { room: room.trim() } : {}),
      });
      setShowForm(false);
      await loadYearSlots(selectedYearId);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'TIMETABLE_CONFLICT') {
        await loadYearSlots(selectedYearId);
      }
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to add timetable slot');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(slotId: string) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await deleteTimetableSlot(token, slotId);
      setSlots((prev) => prev.filter((s) => s._id !== slotId));
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete slot');
    }
  }

  const visibleSlots = slots.filter((slot) =>
    slot.termId === selectedTermId
    && (!filterClassId || slot.classSectionId === filterClassId),
  );
  const unassignedSlotCount = slots.filter((slot) => !slot.termId).length;

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <Clock className="w-3.5 h-3.5" />
              Timetable &amp; Schedules
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Class Timetable</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Schedule weekly periods with automatic class and teacher conflict detection.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (filterClassId) setClassSectionId(filterClassId);
                setShowForm(true);
              }}
              disabled={!selectedTermId}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white text-[var(--krakye-purple)] text-xs font-bold enabled:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Add Period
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

      {selectedYearId && terms.length === 0 && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
          Create a term for this academic year before adding timetable periods.
        </p>
      )}
      {unassignedSlotCount > 0 && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
          {unassignedSlotCount} existing {unassignedSlotCount === 1 ? 'period has' : 'periods have'} no term. Assign them to a term before use.
        </p>
      )}

      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4"
          onClick={() => {
            if (!saving) setShowForm(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Add Timetable Period
                </h2>
                <p className="text-xs text-[var(--krakye-muted)] mt-0.5">
                  Schedule a class period with automatic conflict checks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={saving}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {classSectionId && classAssignments.length === 0 && (
              <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                Assign a teacher to a subject in this class before scheduling a period.
              </p>
            )}

            <form onSubmit={handleCreateSlot} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">Class</label>
                  <StyledSelect
                    required
                    value={classSectionId}
                    onChange={(e) => {
                      setClassSectionId(e.target.value);
                      setSubjectId('');
                    }}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Choose class...</option>
                    {classes.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </StyledSelect>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Subject</label>
                  <StyledSelect
                    required
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                  >
                    <option value="">
                      {classAssignments.length > 0 ? 'Choose subject...' : 'No subjects assigned'}
                    </option>
                    {classAssignments.map((assignment) => {
                      const sId = relatedId(assignment.subjectId);
                      const subject = typeof assignment.subjectId === 'string'
                        ? subjectById.get(sId)
                        : assignment.subjectId;
                      return (
                        <option key={assignment._id} value={sId}>
                          {subject?.name ?? sId}
                          {!assignment.teacherUserId ? ' (teacher unassigned)' : ''}
                        </option>
                      );
                    })}
                  </StyledSelect>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Term</label>
                  <div className="w-full rounded-xl border border-[var(--krakye-border)] bg-gray-50 px-3 py-2 text-sm text-[var(--krakye-muted)]">
                    {terms.find((term) => term._id === selectedTermId)?.name ?? 'Choose a term'}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Assigned teacher</label>
                  <div className="w-full rounded-xl border border-[var(--krakye-border)] bg-gray-50 px-3 py-2 text-sm text-[var(--krakye-muted)] truncate">
                    {selectedAssignment?.teacherUserId
                      ? typeof selectedAssignment.teacherUserId === 'string'
                        ? 'Assigned teacher'
                        : `${selectedAssignment.teacherUserId.firstName} ${selectedAssignment.teacherUserId.lastName}`
                      : selectedAssignment
                        ? 'No teacher assigned'
                        : 'Select a subject'}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Day</label>
                  <StyledSelect
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                  >
                    {DAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </StyledSelect>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Room (Optional)</label>
                  <input
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="e.g. Room 4"
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="timetable-start-time" className="block text-xs font-semibold mb-1">
                    Start Time
                  </label>
                  <TimePicker
                    id="timetable-start-time"
                    value={startTime}
                    onChange={setStartTime}
                  />
                </div>

                <div>
                  <label htmlFor="timetable-end-time" className="block text-xs font-semibold mb-1">
                    End Time
                  </label>
                  <TimePicker
                    id="timetable-end-time"
                    value={endTime}
                    onChange={setEndTime}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                  className="px-4 py-2 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !selectedAssignment?.teacherUserId || !selectedTermId}
                  className="px-5 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Period'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-3.5 border border-gray-100 shadow-sm flex flex-wrap items-center gap-2">
        {years.length > 0 && (
          <StyledSelect
            value={selectedYearId}
            onChange={(e) => {
              setSelectedTermId('');
              setTerms([]);
              setSlots([]);
              setSelectedYearId(e.target.value);
            }}
            aria-label="Academic Year"
            className="bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-xs font-semibold text-gray-700"
          >
            {years.map((y) => (
              <option key={y._id} value={y._id}>
                {y.name} {y.isCurrent ? '(Current)' : ''}
              </option>
            ))}
          </StyledSelect>
        )}

        <StyledSelect
          value={selectedTermId}
          onChange={(e) => setSelectedTermId(e.target.value)}
          aria-label="Term"
          className="bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-xs font-semibold text-gray-700"
        >
          <option value="">Choose term...</option>
          {terms.map((term) => (
            <option key={term._id} value={term._id}>
              {term.name} {term.isCurrent ? '(Current)' : ''}
            </option>
          ))}
        </StyledSelect>

        <StyledSelect
          value={filterClassId}
          onChange={(e) => setFilterClassId(e.target.value)}
          aria-label="Class"
          className="min-w-[160px] bg-gray-50 border border-gray-200 rounded-full px-4 py-2 text-xs font-semibold text-gray-700"
        >
          <option value="">All Classes</option>
          {classes.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </StyledSelect>
      </div>

      {loading ? (
        <LoadingCap label="Loading the timetable..." />
      ) : (() => {
        let minHour = 6;
        let maxHour = 20;
        for (const slot of visibleSlots) {
          const sHour = Math.floor(timeToMinutes(slot.startTime) / 60);
          const eMin = timeToMinutes(slot.endTime);
          const eHour = Math.ceil(eMin / 60);
          if (Number.isFinite(sHour) && sHour < minHour) minHour = Math.max(0, sHour);
          if (Number.isFinite(eHour) && eHour > maxHour) maxHour = Math.min(24, eHour);
        }

        const timeRows = Array.from({ length: maxHour - minHour }, (_, i) => {
          const hour = minHour + i;
          return {
            hour,
            startTime: `${String(hour).padStart(2, '0')}:00`,
            endTime: `${String(hour + 1).padStart(2, '0')}:00`,
          };
        });
        const gridStartMinutes = minHour * 60;
        const totalGridHeight = timeRows.length * HOUR_HEIGHT;

        const openQuickAdd = (dayId: number, start: string, end: string) => {
          if (!selectedTermId) return;
          if (filterClassId) setClassSectionId(filterClassId);
          setDayOfWeek(dayId);
          setStartTime(start);
          setEndTime(end);
          setShowForm(true);
        };

        return (
          <div className="rounded-3xl bg-white border border-gray-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <div className="min-w-[820px]">
                {/* Header Row */}
                <div className="grid grid-cols-[6.5rem_repeat(5,minmax(0,1fr))] border-b border-gray-100 bg-gray-50/70">
                  <div className="px-4 py-3.5 text-center text-xs font-bold text-gray-600">
                    Time
                  </div>
                  {DAYS.map((day) => {
                    const hasAny = visibleSlots.some((s) => s.dayOfWeek === day.id);
                    return (
                      <div
                        key={day.id}
                        className="px-3 py-3.5 text-center border-l border-gray-100 flex flex-col items-center justify-center gap-1"
                      >
                        <span className="text-xs font-bold text-gray-900">{day.label}</span>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            hasAny ? 'bg-emerald-500' : 'bg-transparent'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Proportional Time-Axis Grid */}
                <div className="grid grid-cols-[6.5rem_repeat(5,minmax(0,1fr))]">
                  {/* Left Time Labels Column */}
                  <div className="relative" style={{ height: `${totalGridHeight}px` }}>
                    {timeRows.map((row, idx) => (
                      <div
                        key={row.hour}
                        style={{ height: `${HOUR_HEIGHT}px` }}
                        className={`px-3 flex items-start justify-center pt-2.5 text-center text-[11px] font-semibold text-gray-500 tabular-nums ${
                          idx > 0 ? 'border-t border-gray-100' : ''
                        }`}
                      >
                        <div>
                          <p>{row.startTime} –</p>
                          <p>{row.endTime}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Day Columns */}
                  {DAYS.map((day) => {
                    const daySlots = visibleSlots
                      .filter((s) => s.dayOfWeek === day.id)
                      .sort((a, b) => a.startTime.localeCompare(b.startTime));

                    return (
                      <div
                        key={day.id}
                        className="relative border-l border-gray-100"
                        style={{ height: `${totalGridHeight}px` }}
                      >
                        {/* Background Hour Lines (click empty slot to quick-add) */}
                        {timeRows.map((row, idx) => (
                          <button
                            key={row.hour}
                            type="button"
                            onClick={() => openQuickAdd(day.id, row.startTime, row.endTime)}
                            disabled={!selectedTermId}
                            aria-label={`Add period on ${day.label} at ${row.startTime}`}
                            style={{ height: `${HOUR_HEIGHT}px` }}
                            className={`block w-full hover:bg-gray-50/70 transition cursor-pointer disabled:cursor-default ${
                              idx > 0 ? 'border-t border-gray-100' : ''
                            }`}
                          />
                        ))}

                        {/* Foreground Proportionally Positioned Period Cards */}
                        {daySlots.map((slot) => {
                          const startMin = timeToMinutes(slot.startTime);
                          const endMin = Math.max(startMin + 20, timeToMinutes(slot.endTime));
                          const durationMin = endMin - startMin;
                          const topPx = ((startMin - gridStartMinutes) / 60) * HOUR_HEIGHT + 3;
                          const heightPx = Math.max(54, (durationMin / 60) * HOUR_HEIGHT - 6);

                          const sub = subjectById.get(slot.subjectId);
                          const cls = classById.get(slot.classSectionId);
                          const assignment = assignmentByClassSubject.get(
                            `${slot.classSectionId}:${slot.subjectId}`,
                          );
                          const teacher =
                            typeof slot.teacherUserId === 'string'
                              ? assignment?.teacherUserId
                              : slot.teacherUserId;
                          const teacherName =
                            teacher && typeof teacher !== 'string'
                              ? `${teacher.firstName} ${teacher.lastName}`
                              : slot.teacherUserId === null
                                ? 'No Teacher Assigned'
                                : '';
                          const palette = getSubjectCardPalette(slot.subjectId);

                          return (
                            <div
                              key={slot._id}
                              style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                              className={`group absolute left-1.5 right-1.5 z-10 rounded-xl border px-3 py-2 overflow-hidden flex flex-col justify-between gap-1 transition shadow-2xs ${palette.card}`}
                            >
                              <div className="flex items-start justify-between gap-1.5 min-w-0">
                                <p className="text-xs font-bold text-gray-900 leading-tight truncate">
                                  {sub?.name ?? slot.subjectId}
                                </p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {(slot.room || (!filterClassId && cls?.name) || sub?.code) && (
                                    <span
                                      className={`inline-flex max-w-[72px] truncate rounded-full px-2 py-0.5 text-[10px] font-semibold ${palette.pill}`}
                                    >
                                      {slot.room || (!filterClassId ? cls?.name : sub?.code)}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handleDelete(slot._id)}
                                    aria-label="Delete slot"
                                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded-full text-gray-600 hover:text-red-700 hover:bg-white/70 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <p className="text-[10px] font-medium text-gray-600 tabular-nums shrink-0">
                                  {slot.startTime} – {slot.endTime}
                                </p>
                                {(teacherName || (!filterClassId && cls?.name)) && (
                                  <p className="text-[11px] text-gray-600 truncate">
                                    {!filterClassId && cls?.name ? `${cls.name}` : ''}
                                    {!filterClassId && cls?.name && teacherName ? ' · ' : ''}
                                    {teacherName}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

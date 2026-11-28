'use client';

import { Clock, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  createTimetableSlot,
  deleteTimetableSlot,
  getAcademicYears,
  getClasses,
  getMembers,
  getSubjects,
  getTimetableSlots,
  type AcademicYear,
  type ClassSection,
  type SchoolMember,
  type Subject,
  type TimetableSlot,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

const DAYS = [
  { id: 1, label: 'Monday' },
  { id: 2, label: 'Tuesday' },
  { id: 3, label: 'Wednesday' },
  { id: 4, label: 'Thursday' },
  { id: 5, label: 'Friday' },
];

export default function TimetablePage() {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [filterClassId, setFilterClassId] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [classSectionId, setClassSectionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [teacherUserId, setTeacherUserId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('08:45');
  const [room, setRoom] = useState('');
  const [saving, setSaving] = useState(false);

  const loadInitial = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [yrRes, subRes, teachRes] = await Promise.all([
        getAcademicYears(token),
        getSubjects(token),
        getMembers(token, 'teacher'),
      ]);
      setYears(yrRes.academicYears);
      setSubjects(subRes.subjects);
      setTeachers(teachRes.members);
      if (yrRes.academicYears.length > 0) {
        const cur =
          yrRes.academicYears.find((y) => y.isCurrent) ?? yrRes.academicYears[0];
        setSelectedYearId(cur._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load timetable');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadYearSlots = useCallback(async (yearId: string) => {
    const token = getAccessToken();
    if (!token || !yearId) return;
    try {
      const [clsRes, slotRes] = await Promise.all([
        getClasses(token, { academicYearId: yearId }),
        getTimetableSlots(token, { academicYearId: yearId }),
      ]);
      setClasses(clsRes.classes);
      setSlots(slotRes.slots);
      if (clsRes.classes.length > 0 && !filterClassId) {
        setFilterClassId(clsRes.classes[0]._id);
        setClassSectionId(clsRes.classes[0]._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load slots');
    }
  }, [filterClassId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadInitial());
  }, [loadInitial]);

  useEffect(() => {
    if (selectedYearId) void Promise.resolve().then(() => loadYearSlots(selectedYearId));
  }, [selectedYearId, loadYearSlots]);

  const classById = useMemo(() => new Map(classes.map((c) => [c._id, c])), [classes]);
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s._id, s])), [subjects]);
  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.userId, t])), [teachers]);

  async function handleCreateSlot(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !selectedYearId || !classSectionId || !subjectId || !teacherUserId) return;
    setSaving(true);
    setError(null);
    try {
      await createTimetableSlot(token, {
        academicYearId: selectedYearId,
        classSectionId,
        subjectId,
        teacherUserId,
        dayOfWeek,
        startTime,
        endTime,
        ...(room.trim() ? { room: room.trim() } : {}),
      });
      setShowForm(false);
      await loadYearSlots(selectedYearId);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add timetable slot');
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
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete slot');
    }
  }

  const visibleSlots = filterClassId
    ? slots.filter((s) => s.classSectionId === filterClassId)
    : slots;

  return (
    <div className="space-y-6">
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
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
            {years.length > 0 && (
              <select
                value={selectedYearId}
                onChange={(e) => setSelectedYearId(e.target.value)}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-white/25 bg-white/15 text-white [&>option]:text-gray-900"
              >
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[var(--krakye-purple)] text-xs font-bold cursor-pointer"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showForm ? 'Close' : 'Add Period'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreateSlot}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Class</label>
            <select
              required
              value={classSectionId}
              onChange={(e) => setClassSectionId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose class...</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Subject</label>
            <select
              required
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose subject...</option>
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Teacher</label>
            <select
              required
              value={teacherUserId}
              onChange={(e) => setTeacherUserId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose teacher...</option>
              {teachers.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.firstName} {t.lastName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Day</label>
            <select
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              {DAYS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Start Time</label>
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">End Time</label>
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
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
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Period'}
          </button>
        </form>
      )}

      <div className="flex items-center gap-3">
        <span className="text-xs font-semibold text-[var(--krakye-muted)]">Class:</span>
        <select
          value={filterClassId}
          onChange={(e) => setFilterClassId(e.target.value)}
          className="rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Classes</option>
          {classes.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-48 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5">
          {DAYS.map((day) => {
            const daySlots = visibleSlots.filter((s) => s.dayOfWeek === day.id);
            return (
              <div
                key={day.id}
                className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 space-y-3"
              >
                <p className="text-xs font-bold text-[var(--krakye-text)] border-b border-gray-100 pb-2">
                  {day.label}
                </p>
                {daySlots.length === 0 ? (
                  <p className="text-[11px] text-[var(--krakye-muted)]">No periods</p>
                ) : (
                  <div className="space-y-2">
                    {daySlots.map((slot) => {
                      const sub = subjectById.get(slot.subjectId);
                      const t = teacherById.get(slot.teacherUserId);
                      const cls = classById.get(slot.classSectionId);
                      return (
                        <div
                          key={slot._id}
                          className="rounded-xl bg-[var(--krakye-bg)]/60 p-3 space-y-1 relative group"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold text-[var(--krakye-purple)]">
                              {slot.startTime} – {slot.endTime}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleDelete(slot._id)}
                              aria-label="Delete slot"
                              className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-xs font-bold text-[var(--krakye-text)]">
                            {sub?.name ?? slot.subjectId}
                          </p>
                          <p className="text-[11px] text-[var(--krakye-muted)]">
                            {cls?.name ?? ''} {t ? `· ${t.firstName} ${t.lastName}` : ''}
                          </p>
                          {slot.room && (
                            <p className="text-[10px] text-[var(--krakye-muted)]">{slot.room}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

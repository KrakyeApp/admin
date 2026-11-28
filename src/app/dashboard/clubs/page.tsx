'use client';

import { Plus, Sparkles, Trash2, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  addClubMembership,
  createClub,
  deleteClub,
  getClubMemberships,
  getClubs,
  getMembers,
  getStudents,
  removeClubMembership,
  type Club,
  type ClubMembership,
  type ClubRole,
  type SchoolMember,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export default function ClubsPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showClubForm, setShowClubForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [patronId, setPatronId] = useState('');
  const [schedule, setSchedule] = useState('');

  const [showMemberForm, setShowMemberForm] = useState(false);
  const [clubId, setClubId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [role, setRole] = useState<ClubRole>('member');

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [cRes, mRes, tRes, sRes] = await Promise.all([
        getClubs(token),
        getClubMemberships(token),
        getMembers(token, 'teacher'),
        getStudents(token),
      ]);
      setClubs(cRes.clubs);
      setMemberships(mRes.memberships);
      setTeachers(tRes.members);
      setStudents(sRes.students);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load clubs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.userId, t])), [teachers]);

  async function handleCreateClub(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !name.trim()) return;
    setError(null);
    try {
      await createClub(token, {
        name: name.trim(),
        description: description.trim() || undefined,
        patronTeacherUserId: patronId || undefined,
        meetingSchedule: schedule.trim() || undefined,
      });
      setName('');
      setDescription('');
      setPatronId('');
      setSchedule('');
      setShowClubForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create club');
    }
  }

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !clubId || !studentId) return;
    setError(null);
    try {
      await addClubMembership(token, { clubId, studentId, role });
      setClubId('');
      setStudentId('');
      setRole('member');
      setShowMemberForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add member');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Co-Curricular Life
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Clubs &amp; Societies
            </h1>
            <p className="text-sm text-white/80">
              Manage student clubs, teacher patrons, and student memberships.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowMemberForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 text-white border border-white/20 text-xs font-semibold cursor-pointer"
            >
              {showMemberForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              Enroll Student
            </button>
            <button
              type="button"
              onClick={() => setShowClubForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[var(--krakye-purple)] text-xs font-bold cursor-pointer"
            >
              {showClubForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showClubForm ? 'Close' : 'New Club'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showClubForm && (
        <form
          onSubmit={handleCreateClub}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Club Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Robotics Club"
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Patron Teacher</label>
            <select
              value={patronId}
              onChange={(e) => setPatronId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Unassigned</option>
              {teachers.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.firstName} {t.lastName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Meeting Schedule</label>
            <input
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="e.g. Fridays 2:00 PM"
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowClubForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Create Club
            </button>
          </div>
        </form>
      )}

      {showMemberForm && (
        <form
          onSubmit={handleAddMember}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Club</label>
            <select
              required
              value={clubId}
              onChange={(e) => setClubId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose club...</option>
              {clubs.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Student</label>
            <select
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose student...</option>
              {students.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.firstName} {s.lastName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as ClubRole)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="member">Member</option>
              <option value="president">President</option>
              <option value="secretary">Secretary</option>
              <option value="captain">Captain</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMemberForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Add Member
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-40 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      ) : clubs.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-3">
          <Sparkles className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
          <div>
            <p className="text-sm font-bold text-[var(--krakye-text)]">No clubs or societies yet</p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              Create your first club to assign a patron teacher and enroll students.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowClubForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Club
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {clubs.map((club) => {
            const patron = club.patronTeacherUserId
              ? teacherById.get(club.patronTeacherUserId)
              : undefined;
            const clubMembers = memberships.filter(
              (m) => (typeof m.clubId === 'object' ? m.clubId._id : m.clubId) === club._id,
            );
            return (
              <div
                key={club._id}
                className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[var(--krakye-text)]">{club.name}</h3>
                    <p className="text-xs text-[var(--krakye-muted)]">
                      {patron ? `Patron: ${patron.firstName} ${patron.lastName}` : 'No patron'}
                      {club.meetingSchedule ? ` · ${club.meetingSchedule}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteClub(getAccessToken()!, club._id).then(loadData)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--krakye-muted)] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> {clubMembers.length} Members
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {clubMembers.map((m) => {
                      const st = typeof m.studentId === 'object' ? m.studentId : null;
                      return (
                        <span
                          key={m._id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--krakye-bg)] text-xs"
                        >
                          {st ? (
                            <Link
                              href={`/dashboard/people/students/${st._id}`}
                              className="font-medium text-[var(--krakye-text)] hover:text-[var(--krakye-purple)]"
                            >
                              {st.firstName} {st.lastName}
                            </Link>
                          ) : (
                            String(m.studentId)
                          )}
                          <span className="text-[10px] text-[var(--krakye-muted)] capitalize">
                            ({m.role})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void removeClubMembership(getAccessToken()!, m._id).then(loadData)
                            }
                            className="text-gray-400 hover:text-red-600 cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

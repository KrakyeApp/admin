'use client';

import { Building2, Plus, Trash2, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  allocateHostelRoom,
  createHostel,
  deleteHostel,
  getHostelAllocations,
  getHostels,
  getMembers,
  getStudents,
  vacateHostelAllocation,
  type Hostel,
  type HostelAllocation,
  type SchoolMember,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export default function HostelsPage() {
  const [hostels, setHostels] = useState<Hostel[]>([]);
  const [allocations, setAllocations] = useState<HostelAllocation[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showHostelForm, setShowHostelForm] = useState(false);
  const [name, setName] = useState('');
  const [gender, setGender] = useState<'mixed' | 'male' | 'female'>('mixed');
  const [housemasterId, setHousemasterId] = useState('');
  const [capacity, setCapacity] = useState(40);

  const [showAllocForm, setShowAllocForm] = useState(false);
  const [allocHostelId, setAllocHostelId] = useState('');
  const [allocStudentId, setAllocStudentId] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [bedNumber, setBedNumber] = useState('');

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [hRes, aRes, tRes, sRes] = await Promise.all([
        getHostels(token),
        getHostelAllocations(token, { status: 'active' }),
        getMembers(token, 'teacher'),
        getStudents(token),
      ]);
      setHostels(hRes.hostels);
      setAllocations(aRes.allocations);
      setTeachers(tRes.members);
      setStudents(sRes.students);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load hostels');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.userId, t])), [teachers]);

  async function handleCreateHostel(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !name.trim()) return;
    setError(null);
    try {
      await createHostel(token, {
        name: name.trim(),
        gender,
        housemasterUserId: housemasterId || undefined,
        capacity,
      });
      setName('');
      setCapacity(40);
      setHousemasterId('');
      setShowHostelForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create hostel');
    }
  }

  async function handleAllocate(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !allocHostelId || !allocStudentId || !roomNumber.trim()) return;
    setError(null);
    try {
      await allocateHostelRoom(token, {
        hostelId: allocHostelId,
        studentId: allocStudentId,
        roomNumber: roomNumber.trim(),
        bedNumber: bedNumber.trim() || undefined,
      });
      setAllocHostelId('');
      setAllocStudentId('');
      setRoomNumber('');
      setBedNumber('');
      setShowAllocForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to allocate room');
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
              <Building2 className="w-3.5 h-3.5" />
              Boarding &amp; Accommodation
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Hostels &amp; Halls</h1>
            <p className="text-sm text-white/80">
              Manage boarding houses, housemasters, and student room allocations.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAllocForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 text-white border border-white/20 text-xs font-semibold cursor-pointer"
            >
              {showAllocForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              Allocate Room
            </button>
            <button
              type="button"
              onClick={() => setShowHostelForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[var(--krakye-purple)] text-xs font-bold cursor-pointer"
            >
              {showHostelForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showHostelForm ? 'Close' : 'New Hostel'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showHostelForm && (
        <form
          onSubmit={handleCreateHostel}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Hostel / Hall Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aggrey Hall"
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Type</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'mixed' | 'male' | 'female')}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="mixed">Mixed</option>
              <option value="male">Boys</option>
              <option value="female">Girls</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Housemaster</label>
            <select
              value={housemasterId}
              onChange={(e) => setHousemasterId(e.target.value)}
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
            <label className="block text-xs font-semibold mb-1">Capacity</label>
            <input
              type="number"
              min={1}
              required
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHostelForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Create Hostel
            </button>
          </div>
        </form>
      )}

      {showAllocForm && (
        <form
          onSubmit={handleAllocate}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Hostel</label>
            <select
              required
              value={allocHostelId}
              onChange={(e) => setAllocHostelId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose hostel...</option>
              {hostels.map((h) => (
                <option key={h._id} value={h._id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Student</label>
            <select
              required
              value={allocStudentId}
              onChange={(e) => setAllocStudentId(e.target.value)}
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
            <label className="block text-xs font-semibold mb-1">Room</label>
            <input
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="e.g. Rm 12"
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Bed (Optional)</label>
            <input
              value={bedNumber}
              onChange={(e) => setBedNumber(e.target.value)}
              placeholder="e.g. B2"
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAllocForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Allocate
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-40 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      ) : hostels.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-3">
          <Building2 className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
          <div>
            <p className="text-sm font-bold text-[var(--krakye-text)]">No hostels or halls yet</p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              Create your first boarding house or hall to assign a housemaster and allocate beds.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowHostelForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Hostel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hostels.map((h) => {
            const hm = h.housemasterUserId ? teacherById.get(h.housemasterUserId) : undefined;
            const residents = allocations.filter(
              (a) => (typeof a.hostelId === 'object' ? a.hostelId._id : a.hostelId) === h._id,
            );
            return (
              <div
                key={h._id}
                className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[var(--krakye-text)]">{h.name}</h3>
                    <p className="text-xs text-[var(--krakye-muted)] capitalize">
                      {h.gender} · {residents.length}/{h.capacity} beds occupied
                      {hm ? ` · Housemaster: ${hm.firstName} ${hm.lastName}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteHostel(getAccessToken()!, h._id).then(loadData)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--krakye-muted)] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Active Residents
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {residents.map((r) => {
                      const st = typeof r.studentId === 'object' ? r.studentId : null;
                      return (
                        <span
                          key={r._id}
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
                            String(r.studentId)
                          )}
                          <span className="text-[10px] text-[var(--krakye-muted)]">
                            ({r.roomNumber}
                            {r.bedNumber ? `/${r.bedNumber}` : ''})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void vacateHostelAllocation(getAccessToken()!, r._id).then(loadData)
                            }
                            title="Vacate bed"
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

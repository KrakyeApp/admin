'use client';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { StyledSelect } from '@/components/styled-select';
import { useClassRosterOptions } from '@/hooks/use-class-roster';
import {
  ApiClientError,
  allocateHostelRoom,
  getHostel,
  getHostelAllocations,
  getMembers,
  updateHostel,
  vacateHostelAllocation,
  type HostelAllocation,
  type HostelDetails,
  type SchoolMember,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import {
  ArrowLeft,
  BedDouble,
  Building2,
  Pencil,
  Plus,
  Search,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';

export default function HostelDetailPage() {
  const params = useParams<{ hostelId: string }>();
  const hostelId = params?.hostelId ?? '';

  const [hostel, setHostel] = useState<HostelDetails | null>(null);
  const [allocations, setAllocations] = useState<HostelAllocation[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [tab, setTab] = useState<'overview' | 'students'>('students');
  const [studentSearch, setStudentSearch] = useState('');

  // Edit hostel modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editGender, setEditGender] = useState<'mixed' | 'male' | 'female'>('mixed');
  const [editCapacity, setEditCapacity] = useState(40);
  const [editHousemasterId, setEditHousemasterId] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingHostel, setSavingHostel] = useState(false);

  // Allocate room modal
  const [showAllocModal, setShowAllocModal] = useState(false);
  const [allocStudentId, setAllocStudentId] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [bedNumber, setBedNumber] = useState('');
  const [savingAlloc, setSavingAlloc] = useState(false);
  const {
    classes: studentClasses,
    classSectionId: allocationClassId,
    setClassSectionId: setAllocationClassId,
    students: classStudents,
    loadingClasses,
    loadingStudents: loadingClassStudents,
    error: classRosterError,
  } = useClassRosterOptions();

  const loadHostel = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !hostelId) {
      setError('Sign in again to view this hostel.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [hRes, aRes, tRes] = await Promise.all([
        getHostel(token, hostelId),
        getHostelAllocations(token, { hostelId, status: 'active' }),
        getMembers(token, 'teacher'),
      ]);
      setHostel(hRes.hostel);
      setAllocations(aRes.allocations);
      setTeachers(tRes.members);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load hostel details.');
    } finally {
      setLoading(false);
    }
  }, [hostelId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadHostel());
  }, [loadHostel]);

  const housemaster =
    hostel?.housemasterUserId && typeof hostel.housemasterUserId === 'object'
      ? hostel.housemasterUserId
      : null;

  const filteredAllocations = useMemo(() => {
    const query = studentSearch.trim().toLowerCase();
    if (!query) return allocations;
    return allocations.filter((a) => {
      const st = typeof a.studentId === 'object' ? a.studentId : null;
      const studentText = st
        ? `${st.firstName} ${st.lastName} ${st.studentNumber}`.toLowerCase()
        : String(a.studentId).toLowerCase();
      return (
        studentText.includes(query) ||
        a.roomNumber.toLowerCase().includes(query) ||
        (a.bedNumber && a.bedNumber.toLowerCase().includes(query))
      );
    });
  }, [allocations, studentSearch]);

  const roomSummary = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of allocations) {
      map.set(a.roomNumber, (map.get(a.roomNumber) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [allocations]);

  function openEditModal() {
    if (!hostel) return;
    const hmId =
      housemaster?._id ??
      (typeof hostel.housemasterUserId === 'string' ? hostel.housemasterUserId : '');
    setEditName(hostel.name);
    setEditGender(hostel.gender);
    setEditCapacity(hostel.capacity);
    setEditHousemasterId(hmId);
    setEditDescription(hostel.description ?? '');
    setShowEditModal(true);
  }

  async function handleSaveHostel(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !hostel || !editName.trim()) return;
    setSavingHostel(true);
    setError(null);
    setNotice(null);
    try {
      await updateHostel(token, hostel._id, {
        name: editName.trim(),
        gender: editGender,
        capacity: editCapacity,
        housemasterUserId: editHousemasterId || null,
        description: editDescription.trim() || null,
      });
      setShowEditModal(false);
      await loadHostel();
      setNotice('Hostel details updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update hostel.');
    } finally {
      setSavingHostel(false);
    }
  }

  async function handleAllocate(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !hostel || !allocationClassId || !allocStudentId || !roomNumber.trim()) return;
    setSavingAlloc(true);
    setError(null);
    setNotice(null);
    try {
      await allocateHostelRoom(token, {
        hostelId: hostel._id,
        studentId: allocStudentId,
        roomNumber: roomNumber.trim(),
        bedNumber: bedNumber.trim() || undefined,
      });
      setAllocStudentId('');
      setRoomNumber('');
      setBedNumber('');
      setShowAllocModal(false);
      await loadHostel();
      setNotice('Student allocated to room.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to allocate room.');
    } finally {
      setSavingAlloc(false);
    }
  }

  async function handleVacate(allocationId: string) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setNotice(null);
    try {
      await vacateHostelAllocation(token, allocationId);
      await loadHostel();
      setNotice('Student vacated from room.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to vacate bed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/hostels"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Hostels &amp; Halls
        </Link>
        {hostel && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openEditModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--krakye-border)] bg-white hover:bg-purple-50 text-xs font-semibold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)] cursor-pointer transition shadow-xs"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Hostel
            </button>
            <button
              type="button"
              onClick={() => setShowAllocModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Allocate Room
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl border border-[var(--krakye-border)] bg-white" />
      ) : !hostel ? (
        <div className="rounded-3xl border border-[var(--krakye-border)] bg-white p-10 text-center">
          <p className="text-sm font-semibold text-[var(--krakye-text)]">Hostel not found</p>
          <p className="mt-1 text-xs text-[var(--krakye-muted)]">
            This hostel may have been deleted or is no longer available.
          </p>
        </div>
      ) : (
        <>
          <section className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white shadow-sm">
            <div className="relative z-10 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold capitalize">
                  <Building2 className="h-3.5 w-3.5" />
                  {hostel.gender === 'male'
                    ? 'Boys Hall'
                    : hostel.gender === 'female'
                      ? 'Girls Hall'
                      : 'Mixed Hall'}
                </span>
                <h1 className="text-2xl font-bold tracking-tight">{hostel.name}</h1>
                <p className="max-w-2xl text-sm text-white/80">
                  {hostel.description || 'Boarding house & student accommodation.'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5 rounded-2xl bg-white/15 px-4 py-3">
                <BedDouble className="h-5 w-5" />
                <div>
                  <p className="text-lg font-bold leading-none">
                    {allocations.length} / {hostel.capacity}
                  </p>
                  <p className="mt-1 text-[11px] text-white/80">Beds occupied</p>
                </div>
              </div>
            </div>

            <BrandBannerIllustration />
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab('students')}
                className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
                  tab === 'students'
                    ? 'bg-[var(--krakye-purple)] text-white'
                    : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
                }`}
              >
                Students ({allocations.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('overview')}
                className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
                  tab === 'overview'
                    ? 'bg-[var(--krakye-purple)] text-white'
                    : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
                }`}
              >
                Overview
              </button>
            </div>

            {tab === 'students' && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--krakye-muted)]" />
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search resident, room, bed..."
                  className="w-full rounded-full border border-[var(--krakye-border)] bg-white pl-9 pr-4 py-2 text-xs text-[var(--krakye-text)] placeholder:text-[var(--krakye-muted)] focus:outline-none focus:border-[var(--krakye-purple)]"
                />
              </div>
            )}
          </div>

          {tab === 'students' ? (
            filteredAllocations.length === 0 ? (
              <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-10 text-center space-y-2">
                <Users className="w-8 h-8 text-[var(--krakye-purple)] mx-auto" />
                <p className="text-sm font-semibold text-[var(--krakye-text)]">
                  {studentSearch.trim()
                    ? 'No matching residents found'
                    : 'No students allocated to this hostel yet'}
                </p>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {studentSearch.trim()
                    ? 'Try a different student name, number, or room.'
                    : 'Click Allocate Room above to assign a student.'}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Student</th>
                        <th className="px-4 py-3 font-semibold">Student #</th>
                        <th className="px-4 py-3 font-semibold">Room</th>
                        <th className="px-4 py-3 font-semibold">Bed</th>
                        <th className="px-4 py-3 font-semibold">Allocated</th>
                        <th className="px-4 py-3 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredAllocations.map((a) => {
                        const st = typeof a.studentId === 'object' ? a.studentId : null;
                        return (
                          <tr key={a._id} className="hover:bg-gray-50/50">
                            <td className="px-4 py-3">
                              {st ? (
                                <Link
                                  href={`/dashboard/people/students/${st._id}`}
                                  className="flex items-center gap-3 group"
                                >
                                  <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
                                    {st.photoUrl ? (
                                      <Image
                                        src={st.photoUrl}
                                        alt={`${st.firstName} ${st.lastName}`}
                                        fill
                                        unoptimized
                                        sizes="32px"
                                        className="object-cover"
                                      />
                                    ) : (
                                      `${st.firstName[0] ?? ''}${st.lastName[0] ?? ''}`.toUpperCase()
                                    )}
                                  </span>
                                  <span className="font-semibold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)]">
                                    {st.firstName} {st.lastName}
                                  </span>
                                </Link>
                              ) : (
                                <span className="text-xs text-[var(--krakye-muted)]">
                                  {String(a.studentId)}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                              {st?.studentNumber || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium text-[var(--krakye-text)] whitespace-nowrap">
                              {a.roomNumber}
                            </td>
                            <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                              {a.bedNumber || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                              {new Date(a.allocatedAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => void handleVacate(a._id)}
                                className="px-3 py-1 rounded-full bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold cursor-pointer transition"
                              >
                                Vacate
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-[var(--krakye-border)] bg-white p-5">
                <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--krakye-muted)]">
                  <UserRound className="h-4 w-4" />
                  Housemaster
                </p>
                {housemaster ? (
                  <div className="flex items-center gap-3">
                    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-sm font-bold text-[var(--krakye-purple)]">
                      {housemaster.photoUrl ? (
                        <Image
                          src={housemaster.photoUrl}
                          alt=""
                          fill
                          unoptimized
                          sizes="44px"
                          className="object-cover"
                        />
                      ) : (
                        `${housemaster.firstName[0] ?? ''}${housemaster.lastName[0] ?? ''}`.toUpperCase()
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--krakye-text)]">
                        {housemaster.firstName} {housemaster.lastName}
                      </p>
                      {housemaster.email && (
                        <p className="truncate text-xs text-[var(--krakye-muted)]">
                          {housemaster.email}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--krakye-muted)]">No housemaster assigned</p>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--krakye-border)] bg-white p-5 space-y-2">
                <p className="flex items-center gap-2 text-xs font-semibold text-[var(--krakye-muted)]">
                  <BedDouble className="h-4 w-4" />
                  Capacity &amp; Occupancy
                </p>
                <p className="text-2xl font-bold text-[var(--krakye-text)]">
                  {allocations.length} / {hostel.capacity}
                </p>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {Math.max(0, hostel.capacity - allocations.length)} beds available
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--krakye-border)] bg-white p-5 space-y-2">
                <p className="flex items-center gap-2 text-xs font-semibold text-[var(--krakye-muted)]">
                  <Building2 className="h-4 w-4" />
                  Active Rooms ({roomSummary.length})
                </p>
                {roomSummary.length === 0 ? (
                  <p className="text-sm text-[var(--krakye-muted)]">No rooms occupied yet</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {roomSummary.map(([room, count]) => (
                      <span
                        key={room}
                        className="px-2.5 py-1 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-xs font-medium"
                      >
                        {room} ({count})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {showEditModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-hostel-modal-title"
          onClick={() => setShowEditModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSaveHostel}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="edit-hostel-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Edit Hostel
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Update hostel name, capacity, housemaster, or description.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Hostel / Hall Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Type</label>
                <StyledSelect
                  value={editGender}
                  onChange={(e) => setEditGender(e.target.value as 'mixed' | 'male' | 'female')}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="mixed">Mixed</option>
                  <option value="male">Boys</option>
                  <option value="female">Girls</option>
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Capacity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Housemaster</label>
                <StyledSelect
                  value={editHousemasterId}
                  onChange={(e) => setEditHousemasterId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Unassigned</option>
                  {teachers.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.firstName} {t.lastName}
                    </option>
                  ))}
                </StyledSelect>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Description (optional)</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingHostel}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {savingHostel ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showAllocModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-alloc-modal-title"
          onClick={() => setShowAllocModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleAllocate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="detail-alloc-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Allocate Room
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Assign a student to a room in {hostel?.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllocModal(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Class</label>
                <StyledSelect
                  required
                  value={allocationClassId}
                  onChange={(e) => {
                    setAllocationClassId(e.target.value);
                    setAllocStudentId('');
                  }}
                  disabled={loadingClasses || studentClasses.length === 0}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white disabled:opacity-60"
                >
                  <option value="">
                    {loadingClasses
                      ? 'Loading classes...'
                      : studentClasses.length
                        ? 'Choose class...'
                        : 'No classes available'}
                  </option>
                  {studentClasses.map((classSection) => (
                    <option key={classSection._id} value={classSection._id}>
                      {classSection.name}
                    </option>
                  ))}
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Student</label>
                <StyledSelect
                  required
                  disabled={!allocationClassId || loadingClassStudents}
                  value={allocStudentId}
                  onChange={(e) => setAllocStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white disabled:opacity-60"
                >
                  <option value="">
                    {!allocationClassId
                      ? 'Choose a class first...'
                      : loadingClassStudents
                        ? 'Loading students...'
                        : classStudents.length
                          ? 'Choose student...'
                          : 'No enrolled students'}
                  </option>
                  {classStudents.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.firstName} {s.lastName}
                    </option>
                  ))}
                </StyledSelect>
              </div>
              {classRosterError && (
                <p className="sm:col-span-2 text-xs text-red-600">{classRosterError}</p>
              )}
              <div>
                <label className="block text-xs font-semibold mb-1">Room</label>
                <input
                  required
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  placeholder="e.g. Rm 12"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Bed (Optional)</label>
                <input
                  value={bedNumber}
                  onChange={(e) => setBedNumber(e.target.value)}
                  placeholder="e.g. B2"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAllocModal(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAlloc}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {savingAlloc ? 'Allocating...' : 'Allocate'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

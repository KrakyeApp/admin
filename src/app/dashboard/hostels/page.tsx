'use client';

import { AvatarStack } from '@/components/avatar-stack';
import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { StyledSelect } from '@/components/styled-select';

import {
  ArrowRight,
  Building2,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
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
  updateHostel,
  type Hostel,
  type HostelAllocation,
  type SchoolMember,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { useClassRosterOptions } from '@/hooks/use-class-roster';
import { toast } from '@/lib/toast';
import { ListSkeleton } from '@/components/loading-states';

export default function HostelsPage() {
  const [hostels, setHostels] = useState<Hostel[]>([]);
  const [allocations, setAllocations] = useState<HostelAllocation[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [showHostelForm, setShowHostelForm] = useState(false);
  const [editingHostel, setEditingHostel] = useState<Hostel | null>(null);
  const [name, setName] = useState('');
  const [gender, setGender] = useState<'mixed' | 'male' | 'female'>('mixed');
  const [housemasterId, setHousemasterId] = useState('');
  const [capacity, setCapacity] = useState(40);

  const [showAllocForm, setShowAllocForm] = useState(false);
  const [allocHostelId, setAllocHostelId] = useState('');
  const [allocStudentId, setAllocStudentId] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [bedNumber, setBedNumber] = useState('');
  const {
    classes: studentClasses,
    classSectionId: allocationClassId,
    setClassSectionId: setAllocationClassId,
    students: classStudents,
    loadingClasses,
    loadingStudents: loadingClassStudents,
    error: classRosterError,
  } = useClassRosterOptions();

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [hRes, aRes, tRes] = await Promise.all([
        getHostels(token),
        getHostelAllocations(token, { status: 'active' }),
        getMembers(token, 'teacher'),
      ]);
      setHostels(hRes.hostels);
      setAllocations(aRes.allocations);
      setTeachers(tRes.members);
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

  const filteredHostels = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return hostels;
    return hostels.filter((h) => {
      const hm = h.housemasterUserId ? teacherById.get(h.housemasterUserId) : null;
      const hmName = hm ? `${hm.firstName} ${hm.lastName}` : '';
      return (
        h.name.toLowerCase().includes(query) ||
        h.gender.toLowerCase().includes(query) ||
        hmName.toLowerCase().includes(query)
      );
    });
  }, [hostels, searchQuery, teacherById]);

  function openCreateHostelModal() {
    setEditingHostel(null);
    setName('');
    setGender('mixed');
    setHousemasterId('');
    setCapacity(40);
    setShowHostelForm(true);
  }

  function openEditHostelModal(hostel: Hostel) {
    setEditingHostel(hostel);
    setName(hostel.name);
    setGender(hostel.gender);
    setHousemasterId(hostel.housemasterUserId ?? '');
    setCapacity(hostel.capacity);
    setShowHostelForm(true);
  }

  async function handleSaveHostel(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !name.trim()) return;
    setError(null);
    try {
      if (editingHostel) {
        await updateHostel(token, editingHostel._id, {
          name: name.trim(),
          gender,
          housemasterUserId: housemasterId || null,
          capacity,
        });
      } else {
        await createHostel(token, {
          name: name.trim(),
          gender,
          housemasterUserId: housemasterId || undefined,
          capacity,
        });
      }
      setEditingHostel(null);
      setName('');
      setCapacity(40);
      setHousemasterId('');
      setShowHostelForm(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save hostel');
    }
  }

  async function handleAllocate(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !allocHostelId || !allocationClassId || !allocStudentId || !roomNumber.trim()) return;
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
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to allocate room');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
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
              onClick={() => setShowAllocForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-text)] border border-[var(--krakye-border)] text-xs font-semibold cursor-pointer transition shadow-sm"
            >
              <Plus className="w-4 h-4 text-[var(--krakye-purple)]" />
              Allocate Room
            </button>
            <button
              type="button"
              onClick={openCreateHostelModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold cursor-pointer transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Hostel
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

      {showHostelForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-hostel-modal-title"
          onClick={() => setShowHostelForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSaveHostel}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="new-hostel-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  {editingHostel ? 'Edit Hostel' : 'New Hostel'}
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {editingHostel
                    ? 'Update boarding house details, capacity, or housemaster.'
                    : 'Create a boarding house or hall and assign a housemaster.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHostelForm(false)}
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
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aggrey Hall"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Type</label>
                <StyledSelect
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'mixed' | 'male' | 'female')}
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
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Housemaster</label>
                <StyledSelect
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
                </StyledSelect>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowHostelForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition"
              >
                {editingHostel ? 'Save Changes' : 'Create Hostel'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showAllocForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="allocate-room-modal-title"
          onClick={() => setShowAllocForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleAllocate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="allocate-room-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Allocate Room
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Assign a student to a hostel room and bed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllocForm(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Hostel</label>
                <StyledSelect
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
                </StyledSelect>
              </div>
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
                    {loadingClasses ? 'Loading classes...' : studentClasses.length ? 'Choose class...' : 'No classes available'}
                  </option>
                  {studentClasses.map((classSection) => (
                    <option key={classSection._id} value={classSection._id}>{classSection.name}</option>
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
                    {!allocationClassId ? 'Choose a class first...' : loadingClassStudents ? 'Loading students...' : classStudents.length ? 'Choose student...' : 'No enrolled students'}
                  </option>
                  {classStudents.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.firstName} {s.lastName}
                    </option>
                  ))}
                </StyledSelect>
              </div>
              {classRosterError ? <p className="sm:col-span-2 text-xs text-red-600">{classRosterError}</p> : null}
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
                onClick={() => setShowAllocForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition"
              >
                Allocate
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search + Grid/List toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold text-[var(--krakye-muted)]">
          {filteredHostels.length} {filteredHostels.length === 1 ? 'hostel' : 'hostels'}
        </p>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--krakye-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search hostels, housemasters..."
              className="w-full rounded-full border border-[var(--krakye-border)] bg-white pl-9 pr-4 py-2 text-xs text-[var(--krakye-text)] placeholder:text-[var(--krakye-muted)] focus:outline-none focus:border-[var(--krakye-purple)]"
            />
          </div>

          <div className="inline-flex shrink-0 items-center rounded-full border border-[var(--krakye-border)] bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              title="Grid view"
              className={`p-1.5 rounded-full transition cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[var(--krakye-purple)] text-white'
                  : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              title="List view"
              className={`p-1.5 rounded-full transition cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[var(--krakye-purple)] text-white'
                  : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <ListSkeleton view={viewMode} label="Loading hostels..." />
      ) : filteredHostels.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-3">
          <Building2 className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
          <div>
            <p className="text-sm font-bold text-[var(--krakye-text)]">
              {searchQuery.trim() ? 'No matching hostels found' : 'No hostels or halls yet'}
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              {searchQuery.trim()
                ? 'Try searching with a different hostel name, type, or housemaster.'
                : 'Click New Hostel above to create your first boarding house or hall, assign a housemaster, and allocate beds.'}
            </p>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredHostels.map((h) => {
            const hm = h.housemasterUserId ? teacherById.get(h.housemasterUserId) : undefined;
            const residents = allocations.filter(
              (a) => (typeof a.hostelId === 'object' ? a.hostelId._id : a.hostelId) === h._id,
            );
            const avatarItems = residents.map((r) => {
              const st = typeof r.studentId === 'object' ? r.studentId : null;
              return {
                id: r._id,
                name: st ? `${st.firstName} ${st.lastName}` : String(r.studentId),
                photoUrl: st?.photoUrl,
              };
            });
            return (
              <div
                key={h._id}
                className="group rounded-3xl bg-white border border-[var(--krakye-border)] p-5 shadow-xs hover:shadow-md hover:border-[var(--krakye-purple)]/30 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-purple-50 text-[var(--krakye-purple)] border border-purple-100">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditHostelModal(h)}
                        aria-label={`Edit ${h.name}`}
                        className="p-2 rounded-full text-gray-400 hover:bg-purple-50 hover:text-[var(--krakye-purple)] opacity-0 group-hover:opacity-100 focus:opacity-100 transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteHostel(getAccessToken()!, h._id).then(loadData)}
                        aria-label={`Delete ${h.name}`}
                        className="p-2 rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        href={`/dashboard/hostels/${h._id}`}
                        aria-label={`Open ${h.name}`}
                        className="h-9 w-9 rounded-full bg-gray-50 hover:bg-purple-50 text-[var(--krakye-text)] hover:text-[var(--krakye-purple)] flex items-center justify-center transition"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>

                  <Link href={`/dashboard/hostels/${h._id}`} className="block space-y-1">
                    <h3 className="text-base font-bold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] transition-colors">
                      {h.name}
                    </h3>
                    <p className="text-xs text-[var(--krakye-muted)] capitalize">
                      {h.gender === 'male' ? 'Boys' : h.gender === 'female' ? 'Girls' : 'Mixed'} ·{' '}
                      {residents.length}/{h.capacity} beds occupied
                      {hm ? ` · ${hm.firstName} ${hm.lastName}` : ''}
                    </p>
                  </Link>
                </div>

                <Link
                  href={`/dashboard/hostels/${h._id}`}
                  className="pt-1 flex items-center justify-between gap-2"
                >
                  <AvatarStack
                    items={avatarItems}
                    maxVisible={2}
                    emptyLabel="No residents yet"
                    countLabel="allocated"
                  />
                </Link>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Hostel</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Housemaster</th>
                  <th className="px-4 py-3 font-semibold">Occupancy</th>
                  <th className="px-4 py-3 font-semibold">Residents</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredHostels.map((h) => {
                  const hm = h.housemasterUserId ? teacherById.get(h.housemasterUserId) : undefined;
                  const residents = allocations.filter(
                    (a) => (typeof a.hostelId === 'object' ? a.hostelId._id : a.hostelId) === h._id,
                  );
                  const avatarItems = residents.map((r) => {
                    const st = typeof r.studentId === 'object' ? r.studentId : null;
                    return {
                      id: r._id,
                      name: st ? `${st.firstName} ${st.lastName}` : String(r.studentId),
                      photoUrl: st?.photoUrl,
                    };
                  });
                  return (
                    <tr key={h._id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3">
                        <Link
                          href={`/dashboard/hostels/${h._id}`}
                          className="flex items-center gap-3 group"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-50 text-[var(--krakye-purple)] border border-purple-100">
                            <Building2 className="w-4 h-4" />
                          </span>
                          <span className="font-semibold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)]">
                            {h.name}
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {h.gender === 'male' ? 'Boys' : h.gender === 'female' ? 'Girls' : 'Mixed'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {hm ? `${hm.firstName} ${hm.lastName}` : 'Unassigned'}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[var(--krakye-text)] whitespace-nowrap">
                        {residents.length} / {h.capacity} beds
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <AvatarStack
                          items={avatarItems}
                          maxVisible={2}
                          emptyLabel="No residents"
                          countLabel="allocated"
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditHostelModal(h)}
                            aria-label={`Edit ${h.name}`}
                            className="p-1.5 rounded-full text-gray-500 hover:bg-purple-50 hover:text-[var(--krakye-purple)] cursor-pointer transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteHostel(getAccessToken()!, h._id).then(loadData)}
                            aria-label={`Delete ${h.name}`}
                            className="p-1.5 rounded-full text-gray-500 hover:bg-red-50 hover:text-red-600 cursor-pointer transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <Link
                            href={`/dashboard/hostels/${h._id}`}
                            aria-label={`Open ${h.name}`}
                            className="p-1.5 rounded-full text-gray-500 hover:bg-purple-50 hover:text-[var(--krakye-purple)] transition"
                          >
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Clock3,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Sparkles,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  addClubMembership,
  getClub,
  getClubMemberships,
  getMembers,
  getStudents,
  removeClubMembership,
  updateClub,
  uploadImage,
  type ClubDetails,
  type ClubMembership,
  type ClubRole,
  type SchoolMember,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

function getStudentId(membership: ClubMembership): string {
  return typeof membership.studentId === 'string'
    ? membership.studentId
    : membership.studentId._id;
}

export default function ClubDetailsPage() {
  const params = useParams<{ clubId: string }>();
  const clubId = params?.clubId ?? '';
  const [club, setClub] = useState<ClubDetails | null>(null);
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingMember, setSavingMember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [studentViewMode, setStudentViewMode] = useState<'grid' | 'list'>('grid');
  const [showAddMember, setShowAddMember] = useState(false);
  const [schoolStudents, setSchoolStudents] = useState<Student[]>([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [role, setRole] = useState<ClubRole>('member');

  // Edit club modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPatronId, setEditPatronId] = useState('');
  const [editSchedule, setEditSchedule] = useState('');
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);
  const [editImageInputKey, setEditImageInputKey] = useState(0);
  const [savingClub, setSavingClub] = useState(false);

  const loadClub = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !clubId) {
      setError('Sign in again to view this club.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [clubResponse, membershipResponse, teachersResponse] = await Promise.all([
        getClub(token, clubId),
        getClubMemberships(token, { clubId }),
        getMembers(token, 'teacher'),
      ]);
      setClub(clubResponse.club);
      setMemberships(membershipResponse.memberships);
      setTeachers(teachersResponse.members);
    } catch (loadError) {
      setError(
        loadError instanceof ApiClientError ? loadError.message : 'Failed to load club details.',
      );
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadClub());
  }, [loadClub]);

  useEffect(() => {
    return () => {
      if (editImagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(editImagePreview);
      }
    };
  }, [editImagePreview]);

  function openEditClubModal() {
    if (!club) return;
    const patronObj =
      club.patronTeacherUserId && typeof club.patronTeacherUserId === 'object'
        ? club.patronTeacherUserId
        : null;
    const patronIdValue =
      patronObj?._id ??
      (typeof club.patronTeacherUserId === 'string' ? club.patronTeacherUserId : '');
    setEditName(club.name);
    setEditDescription(club.description ?? '');
    setEditPatronId(patronIdValue);
    setEditSchedule(club.meetingSchedule ?? '');
    setEditImage(null);
    setEditImagePreview(club.imageUrl ?? null);
    setEditImageInputKey((k) => k + 1);
    setShowEditModal(true);
  }

  async function handleSaveClub(event: FormEvent) {
    event.preventDefault();
    const token = getAccessToken();
    if (!token || !club || !editName.trim()) return;
    setSavingClub(true);
    setError(null);
    setNotice(null);
    try {
      const uploadedUrl = editImage ? (await uploadImage(token, editImage)).url : undefined;
      await updateClub(token, club._id, {
        name: editName.trim(),
        description: editDescription.trim() || null,
        imageUrl: uploadedUrl ?? editImagePreview ?? null,
        patronTeacherUserId: editPatronId || null,
        meetingSchedule: editSchedule.trim() || null,
      });
      setShowEditModal(false);
      await loadClub();
      setNotice('Club details updated.');
    } catch (saveError) {
      setError(
        saveError instanceof ApiClientError ? saveError.message : 'Failed to update club.',
      );
    } finally {
      setSavingClub(false);
    }
  }

  const existingStudentIds = useMemo(
    () => new Set(memberships.map(getStudentId)),
    [memberships],
  );
  const studentSearchResults = useMemo(() => {
    const query = studentSearch.trim().toLowerCase();
    if (query.length < 2) return [];
    return schoolStudents
      .filter((student) => {
        if (existingStudentIds.has(student._id)) return false;
        const fullName = `${student.firstName} ${student.middleName ?? ''} ${student.lastName}`
          .toLowerCase()
          .replace(/\s+/g, ' ')
          .trim();
        const reverseName = `${student.lastName} ${student.firstName}`.toLowerCase();
        return (
          fullName.includes(query) ||
          reverseName.includes(query) ||
          student.studentNumber.toLowerCase().includes(query)
        );
      })
      .slice(0, 8);
  }, [existingStudentIds, schoolStudents, studentSearch]);
  const filteredMemberships = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return memberships;
    return memberships.filter((membership) => {
      if (typeof membership.studentId === 'string') {
        return membership.studentId.toLowerCase().includes(query);
      }
      const student = membership.studentId;
      return `${student.firstName} ${student.lastName} ${student.studentNumber}`
        .toLowerCase()
        .includes(query);
    });
  }, [memberships, search]);
  const patron =
    club?.patronTeacherUserId && typeof club.patronTeacherUserId === 'object'
      ? club.patronTeacherUserId
      : null;

  async function toggleAddMember() {
    const opening = !showAddMember;
    setShowAddMember(opening);
    if (!opening || studentsLoaded) return;

    const token = getAccessToken();
    if (!token) {
      setError('Sign in again to search for students.');
      return;
    }

    setLoadingStudents(true);
    setError(null);
    try {
      const response = await getStudents(token);
      setSchoolStudents(response.students);
      setStudentsLoaded(true);
    } catch (loadError) {
      setError(
        loadError instanceof ApiClientError
          ? loadError.message
          : 'Failed to load the school student list.',
      );
    } finally {
      setLoadingStudents(false);
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = getAccessToken();
    if (!token || !club || !studentId) return;

    setSavingMember(true);
    setError(null);
    setNotice(null);
    try {
      await addClubMembership(token, { clubId: club._id, studentId, role });
      setStudentId('');
      setStudentSearch('');
      setRole('member');
      setShowAddMember(false);
      await loadClub();
      setNotice('Student added to the club.');
    } catch (addError) {
      setError(
        addError instanceof ApiClientError ? addError.message : 'Failed to add student to club.',
      );
    } finally {
      setSavingMember(false);
    }
  }

  async function handleRemoveMember(membershipId: string) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setNotice(null);
    try {
      await removeClubMembership(token, membershipId);
      await loadClub();
      setNotice('Student removed from the club.');
    } catch (removeError) {
      setError(
        removeError instanceof ApiClientError
          ? removeError.message
          : 'Failed to remove student from club.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/clubs"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Clubs &amp; Societies
        </Link>
        {club && (
          <button
            type="button"
            onClick={openEditClubModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--krakye-border)] bg-white hover:bg-purple-50 text-xs font-semibold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)] cursor-pointer transition shadow-xs"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Club
          </button>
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
      ) : !club ? (
        <div className="rounded-3xl border border-[var(--krakye-border)] bg-white p-10 text-center">
          <p className="text-sm font-semibold text-[var(--krakye-text)]">Club not found</p>
          <p className="mt-1 text-xs text-[var(--krakye-muted)]">
            This club may have been deleted or is no longer available.
          </p>
        </div>
      ) : (
        <>
          <section className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white shadow-sm">
            <div className="relative z-10 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <div className="flex items-center gap-4 sm:gap-5">
                <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-full border border-white/25 bg-white/15 flex items-center justify-center shadow-sm">
                  {club.imageUrl ? (
                    <Image
                      src={club.imageUrl}
                      alt={`${club.name} image`}
                      fill
                      unoptimized
                      sizes="96px"
                      className="object-cover"
                    />
                  ) : (
                    <Sparkles className="h-8 w-8 text-white/90" />
                  )}
                </div>
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
                    <Users className="h-3.5 w-3.5" />
                    Club workspace
                  </span>
                  <h1 className="text-2xl font-bold tracking-tight">{club.name}</h1>
                  <p className="max-w-2xl text-sm text-white/80">
                    {club.description || 'No description has been added for this club yet.'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 rounded-2xl bg-white/15 px-4 py-3">
                <Users className="h-5 w-5" />
                <div>
                  <p className="text-lg font-bold leading-none">{memberships.length}</p>
                  <p className="mt-1 text-[11px] text-white/80">Club members</p>
                </div>
              </div>
            </div>

  <BrandBannerIllustration />
</section>

          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-[var(--krakye-border)] bg-white p-5">
              <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--krakye-muted)]">
                <UserRound className="h-4 w-4" />
                Club patron
              </p>
              {patron ? (
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-sm font-bold text-[var(--krakye-purple)]">
                    {patron.photoUrl ? (
                      <Image
                        src={patron.photoUrl}
                        alt=""
                        width={44}
                        height={44}
                        unoptimized
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      `${patron.firstName[0] ?? ''}${patron.lastName[0] ?? ''}`.toUpperCase()
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--krakye-text)]">
                      {patron.firstName} {patron.lastName}
                    </p>
                    {patron.email && (
                      <p className="truncate text-xs text-[var(--krakye-muted)]">{patron.email}</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[var(--krakye-muted)]">No patron assigned</p>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--krakye-border)] bg-white p-5">
              <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--krakye-muted)]">
                <CalendarDays className="h-4 w-4" />
                Meeting schedule
              </p>
              <p className="text-sm font-semibold text-[var(--krakye-text)]">
                {club.meetingSchedule || 'Not scheduled'}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--krakye-border)] bg-white p-5">
              <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--krakye-muted)]">
                <Clock3 className="h-4 w-4" />
                Club status
              </p>
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                  club.isActive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {club.isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[var(--krakye-border)] bg-white">
            <div className="flex flex-col gap-3 border-b border-[var(--krakye-border)] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--krakye-text)]">Club students</h2>
                <p className="mt-0.5 text-xs text-[var(--krakye-muted)]">
                  Students currently enrolled in {club.name}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--krakye-muted)]" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search students..."
                    aria-label="Search club students"
                    className="w-full rounded-xl border border-[var(--krakye-border)] py-2 pl-9 pr-3 text-sm sm:w-52"
                  />
                </label>
                <div className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--krakye-border)] bg-gray-100/90 p-1">
                  <button
                    type="button"
                    onClick={() => setStudentViewMode('grid')}
                    aria-label="Grid view"
                    aria-pressed={studentViewMode === 'grid'}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      studentViewMode === 'grid'
                        ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentViewMode('list')}
                    aria-label="List view"
                    aria-pressed={studentViewMode === 'list'}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      studentViewMode === 'list'
                        ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    List
                  </button>
                </div>
                <button
                  type="button"
                  aria-expanded={showAddMember}
                  onClick={() => void toggleAddMember()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white"
                >
                  {showAddMember ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {showAddMember ? 'Close' : 'Add student'}
                </button>
              </div>
            </div>

            {showAddMember && (
              <form
                onSubmit={handleAddMember}
                className="grid grid-cols-1 gap-3 border-b border-[var(--krakye-border)] bg-[var(--krakye-bg)]/50 p-5 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end"
              >
                <div className="min-w-0">
                  <label htmlFor="club-member-search" className="mb-1 block text-xs font-semibold">
                    Search all students
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--krakye-muted)]" />
                    <input
                    id="club-member-search"
                    type="search"
                    value={studentSearch}
                    disabled={loadingStudents}
                    onChange={(event) => {
                      setStudentSearch(event.target.value);
                      setStudentId('');
                    }}
                    placeholder="Type a student name or number..."
                    aria-label="Search all school students by name or number"
                    className="w-full rounded-xl border border-[var(--krakye-border)] bg-white py-2 pl-9 pr-3 text-sm disabled:opacity-60"
                    />
                  </div>
                  {studentId ? (
                    <p className="mt-1 text-xs font-medium text-emerald-700">
                    Selected: {schoolStudents.find((student) => student._id === studentId)?.firstName}{' '}
                    {schoolStudents.find((student) => student._id === studentId)?.lastName}
                    </p>
                  ) : (
                    <div className="mt-2 space-y-1">
                    {loadingStudents ? (
                      <p className="text-xs text-[var(--krakye-muted)]">Loading school students...</p>
                    ) : studentSearch.trim().length < 2 ? (
                      <p className="text-xs text-[var(--krakye-muted)]">
                        Search by name or student number across the whole school.
                      </p>
                    ) : studentSearchResults.length > 0 ? (
                      studentSearchResults.map((student) => (
                        <button
                          key={student._id}
                          type="button"
                          onClick={() => {
                            setStudentId(student._id);
                            setStudentSearch(`${student.firstName} ${student.lastName}`);
                          }}
                          className="flex w-full items-center justify-between rounded-lg bg-white px-3 py-2 text-left text-xs hover:bg-[var(--krakye-tint)]"
                        >
                          <span className="font-semibold text-[var(--krakye-text)]">
                            {student.firstName} {student.middleName ? `${student.middleName} ` : ''}
                            {student.lastName}
                          </span>
                          <span className="text-[var(--krakye-muted)]">
                            {student.studentNumber}
                          </span>
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-[var(--krakye-muted)]">
                        No eligible students found.
                      </p>
                    )}
                    </div>
                  )}
                </div>
                <div>
                  <label htmlFor="club-member-role" className="mb-1 block text-xs font-semibold">
                    Club role
                  </label>
                  <StyledSelect
                    id="club-member-role"
                    value={role}
                    onChange={(event) => setRole(event.target.value as ClubRole)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-sm"
                  >
                    <option value="member">Member</option>
                    <option value="president">President</option>
                    <option value="secretary">Secretary</option>
                    <option value="captain">Captain</option>
                  </StyledSelect>
                </div>
                <button
                  type="submit"
                  disabled={savingMember || !studentId}
                  className="rounded-full bg-[var(--krakye-purple)] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {savingMember ? 'Adding...' : 'Add to club'}
                </button>
              </form>
            )}

            {filteredMemberships.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center text-xs text-[var(--krakye-muted)]">
                <GraduationCap className="mx-auto h-8 w-8 text-[var(--krakye-purple)]/60" />
                <p className="mt-2 text-sm font-semibold text-[var(--krakye-text)]">
                  {memberships.length ? 'No students match your search' : 'No students enrolled yet'}
                </p>
                {!memberships.length && (
                  <p className="mt-1">Add students to build this club&apos;s roster.</p>
                )}
              </div>
            ) : studentViewMode === 'grid' ? (
              <div className="grid grid-cols-1 items-start gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredMemberships.map((membership) => {
                  const student =
                    typeof membership.studentId === 'object' ? membership.studentId : null;
                  const studentName = student
                    ? `${student.firstName} ${student.lastName}`
                    : String(membership.studentId);
                  const initials = student
                    ? `${student.firstName[0] ?? ''}${student.lastName[0] ?? ''}`.toUpperCase()
                    : '?';
                  return (
                    <div
                      key={membership._id}
                      className="rounded-2xl border border-purple-100/80 bg-[#F7F5FC] p-3.5 transition-all hover:border-[var(--krakye-purple)]/50 hover:shadow-md"
                    >
                      {student ? (
                        <Link
                          href={`/dashboard/people/students/${student._id}`}
                          className="group flex min-w-0 items-center justify-between gap-2.5"
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--krakye-purple)]/30 bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
                              {student.photoUrl ? (
                                <Image
                                  src={student.photoUrl}
                                  alt=""
                                  width={44}
                                  height={44}
                                  unoptimized
                                  className="h-full w-full object-cover"
                                />
                              ) : initials}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-bold text-gray-900 group-hover:text-[var(--krakye-purple)]">
                                {studentName}
                              </span>
                              <span className="mt-0.5 block truncate text-[11px] text-gray-500">
                                {student.studentNumber || 'Student ID unavailable'}
                              </span>
                            </span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 transition group-hover:translate-x-0.5 group-hover:text-[var(--krakye-purple)]" />
                        </Link>
                      ) : (
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[var(--krakye-purple)]/30 bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
                            {initials}
                          </span>
                          <span className="truncate text-sm font-bold text-gray-900">
                            Student record unavailable
                          </span>
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between">
                        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold capitalize text-[var(--krakye-muted)]">
                          {membership.role}
                        </span>
                        <span className="text-[11px] text-[var(--krakye-muted)]">
                          Joined {new Date(membership.joinedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveMember(membership._id)}
                        className="mt-3 w-full rounded-full border border-[var(--krakye-border)] bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:border-red-200 hover:bg-red-50 cursor-pointer"
                      >
                        Remove from club
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
                <div className="hidden grid-cols-[2.5rem_1.5fr_1fr_9rem_9rem] items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 sm:grid">
                  <span>#</span>
                  <span>Student</span>
                  <span>Student ID</span>
                  <span>Club Role</span>
                  <span className="text-right">Actions</span>
                </div>
                {filteredMemberships.map((membership, index) => {
                  const student =
                    typeof membership.studentId === 'object' ? membership.studentId : null;
                  const studentName = student
                    ? `${student.firstName} ${student.lastName}`
                    : String(membership.studentId);
                  const initials = student
                    ? `${student.firstName[0] ?? ''}${student.lastName[0] ?? ''}`.toUpperCase()
                    : '?';
                  return (
                    <div
                      key={membership._id}
                      className="group grid grid-cols-1 items-center gap-3 border-t border-gray-100 px-4 py-3 transition-colors hover:bg-[var(--krakye-tint)]/35 sm:grid-cols-[2.5rem_1.5fr_1fr_9rem_9rem]"
                    >
                      <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500 sm:flex">
                        {index + 1}
                      </span>
                      {student ? (
                        <Link
                          href={`/dashboard/people/students/${student._id}`}
                          className="group flex min-w-0 items-center gap-2.5"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)]">
                            {student.photoUrl ? (
                              <Image
                                src={student.photoUrl}
                                alt=""
                                width={32}
                                height={32}
                                unoptimized
                                className="h-full w-full object-cover"
                              />
                            ) : initials}
                          </span>
                          <span className="truncate text-sm font-medium text-gray-800 transition group-hover:text-[var(--krakye-purple)]">
                            {studentName}
                          </span>
                        </Link>
                      ) : (
                        <span className="text-sm font-medium text-gray-800">
                          Student record unavailable
                        </span>
                      )}
                      <span className="text-xs font-mono text-[var(--krakye-muted)]">
                        {student?.studentNumber || '—'}
                      </span>
                      <span className="text-xs font-semibold capitalize text-[var(--krakye-muted)]">
                        {membership.role}
                      </span>
                      <span className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleRemoveMember(membership._id)}
                          className="rounded-full border border-gray-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 transition hover:border-red-200 hover:bg-red-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
      {showEditModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-club-modal-title"
          onClick={() => setShowEditModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSaveClub}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="edit-club-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Edit Club
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Update club details, patron teacher, or cover image.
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
                <label className="block text-xs font-semibold mb-1">Club Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Patron Teacher</label>
                <StyledSelect
                  value={editPatronId}
                  onChange={(e) => setEditPatronId(e.target.value)}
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
              <div>
                <label className="block text-xs font-semibold mb-1">Meeting Schedule</label>
                <input
                  value={editSchedule}
                  onChange={(e) => setEditSchedule(e.target.value)}
                  placeholder="e.g. Fridays 2:00 PM"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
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
              <div className="sm:col-span-2 space-y-1.5">
                <span className="block text-xs font-semibold">Club Image (optional)</span>
                <input
                  id="edit-club-image-upload"
                  key={editImageInputKey}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/svg+xml"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0] ?? null;
                    setEditImage(file);
                    setEditImagePreview(file ? URL.createObjectURL(file) : null);
                  }}
                  className="peer sr-only"
                />
                <div className="flex items-center gap-4">
                  <label
                    htmlFor="edit-club-image-upload"
                    className="relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-[var(--krakye-border)] bg-[#faf9fc] hover:border-[var(--krakye-purple)] hover:bg-purple-50/40 transition"
                  >
                    {editImagePreview ? (
                      <Image
                        src={editImagePreview}
                        alt="Club image preview"
                        fill
                        unoptimized
                        sizes="64px"
                        className="object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-[var(--krakye-purple)]" />
                    )}
                  </label>
                  <div className="space-y-1.5 text-xs">
                    <label
                      htmlFor="edit-club-image-upload"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] bg-white px-3.5 py-1.5 font-semibold text-[var(--krakye-text)] hover:bg-gray-50 cursor-pointer transition"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--krakye-purple)]" />
                      {editImagePreview ? 'Change image' : 'Upload image'}
                    </label>
                    {editImagePreview ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditImage(null);
                          setEditImagePreview(null);
                          setEditImageInputKey((k) => k + 1);
                        }}
                        className="block text-[11px] font-medium text-[var(--krakye-muted)] underline hover:text-red-600 cursor-pointer"
                      >
                        Remove image
                      </button>
                    ) : (
                      <p className="text-[11px] text-[var(--krakye-muted)]">
                        Square badge or club photo (PNG, JPG, WebP).
                      </p>
                    )}
                  </div>
                </div>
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
                disabled={savingClub}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {savingClub ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

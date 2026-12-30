'use client';

import { AvatarStack } from '@/components/avatar-stack';
import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { StyledSelect } from '@/components/styled-select';
import { useClassRosterOptions } from '@/hooks/use-class-roster';
import {
  ApiClientError,
  addClubMembership,
  createClub,
  deleteClub,
  getClubMemberships,
  getClubs,
  getMembers,
  updateClub,
  uploadImage,
  type Club,
  type ClubMembership,
  type ClubRole,
  type SchoolMember,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import {
  ArrowRight,
  ImagePlus,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';
import { ListSkeleton } from '@/components/loading-states';

export default function ClubsPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Create / Edit club modal
  const [showClubForm, setShowClubForm] = useState(false);
  const [editingClub, setEditingClub] = useState<Club | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [patronId, setPatronId] = useState('');
  const [schedule, setSchedule] = useState('');
  const [clubImage, setClubImage] = useState<File | null>(null);
  const [clubImagePreview, setClubImagePreview] = useState<string | null>(null);
  const [clubImageInputKey, setClubImageInputKey] = useState(0);
  const [savingClub, setSavingClub] = useState(false);

  // Enroll student
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [clubId, setClubId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [role, setRole] = useState<ClubRole>('member');
  const {
    classes: studentClasses,
    classSectionId: memberClassId,
    setClassSectionId: setMemberClassId,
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
      const [cRes, mRes, tRes] = await Promise.all([
        getClubs(token),
        getClubMemberships(token),
        getMembers(token, 'teacher'),
      ]);
      setClubs(cRes.clubs);
      setMemberships(mRes.memberships);
      setTeachers(tRes.members);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load clubs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (clubImagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(clubImagePreview);
      }
    };
  }, [clubImagePreview]);

  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.userId, t])), [teachers]);

  const filteredClubs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return clubs;
    return clubs.filter((club) => {
      const patron = club.patronTeacherUserId ? teacherById.get(club.patronTeacherUserId) : null;
      const patronName = patron ? `${patron.firstName} ${patron.lastName}` : '';
      return (
        club.name.toLowerCase().includes(query) ||
        (club.description && club.description.toLowerCase().includes(query)) ||
        (club.meetingSchedule && club.meetingSchedule.toLowerCase().includes(query)) ||
        patronName.toLowerCase().includes(query)
      );
    });
  }, [clubs, searchQuery, teacherById]);

  function openCreateClubModal() {
    setEditingClub(null);
    setName('');
    setDescription('');
    setPatronId('');
    setSchedule('');
    setClubImage(null);
    setClubImagePreview(null);
    setClubImageInputKey((k) => k + 1);
    setShowClubForm(true);
  }

  function openEditClubModal(club: Club) {
    setEditingClub(club);
    setName(club.name);
    setDescription(club.description ?? '');
    setPatronId(club.patronTeacherUserId ?? '');
    setSchedule(club.meetingSchedule ?? '');
    setClubImage(null);
    setClubImagePreview(club.imageUrl ?? null);
    setClubImageInputKey((k) => k + 1);
    setShowClubForm(true);
  }

  async function handleSaveClub(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !name.trim()) return;
    setSavingClub(true);
    setError(null);
    try {
      const uploadedUrl = clubImage ? (await uploadImage(token, clubImage)).url : undefined;
      if (editingClub) {
        await updateClub(token, editingClub._id, {
          name: name.trim(),
          description: description.trim() || null,
          imageUrl: uploadedUrl ?? clubImagePreview ?? null,
          patronTeacherUserId: patronId || null,
          meetingSchedule: schedule.trim() || null,
        });
      } else {
        await createClub(token, {
          name: name.trim(),
          description: description.trim() || undefined,
          ...(uploadedUrl ? { imageUrl: uploadedUrl } : {}),
          patronTeacherUserId: patronId || undefined,
          meetingSchedule: schedule.trim() || undefined,
        });
      }
      setEditingClub(null);
      setName('');
      setDescription('');
      setPatronId('');
      setSchedule('');
      setClubImage(null);
      setClubImagePreview(null);
      setClubImageInputKey((k) => k + 1);
      setShowClubForm(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save club');
    } finally {
      setSavingClub(false);
    }
  }

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !clubId || !memberClassId || !studentId) return;
    setError(null);
    try {
      await addClubMembership(token, { clubId, studentId, role });
      setClubId('');
      setStudentId('');
      setRole('member');
      setShowMemberForm(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to add member');
    }
  }

  async function handleDeleteClub(targetClubId: string) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await deleteClub(token, targetClubId);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete club');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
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
              onClick={() => setShowMemberForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-text)] border border-[var(--krakye-border)] text-xs font-semibold cursor-pointer transition shadow-sm"
            >
              <Plus className="w-4 h-4 text-[var(--krakye-purple)]" />
              Enroll Student
            </button>
            <button
              type="button"
              onClick={openCreateClubModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold cursor-pointer transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Club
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

      {showClubForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="club-modal-title"
          onClick={() => setShowClubForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSaveClub}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="club-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  {editingClub ? 'Edit Club' : 'New Club'}
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {editingClub
                    ? 'Update club details, patron teacher, or cover image.'
                    : 'Create a student club or society and assign a patron teacher.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowClubForm(false)}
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
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Robotics Club"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Patron Teacher</label>
                <StyledSelect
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
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Meeting Schedule</label>
                <input
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value)}
                  placeholder="e.g. Fridays 2:00 PM"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Description (optional)</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary of what students do in this club..."
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <span className="block text-xs font-semibold">Club Image (optional)</span>
                <input
                  id="club-image-upload"
                  key={clubImageInputKey}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/svg+xml"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0] ?? null;
                    setClubImage(file);
                    setClubImagePreview(file ? URL.createObjectURL(file) : null);
                  }}
                  className="peer sr-only"
                />
                <div className="flex items-center gap-4">
                  <label
                    htmlFor="club-image-upload"
                    className="relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-[var(--krakye-border)] bg-[#faf9fc] hover:border-[var(--krakye-purple)] hover:bg-purple-50/40 transition"
                  >
                    {clubImagePreview ? (
                      <Image
                        src={clubImagePreview}
                        alt="Club image preview"
                        fill
                        unoptimized={!canOptimizeImage(clubImagePreview)}
                        sizes="64px"
                        className="object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-[var(--krakye-purple)]" />
                    )}
                  </label>
                  <div className="space-y-1.5 text-xs">
                    <label
                      htmlFor="club-image-upload"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] bg-white px-3.5 py-1.5 font-semibold text-[var(--krakye-text)] hover:bg-gray-50 cursor-pointer transition"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--krakye-purple)]" />
                      {clubImagePreview ? 'Change image' : 'Upload image'}
                    </label>
                    {clubImagePreview ? (
                      <button
                        type="button"
                        onClick={() => {
                          setClubImage(null);
                          setClubImagePreview(null);
                          setClubImageInputKey((k) => k + 1);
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
                onClick={() => setShowClubForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingClub}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {savingClub ? 'Saving...' : editingClub ? 'Save Changes' : 'Create Club'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showMemberForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="enroll-member-modal-title"
          onClick={() => setShowMemberForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleAddMember}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="enroll-member-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Enroll Student
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Add a student to a club and assign their role.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMemberForm(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Club</label>
                <StyledSelect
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
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Class</label>
                <StyledSelect
                  required
                  value={memberClassId}
                  onChange={(e) => {
                    setMemberClassId(e.target.value);
                    setStudentId('');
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
                  disabled={!memberClassId || loadingClassStudents}
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white disabled:opacity-60"
                >
                  <option value="">
                    {!memberClassId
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
              {classRosterError ? (
                <p className="sm:col-span-2 text-xs text-red-600">{classRosterError}</p>
              ) : null}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Role</label>
                <StyledSelect
                  value={role}
                  onChange={(e) => setRole(e.target.value as ClubRole)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="member">Member</option>
                  <option value="president">President</option>
                  <option value="secretary">Secretary</option>
                  <option value="captain">Captain</option>
                </StyledSelect>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMemberForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition"
              >
                Add Member
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search + Grid/List toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold text-[var(--krakye-muted)]">
          {filteredClubs.length} {filteredClubs.length === 1 ? 'club' : 'clubs'}
        </p>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--krakye-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search clubs, patrons..."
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
        <ListSkeleton view={viewMode} label="Loading clubs..." />
      ) : filteredClubs.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-3">
          <Sparkles className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
          <div>
            <p className="text-sm font-bold text-[var(--krakye-text)]">
              {searchQuery.trim() ? 'No matching clubs found' : 'No clubs or societies yet'}
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              {searchQuery.trim()
                ? 'Try searching with a different club name, patron, or schedule.'
                : 'Create your first club to assign a patron teacher and enroll students.'}
            </p>
          </div>
          {!searchQuery.trim() && (
            <button
              type="button"
              onClick={openCreateClubModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              New Club
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredClubs.map((club) => {
            const patron = club.patronTeacherUserId
              ? teacherById.get(club.patronTeacherUserId)
              : undefined;
            const clubMembers = memberships.filter(
              (m) => (typeof m.clubId === 'object' ? m.clubId._id : m.clubId) === club._id,
            );
            return (
              <div
                key={club._id}
                className="group rounded-3xl bg-white border border-[var(--krakye-border)] p-4 shadow-xs hover:shadow-md hover:border-[var(--krakye-purple)]/30 transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="relative h-12 w-12 shrink-0 rounded-full overflow-hidden border border-[var(--krakye-border)] bg-gradient-to-br from-purple-100 via-indigo-50 to-purple-50 flex items-center justify-center shadow-xs">
                      {club.imageUrl ? (
                        <Image
                          src={club.imageUrl}
                          alt={`${club.name} image`}
                          fill
                          unoptimized={!canOptimizeImage(club.imageUrl)}
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : (
                        <Sparkles className="w-5 h-5 text-[var(--krakye-purple)]" />
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditClubModal(club)}
                        aria-label={`Edit ${club.name}`}
                        className="p-1.5 rounded-full text-gray-400 hover:bg-purple-50 hover:text-[var(--krakye-purple)] opacity-0 group-hover:opacity-100 focus:opacity-100 transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteClub(club._id)}
                        aria-label={`Delete ${club.name}`}
                        className="p-1.5 rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        href={`/dashboard/clubs/${club._id}`}
                        aria-label={`Open ${club.name}`}
                        className="h-8 w-8 rounded-full bg-gray-50 hover:bg-purple-50 text-[var(--krakye-text)] hover:text-[var(--krakye-purple)] flex items-center justify-center transition"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                  <Link href={`/dashboard/clubs/${club._id}`} className="block space-y-1">
                    <h3 className="text-sm font-bold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] transition-colors">
                      {club.name}
                    </h3>
                    <p className="text-xs text-[var(--krakye-muted)] line-clamp-2 leading-relaxed">
                      {club.description?.trim() || 'Student club & co-curricular society.'}
                    </p>
                  </Link>
                </div>

                <div className="space-y-2 pt-0.5">
                  <AvatarStack
                    items={clubMembers.map((m) => {
                      const st = typeof m.studentId === 'object' ? m.studentId : null;
                      return {
                        id: m._id,
                        name: st ? `${st.firstName} ${st.lastName}` : String(m.studentId),
                        photoUrl: st?.photoUrl,
                      };
                    })}
                    maxVisible={2}
                    emptyLabel="No members yet"
                    countLabel={clubMembers.length === 1 ? 'member' : 'members'}
                  />
                  {(patron || club.meetingSchedule) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {patron && (
                        <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-[var(--krakye-text)] text-[11px] font-medium">
                          {patron.firstName} {patron.lastName}
                        </span>
                      )}
                      {club.meetingSchedule && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-medium">
                          {club.meetingSchedule}
                        </span>
                      )}
                    </div>
                  )}
                </div>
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
                  <th className="px-4 py-3 font-semibold">Club</th>
                  <th className="px-4 py-3 font-semibold">Patron</th>
                  <th className="px-4 py-3 font-semibold">Schedule</th>
                  <th className="px-4 py-3 font-semibold">Members</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredClubs.map((club) => {
                  const patron = club.patronTeacherUserId
                    ? teacherById.get(club.patronTeacherUserId)
                    : undefined;
                  const clubMembers = memberships.filter(
                    (m) => (typeof m.clubId === 'object' ? m.clubId._id : m.clubId) === club._id,
                  );
                  return (
                    <tr key={club._id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3">
                        <Link
                          href={`/dashboard/clubs/${club._id}`}
                          className="flex items-center gap-3 min-w-[220px] group"
                        >
                          <div className="relative h-10 w-10 shrink-0 rounded-full overflow-hidden border border-[var(--krakye-border)] bg-purple-50 flex items-center justify-center">
                            {club.imageUrl ? (
                              <Image
                                src={club.imageUrl}
                                alt={`${club.name} image`}
                                fill
                                unoptimized={!canOptimizeImage(club.imageUrl)}
                                sizes="40px"
                                className="object-cover"
                              />
                            ) : (
                              <Sparkles className="w-4 h-4 text-[var(--krakye-purple)]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] truncate">
                              {club.name}
                            </p>
                            {club.description && (
                              <p className="text-[11px] text-[var(--krakye-muted)] truncate max-w-xs">
                                {club.description}
                              </p>
                            )}
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {patron ? `${patron.firstName} ${patron.lastName}` : 'Unassigned'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {club.meetingSchedule || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <AvatarStack
                          items={clubMembers.map((m) => {
                            const st = typeof m.studentId === 'object' ? m.studentId : null;
                            return {
                              id: m._id,
                              name: st ? `${st.firstName} ${st.lastName}` : String(m.studentId),
                              photoUrl: st?.photoUrl,
                            };
                          })}
                          maxVisible={2}
                          emptyLabel="No members"
                          countLabel={clubMembers.length === 1 ? 'member' : 'members'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditClubModal(club)}
                            aria-label={`Edit ${club.name}`}
                            className="p-1.5 rounded-full text-gray-500 hover:bg-purple-50 hover:text-[var(--krakye-purple)] cursor-pointer transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteClub(club._id)}
                            aria-label={`Delete ${club.name}`}
                            className="p-1.5 rounded-full text-gray-500 hover:bg-red-50 hover:text-red-600 cursor-pointer transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <Link
                            href={`/dashboard/clubs/${club._id}`}
                            aria-label={`Open ${club.name}`}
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

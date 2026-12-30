'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  Camera,
  CalendarCheck,
  Clock,
  GraduationCap,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { DatePicker, getTodayYmd } from '@/components/date-picker';
import { KpiCard } from '@/components/kpi-card';
import { ChoiceChips, Modal, ModalAction, ModalCancel } from '@/components/modal';
import { PickList } from '@/components/pick-list';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  ApiClientError,
  deleteSubjectAssignment,
  getAcademicYears,
  getClasses,
  getClubs,
  getDocuments,
  getHostels,
  getLeaveRequests,
  getMembers,
  getStaffRecords,
  getSubjectAssignments,
  getSubjects,
  getTimetableSlots,
  updateMember,
  upsertSubjectAssignment,
  uploadImage,
  type AcademicYear,
  type ClassSection,
  type Club,
  type DocumentRecord,
  type Hostel,
  type LeaveRequest,
  type SchoolMember,
  type StaffRecord,
  type Subject,
  type SubjectAssignment,
  type TimetableSlot,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';

type TeacherTab = 'overview' | 'personal' | 'assignments' | 'duties' | 'history' | 'account';

function getRefId(val: string | { _id: string }): string {
  return typeof val === 'string' ? val : val._id;
}

export default function TeacherProfilePage() {
  const params = useParams<{ teacherId: string }>();
  const teacherUserId = params?.teacherId ?? '';

  const [tab, setTab] = useState<TeacherTab>('overview');
  const [teacher, setTeacher] = useState<SchoolMember | null>(null);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [allClasses, setAllClasses] = useState<ClassSection[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [allAssignments, setAllAssignments] = useState<SubjectAssignment[]>([]);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([]);
  const [patronClubs, setPatronClubs] = useState<Club[]>([]);
  const [supervisedHostels, setSupervisedHostels] = useState<Hostel[]>([]);
  const [hrRecord, setHrRecord] = useState<StaffRecord | null>(null);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [teacherDocs, setTeacherDocs] = useState<DocumentRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Personal Details
  const [editingInfo, setEditingInfo] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Assign Class & Subject form
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [assignClassId, setAssignClassId] = useState('');
  const [assignSubjectIds, setAssignSubjectIds] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);
  // Every teacher's assignments in the chosen class, so the modal offers only subjects without a teacher.
  const [classAssignments, setClassAssignments] = useState<SubjectAssignment[]>([]);
  const [loadingClassAssignments, setLoadingClassAssignments] = useState(false);

  // Account status toggle
  const [togglingAccount, setTogglingAccount] = useState(false);

  const loadProfile = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !teacherUserId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [membersRes, yearsRes, classesRes, subjectsRes, assignRes] = await Promise.all([
        getMembers(token, 'teacher'),
        getAcademicYears(token),
        getClasses(token),
        getSubjects(token),
        getSubjectAssignments(token, { teacherUserId }),
      ]);

      const found =
        membersRes.members.find((m) => m.userId === teacherUserId) ?? null;
      setTeacher(found);
      if (found) {
        setFirstName(found.firstName);
        setLastName(found.lastName);
        setEmail(found.email ?? '');
        setPhone(found.phone ?? '');
        setDateOfBirth(found.dateOfBirth ? found.dateOfBirth.slice(0, 10) : '');
      }

      setYears(yearsRes.academicYears);
      setAllClasses(classesRes.classes);
      setSubjects(subjectsRes.subjects);
      setAllAssignments(assignRes.assignments);

      const [ttRes, clbRes, hstRes, hrRes, lvRes, docRes] = await Promise.allSettled([
        getTimetableSlots(token, { teacherUserId }),
        getClubs(token, teacherUserId),
        getHostels(token, teacherUserId),
        getStaffRecords(token, teacherUserId),
        getLeaveRequests(token, { teacherUserId }),
        getDocuments(token, { ownerType: 'teacher', ownerId: teacherUserId }),
      ]);
      if (ttRes.status === 'fulfilled') setTimetableSlots(ttRes.value.slots);
      if (clbRes.status === 'fulfilled') setPatronClubs(clbRes.value.clubs);
      if (hstRes.status === 'fulfilled') setSupervisedHostels(hstRes.value.hostels);
      if (hrRes.status === 'fulfilled') setHrRecord(hrRes.value.records[0] ?? null);
      if (lvRes.status === 'fulfilled') setLeaveRequests(lvRes.value.leaves);
      if (docRes.status === 'fulfilled') setTeacherDocs(docRes.value.documents);

      if (yearsRes.academicYears.length > 0 && !selectedYearId) {
        const current =
          yearsRes.academicYears.find((y) => y.isCurrent) ?? yearsRes.academicYears[0];
        setSelectedYearId(current._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load teacher profile');
    } finally {
      setLoading(false);
    }
  }, [teacherUserId, selectedYearId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadProfile());
  }, [loadProfile]);

  const classById = useMemo(() => new Map(allClasses.map((c) => [c._id, c])), [allClasses]);
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s._id, s])), [subjects]);

  const yearClasses = useMemo(
    () => allClasses.filter((c) => c.academicYearId === selectedYearId),
    [allClasses, selectedYearId],
  );

  const homeroomClassesForYear = useMemo(
    () => yearClasses.filter((c) => c.homeroomTeacherId === teacherUserId),
    [yearClasses, teacherUserId],
  );

  const assignmentsForYear = useMemo(
    () => allAssignments.filter((a) => a.academicYearId === selectedYearId),
    [allAssignments, selectedYearId],
  );

  const distinctSubjectsCount = useMemo(() => {
    return new Set(assignmentsForYear.map((a) => getRefId(a.subjectId))).size;
  }, [assignmentsForYear]);

  const sortedYears = useMemo(
    () => [...years].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [years],
  );

  async function handleSaveInfo(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !teacher) return;
    setSavingInfo(true);
    setError(null);
    try {
      const { member } = await updateMember(token, teacher.membershipId, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || null,
        dateOfBirth: dateOfBirth || null,
      });
      setTeacher(member);
      setEditingInfo(false);
      toast.success('Teacher details updated.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update teacher');
    } finally {
      setSavingInfo(false);
    }
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !teacher) return;

    const token = getAccessToken();
    if (!token) {
      toast.error('Your session has expired. Please sign in again.');
      return;
    }

    setUploadingPhoto(true);
    setError(null);
    try {
      const uploaded = await uploadImage(token, file);
      const { member } = await updateMember(token, teacher.membershipId, {
        photoUrl: uploaded.url,
      });
      setTeacher(member);
      toast.success('Teacher photo updated.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to upload teacher photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  useEffect(() => {
    const token = getAccessToken();
    if (!showAssignForm || !assignClassId || !token) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => {
        setLoadingClassAssignments(true);
        return getSubjectAssignments(token, { classSectionId: assignClassId });
      })
      .then((res) => {
        if (!cancelled) setClassAssignments(res.assignments);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err instanceof ApiClientError ? err.message : 'Could not load the class subjects');
      })
      .finally(() => {
        if (!cancelled) setLoadingClassAssignments(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showAssignForm, assignClassId]);

  /** Active subjects that nobody teaches in the chosen class yet (no assignment, or one without a teacher). */
  const unassignedSubjectsForClass = useMemo(() => {
    const taught = new Set(
      classAssignments
        .filter((a) => getRefId(a.classSectionId) === assignClassId && a.teacherUserId)
        .map((a) => getRefId(a.subjectId)),
    );
    return subjects
      .filter((s) => s.isActive && !taught.has(s._id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [classAssignments, assignClassId, subjects]);

  async function handleAddAssignment(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !assignClassId || assignSubjectIds.length === 0) return;
    setAssigning(true);
    setError(null);
    try {
      for (const subjectId of assignSubjectIds) {
        await upsertSubjectAssignment(token, {
          classSectionId: assignClassId,
          subjectId,
          teacherUserId,
        });
      }
      const count = assignSubjectIds.length;
      setAssignClassId('');
      setAssignSubjectIds([]);
      setShowAssignForm(false);
      await loadProfile();
      toast.success(count === 1 ? 'Teaching assignment saved.' : `${count} teaching assignments saved.`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save assignment');
    } finally {
      setAssigning(false);
    }
  }

  async function handleRemoveAssignment(assignmentId: string) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    try {
      await deleteSubjectAssignment(token, assignmentId);
      await loadProfile();
      toast.success('Teaching assignment removed.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to remove assignment');
    }
  }

  async function handleToggleAccount() {
    const token = getAccessToken();
    if (!token || !teacher) return;
    setTogglingAccount(true);
    setError(null);
    const nextStatus = teacher.status === 'suspended' ? 'active' : 'suspended';
    try {
      const { member } = await updateMember(token, teacher.membershipId, {
        status: nextStatus,
      });
      setTeacher(member);
      toast.success(
        nextStatus === 'active' ? 'Teacher account activated.' : 'Teacher account deactivated.',
      );
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update account status');
    } finally {
      setTogglingAccount(false);
    }
  }

  if (loading && !teacher) {
    return (
      <div className="space-y-6">
        <div className="h-44 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-white border border-[var(--krakye-border)] animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-8 text-center space-y-4">
        <p className="text-sm text-red-600">{error ?? 'Teacher not found.'}</p>
        <Link
          href="/dashboard/people/teachers"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Teachers
        </Link>
      </div>
    );
  }

  const fullName = `${teacher.firstName} ${teacher.lastName}`;
  const initials = `${teacher.firstName[0] ?? ''}${teacher.lastName[0] ?? ''}`.toUpperCase();
  const isSuspended = teacher.status === 'suspended';
  const selectedYear = years.find((y) => y._id === selectedYearId);

  return (
    <div className="space-y-6">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handlePhotoChange(e)}
      />

      {/* Breadcrumb + Academic Year Switcher */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-[var(--krakye-muted)]">
          <Link
            href="/dashboard/people/teachers"
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--krakye-purple)] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Teachers
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--krakye-text)]">{fullName}</span>
        </div>

        {years.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--krakye-muted)]">Academic year:</span>
            <StyledSelect
              value={selectedYearId}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--krakye-text)]"
            >
              {years.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name} {y.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </StyledSelect>
          </div>
        )}
      </div>

      {/* Hero Banner */}
      <div className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white p-6 sm:p-8 shadow-sm">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative w-20 h-20 shrink-0">
              {teacher.photoUrl ? (
                <NextImage
                  src={teacher.photoUrl} width={80} height={80} unoptimized={!canOptimizeImage(teacher.photoUrl)}
                  alt={fullName}
                  className="w-20 h-20 rounded-full object-cover ring-4 ring-white/20"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-white/15 backdrop-blur-xs text-white text-2xl font-bold flex items-center justify-center ring-4 ring-white/20">
                  {initials}
                </div>
              )}
              <button
                type="button"
                aria-label="Change teacher photo"
                title="Change teacher photo"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="krakye-photo-button absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-white text-[var(--krakye-purple)] shadow-sm transition hover:bg-purple-50 disabled:cursor-wait disabled:opacity-70"
              >
                {uploadingPhoto ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold text-white">
                  Teaching Staff
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    isSuspended
                      ? 'bg-slate-200 text-slate-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {isSuspended ? 'Deactivated' : 'Active'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{fullName}</h1>

              <div className="flex items-center gap-4 flex-wrap text-xs text-purple-100/90">
                {teacher.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-purple-200" />
                    {teacher.email}
                  </span>
                )}
                {teacher.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-purple-200" />
                    {teacher.phone}
                  </span>
                )}
              </div>
            </div>
          </div>

          {homeroomClassesForYear.length > 0 && (
            <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-4 border border-white/15 min-w-[200px]">
              <p className="text-[11px] uppercase tracking-wider text-purple-200 font-semibold">
                Class Teacher ({selectedYear?.name})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {homeroomClassesForYear.map((c) => (
                  <Link
                    key={c._id}
                    href={`/dashboard/academics-setup/classes/${c._id}`}
                    className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition"
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            </div>
          )}

</div>
        <BrandBannerIllustration />
      </div>

      {/* Alerts */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          label="Homeroom classes"
          value={homeroomClassesForYear.length}
          icon={<GraduationCap />}
          description={selectedYear?.name ?? 'Selected year'}
          className="min-w-0"
        />
        <KpiCard
          label="Subject assignments"
          value={assignmentsForYear.length}
          icon={<BookOpen />}
          accent="blue"
          description="Class-subject pairs"
          className="min-w-0"
        />
        <KpiCard
          label="Subjects taught"
          value={distinctSubjectsCount}
          icon={<BookOpen />}
          accent="green"
          description="Distinct subjects"
          className="min-w-0"
        />
        <KpiCard
          label="Account status"
          value={isSuspended ? 'Deactivated' : 'Active'}
          icon={<ShieldCheck />}
          accent="amber"
          description="System login access"
          valueClassName="text-xl"
          className="min-w-0"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'personal', label: 'Personal Details' },
            { id: 'assignments', label: `Classes & Subjects (${assignmentsForYear.length})` },
            { id: 'duties', label: 'Timetable & Duties' },
            { id: 'history', label: 'History' },
            { id: 'account', label: 'Account' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
                : 'bg-white text-[var(--krakye-muted)] border border-[var(--krakye-border)] hover:text-[var(--krakye-text)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5 h-fit">
            <button
              type="button"
              onClick={() => setTab('assignments')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-[var(--krakye-purple)] flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">
                    Classes & Subjects
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {assignmentsForYear.length} assignment
                    {assignmentsForYear.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

            <button
              type="button"
              onClick={() => setTab('history')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">
                    Teaching History
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    Across {years.length} academic year{years.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

            <Link
              href="/dashboard/attendance?tab=teachers"
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Staff Attendance</p>
                  <p className="text-xs text-[var(--krakye-muted)]">View daily check-in logs</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </Link>

            <button
              type="button"
              onClick={() => setTab('account')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Account Access</p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {isSuspended ? 'Deactivated' : 'Active'} login status
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[var(--krakye-text)]">
              Current Teaching Load ({selectedYear?.name})
            </h3>
            {assignmentsForYear.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">
                No subject assignments for this year yet.
              </p>
            ) : (
              <div className="space-y-2">
                {assignmentsForYear.slice(0, 6).map((a) => {
                  const clsId = getRefId(a.classSectionId);
                  const subId = getRefId(a.subjectId);
                  const cls =
                    typeof a.classSectionId === 'object'
                      ? a.classSectionId
                      : classById.get(clsId);
                  const sub =
                    typeof a.subjectId === 'object' ? a.subjectId : subjectById.get(subId);
                  return (
                    <div
                      key={a._id}
                      className="rounded-xl bg-[var(--krakye-bg)]/60 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-[var(--krakye-text)]">
                        {cls?.name ?? clsId}
                      </span>
                      <span className="text-[var(--krakye-muted)]">
                        {sub?.name ?? subId}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: PERSONAL DETAILS */}
      {tab === 'personal' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">Personal Details</h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Permanent staff contact and identity details.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingInfo(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--krakye-border)] text-xs font-semibold cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Details
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
              <p className="text-[11px] text-[var(--krakye-muted)]">Full Name</p>
              <p className="font-semibold text-[var(--krakye-text)] mt-0.5">{fullName}</p>
            </div>
            <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
              <p className="text-[11px] text-[var(--krakye-muted)]">Email</p>
              <p className="font-semibold text-[var(--krakye-text)] mt-0.5">
                {teacher.email ?? '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
              <p className="text-[11px] text-[var(--krakye-muted)]">Phone</p>
              <p className="font-semibold text-[var(--krakye-text)] mt-0.5">
                {teacher.phone ?? '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
              <p className="text-[11px] text-[var(--krakye-muted)]">Date of Birth</p>
              <p className="font-semibold text-[var(--krakye-text)] mt-0.5">
                {teacher.dateOfBirth
                  ? new Date(`${teacher.dateOfBirth.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '—'}
              </p>
            </div>
          </div>

          <Modal
            open={editingInfo}
            onClose={() => setEditingInfo(false)}
            busy={savingInfo}
            icon={Pencil}
            size="lg"
            title={`Edit ${fullName}`}
            subtitle="Update the details, then save."
          >
              <form onSubmit={handleSaveInfo} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    First Name
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                  />
                  <p className="mt-1.5 text-[11px] text-[var(--krakye-muted)]">
                    They sign in to the Teacher app with this email.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="teacherDob" className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Date of Birth
                  </label>
                  <DatePicker
                    id="teacherDob"
                    value={dateOfBirth}
                    onChange={setDateOfBirth}
                    maxDate={getTodayYmd()}
                    allowClear
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingInfo}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingInfo ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
          </Modal>
        </div>
      )}

      {/* TAB: CLASSES & SUBJECTS */}
      {tab === 'assignments' && (
        <div className="space-y-6">
          {/* Homeroom Responsibility */}
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--krakye-text)]">
              Class Teacher (Homeroom) · {selectedYear?.name}
            </h3>
            {homeroomClassesForYear.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">
                Not assigned as homeroom teacher for any class in {selectedYear?.name}.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {homeroomClassesForYear.map((c) => (
                  <Link
                    key={c._id}
                    href={`/dashboard/academics-setup/classes/${c._id}`}
                    className="px-3.5 py-2 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-semibold hover:opacity-90"
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Subject Teaching Assignments */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Subject Teaching Assignments · {selectedYear?.name}
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Classes and subjects taught by {fullName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAssignClassId('');
                  setAssignSubjectIds([]);
                  setClassAssignments([]);
                  setShowAssignForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Assign Class & Subject
              </button>
            </div>

            <Modal
              open={showAssignForm}
              onClose={() => setShowAssignForm(false)}
              busy={assigning}
              onSubmit={handleAddAssignment}
              icon={BookOpen}
              size="lg"
              title={`Assign classes and subjects to ${fullName}`}
              subtitle={`${selectedYear?.name ?? 'This year'} · choose a class, then the subjects ${teacher?.firstName ?? 'they'} will teach.`}
              footerNote={
                assignClassId && assignSubjectIds.length
                  ? `${assignSubjectIds.length} subject${assignSubjectIds.length === 1 ? '' : 's'} selected`
                  : undefined
              }
              footer={
                <>
                  <ModalCancel onClick={() => setShowAssignForm(false)} disabled={assigning} />
                  <ModalAction disabled={assigning || !assignClassId || assignSubjectIds.length === 0}>
                    {assigning ? 'Saving...' : 'Assign'}
                  </ModalAction>
                </>
              }
            >
              <div className="space-y-5">
                {yearClasses.length === 0 ? (
                  <p className="rounded-2xl bg-[var(--krakye-bg)] px-4 py-6 text-center text-xs text-[var(--krakye-muted)]">
                    There are no classes in {selectedYear?.name ?? 'this year'} yet.
                  </p>
                ) : (
                  <ChoiceChips
                    label="Class"
                    value={assignClassId}
                    onChange={(id) => {
                      setAssignClassId(id);
                      setAssignSubjectIds([]);
                    }}
                    options={yearClasses.map((c) => ({ value: c._id, label: c.name }))}
                  />
                )}
                {assignClassId ? (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-[var(--krakye-text)]">
                      Subjects without a teacher in {classById.get(assignClassId)?.name ?? 'this class'}
                    </p>
                    {loadingClassAssignments ? (
                      <p className="rounded-2xl border border-gray-200/70 bg-white px-4 py-8 text-center text-xs text-[var(--krakye-muted)]">
                        Loading subjects...
                      </p>
                    ) : (
                      <PickList
                        label="Subjects"
                        multiple
                        items={unassignedSubjectsForClass.map((s) => ({
                          id: s._id,
                          title: s.name,
                          subtitle: s.code,
                          icon: <BookOpen className="h-4 w-4" />,
                          keywords: s.code,
                        }))}
                        selected={assignSubjectIds}
                        onChange={setAssignSubjectIds}
                        searchPlaceholder="Search subjects"
                        emptyText="Every subject in this class already has a teacher."
                      />
                    )}
                  </div>
                ) : null}
              </div>
            </Modal>

            {assignmentsForYear.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-8 text-center text-xs text-[var(--krakye-muted)]">
                No subject assignments for {selectedYear?.name ?? 'this year'} yet.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
                <div className="hidden grid-cols-[2.5rem_1.3fr_1.5fr_0.8fr_4rem] items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 sm:grid">
                  <span>#</span>
                  <span>Class</span>
                  <span>Subject</span>
                  <span>Code</span>
                  <span className="text-right">Action</span>
                </div>
                {assignmentsForYear.map((a, index) => {
                  const clsId = getRefId(a.classSectionId);
                  const subId = getRefId(a.subjectId);
                  const cls =
                    typeof a.classSectionId === 'object'
                      ? a.classSectionId
                      : classById.get(clsId);
                  const sub =
                    typeof a.subjectId === 'object' ? a.subjectId : subjectById.get(subId);
                  return (
                    <div
                      key={a._id}
                      className="grid grid-cols-1 items-start gap-3 border-t border-gray-100 px-4 py-3 transition-colors hover:bg-[var(--krakye-tint)]/35 sm:grid-cols-[2.5rem_1.3fr_1.5fr_0.8fr_4rem] sm:items-center"
                    >
                      <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500 sm:flex">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                          Class
                        </span>
                        <Link
                          href={`/dashboard/academics-setup/classes/${clsId}`}
                          className="truncate text-sm font-medium text-gray-800 hover:text-[var(--krakye-purple)]"
                        >
                          {cls?.name ?? clsId}
                        </Link>
                      </div>
                      <div className="min-w-0">
                        <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                          Subject
                        </span>
                        <Link
                          href={`/dashboard/academics-setup/subjects/${subId}`}
                          className="truncate text-sm font-medium text-[var(--krakye-purple)] hover:underline"
                        >
                          {sub?.name ?? subId}
                        </Link>
                      </div>
                      <div>
                        <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                          Code
                        </span>
                        <span className="inline-flex rounded-full bg-[var(--krakye-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--krakye-muted)]">
                          {sub?.code ?? '—'}
                        </span>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleRemoveAssignment(a._id)}
                          aria-label="Remove assignment"
                          className="p-2 rounded-full text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: TIMETABLE & DUTIES */}
      {tab === 'duties' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--krakye-purple)]" />
                  Weekly Timetable
                </h3>
                <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
                  Monday to Friday teaching schedule for {fullName}
                </p>
              </div>
              <Link
                href="/dashboard/timetable"
                className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline whitespace-nowrap"
              >
                Open Timetable →
              </Link>
            </div>

            {timetableSlots.length === 0 ? (
              <div className="rounded-xl bg-[var(--krakye-bg)]/45 border border-dashed border-[var(--krakye-border)] p-8 text-center text-xs text-[var(--krakye-muted)]">
                No timetable periods scheduled.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                {[
                  { id: 1, label: 'Monday' },
                  { id: 2, label: 'Tuesday' },
                  { id: 3, label: 'Wednesday' },
                  { id: 4, label: 'Thursday' },
                  { id: 5, label: 'Friday' },
                ].map((day) => {
                  const daySlots = timetableSlots
                    .filter((s) => s.dayOfWeek === day.id)
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));

                  return (
                    <div
                      key={day.id}
                      className="rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/35 p-3 space-y-2.5 flex flex-col"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--krakye-border)] pb-2">
                        <span className="text-xs font-bold text-[var(--krakye-text)]">
                          {day.label}
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--krakye-muted)]">
                          {daySlots.length} {daySlots.length === 1 ? 'period' : 'periods'}
                        </span>
                      </div>

                      {daySlots.length === 0 ? (
                        <p className="text-[11px] text-[var(--krakye-muted)] py-3 text-center">
                          No periods
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {daySlots.map((slot) => {
                            const cls = classById.get(slot.classSectionId);
                            const sub = subjectById.get(slot.subjectId);
                            return (
                              <div
                                key={slot._id}
                                className="rounded-lg bg-white border border-[var(--krakye-border)]/80 p-2.5 space-y-1 shadow-2xs"
                              >
                                <p className="text-[10px] font-bold text-[var(--krakye-purple)] tabular-nums">
                                  {slot.startTime} – {slot.endTime}
                                </p>
                                <p className="text-xs font-bold text-[var(--krakye-text)] leading-snug">
                                  {sub?.name ?? slot.subjectId}
                                </p>
                                <p className="text-[11px] text-[var(--krakye-muted)]">
                                  {cls?.name ?? slot.classSectionId}
                                  {slot.room ? ` · ${slot.room}` : ''}
                                </p>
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
              <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--krakye-purple)]" />
                Club Patron
              </h3>
              {patronClubs.length === 0 ? (
                <p className="text-xs text-[var(--krakye-muted)]">No clubs assigned.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {patronClubs.map((c) => (
                    <span
                      key={c._id}
                      className="px-2.5 py-1 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-xs font-semibold"
                    >
                      {c.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
              <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[var(--krakye-purple)]" />
                Housemaster
              </h3>
              {supervisedHostels.length === 0 ? (
                <p className="text-xs text-[var(--krakye-muted)]">No hostels assigned.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {supervisedHostels.map((h) => (
                    <span
                      key={h._id}
                      className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold"
                    >
                      {h.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--krakye-text)]">HR &amp; Leaves</h3>
                <Link
                  href="/dashboard/hr"
                  className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
                >
                  Manage
                </Link>
              </div>
              {hrRecord ? (
                <p className="text-xs text-[var(--krakye-muted)]">
                  {hrRecord.designation ?? 'Staff'} · {hrRecord.department ?? 'General'} (
                  {hrRecord.employmentType})
                </p>
              ) : (
                <p className="text-xs text-[var(--krakye-muted)]">No HR record yet.</p>
              )}
              <p className="text-xs text-[var(--krakye-muted)]">
                {leaveRequests.length} leave request{leaveRequests.length === 1 ? '' : 's'} ·{' '}
                {teacherDocs.length} document{teacherDocs.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB: HISTORY */}
      {tab === 'history' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[var(--krakye-text)]">Teaching History</h2>
            <p className="text-xs text-[var(--krakye-muted)]">
              Homeroom and subject responsibilities across academic years.
            </p>
          </div>

          <div className="space-y-3">
            {sortedYears.map((yr) => {
              const yrHomerooms = allClasses.filter(
                (c) => c.academicYearId === yr._id && c.homeroomTeacherId === teacherUserId,
              );
              const yrAssigns = allAssignments.filter((a) => a.academicYearId === yr._id);
              return (
                <div
                  key={yr._id}
                  className="rounded-2xl border border-[var(--krakye-border)] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[var(--krakye-text)]">
                      {yr.name}
                    </span>
                    {yr.isCurrent && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                        Current
                      </span>
                    )}
                  </div>
                  {yrHomerooms.length === 0 && yrAssigns.length === 0 ? (
                    <p className="text-xs text-[var(--krakye-muted)]">
                      No recorded assignments in {yr.name}.
                    </p>
                  ) : (
                    <div className="text-xs text-[var(--krakye-muted)] space-y-1">
                      {yrHomerooms.length > 0 && (
                        <p>
                          <span className="font-semibold text-[var(--krakye-text)]">
                            Class Teacher:
                          </span>{' '}
                          {yrHomerooms.map((c) => c.name).join(', ')}
                        </p>
                      )}
                      {yrAssigns.length > 0 && (
                        <p>
                          <span className="font-semibold text-[var(--krakye-text)]">
                            Subjects:
                          </span>{' '}
                          {yrAssigns
                            .map((a) => {
                              const cls =
                                typeof a.classSectionId === 'object'
                                  ? a.classSectionId
                                  : classById.get(getRefId(a.classSectionId));
                              const sub =
                                typeof a.subjectId === 'object'
                                  ? a.subjectId
                                  : subjectById.get(getRefId(a.subjectId));
                              return `${sub?.name ?? 'Subject'} (${cls?.name ?? 'Class'})`;
                            })
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: ACCOUNT */}
      {tab === 'account' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">
              System Account Access
            </h2>
            <p className="text-xs text-[var(--krakye-muted)]">
              Control whether {fullName} can sign in to the Krakye platform.
            </p>
          </div>
          <button
            type="button"
            disabled={togglingAccount}
            onClick={() => void handleToggleAccount()}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold transition cursor-pointer shrink-0 ${
              isSuspended
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            {isSuspended ? (
              <>
                <UserCheck className="w-4 h-4" />
                Activate Account
              </>
            ) : (
              <>
                <UserX className="w-4 h-4" />
                Deactivate Account
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

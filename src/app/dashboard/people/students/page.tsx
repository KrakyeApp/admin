"use client";

import { StyledSelect } from "@/components/styled-select";

import { BrandBannerIllustration } from "@/components/brand-banner-illustration";

import {
  Camera,
  ChevronRight,
  GraduationCap,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
  FileSpreadsheet,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { ConfirmModal } from "@/components/confirm-modal";
import { BulkImportModal } from "@/components/people/bulk-import-modal";
import { DatePicker, getTodayYmd } from "@/components/date-picker";
import {
  ApiClientError,
  createStudent,
  deleteStudent,
  getMembers,
  getStudents,
  linkStudentGuardian,
  updateStudent,
  uploadImage,
  type GuardianRelationship,
  type SchoolMember,
  type Student,
  type StudentStatus,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";
import { toast } from "@/lib/toast";
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { ListSkeleton } from '@/components/loading-states';

const STATUS_BADGE: Record<StudentStatus, string> = {
  active: "bg-emerald-50 text-emerald-700",
  applicant: "bg-amber-50 text-amber-700",
  graduated: "bg-purple-50 text-[var(--krakye-purple)]",
  transferred: "bg-slate-100 text-slate-600",
  inactive: "bg-red-50 text-red-600",
};

export default function StudentsPage() {
  const router = useRouter();
  const [students, setStudents] = useState<Student[]>([]);
  const [parents, setParents] = useState<SchoolMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other" | "">("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [studentStatus, setStudentStatus] = useState<StudentStatus>("active");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteStudent, setConfirmDeleteStudent] =
    useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const cardFileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadTargetRef = useRef<Student | null>(null);

  const [guardianStudent, setGuardianStudent] = useState<Student | null>(null);
  const [selectedParentUserId, setSelectedParentUserId] = useState("");
  const [relationship, setRelationship] =
    useState<GuardianRelationship>("guardian");
  const [isPrimary, setIsPrimary] = useState(true);
  const [linkingGuardian, setLinkingGuardian] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [studentsRes, parentsRes] = await Promise.all([
        getStudents(token),
        getMembers(token, "parent"),
      ]);
      setStudents(studentsRes.students);
      setParents(parentsRes.members);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load students.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const parentByUserId = useMemo(
    () => new Map(parents.map((p) => [p.userId, p])),
    [parents],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!q) return true;
      const fullName =
        `${s.firstName} ${s.middleName ?? ""} ${s.lastName}`.toLowerCase();
      return fullName.includes(q) || s.studentNumber.toLowerCase().includes(q);
    });
  }, [students, search, statusFilter]);

  function openCreate() {
    setError(null);
    setEditingStudent(null);
    setFirstName("");
    setMiddleName("");
    setLastName("");
    setGender("");
    setDateOfBirth("");
    setStudentStatus("active");
    setPhotoFile(null);
    setPhotoPreview(null);
    setModalOpen(true);
  }

  function openEdit(student: Student) {
    setError(null);
    setEditingStudent(student);
    setFirstName(student.firstName);
    setMiddleName(student.middleName ?? "");
    setLastName(student.lastName);
    setGender(student.gender ?? "");
    setDateOfBirth(student.dateOfBirth ? student.dateOfBirth.slice(0, 10) : "");
    setStudentStatus(student.status);
    setPhotoFile(null);
    setPhotoPreview(student.photoUrl ?? null);
    setModalOpen(true);
  }

  function handleModalPhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  async function handleCardPhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const target = activeUploadTargetRef.current;
    activeUploadTargetRef.current = null;
    if (!file || !target) return;

    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setUploadingId(target._id);

    try {
      const uploaded = await uploadImage(token, file);
      await updateStudent(token, target._id, { photoUrl: uploaded.url });
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to upload student photo.",
      );
    } finally {
      setUploadingId(null);
    }
  }

  function openLinkGuardian(student: Student) {
    setError(null);
    setGuardianStudent(student);
    const linkedIds = new Set(student.guardians.map((g) => g.userId));
    const firstAvailable = parents.find((p) => !linkedIds.has(p.userId));
    setSelectedParentUserId(firstAvailable?.userId ?? "");
    setRelationship("guardian");
    setIsPrimary(student.guardians.length === 0);
  }

  async function handleSaveStudent(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setSaving(true);

    try {
      let photoUrl: string | undefined;
      if (photoFile) {
        const uploaded = await uploadImage(token, photoFile);
        photoUrl = uploaded.url;
      }

      if (editingStudent) {
        await updateStudent(token, editingStudent._id, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          middleName: middleName.trim() ? middleName.trim() : null,
          gender: gender || null,
          dateOfBirth: dateOfBirth || null,
          status: studentStatus,
          ...(photoUrl ? { photoUrl } : {}),
        });
      } else {
        await createStudent(token, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          ...(middleName.trim() ? { middleName: middleName.trim() } : {}),
          ...(gender ? { gender } : {}),
          ...(dateOfBirth ? { dateOfBirth } : {}),
          ...(photoUrl ? { photoUrl } : {}),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : editingStudent
            ? "Failed to update student."
            : "Failed to create student.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirmed() {
    if (!confirmDeleteStudent) return;
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setDeleting(true);
    try {
      await deleteStudent(token, confirmDeleteStudent._id);
      setConfirmDeleteStudent(null);
      await loadData();
    } catch (err) {
      setConfirmDeleteStudent(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to delete student.",
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleLinkGuardian(e: FormEvent) {
    e.preventDefault();
    if (!guardianStudent || !selectedParentUserId) return;
    const token = getAccessToken();
    if (!token) return;

    setError(null);
    setLinkingGuardian(true);
    try {
      await linkStudentGuardian(token, guardianStudent._id, {
        userId: selectedParentUserId,
        relationship,
        isPrimary,
      });
      setGuardianStudent(null);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to link guardian.",
      );
    } finally {
      setLinkingGuardian(false);
    }
  }

  return (
    <div className="w-full space-y-6">
      <input
        ref={cardFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleCardPhotoChange(e)}
      />

      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <GraduationCap className="w-3.5 h-3.5" />
                Student Directory
              </span>
              {students.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {students.length} Student{students.length === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Students
            </h1>
            <p className="text-sm text-white/80 max-w-xl">
              Manage student profiles, photos, and parent/guardian links.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-white/70 bg-[var(--krakye-purple-deep)] hover:bg-[var(--krakye-purple)] text-white text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Import
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Add Student
            </button>
          </div>
          <BulkImportModal
            kind="students"
            open={importOpen}
            onClose={() => setImportOpen(false)}
            onImported={() => loadData()}
          />
        </div>

        <BrandBannerIllustration />
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="bg-[var(--krakye-surface)] rounded-3xl p-5 sm:p-6 border border-[var(--krakye-border)]/70 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name or ID..."
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <StyledSelect
              id="statusFilter"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-surface)] text-[var(--krakye-text)]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="applicant">Applicant</option>
              <option value="graduated">Graduated</option>
              <option value="transferred">Transferred</option>
              <option value="inactive">Inactive</option>
            </StyledSelect>

            <div className="inline-flex items-center p-1 rounded-xl bg-gray-100/90 border border-gray-200/70">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-white text-[var(--krakye-purple)] shadow-xs"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="List view"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  viewMode === "list"
                    ? "bg-white text-[var(--krakye-purple)] shadow-xs"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <ListSkeleton view={viewMode} label="Loading students..." />
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <Users className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              {students.length === 0
                ? "No students yet"
                : "No matching students"}
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              {students.length === 0
                ? 'Click "Add Student" to register your first student.'
                : "Try adjusting your search or status filter."}
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
            {filtered.map((student) => {
              const initials =
                `${student.firstName[0] ?? ""}${student.lastName[0] ?? ""}`.toUpperCase();
              const isUploading = uploadingId === student._id;
              const hasGuardian = student.guardians.length > 0;

              return (
                <div
                  key={student._id}
                  onClick={() =>
                    router.push(`/dashboard/people/students/${student._id}`)
                  }
                  className="group rounded-2xl bg-[#F7F5FC] border border-purple-100/80 hover:border-[var(--krakye-purple)]/50 hover:shadow-md p-3.5 transition-all duration-200 cursor-pointer flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        activeUploadTargetRef.current = student;
                        cardFileInputRef.current?.click();
                      }}
                      title="Upload or change photo"
                      className="relative w-11 h-11 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden group/photo cursor-pointer border-2 border-[var(--krakye-purple)]/40"
                    >
                      {student.photoUrl ? (
                        <NextImage
                          src={student.photoUrl} width={44} height={44} unoptimized={!canOptimizeImage(student.photoUrl)}
                          alt={`${student.firstName} ${student.lastName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                      <span
                        className={`absolute inset-0 bg-black/45 text-white flex items-center justify-center transition ${
                          isUploading
                            ? "opacity-100"
                            : "opacity-0 group-hover/photo:opacity-100"
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </span>
                    </button>
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/people/students/${student._id}`}
                        className="text-sm font-bold text-gray-900 group-hover:text-[var(--krakye-purple)] truncate block transition"
                      >
                        {student.firstName}{" "}
                        {student.middleName ? `${student.middleName} ` : ""}
                        {student.lastName}
                      </Link>
                      <p className="text-[11px] text-gray-500 truncate capitalize">
                        {student.studentNumber} · {student.status}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-[var(--krakye-purple)] group-hover:translate-x-0.5 shrink-0 transition" />
                </div>
              );
            })}
          </div>
        ) : (
          /* List View */
          <div className="rounded-2xl border border-gray-200/70 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                <tr>
                  <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                  <th className="px-4 py-2.5 font-semibold">Student</th>
                  <th className="px-4 py-2.5 font-semibold">Student ID</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Guardian</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((student, idx) => {
                  const initials =
                    `${student.firstName[0] ?? ""}${student.lastName[0] ?? ""}`.toUpperCase();
                  const hasGuardian = student.guardians.length > 0;
                  return (
                    <tr
                      key={student._id}
                      className="group bg-white hover:bg-[var(--krakye-tint)]/35 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <span className="flex w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-[11px] font-bold items-center justify-center">
                          {idx + 1}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              activeUploadTargetRef.current = student;
                              cardFileInputRef.current?.click();
                            }}
                            title="Upload or change photo"
                            className="w-8 h-8 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold flex items-center justify-center shrink-0 overflow-hidden cursor-pointer"
                          >
                            {student.photoUrl ? (
                              <NextImage
                                src={student.photoUrl} width={32} height={32} unoptimized={!canOptimizeImage(student.photoUrl)}
                                alt={`${student.firstName} ${student.lastName}`}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              initials
                            )}
                          </button>
                          <Link
                            href={`/dashboard/people/students/${student._id}`}
                            className="text-sm font-medium text-gray-800 hover:text-[var(--krakye-purple)] truncate transition"
                          >
                            {student.firstName}{" "}
                            {student.middleName ? `${student.middleName} ` : ""}
                            {student.lastName}
                          </Link>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap text-xs font-mono text-[var(--krakye-muted)]">
                        {student.studentNumber}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${STATUS_BADGE[student.status]}`}
                        >
                          {student.status}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1 min-w-0">
                          {!hasGuardian ? (
                            <button
                              type="button"
                              onClick={() => openLinkGuardian(student)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                            >
                              <Link2 className="w-3 h-3" />
                              Link Guardian
                            </button>
                          ) : (
                            student.guardians.map((g) => {
                              const parent = parentByUserId.get(g.userId);
                              return (
                                <span
                                  key={g.userId}
                                  className="px-2 py-0.5 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-semibold truncate max-w-[180px]"
                                >
                                  {parent
                                    ? `${parent.firstName} ${parent.lastName}`
                                    : "Parent"}{" "}
                                  ({g.relationship})
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-0.5 opacity-70 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => openEdit(student)}
                            aria-label={`Edit ${student.firstName} ${student.lastName}`}
                            className="p-1.5 rounded-full text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStudent(student)}
                            aria-label={`Delete ${student.firstName} ${student.lastName}`}
                            className="p-1.5 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Student Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editingStudent ? "Edit Student" : "Add Student"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4">
              <div className="flex items-center gap-3">
                <label className="relative w-14 h-14 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center overflow-hidden cursor-pointer shrink-0 border border-[var(--krakye-border)]">
                  {photoPreview ? (
                    <NextImage
                      src={photoPreview} width={56} height={56} unoptimized={!canOptimizeImage(photoPreview)}
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-5 h-5" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleModalPhotoChange}
                    className="hidden"
                  />
                </label>
                <div>
                  <p className="text-xs font-semibold text-[var(--krakye-text)]">
                    Student Photo (Optional)
                  </p>
                  <p className="text-[11px] text-[var(--krakye-muted)]">
                    Student ID is generated automatically.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="studentFirstName"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    First Name
                  </label>
                  <input
                    id="studentFirstName"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Ama"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
                <div>
                  <label
                    htmlFor="studentLastName"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Last Name
                  </label>
                  <input
                    id="studentLastName"
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Boateng"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="studentMiddleName"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Middle Name (Optional)
                </label>
                <input
                  id="studentMiddleName"
                  type="text"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="studentGender"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Gender (Optional)
                  </label>
                  <StyledSelect
                    id="studentGender"
                    value={gender}
                    onChange={(e) =>
                      setGender(
                        e.target.value as "male" | "female" | "other" | "",
                      )
                    }
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  >
                    <option value="">Select</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </StyledSelect>
                </div>
                <div>
                  <label
                    htmlFor="studentDob"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Date of Birth (Optional)
                  </label>
                  <DatePicker
                    id="studentDob"
                    value={dateOfBirth}
                    onChange={setDateOfBirth}
                    maxDate={getTodayYmd()}
                    placeholder="Select date of birth"
                    allowClear
                  />
                </div>
              </div>

              {editingStudent && (
                <div>
                  <label
                    htmlFor="editStudentStatus"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Status
                  </label>
                  <StyledSelect
                    id="editStudentStatus"
                    value={studentStatus}
                    onChange={(e) =>
                      setStudentStatus(e.target.value as StudentStatus)
                    }
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="applicant">Applicant</option>
                    <option value="graduated">Graduated</option>
                    <option value="transferred">Transferred</option>
                    <option value="inactive">Inactive</option>
                  </StyledSelect>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {saving
                    ? "Saving..."
                    : editingStudent
                      ? "Save Changes"
                      : "Add Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Link Guardian Modal */}
      {guardianStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Link2 className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Link Guardian
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setGuardianStudent(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--krakye-muted)] mb-4">
              Link a parent account to{" "}
              <span className="font-semibold text-[var(--krakye-text)]">
                {guardianStudent.firstName} {guardianStudent.lastName}
              </span>
              .
            </p>

            {parents.length === 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                No parent accounts exist yet. Add a parent on the Parents page
                first.
              </p>
            ) : (
              <form onSubmit={handleLinkGuardian} className="space-y-4">
                <div>
                  <label
                    htmlFor="guardianParent"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Parent Account
                  </label>
                  <StyledSelect
                    id="guardianParent"
                    required
                    value={selectedParentUserId}
                    onChange={(e) => setSelectedParentUserId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  >
                    <option value="">Select a parent...</option>
                    {parents.map((p) => (
                      <option key={p.userId} value={p.userId}>
                        {p.firstName} {p.lastName} ({p.phone || p.email})
                      </option>
                    ))}
                  </StyledSelect>
                </div>

                <div>
                  <label
                    htmlFor="guardianRelationship"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Relationship
                  </label>
                  <StyledSelect
                    id="guardianRelationship"
                    value={relationship}
                    onChange={(e) =>
                      setRelationship(e.target.value as GuardianRelationship)
                    }
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  >
                    <option value="mother">Mother</option>
                    <option value="father">Father</option>
                    <option value="guardian">Guardian</option>
                    <option value="other">Other</option>
                  </StyledSelect>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[var(--krakye-text)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isPrimary}
                    onChange={(e) => setIsPrimary(e.target.checked)}
                    className="rounded border-[var(--krakye-border)] text-[var(--krakye-purple)] focus:ring-[var(--krakye-purple)]"
                  />
                  Set as primary guardian
                </label>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setGuardianStudent(null)}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={linkingGuardian || !selectedParentUserId}
                    className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    {linkingGuardian ? "Linking..." : "Link Guardian"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteStudent)}
        title={`Delete ${confirmDeleteStudent?.firstName ?? ""} ${confirmDeleteStudent?.lastName ?? ""}?`}
        description="This student record will be permanently removed. Students with existing enrollments, attendance, grades, or invoices cannot be deleted."
        busy={deleting}
        onCancel={() => setConfirmDeleteStudent(null)}
        onConfirm={() => void handleDeleteConfirmed()}
      />
    </div>
  );
}

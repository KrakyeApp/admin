"use client";

import { StyledSelect } from "@/components/styled-select";

import { BrandBannerIllustration } from "@/components/brand-banner-illustration";

import {
  BookOpen,
  Camera,
  ChevronRight,
  GraduationCap,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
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
  createMember,
  deleteMember,
  getMembers,
  updateMember,
  uploadImage,
  type SchoolMember,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";
import { toast } from "@/lib/toast";
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { ListSkeleton } from '@/components/loading-states';

export default function TeachersPage() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "suspended"
  >("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<SchoolMember | null>(
    null,
  );
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteTeacher, setConfirmDeleteTeacher] =
    useState<SchoolMember | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const cardFileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadTargetRef = useRef<SchoolMember | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const loadTeachers = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const res = await getMembers(token, "teacher");
      setTeachers(res.members);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load teachers.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadTeachers());
  }, [loadTeachers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        `${t.firstName} ${t.lastName}`.toLowerCase().includes(q) ||
        (t.email ?? "").toLowerCase().includes(q) ||
        (t.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [teachers, search, statusFilter]);

  function openCreate() {
    setError(null);
    setEditingTeacher(null);
    setFirstName("");
    setLastName("");
    setDateOfBirth("");
    setEmail("");
    setPhone("");
    setPhotoFile(null);
    setPhotoPreview(null);
    setModalOpen(true);
  }

  function openEdit(teacher: SchoolMember) {
    setError(null);
    setEditingTeacher(teacher);
    setFirstName(teacher.firstName);
    setLastName(teacher.lastName);
    setDateOfBirth(teacher.dateOfBirth ? teacher.dateOfBirth.slice(0, 10) : "");
    setEmail(teacher.email ?? "");
    setPhone(teacher.phone ?? "");
    setPhotoFile(null);
    setPhotoPreview(teacher.photoUrl ?? null);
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
    setUploadingId(target.membershipId);

    try {
      const uploaded = await uploadImage(token, file);
      await updateMember(token, target.membershipId, {
        photoUrl: uploaded.url,
      });
      await loadTeachers();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to upload teacher photo.",
      );
    } finally {
      setUploadingId(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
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

      if (editingTeacher) {
        await updateMember(token, editingTeacher.membershipId, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          dateOfBirth: dateOfBirth || null,
          email: email.trim().toLowerCase(),
          phone: phone.trim() ? phone.trim() : null,
          ...(photoUrl ? { photoUrl } : {}),
        });
      } else {
        await createMember(token, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          ...(dateOfBirth ? { dateOfBirth } : {}),
          email: email.trim().toLowerCase(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(photoUrl ? { photoUrl } : {}),
          role: "teacher",
        });
      }
      setModalOpen(false);
      await loadTeachers();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : editingTeacher
            ? "Failed to update teacher."
            : "Failed to add teacher.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(teacher: SchoolMember) {
    const token = getAccessToken();
    if (!token) return;
    const nextStatus = teacher.status === "suspended" ? "active" : "suspended";
    setError(null);
    setTogglingId(teacher.membershipId);

    try {
      await updateMember(token, teacher.membershipId, { status: nextStatus });
      await loadTeachers();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update teacher status.",
      );
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDeleteConfirmed() {
    if (!confirmDeleteTeacher) return;
    const token = getAccessToken();
    if (!token) return;

    setError(null);
    setDeleting(true);
    try {
      await deleteMember(token, confirmDeleteTeacher.membershipId);
      setConfirmDeleteTeacher(null);
      await loadTeachers();
    } catch (err) {
      setConfirmDeleteTeacher(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to delete teacher.",
      );
    } finally {
      setDeleting(false);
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
                Teaching Staff
              </span>
              {teachers.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {teachers.length} Teacher{teachers.length === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Teachers
            </h1>
            <p className="text-sm text-white/80 max-w-xl">
              Manage teaching staff, profile photos, and school portal accounts.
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
              Add Teacher
            </button>
          </div>
          <BulkImportModal
            kind="teachers"
            open={importOpen}
            onClose={() => setImportOpen(false)}
            onImported={() => loadTeachers()}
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
              placeholder="Search teachers by name, email, or phone..."
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <StyledSelect
              id="teacherStatusFilter"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as "all" | "active" | "suspended",
                )
              }
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-surface)] text-[var(--krakye-text)]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Deactivated</option>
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
          <ListSkeleton view={viewMode} label="Loading teachers..." />
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <GraduationCap className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              {teachers.length === 0
                ? "No teachers yet"
                : "No matching teachers"}
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              {teachers.length === 0
                ? 'Click "Add Teacher" to create a teacher account.'
                : "Try adjusting your search or status filter."}
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
            {filtered.map((teacher) => {
              const initials =
                `${teacher.firstName[0] ?? ""}${teacher.lastName[0] ?? ""}`.toUpperCase();
              const isUploading = uploadingId === teacher.membershipId;
              const isDeactivated = teacher.status === "suspended";
              const isToggling = togglingId === teacher.membershipId;

              return (
                <div
                  key={teacher.membershipId}
                  onClick={() =>
                    router.push(`/dashboard/people/teachers/${teacher.userId}`)
                  }
                  className={`group rounded-2xl border p-3.5 transition-all duration-200 cursor-pointer flex items-center justify-between gap-2.5 ${
                    isDeactivated
                      ? "bg-gray-50 border-gray-200/80 opacity-85 hover:shadow-md"
                      : "bg-[#F7F5FC] border-purple-100/80 hover:border-[var(--krakye-purple)]/50 hover:shadow-md"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        activeUploadTargetRef.current = teacher;
                        cardFileInputRef.current?.click();
                      }}
                      title="Upload or change photo"
                      className="relative w-11 h-11 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden group/photo cursor-pointer border-2 border-[var(--krakye-purple)]/40"
                    >
                      {teacher.photoUrl ? (
                        <NextImage
                          src={teacher.photoUrl} width={44} height={44} unoptimized={!canOptimizeImage(teacher.photoUrl)}
                          alt={`${teacher.firstName} ${teacher.lastName}`}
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
                        href={`/dashboard/people/teachers/${teacher.userId}`}
                        className="text-sm font-bold text-gray-900 group-hover:text-[var(--krakye-purple)] truncate block transition"
                      >
                        {teacher.firstName} {teacher.lastName}
                      </Link>
                      <p className="text-[11px] text-gray-500 truncate">
                        {isDeactivated
                          ? "Deactivated"
                          : teacher.mustSetPassword
                            ? "Pending setup"
                            : "Active Teacher"}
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
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                <tr>
                  <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                  <th className="px-4 py-2.5 font-semibold">Teacher</th>
                  <th className="px-4 py-2.5 font-semibold">Contact</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((teacher, idx) => {
                  const initials =
                    `${teacher.firstName[0] ?? ""}${teacher.lastName[0] ?? ""}`.toUpperCase();
                  const isDeactivated = teacher.status === "suspended";
                  const isToggling = togglingId === teacher.membershipId;

                  return (
                    <tr
                      key={teacher.membershipId}
                      className={`group bg-white hover:bg-[var(--krakye-tint)]/35 transition-colors ${
                        isDeactivated ? "opacity-75" : ""
                      }`}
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
                              activeUploadTargetRef.current = teacher;
                              cardFileInputRef.current?.click();
                            }}
                            title="Upload or change photo"
                            className="w-8 h-8 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold flex items-center justify-center shrink-0 overflow-hidden cursor-pointer"
                          >
                            {teacher.photoUrl ? (
                              <NextImage
                                src={teacher.photoUrl} width={32} height={32} unoptimized={!canOptimizeImage(teacher.photoUrl)}
                                alt={`${teacher.firstName} ${teacher.lastName}`}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              initials
                            )}
                          </button>
                          <Link
                            href={`/dashboard/people/teachers/${teacher.userId}`}
                            className="text-sm font-medium text-gray-800 hover:text-[var(--krakye-purple)] truncate transition"
                          >
                            {teacher.firstName} {teacher.lastName}
                          </Link>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)]">
                        {teacher.email || "—"}
                        {teacher.phone ? ` · ${teacher.phone}` : ""}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              isDeactivated
                                ? "bg-slate-200/80 text-slate-600"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {isDeactivated ? "Deactivated" : "Active"}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => void handleToggleStatus(teacher)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer disabled:opacity-50 ${
                              isDeactivated
                                ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                : "bg-white border-gray-200 text-gray-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
                            }`}
                          >
                            {isDeactivated ? (
                              <>
                                <UserCheck className="w-3 h-3" />
                                Activate
                              </>
                            ) : (
                              <>
                                <UserX className="w-3 h-3" />
                                Deactivate
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(teacher)}
                            aria-label={`Edit ${teacher.firstName} ${teacher.lastName}`}
                            className="p-1.5 rounded-full text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer opacity-70 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTeacher(teacher)}
                            aria-label={`Delete ${teacher.firstName} ${teacher.lastName}`}
                            className="p-1.5 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer opacity-70 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editingTeacher ? "Edit Teacher" : "Add Teacher"}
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

            <form onSubmit={handleSubmit} className="space-y-4">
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
                    Profile Photo (Optional)
                  </p>
                  <p className="text-[11px] text-[var(--krakye-muted)]">
                    Click the circle to upload a portrait.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="teacherFirstName"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    First Name
                  </label>
                  <input
                    id="teacherFirstName"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Kwame"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
                <div>
                  <label
                    htmlFor="teacherLastName"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Last Name
                  </label>
                  <input
                    id="teacherLastName"
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Mensah"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Date of Birth (Optional)
                </label>
                <DatePicker
                  value={dateOfBirth}
                  onChange={setDateOfBirth}
                  maxDate={getTodayYmd()}
                />
              </div>

              <div>
                <label
                  htmlFor="teacherEmail"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="teacherEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kwame.mensah@school.edu"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
                {editingTeacher && (
                  <p className="mt-1.5 text-[11px] text-[var(--krakye-muted)]">
                    This updates the account email across its school
                    memberships.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="teacherPhone"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Phone (Optional)
                </label>
                <input
                  id="teacherPhone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +233 24 000 0000"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>

              {!editingTeacher && (
                <p className="text-[11px] text-[var(--krakye-muted)] bg-[var(--krakye-bg)]/70 rounded-xl px-3.5 py-2.5 border border-[var(--krakye-border)]/60">
                  No password needed — the teacher will sign in with your school
                  code and email, then set their password on first login.
                </p>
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
                    : editingTeacher
                      ? "Save Changes"
                      : "Add Teacher"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmDeleteTeacher !== null}
        title="Delete Teacher"
        description={
          confirmDeleteTeacher
            ? `Are you sure you want to remove ${confirmDeleteTeacher.firstName} ${confirmDeleteTeacher.lastName} from your school? If they are linked to classes or grades, deactivate them instead.`
            : ""
        }
        confirmLabel="Delete Teacher"
        busy={deleting}
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setConfirmDeleteTeacher(null)}
      />
    </div>
  );
}

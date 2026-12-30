"use client";

import { StyledSelect } from "@/components/styled-select";

import { BrandBannerIllustration } from "@/components/brand-banner-illustration";

import {
  ChevronRight,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";
import Link from "next/link";
import { AvatarStack } from "@/components/avatar-stack";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { ConfirmModal } from "@/components/confirm-modal";
import {
  ApiClientError,
  createMember,
  deleteMember,
  getMembers,
  getStudents,
  updateMember,
  type SchoolMember,
  type Student,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";
import { toast } from "@/lib/toast";
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { ListSkeleton } from '@/components/loading-states';

export default function ParentsPage() {
  const router = useRouter();
  const [parents, setParents] = useState<SchoolMember[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "suspended"
  >("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingParent, setEditingParent] = useState<SchoolMember | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteParent, setConfirmDeleteParent] =
    useState<SchoolMember | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [parentsRes, studentsRes] = await Promise.all([
        getMembers(token, "parent"),
        getStudents(token),
      ]);
      setParents(parentsRes.members);
      setStudents(studentsRes.students);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load parents.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const childrenByParentId = useMemo(() => {
    const map = new Map<string, Student[]>();
    for (const student of students) {
      for (const g of student.guardians) {
        const list = map.get(g.userId) ?? [];
        list.push(student);
        map.set(g.userId, list);
      }
    }
    return map;
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parents.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) ||
        (p.email ?? "").toLowerCase().includes(q) ||
        (p.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [parents, search, statusFilter]);

  function openCreate() {
    setError(null);
    setEditingParent(null);
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setModalOpen(true);
  }

  function openEdit(parent: SchoolMember) {
    setError(null);
    setEditingParent(parent);
    setFirstName(parent.firstName);
    setLastName(parent.lastName);
    setEmail(parent.email ?? "");
    setPhone(parent.phone ?? "");
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setSaving(true);

    try {
      if (editingParent) {
        await updateMember(token, editingParent.membershipId, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim() ? email.trim().toLowerCase() : null,
          phone: phone.trim() ? phone.trim() : null,
        });
      } else {
        await createMember(token, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
          role: "parent",
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : editingParent
            ? "Failed to update parent."
            : "Failed to add parent.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(parent: SchoolMember) {
    const token = getAccessToken();
    if (!token) return;
    const nextStatus = parent.status === "suspended" ? "active" : "suspended";
    setError(null);
    setTogglingId(parent.membershipId);

    try {
      await updateMember(token, parent.membershipId, { status: nextStatus });
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update parent status.",
      );
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDeleteConfirmed() {
    if (!confirmDeleteParent) return;
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setDeleting(true);

    try {
      await deleteMember(token, confirmDeleteParent.membershipId);
      setConfirmDeleteParent(null);
      await loadData();
    } catch (err) {
      setConfirmDeleteParent(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to delete parent.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <Users className="w-3.5 h-3.5" />
                Parent Directory
              </span>
              {parents.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {parents.length} Parent{parents.length === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Parents &amp; Guardians
            </h1>
            <p className="text-sm text-white/80 max-w-xl">
              Manage parent portal accounts and view linked students.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm self-start sm:self-auto shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Parent
          </button>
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
              placeholder="Search parents by name, email, or phone..."
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <StyledSelect
              id="parentStatusFilter"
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
          <ListSkeleton view={viewMode} label="Loading parents..." />
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <Users className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              {parents.length === 0 ? "No parents yet" : "No matching parents"}
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              {parents.length === 0
                ? 'Click "Add Parent" to create a guardian account.'
                : "Try adjusting your search or status filter."}
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
            {filtered.map((parent) => {
              const initials =
                `${parent.firstName[0] ?? ""}${parent.lastName[0] ?? ""}`.toUpperCase();
              const children = childrenByParentId.get(parent.userId) ?? [];
              const isDeactivated = parent.status === "suspended";
              const isToggling = togglingId === parent.membershipId;

              return (
                <div
                  key={parent.membershipId}
                  onClick={() =>
                    router.push(`/dashboard/people/parents/${parent.userId}`)
                  }
                  className={`group rounded-2xl border p-3.5 transition-all duration-200 cursor-pointer flex items-center justify-between gap-2.5 ${
                    isDeactivated
                      ? "bg-gray-50 border-gray-200/80 opacity-85 hover:shadow-md"
                      : "bg-[#F7F5FC] border-purple-100/80 hover:border-[var(--krakye-purple)]/50 hover:shadow-md"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center text-xs font-bold shrink-0 border-2 border-[var(--krakye-purple)]/40 overflow-hidden">
                      {parent.photoUrl ? (
                        <NextImage
                          src={parent.photoUrl} width={44} height={44} unoptimized={!canOptimizeImage(parent.photoUrl)}
                          alt={`${parent.firstName} ${parent.lastName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/people/parents/${parent.userId}`}
                        className="text-sm font-bold text-gray-900 group-hover:text-[var(--krakye-purple)] truncate block transition"
                      >
                        {parent.firstName} {parent.lastName}
                      </Link>
                      <div className="mt-1 flex items-center gap-2 min-w-0">
                        <AvatarStack
                          items={children.map((c) => ({
                            id: c._id,
                            name: `${c.firstName} ${c.lastName}`,
                            photoUrl: c.photoUrl,
                          }))}
                          emptyLabel="No wards linked"
                        />
                        {isDeactivated || parent.mustSetPassword ? (
                          <span className="text-[11px] text-gray-500 truncate">
                            {isDeactivated ? "Deactivated" : "Pending setup"}
                          </span>
                        ) : null}
                      </div>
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
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                <tr>
                  <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                  <th className="px-4 py-2.5 font-semibold">Parent</th>
                  <th className="px-4 py-2.5 font-semibold">Contact</th>
                  <th className="px-4 py-2.5 font-semibold">Students</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((parent, idx) => {
                  const initials =
                    `${parent.firstName[0] ?? ""}${parent.lastName[0] ?? ""}`.toUpperCase();
                  const children = childrenByParentId.get(parent.userId) ?? [];
                  const isDeactivated = parent.status === "suspended";
                  const isToggling = togglingId === parent.membershipId;

                  return (
                    <tr
                      key={parent.membershipId}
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
                          <div className="w-8 h-8 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/dashboard/people/parents/${parent.userId}`}
                              className="text-sm font-medium text-gray-800 hover:text-[var(--krakye-purple)] truncate block transition"
                            >
                              {parent.firstName} {parent.lastName}
                            </Link>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)]">
                        {parent.phone || "—"}
                        {parent.email ? ` · ${parent.email}` : ""}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 min-w-0">
                          {children.length === 0 ? (
                            <span className="text-xs text-[var(--krakye-muted)]">
                              —
                            </span>
                          ) : (
                            children.map((child) => (
                              <span
                                key={child._id}
                                className="px-2 py-0.5 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-semibold truncate max-w-[140px]"
                              >
                                {child.firstName} {child.lastName}
                              </span>
                            ))
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            isDeactivated
                              ? "bg-slate-200/80 text-slate-600"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {isDeactivated ? "Deactivated" : "Active"}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => void handleToggleStatus(parent)}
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
                            onClick={() => openEdit(parent)}
                            aria-label={`Edit ${parent.firstName} ${parent.lastName}`}
                            className="p-1.5 rounded-full text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer opacity-70 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteParent(parent)}
                            aria-label={`Delete ${parent.firstName} ${parent.lastName}`}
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
                <Users className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editingParent ? "Edit Parent" : "Add Parent"}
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="parentFirstName"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    First Name
                  </label>
                  <input
                    id="parentFirstName"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Abena"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
                <div>
                  <label
                    htmlFor="parentLastName"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Last Name
                  </label>
                  <input
                    id="parentLastName"
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Osei"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="parentPhone"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Phone Number
                </label>
                <input
                  id="parentPhone"
                  type="tel"
                  required={!editingParent}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +233 24 000 0000"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="parentEmail"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Email Address (Optional)
                </label>
                <input
                  id="parentEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="abena.osei@example.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
                {editingParent && (
                  <p className="mt-1.5 text-[11px] text-[var(--krakye-muted)]">
                    This updates the account email across its school
                    memberships.
                  </p>
                )}
              </div>

              {!editingParent && (
                <p className="text-[11px] text-[var(--krakye-muted)] bg-[var(--krakye-bg)]/70 rounded-xl px-3.5 py-2.5 border border-[var(--krakye-border)]/60">
                  No password needed — the parent will sign in with your school
                  code and phone number, then set their password on first login.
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
                    : editingParent
                      ? "Save Changes"
                      : "Add Parent"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteParent)}
        title={`Delete ${confirmDeleteParent?.firstName ?? ""} ${confirmDeleteParent?.lastName ?? ""}?`}
        description="This parent account will be removed from the school. Parents linked to payment records cannot be deleted — deactivate them instead."
        busy={deleting}
        onCancel={() => setConfirmDeleteParent(null)}
        onConfirm={() => void handleDeleteConfirmed()}
      />
    </div>
  );
}

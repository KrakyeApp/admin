'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  Briefcase,
  ChevronRight,
  GraduationCap,
  LayoutGrid,
  List,
  Plus,
  Search,
  UserCog,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DatePicker } from '@/components/date-picker';
import {
  ApiClientError,
  createMember,
  getMembers,
  getStaffRecords,
  upsertStaffRecord,
  type EmploymentStatus,
  type EmploymentType,
  type SchoolMember,
  type StaffRecord,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { ListSkeleton } from '@/components/loading-states';

type HrTab = 'teaching' | 'non-teaching';

/** The tab lives in the address (?tab=non-teaching) so Back from a staff page returns to it. */
function readTabFromUrl(): HrTab | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('tab') === 'non-teaching' ? 'non-teaching' : null;
}

function writeTabToUrl(tab: HrTab) {
  const url = new URL(window.location.href);
  if (tab === 'non-teaching') url.searchParams.set('tab', tab);
  else url.searchParams.delete('tab');
  window.history.replaceState(null, '', `${url.pathname}${url.search}`);
}

export default function HrPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<HrTab>('teaching');
  const [records, setRecords] = useState<StaffRecord[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [nonTeachingStaff, setNonTeachingStaff] = useState<SchoolMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  useEffect(() => {
    const fromUrl = readTabFromUrl();
    if (fromUrl) Promise.resolve().then(() => setActiveTab(fromUrl));
  }, []);

  function selectTab(tab: HrTab) {
    setActiveTab(tab);
    setSearch('');
    writeTabToUrl(tab);
  }

  // Add new staff modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [staffGroup, setStaffGroup] = useState<HrTab>('teaching');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // Edit HR record modal (or optional HR fields when adding)
  const [editMember, setEditMember] = useState<SchoolMember | null>(null);
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('permanent');
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>('active');
  const [hireDate, setHireDate] = useState('');
  const [qualifications, setQualifications] = useState('');

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [rRes, tRes, sRes] = await Promise.all([
        getStaffRecords(token),
        getMembers(token, 'teacher'),
        getMembers(token, 'staff'),
      ]);
      setRecords(rRes.records);
      setTeachers(tRes.members);
      setNonTeachingStaff(sRes.members);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load HR data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  function resetHrFields(rec?: StaffRecord) {
    setDepartment(rec?.department ?? '');
    setDesignation(rec?.designation ?? '');
    setEmploymentType(rec?.employmentType ?? 'permanent');
    setEmploymentStatus(rec?.employmentStatus ?? 'active');
    setHireDate(rec?.hireDate ? rec.hireDate.slice(0, 10) : '');
    setQualifications(rec?.qualifications ?? '');
  }

  function openAddModal() {
    setStaffGroup(activeTab);
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    resetHrFields();
    setShowAddModal(true);
  }

  function getRecord(userId: string): StaffRecord | undefined {
    return records.find(
      (r) =>
        (typeof r.teacherUserId === 'string' ? r.teacherUserId : r.teacherUserId?._id) ===
        userId,
    );
  }

  function openEditHrModal(member: SchoolMember) {
    setEditMember(member);
    resetHrFields(getRecord(member.userId));
  }

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const { member } = await createMember(token, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        role: staffGroup === 'teaching' ? 'teacher' : 'staff',
      });

      const hasHrDetails =
        department.trim() ||
        designation.trim() ||
        hireDate ||
        qualifications.trim();

      if (hasHrDetails || employmentType !== 'permanent' || employmentStatus !== 'active') {
        await upsertStaffRecord(token, member.userId, {
          department: department.trim() || undefined,
          designation: designation.trim() || undefined,
          employmentType,
          employmentStatus,
          hireDate: hireDate || undefined,
          qualifications: qualifications.trim() || undefined,
        });
      }

      setShowAddModal(false);
      selectTab(staffGroup);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to add staff member');
    } finally {
      setSaving(false);
    }
  }

  async function handleEditHrSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !editMember) return;
    setSaving(true);
    setError(null);
    try {
      await upsertStaffRecord(token, editMember.userId, {
        department: department.trim() || undefined,
        designation: designation.trim() || undefined,
        employmentType,
        employmentStatus,
        hireDate: hireDate || undefined,
        qualifications: qualifications.trim() || undefined,
      });
      setEditMember(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update HR record');
    } finally {
      setSaving(false);
    }
  }

  const tabMembers = activeTab === 'teaching' ? teachers : nonTeachingStaff;
  const displayedMembers = tabMembers.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const rec = getRecord(m.userId);
    const fullName = `${m.firstName} ${m.lastName}`.toLowerCase();
    return (
      fullName.includes(q) ||
      (m.email?.toLowerCase().includes(q) ?? false) ||
      (rec?.department?.toLowerCase().includes(q) ?? false) ||
      (rec?.designation?.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <UserCog className="w-3.5 h-3.5" />
              Human Resources
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">HR &amp; Staff</h1>
            <p className="text-xs sm:text-sm text-white/80">
              Manage teaching and non-teaching staff members, records, and employment details.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold cursor-pointer self-start sm:self-auto transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add {activeTab === 'teaching' ? 'Teaching' : 'Non-Teaching'} Staff
          </button>
        </div>

  <BrandBannerIllustration />
</div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tabs (matching Fees page style) */}
      <div className="flex max-w-full gap-1 overflow-x-auto p-1 bg-white rounded-2xl shadow-sm border border-gray-100 sm:w-fit [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(
          [
            {
              id: 'teaching',
              label: 'Teaching Staff',
              shortLabel: 'Teaching',
              icon: GraduationCap,
              count: teachers.length,
            },
            {
              id: 'non-teaching',
              label: 'Non-Teaching Staff',
              shortLabel: 'Non-Teaching',
              icon: Briefcase,
              count: nonTeachingStaff.length,
            },
          ] as Array<{ id: HrTab; label: string; shortLabel: string; icon: typeof GraduationCap; count: number }>
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              aria-pressed={activeTab === t.id}
              className={`flex flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-1.5 sm:flex-none sm:gap-2 sm:px-4 sm:py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === t.id
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Icon className="hidden w-4 h-4 sm:block" />
              <span className="sm:hidden">{t.shortLabel}</span>
              <span className="hidden sm:inline">{t.label}</span>
              <span
                className={`text-[10px] sm:text-xs px-1.5 py-0.5 rounded-full ${
                  activeTab === t.id ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Staff List Container */}
      <section className="bg-[var(--krakye-surface)] rounded-3xl p-5 sm:p-6 border border-[var(--krakye-border)]/70 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
            <Search className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${activeTab === 'teaching' ? 'teaching' : 'non-teaching'} staff...`}
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
            />
          </div>
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-start">
            <span className="text-xs font-medium text-[var(--krakye-muted)]">
              {displayedMembers.length} {displayedMembers.length === 1 ? 'member' : 'members'}
            </span>
            <div className="inline-flex items-center p-1 rounded-xl bg-gray-100/90 border border-gray-200/70">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <ListSkeleton view={viewMode} label="Loading staff..." />
        ) : displayedMembers.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)] space-y-2">
            <UserCog className="w-8 h-8 text-[var(--krakye-purple)]/50 mx-auto" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              {tabMembers.length === 0
                ? `No ${activeTab === 'teaching' ? 'teaching' : 'non-teaching'} staff yet`
                : 'No matching staff members'}
            </p>
            <p className="text-xs text-[var(--krakye-muted)]">
              {tabMembers.length === 0
                ? `Click "Add ${activeTab === 'teaching' ? 'Teaching' : 'Non-Teaching'} Staff" above to add a member.`
                : 'Try adjusting your search query.'}
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
            {displayedMembers.map((m) => {
              const rec = getRecord(m.userId);
              const initials = `${m.firstName?.[0] ?? ''}${m.lastName?.[0] ?? ''}`.toUpperCase();
              const statusColor =
                rec?.employmentStatus === 'active'
                  ? 'bg-emerald-50 text-emerald-700'
                  : rec?.employmentStatus === 'on_leave'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-gray-100 text-gray-500';

              return (
                <button
                  key={m.membershipId}
                  type="button"
                  onClick={() => router.push(`/dashboard/hr/${m.userId}`)}
                  className="w-full text-left bg-[#F7F5FC] border border-purple-100/80 rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer hover:border-[var(--krakye-purple)]/30 transition-colors"
                >
                  <div className="w-11 h-11 rounded-full border-2 border-[var(--krakye-purple)]/40 bg-[var(--krakye-purple)]/10 flex items-center justify-center shrink-0 overflow-hidden">
                    {m.photoUrl ? (
                      <NextImage
                        src={m.photoUrl} width={44} height={44} unoptimized={!canOptimizeImage(m.photoUrl)}
                        alt={`${m.firstName} ${m.lastName}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[var(--krakye-purple)]">{initials}</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[var(--krakye-text)] truncate">
                      {m.firstName} {m.lastName}
                    </p>
                    <p className="text-[11px] text-[var(--krakye-muted)] truncate">
                      {rec?.designation ?? rec?.department ?? m.email ?? '—'}
                    </p>
                    {rec?.employmentStatus && (
                      <span
                        className={`mt-1 inline-block px-1.5 py-0.5 rounded-full text-[10px] font-semibold capitalize ${statusColor}`}
                      >
                        {rec.employmentStatus.replace('_', ' ')}
                      </span>
                    )}
                  </div>

                  <ChevronRight className="w-4 h-4 text-[var(--krakye-muted)] shrink-0" />
                </button>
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
                  <th className="px-4 py-2.5 font-semibold">Staff Member</th>
                  <th className="px-4 py-2.5 font-semibold">Designation / Dept</th>
                  <th className="px-4 py-2.5 font-semibold">Contact</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="w-10 px-4 py-2.5">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {displayedMembers.map((m, idx) => {
                  const rec = getRecord(m.userId);
                  const initials = `${m.firstName?.[0] ?? ''}${m.lastName?.[0] ?? ''}`.toUpperCase();
                  const statusColor =
                    rec?.employmentStatus === 'active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : rec?.employmentStatus === 'on_leave'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-gray-100 text-gray-500';
                  const href = `/dashboard/hr/${m.userId}`;

                  return (
                    <tr
                      key={m.membershipId}
                      onClick={() => router.push(href)}
                      className="bg-white hover:bg-[var(--krakye-tint)]/35 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3">
                        <span className="flex w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-[11px] font-bold items-center justify-center">
                          {idx + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full border-2 border-[var(--krakye-purple)]/40 bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                            {m.photoUrl ? (
                              <NextImage
                                src={m.photoUrl} width={32} height={32} unoptimized={!canOptimizeImage(m.photoUrl)}
                                alt={`${m.firstName} ${m.lastName}`}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              initials
                            )}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={href}
                              onClick={(e) => e.stopPropagation()}
                              className="block whitespace-nowrap text-sm font-semibold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)]"
                            >
                              {m.firstName} {m.lastName}
                            </Link>
                            <p className="text-[11px] text-[var(--krakye-muted)] whitespace-nowrap">
                              Staff ID: {m.userId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)]">
                        {[rec?.designation, rec?.department].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)]">
                        {m.email || m.phone || '—'}
                      </td>
                      <td className="px-4 py-3">
                        {rec?.employmentStatus ? (
                          <span
                            className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${statusColor}`}
                          >
                            {rec.employmentStatus.replace('_', ' ')}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <ChevronRight className="inline-block w-4 h-4 text-[var(--krakye-muted)]" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Staff Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddSubmit}
            className="w-full max-w-2xl rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--krakye-text)]">Add Staff Member</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-[var(--krakye-muted)]" />
              </button>
            </div>

            {/* Group toggle */}
            <div className="flex gap-1 p-1 bg-gray-50 rounded-full border border-gray-100 w-fit">
              {(
                [
                  { id: 'teaching', label: 'Teaching Staff' },
                  { id: 'non-teaching', label: 'Non-Teaching Staff' },
                ] as Array<{ id: HrTab; label: string }>
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setStaffGroup(g.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    staffGroup === g.id
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">First Name *</label>
                <input
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="e.g. Kwame"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Last Name *</label>
                <input
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="e.g. Mensah"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kwame@school.edu.gh"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="024 000 0000"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <p className="self-center text-xs text-[var(--krakye-muted)]">
                Staff ID is generated automatically when the staff account is created.
              </p>
              <div>
                <label className="block text-xs font-semibold mb-1">Department</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder={staffGroup === 'teaching' ? 'e.g. Mathematics' : 'e.g. Accounts'}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Designation</label>
                <input
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder={staffGroup === 'teaching' ? 'e.g. Senior Teacher' : 'e.g. Bursar'}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Employment Type</label>
                <StyledSelect
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="permanent">Permanent</option>
                  <option value="contract">Contract</option>
                  <option value="part_time">Part-time</option>
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <StyledSelect
                  value={employmentStatus}
                  onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="resigned">Resigned</option>
                  <option value="retired">Retired</option>
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Hire Date</label>
                <DatePicker value={hireDate} onChange={setHireDate} />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Qualifications</label>
                <input
                  value={qualifications}
                  onChange={(e) => setQualifications(e.target.value)}
                  placeholder="e.g. B.Ed Mathematics"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {saving ? 'Adding…' : 'Add Staff Member'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Non-Teaching Staff HR Record Modal */}
      {editMember && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleEditHrSubmit}
            className="w-full max-w-xl rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editMember.firstName} {editMember.lastName}
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {editMember.email || editMember.phone || 'Non-Teaching Staff'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditMember(null)}
                className="p-1.5 rounded-full hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-[var(--krakye-muted)]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Staff ID</label>
                <input
                  value={editMember.userId}
                  readOnly
                  className="w-full rounded-xl border border-[var(--krakye-border)] bg-gray-50 px-3 py-2 text-sm text-[var(--krakye-muted)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Department</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Accounts"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Designation</label>
                <input
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Bursar"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Employment Type</label>
                <StyledSelect
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="permanent">Permanent</option>
                  <option value="contract">Contract</option>
                  <option value="part_time">Part-time</option>
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <StyledSelect
                  value={employmentStatus}
                  onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="resigned">Resigned</option>
                  <option value="retired">Retired</option>
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Hire Date</label>
                <DatePicker value={hireDate} onChange={setHireDate} />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Qualifications</label>
                <input
                  value={qualifications}
                  onChange={(e) => setQualifications(e.target.value)}
                  placeholder="e.g. HND Accountancy"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditMember(null)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save Record'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

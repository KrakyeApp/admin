'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Save,
  ShieldAlert,
  Trash2,
  UserCog,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DatePicker, getTodayYmd } from '@/components/date-picker';
import {
  ApiClientError,
  deleteMember,
  getMembers,
  getStaffRecords,
  updateMember,
  upsertStaffRecord,
  type EmploymentStatus,
  type EmploymentType,
  type SchoolMember,
  type StaffRecord,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export default function StaffHrDetailPage() {
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const userId = params.userId;

  const [member, setMember] = useState<SchoolMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Profile fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // HR fields
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('permanent');
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>('active');
  const [hireDate, setHireDate] = useState('');
  const [qualifications, setQualifications] = useState('');
  const [savingHr, setSavingHr] = useState(false);

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !userId) return;
    setLoading(true);
    setError(null);
    try {
      const [mRes, rRes] = await Promise.all([
        getMembers(token),
        getStaffRecords(token, userId),
      ]);
      const found = mRes.members.find((m) => m.userId === userId) ?? null;
      setMember(found);
      if (found) {
        setFirstName(found.firstName ?? '');
        setLastName(found.lastName ?? '');
        setDateOfBirth(found.dateOfBirth ? found.dateOfBirth.slice(0, 10) : '');
        setPhone(found.phone ?? '');
      }
      const rec: StaffRecord | undefined = rRes.records[0];
      if (rec) {
        setDepartment(rec.department ?? '');
        setDesignation(rec.designation ?? '');
        setEmploymentType(rec.employmentType ?? 'permanent');
        setEmploymentStatus(rec.employmentStatus ?? 'active');
        setHireDate(rec.hireDate ? rec.hireDate.slice(0, 10) : '');
        setQualifications(rec.qualifications ?? '');
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load staff details');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !member) return;
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      const { member: updated } = await updateMember(token, member.membershipId, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        dateOfBirth: dateOfBirth || null,
        phone: phone.trim() || null,
      });
      setMember(updated);
      setNotice('Profile details saved.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveHr(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !member) return;
    setSavingHr(true);
    setError(null);
    setNotice(null);
    try {
      await upsertStaffRecord(token, member.userId, {
        department: department.trim() || undefined,
        designation: designation.trim() || undefined,
        employmentType,
        employmentStatus,
        hireDate: hireDate || undefined,
        qualifications: qualifications.trim() || undefined,
      });
      setNotice('HR & employment record saved.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save HR record');
    } finally {
      setSavingHr(false);
    }
  }

  async function handleToggleAccountStatus() {
    const token = getAccessToken();
    if (!token || !member) return;
    setTogglingStatus(true);
    setError(null);
    setNotice(null);
    const nextStatus = member.status === 'suspended' ? 'active' : 'suspended';
    try {
      const { member: updated } = await updateMember(token, member.membershipId, {
        status: nextStatus,
      });
      setMember(updated);
      setNotice(`Account ${nextStatus === 'active' ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update status');
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleDelete() {
    const token = getAccessToken();
    if (!token || !member) return;
    if (!window.confirm(`Remove ${member.firstName} ${member.lastName} from the school?`)) return;
    setError(null);
    try {
      await deleteMember(token, member.membershipId);
      router.push('/dashboard/hr');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to remove staff member');
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-36 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
        <div className="h-64 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      </div>
    );
  }

  if (!member) {
    return (
      <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-10 text-center space-y-3">
        <UserCog className="w-8 h-8 text-[var(--krakye-purple)]/50 mx-auto" />
        <p className="text-sm font-bold text-[var(--krakye-text)]">Staff member not found</p>
        <Link
          href="/dashboard/hr"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to HR &amp; Staff
        </Link>
      </div>
    );
  }

  const initials = `${member.firstName?.[0] ?? ''}${member.lastName?.[0] ?? ''}`.toUpperCase();
  const isTeaching = member.role === 'teacher';
  const isSuspended = member.status === 'suspended';

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/hr"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] transition"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to HR &amp; Staff
      </Link>

      {/* Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full border-2 border-white/60 bg-white/20 flex items-center justify-center shrink-0 overflow-hidden">
                {member.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={member.photoUrl}
                    alt={`${member.firstName} ${member.lastName}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-lg font-bold text-white">{initials}</span>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
                    {isTeaching ? (
                      <GraduationCap className="w-3 h-3" />
                    ) : (
                      <Briefcase className="w-3 h-3" />
                    )}
                    {isTeaching ? 'Teaching Staff' : 'Non-Teaching Staff'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      isSuspended
                        ? 'bg-red-500/30 text-white'
                        : 'bg-emerald-400/25 text-white'
                    }`}
                  >
                    {isSuspended ? 'Deactivated' : 'Active Account'}
                  </span>
                </div>
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  {member.firstName} {member.lastName}
                </h1>
                <p className="text-xs text-white/80">
                  {member.email || member.phone || 'No contact info'}
                </p>
              </div>
            </div>

            <div className="krakye-banner-action flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                disabled={togglingStatus}
                onClick={handleToggleAccountStatus}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                {isSuspended ? 'Activate Account' : 'Deactivate Account'}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-red-500/80 hover:bg-red-500 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          </div>

</div>
        <BrandBannerIllustration />
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Profile Details */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-4 shadow-sm"
        >
          <h2 className="text-sm font-bold text-[var(--krakye-text)]">Profile Details</h2>
          <div>
            <label className="block text-xs font-semibold mb-1">First Name</label>
            <input
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Last Name</label>
            <input
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Date of Birth</label>
            <DatePicker value={dateOfBirth} onChange={setDateOfBirth} maxDate={getTodayYmd()} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email</label>
            <input
              disabled
              value={member.email ?? '—'}
              className="w-full rounded-xl border border-[var(--krakye-border)] bg-gray-50 px-3 py-2 text-sm text-gray-500"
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
          <button
            type="submit"
            disabled={savingProfile}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingProfile ? 'Saving…' : 'Save Profile'}
          </button>
        </form>

        {/* HR & Employment Record */}
        <form
          onSubmit={handleSaveHr}
          className="lg:col-span-2 rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[var(--krakye-text)]">
                HR &amp; Employment Record
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Manage contract type, department, designation, and qualifications.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Staff ID</label>
              <input
                value={member.userId}
                readOnly
                className="w-full rounded-xl border border-[var(--krakye-border)] bg-gray-50 px-3 py-2 text-sm text-[var(--krakye-muted)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Department</label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder={isTeaching ? 'e.g. Mathematics' : 'e.g. Accounts'}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Designation</label>
              <input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder={isTeaching ? 'e.g. Senior Teacher' : 'e.g. Bursar'}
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
              <label className="block text-xs font-semibold mb-1">Employment Status</label>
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
                placeholder="e.g. B.Ed Mathematics, M.Sc"
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingHr}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingHr ? 'Saving…' : 'Save HR Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

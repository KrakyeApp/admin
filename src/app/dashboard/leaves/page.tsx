'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import { CalendarOff, Check, Plus, Search, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { DatePicker } from '@/components/date-picker';
import {
  ApiClientError,
  createLeaveRequest,
  getLeaveRequests,
  getMembers,
  updateLeaveStatus,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
  type SchoolMember,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';
import { TableSkeleton } from '@/components/loading-states';

const STATUS_BADGE: Record<LeaveStatus, string> = {
  pending: 'bg-amber-50 text-amber-700',
  approved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-rose-50 text-rose-700',
};

export default function LeavesPage() {
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [teacherUserId, setTeacherUserId] = useState('');
  const [leaveType, setLeaveType] = useState<LeaveType>('annual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [lRes, tRes] = await Promise.all([
        getLeaveRequests(token),
        getMembers(token, 'teacher'),
      ]);
      setLeaves(lRes.leaves);
      setTeachers(tRes.members);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load leave requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const filteredLeaves = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return leaves;
    return leaves.filter((l) => {
      const t = typeof l.teacherUserId === 'object' ? l.teacherUserId : null;
      const teacherName = t ? `${t.firstName} ${t.lastName}`.toLowerCase() : String(l.teacherUserId).toLowerCase();
      return (
        teacherName.includes(query) ||
        l.leaveType.toLowerCase().includes(query) ||
        l.status.toLowerCase().includes(query) ||
        l.reason.toLowerCase().includes(query)
      );
    });
  }, [leaves, searchQuery]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !teacherUserId || !startDate || !endDate || !reason.trim()) return;
    setError(null);
    try {
      await createLeaveRequest(token, {
        teacherUserId,
        leaveType,
        startDate,
        endDate,
        reason: reason.trim(),
      });
      setTeacherUserId('');
      setStartDate('');
      setEndDate('');
      setReason('');
      setShowForm(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to submit leave');
    }
  }

  async function handleDecision(id: string, status: LeaveStatus) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await updateLeaveStatus(token, id, status);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update leave');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <CalendarOff className="w-3.5 h-3.5" />
              Staff Leave Management
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Leave Requests</h1>
            <p className="text-sm text-white/80">
              Review, approve, or log staff leave requests across the school.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold cursor-pointer self-start sm:self-auto transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Leave Request
          </button>
        </div>

  <BrandBannerIllustration />
</div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-leave-modal-title"
          onClick={() => setShowForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="new-leave-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  New Leave Request
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Submit a leave request for a staff member.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Teacher</label>
                <StyledSelect
                  required
                  value={teacherUserId}
                  onChange={(e) => setTeacherUserId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Choose teacher...</option>
                  {teachers.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.firstName} {t.lastName}
                    </option>
                  ))}
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Type</label>
                <StyledSelect
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="annual">Annual</option>
                  <option value="sick">Sick</option>
                  <option value="maternity">Maternity</option>
                  <option value="study">Study</option>
                  <option value="other">Other</option>
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Start Date</label>
                <DatePicker value={startDate} onChange={setStartDate} required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">End Date</label>
                <DatePicker value={endDate} onChange={setEndDate} required />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Reason</label>
                <textarea
                  rows={2}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason for leave..."
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition"
              >
                Submit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold text-[var(--krakye-muted)]">
          {filteredLeaves.length} {filteredLeaves.length === 1 ? 'request' : 'requests'}
        </p>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--krakye-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search staff, type, status..."
            className="w-full rounded-full border border-[var(--krakye-border)] bg-white pl-9 pr-4 py-2 text-xs text-[var(--krakye-text)] placeholder:text-[var(--krakye-muted)] focus:outline-none focus:border-[var(--krakye-purple)]"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton label="Loading leave requests..." />
      ) : filteredLeaves.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-3">
          <CalendarOff className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
          <p className="text-sm font-bold text-[var(--krakye-text)]">
            {searchQuery.trim() ? 'No matching leave requests found' : 'No leave requests yet'}
          </p>
          <p className="text-xs text-[var(--krakye-muted)]">
            {searchQuery.trim()
              ? 'Try searching with a different staff name, type, status, or reason.'
              : 'Submit a leave request for a staff member when needed.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="w-12 px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">Staff</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Dates</th>
                  <th className="px-4 py-3 font-semibold">Reason</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredLeaves.map((l, index) => {
                  const t = typeof l.teacherUserId === 'object' ? l.teacherUserId : null;
                  return (
                    <tr key={l._id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3 text-xs font-medium text-[var(--krakye-muted)] whitespace-nowrap">
                        {index + 1}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {t ? (
                          <Link
                            href={`/dashboard/people/teachers/${t._id}`}
                            className="inline-flex items-center gap-2.5 group"
                          >
                            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
                              {t.photoUrl ? (
                                <Image
                                  src={t.photoUrl}
                                  alt={`${t.firstName} ${t.lastName}`}
                                  fill
                                  unoptimized={!canOptimizeImage(t.photoUrl)}
                                  sizes="32px"
                                  className="object-cover"
                                />
                              ) : (
                                `${t.firstName[0] ?? ''}${t.lastName[0] ?? ''}`.toUpperCase()
                              )}
                            </span>
                            <span className="font-semibold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)]">
                              {t.firstName} {t.lastName}
                            </span>
                          </Link>
                        ) : (
                          <span className="font-semibold text-[var(--krakye-text)]">
                            {String(l.teacherUserId)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-semibold capitalize">
                          {l.leaveType}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {new Date(l.startDate).toLocaleDateString()} –{' '}
                        {new Date(l.endDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] max-w-xs truncate">
                        {l.reason}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${STATUS_BADGE[l.status]}`}
                        >
                          {l.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {l.status === 'pending' ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDecision(l._id, 'approved')}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold cursor-pointer transition"
                            >
                              <Check className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDecision(l._id, 'rejected')}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer transition"
                            >
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--krakye-muted)]">—</span>
                        )}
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

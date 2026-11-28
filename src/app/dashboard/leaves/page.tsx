'use client';

import { CalendarOff, Check, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
      setError(err instanceof ApiClientError ? err.message : 'Failed to submit leave');
    }
  }

  async function handleDecision(id: string, status: LeaveStatus) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await updateLeaveStatus(token, id, status);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update leave');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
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
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[var(--krakye-purple)] text-xs font-bold cursor-pointer self-start sm:self-auto"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? 'Close' : 'New Leave Request'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Teacher</label>
            <select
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
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Type</label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveType)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="annual">Annual</option>
              <option value="sick">Sick</option>
              <option value="maternity">Maternity</option>
              <option value="study">Study</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Start Date</label>
            <DatePicker value={startDate} onChange={setStartDate} required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">End Date</label>
            <DatePicker value={endDate} onChange={setEndDate} required />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-semibold mb-1">Reason</label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for leave..."
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Submit
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-40 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      ) : leaves.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-3">
          <CalendarOff className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
          <p className="text-sm font-bold text-[var(--krakye-text)]">No leave requests yet</p>
          <p className="text-xs text-[var(--krakye-muted)]">
            Submit a leave request for a staff member when needed.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-gray-100">
          {leaves.map((l) => {
            const t = typeof l.teacherUserId === 'object' ? l.teacherUserId : null;
            return (
              <div key={l._id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {t ? (
                      <Link
                        href={`/dashboard/people/teachers/${t._id}`}
                        className="text-sm font-bold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)]"
                      >
                        {t.firstName} {t.lastName}
                      </Link>
                    ) : (
                      <span className="text-sm font-bold">{String(l.teacherUserId)}</span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold capitalize">
                      {l.leaveType}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${STATUS_BADGE[l.status]}`}
                    >
                      {l.status}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {new Date(l.startDate).toLocaleDateString()} –{' '}
                    {new Date(l.endDate).toLocaleDateString()} · {l.reason}
                  </p>
                </div>

                {l.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDecision(l._id, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision(l._id, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

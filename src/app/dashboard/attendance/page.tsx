'use client';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { StudentAttendanceTab, TeacherAttendanceTab } from '@/components/attendance/attendance-panels';
import { ClassRegistersPanel } from '@/components/attendance/class-registers-panel';
import { CalendarCheck, GraduationCap, Users } from 'lucide-react';
import { Suspense, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { usePeriod } from '@/lib/period-context';

type Tab = 'students' | 'teachers';

export default function AttendancePage() {
  return (
    <Suspense fallback={null}>
      <AttendanceContent />
    </Suspense>
  );
}

function AttendanceContent() {
  const params = useSearchParams();
  // The dashboard's attendance card links here with ?tab=teachers when it was showing teachers.
  const [activeTab, setActiveTab] = useState<Tab>(params.get('tab') === 'teachers' ? 'teachers' : 'students');
  const { year, term, isCurrent } = usePeriod();
  // A link from a class page opens on that class and date.
  const [linkedClassId, setLinkedClassId] = useState(() => params.get('classId') ?? undefined);
  const [linkedDate, setLinkedDate] = useState(() => {
    const date = params.get('date');
    return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  });
  const registerRef = useRef<HTMLDivElement>(null);

  const openClassRegister = (classSectionId: string, date: string) => {
    setLinkedClassId(classSectionId);
    setLinkedDate(date);
    registerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
              <CalendarCheck className="w-3.5 h-3.5" />
              Daily Roll Call
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Attendance</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Track daily attendance for students by class session and teaching staff.
            </p>
          </div>
        </div>

        <BrandBannerIllustration />
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center justify-end gap-2 border-b border-[var(--krakye-border)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('students')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
            activeTab === 'students'
              ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
              : 'bg-white text-[var(--krakye-muted)] border border-[var(--krakye-border)] hover:text-[var(--krakye-text)]'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          Students
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('teachers')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
            activeTab === 'teachers'
              ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
              : 'bg-white text-[var(--krakye-muted)] border border-[var(--krakye-border)] hover:text-[var(--krakye-text)]'
          }`}
        >
          <Users className="w-4 h-4" />
          Teachers
        </button>
      </div>

      {/* Day by day registers belong to the term in session; other terms show their records below. */}
      {activeTab === 'students' && isCurrent ? <ClassRegistersPanel onOpenClass={openClassRegister} /> : null}

      <div ref={registerRef} className="scroll-mt-4" />
      {activeTab === 'students' ? (
        <StudentAttendanceTab
          academicYear={year}
          selectedTerm={term}
          isCurrentTerm={isCurrent}
          initialClassId={linkedClassId}
          initialDate={linkedDate}
        />
      ) : (
        <TeacherAttendanceTab academicYear={year} selectedTerm={term} isCurrentTerm={isCurrent} />
      )}
    </div>
  );
}

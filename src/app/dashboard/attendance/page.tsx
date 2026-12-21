'use client';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { StudentAttendanceTab, TeacherAttendanceTab } from '@/components/attendance/attendance-panels';
import { ClassRegistersPanel } from '@/components/attendance/class-registers-panel';
import { CalendarCheck, GraduationCap, Users } from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getAcademicYears, getTerms, type AcademicYear, type Term } from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type Tab = 'students' | 'teachers';

export default function AttendancePage() {
  return (
    <Suspense fallback={null}>
      <AttendanceContent />
    </Suspense>
  );
}

function AttendanceContent() {
  // The dashboard's attendance card links here with ?tab=teachers when it was showing teachers.
  const linkedTab = useSearchParams().get('tab');
  const [activeTab, setActiveTab] = useState<Tab>(linkedTab === 'teachers' ? 'teachers' : 'students');
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [selectedTermId, setSelectedTermId] = useState('all');
  const [linkedClassId, setLinkedClassId] = useState<string | undefined>();
  const [linkedDate, setLinkedDate] = useState<string | undefined>();
  const registerRef = useRef<HTMLDivElement>(null);

  const openClassRegister = (classSectionId: string, date: string) => {
    setLinkedClassId(classSectionId);
    setLinkedDate(date);
    registerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const selectedYear = years.find((year) => year._id === selectedYearId);
  const yearTerms = useMemo(
    () => terms.filter((t) => t.academicYearId === selectedYearId),
    [terms, selectedYearId],
  );
  const selectedTerm = yearTerms.find((t) => t._id === selectedTermId);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.all([getAcademicYears(token), getTerms(token)])
      .then(([{ academicYears }, { terms: allTerms }]) => {
        setYears(academicYears);
        setTerms(allTerms);
        const params =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const paramYearId = params?.get('yearId') ?? null;
        // A link from a class page opens on that class and date.
        setLinkedClassId(params?.get('classId') ?? undefined);
        const paramDate = params?.get('date');
        if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) setLinkedDate(paramDate);
        const matched = paramYearId
          ? academicYears.find((y) => y._id === paramYearId)
          : undefined;
        const currentYear =
          matched ?? academicYears.find((y) => y.isCurrent) ?? academicYears[0];
        if (currentYear) {
          setSelectedYearId(currentYear._id);
          const matchingTerms = allTerms.filter(
            (t) => t.academicYearId === currentYear._id,
          );
          const currentTerm =
            matchingTerms.find((t) => t.isCurrent) ?? matchingTerms[0];
          if (currentTerm) setSelectedTermId(currentTerm._id);
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectYear = (nextYearId: string) => {
    setSelectedYearId(nextYearId);
    const matchingTerms = terms.filter((t) => t.academicYearId === nextYearId);
    const currentTerm = matchingTerms.find((t) => t.isCurrent) ?? matchingTerms[0];
    setSelectedTermId(currentTerm?._id ?? 'all');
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

      {activeTab === 'students' ? <ClassRegistersPanel onOpenClass={openClassRegister} /> : null}

      <div ref={registerRef} className="scroll-mt-4" />
      {activeTab === 'students' ? (
        <StudentAttendanceTab
          years={years}
          selectedYearId={selectedYearId}
          onSelectYear={handleSelectYear}
          yearTerms={yearTerms}
          selectedTermId={selectedTermId}
          onSelectTerm={setSelectedTermId}
          academicYear={selectedYear}
          selectedTerm={selectedTerm}
          initialClassId={linkedClassId}
          initialDate={linkedDate}
        />
      ) : (
        <TeacherAttendanceTab
          years={years}
          selectedYearId={selectedYearId}
          onSelectYear={handleSelectYear}
          yearTerms={yearTerms}
          selectedTermId={selectedTermId}
          onSelectTerm={setSelectedTermId}
          academicYear={selectedYear}
          selectedTerm={selectedTerm}
        />
      )}
    </div>
  );
}

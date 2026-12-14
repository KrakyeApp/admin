'use client';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { ModuleColorIcon } from '@/components/module-icons';

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  CreditCard,
  Layers,
  LifeBuoy,
  Loader2,
  Lock,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAdmin } from '@/lib/admin-context';
import {
  ApiClientError,
  getBillingPlans,
  managesBilling,
  getModules,
  updateSchoolModules,
  type ModuleDefinition,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';

interface ModuleShowcaseMeta {
  icon: typeof Layers;
  bannerImage: string;
  gradient: string;
  tagline: string;
  highlights: string[];
  workflowNote: string;
}

const MODULE_META: Record<string, ModuleShowcaseMeta> = {
  directory: {
    icon: Users,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-[#5E17EB] to-[#7C3AED]',
    tagline: 'Centralized school structure, staff, students, and parent profiles.',
    highlights: [
      'Manage academic years, terms, grade levels, classes, and subjects',
      'Maintain student profiles with system-generated IDs and photos',
      'Onboard teachers and parents with frictionless first-login setup',
    ],
    workflowNote: 'Core foundation required by all other Krakye modules.',
  },
  admissions: {
    icon: UserCheck,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-violet-600 to-indigo-600',
    tagline: 'Seamless student placement, class rosters, and transfers per year.',
    highlights: [
      'Enroll students into specific class sections for each academic year',
      'Track pending, enrolled, transferred, and graduated statuses',
      'Auto-populate class rosters for attendance, fees, and assessments',
    ],
    workflowNote: 'Unlocks class-based workflows across Attendance and Assessments.',
  },
  attendance: {
    icon: CalendarCheck,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-purple-600 to-fuchsia-600',
    tagline: 'Fast daily roll call for students and teaching staff.',
    highlights: [
      'Mark student attendance by class and session (Full Day, Morning, Afternoon)',
      'Track teacher daily check-in times and attendance summaries',
      'Parents see real-time attendance records for their own children',
    ],
    workflowNote: 'Works with Admissions rosters so teachers only see enrolled students.',
  },
  fees: {
    icon: CreditCard,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-indigo-600 to-purple-600',
    tagline: 'Flexible fee items, automated invoicing, waivers, and receipts.',
    highlights: [
      'Create grade-level tuition, school-wide PTA levies, or individual charges',
      'Publish & bulk-bill enrolled students in one click without duplicates',
      'Apply scholarships/waivers and record cash, MoMo, or bank payments',
    ],
    workflowNote: 'Gives parents transparent balance and receipt visibility.',
  },
  academics: {
    icon: BookOpen,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-[#5E17EB] to-blue-600',
    tagline: 'Assessments, bulk grade entry, and termly report cards.',
    highlights: [
      'Every subject comes with a Mid-Term and End of Term Exam; add class tests, quizzes and assignments',
      'Enter scores for an entire class with automatic percentage & letter grades',
      'Generate grouped subject report cards per student and term',
    ],
    workflowNote: 'Teachers can enter grades directly for their assigned classes.',
  },
  library: {
    icon: BookOpen,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-slate-600 to-slate-800',
    tagline: 'Catalog books, track student borrowing, and manage returns.',
    highlights: [
      'Maintain a searchable school library book inventory',
      'Issue and return books for students and staff',
      'Track due dates and overdue items per term',
    ],
    workflowNote: 'Planned module — reserved in your catalog for upcoming release.',
  },
  clubs: {
    icon: Sparkles,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-slate-600 to-indigo-800',
    tagline: 'Organize student clubs, societies, patrons, and co-curricular life.',
    highlights: [
      'Create school clubs and assign teacher patrons',
      'Enroll students into societies each academic year',
      'Track club activities and participation',
    ],
    workflowNote: 'Planned module — reserved in your catalog for upcoming release.',
  },
  shop: {
    icon: CreditCard,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-slate-600 to-purple-800',
    tagline: 'Manage school uniforms, books, stationery, and student purchases.',
    highlights: [
      'Track school store items, sizes, and stock levels',
      'Record uniform and textbook purchases for students',
      'Link store receipts with parent billing history',
    ],
    workflowNote: 'Planned module — reserved in your catalog for upcoming release.',
  },
  hostels: {
    icon: Layers,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-slate-600 to-violet-900',
    tagline: 'Manage boarding houses, dormitories, beds, and housemasters.',
    highlights: [
      'Configure boarding halls, rooms, and bed capacity',
      'Assign boarding students to houses and rooms per year',
      'Assign housemasters and track hall occupancy',
    ],
    workflowNote: 'Planned module — reserved in your catalog for upcoming release.',
  },
  leaves: {
    icon: CalendarCheck,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-slate-600 to-teal-800',
    tagline: 'Staff leave requests, approval workflows, and leave balances.',
    highlights: [
      'Teachers submit sick, annual, or study leave requests online',
      'Administrators approve or decline requests with leave balance tracking',
      'Track relief coverage and leave history per academic year',
    ],
    workflowNote: 'Planned module — reserved in your catalog for upcoming release.',
  },
  hr: {
    icon: UserCheck,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-slate-600 to-purple-900',
    tagline: 'Employment contracts, qualifications, appraisals, and staff records.',
    highlights: [
      'Track employment type, contract dates, department, and designation',
      'Record academic qualifications, licences, and professional training',
      'Manage classroom observations and performance appraisals',
    ],
    workflowNote: 'Planned module — reserved in your catalog for upcoming release.',
  },
  documents: {
    icon: BookOpen,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-slate-600 to-blue-900',
    tagline: 'Secure document repository for students, teachers, and school files.',
    highlights: [
      'Store birth certificates, transcripts, contracts, and CVs',
      'Track upload dates, categories, and verification status',
      'Role-based access control for sensitive staff and student files',
    ],
    workflowNote: 'Planned module — reserved in your catalog for upcoming release.',
  },
  support: {
    icon: LifeBuoy,
    bannerImage: '/images/brand/krakye-pattern.png',
    gradient: 'from-slate-600 to-indigo-900',
    tagline: 'School helpdesk, support tickets, and issue resolution.',
    highlights: [
      'Submit and track support tickets from admins, teachers, and parents',
      'Categorize issues and monitor resolution status',
      'Direct helpdesk escalation and knowledge base access',
    ],
    workflowNote: 'Planned module — reserved in your catalog for upcoming release.',
  },
};

const MODULE_ICON_BG: Record<string, string> = {
  directory: 'bg-purple-50',
  admissions: 'bg-emerald-50',
  attendance: 'bg-indigo-50',
  fees: 'bg-amber-50',
  academics: 'bg-violet-50',
  library: 'bg-red-50',
  clubs: 'bg-amber-50',
  shop: 'bg-pink-50',
  hostels: 'bg-indigo-50',
  leaves: 'bg-teal-50',
  hr: 'bg-sky-50',
  documents: 'bg-orange-50',
  support: 'bg-rose-50',
  timetable: 'bg-blue-50',
  messaging: 'bg-purple-50',
};

function getModuleMeta(key: string): ModuleShowcaseMeta {
  return (
    MODULE_META[key] ?? {
      icon: Layers,
      bannerImage: '/images/brand/krakye-pattern.png',
      gradient: 'from-[#5E17EB] to-[#7C3AED]',
      tagline: 'Extend your school workspace with specialized tools.',
      highlights: [
        'Seamless integration with your Krakye school workspace',
        'Role-based permissions for admins, teachers, and parents',
      ],
      workflowNote: 'Updates your sidebar and mobile apps automatically.',
    }
  );
}

export default function ModulesPage() {
  const { bootstrap, refreshBootstrap } = useAdmin();
  const [allModules, setAllModules] = useState<ModuleDefinition[]>([]);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [moduleError, setModuleError] = useState<string | null>(null);
  // Modules included in the cheapest plan; anything else is tagged "Pro".
  const [basePlanModules, setBasePlanModules] = useState<string[] | null>(null);

  // Showcase modal state
  const [selectedModule, setSelectedModule] = useState<ModuleDefinition | null>(null);
  const [modalStep, setModalStep] = useState(0);

  useEffect(() => {
    getModules()
      .then((res) => setAllModules(res.modules))
      .catch(() => {
        setModuleError('Unable to load available modules.');
      });
    getBillingPlans()
      .then((res) => {
        const cheapest = [...res.plans].sort((a, b) => a.priceGhs - b.priceGhs)[0];
        if (cheapest) setBasePlanModules(cheapest.modules);
      })
      .catch(() => {
        // Plan tags are a hint only; the API still enforces plan limits.
      });
  }, []);

  if (!bootstrap) return null;

  const subscription = bootstrap.subscription;
  const lockedModules = bootstrap.school.lockedModules ?? [];
  const isLocked = (key: string) =>
    Boolean(subscription && !subscription.entitledModules.includes(key));
  const isProOnly = (key: string) => Boolean(basePlanModules && !basePlanModules.includes(key));

  const enabledCount = allModules.filter((m) =>
    bootstrap.school.enabledModules.includes(m.key),
  ).length;

  function openShowcase(mod: ModuleDefinition) {
    setModuleError(null);
    setSelectedModule(mod);
    setModalStep(0);
  }

  async function handleToggleModule(mod: ModuleDefinition) {
    if (!bootstrap || mod.isCore || savingKey) return;
    const token = getAccessToken();
    if (!token) return;

    setModuleError(null);
    setSavingKey(mod.key);

    // Keep modules that are on but locked by the plan, so they return after an upgrade.
    const current = new Set([...bootstrap.school.enabledModules, ...lockedModules]);
    if (current.has(mod.key)) {
      current.delete(mod.key);
      for (const other of allModules) {
        if (other.dependencies.includes(mod.key)) {
          current.delete(other.key);
        }
      }
    } else {
      current.add(mod.key);
      for (const dep of mod.dependencies) {
        current.add(dep);
      }
    }

    try {
      await updateSchoolModules(token, Array.from(current));
      await refreshBootstrap();
      setSelectedModule(null);
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(err.message);
      } else {
        toast.error('Failed to update modules.');
      }
    } finally {
      setSavingKey(null);
    }
  }

  const selectedMeta = selectedModule ? getModuleMeta(selectedModule.key) : null;
  const selectedEnabled = selectedModule
    ? bootstrap.school.enabledModules.includes(selectedModule.key)
    : false;
  const selectedLocked = selectedModule
    ? !selectedModule.comingSoon && isLocked(selectedModule.key)
    : false;

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
<div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                Workspace Modules
              </span>
              {allModules.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {enabledCount} / {allModules.length} Enabled
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Modules</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Explore and customize modules for{' '}
              <span className="font-semibold text-white">{bootstrap.school.name}</span>. Your
              sidebar and mobile apps update automatically.
            </p>
          </div>
        </div>

  <BrandBannerIllustration />
</div>

      {moduleError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {moduleError}
        </div>
      )}

      {/* Compact Icon-Tile Module Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
        {allModules.map((mod) => {
          const enabled = bootstrap.school.enabledModules.includes(mod.key);
          const locked = !mod.comingSoon && isLocked(mod.key);
          const iconBg = MODULE_ICON_BG[mod.key] ?? 'bg-purple-50';

          return (
            <button
              key={mod.key}
              type="button"
              onClick={() => openShowcase(mod)}
              className={`group relative rounded-3xl bg-white border p-5 flex flex-col items-center text-center gap-3 transition-all duration-200 cursor-pointer ${
                locked
                  ? 'border-gray-200/60 hover:border-[var(--krakye-purple)] hover:shadow-sm'
                  : mod.comingSoon
                  ? 'border-gray-200/60 opacity-85 hover:opacity-100 hover:border-gray-300 hover:shadow-sm'
                  : enabled
                    ? 'border-[var(--krakye-purple)]/30 hover:border-[var(--krakye-purple)] hover:shadow-md'
                    : 'border-gray-200/75 hover:border-[var(--krakye-purple)] hover:shadow-md'
              }`}
            >
              {isProOnly(mod.key) && !mod.comingSoon && (
                <span className="absolute right-3 top-3 rounded-full bg-[var(--krakye-tint)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--krakye-purple)]">
                  Pro
                </span>
              )}
              <div
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-transform duration-200 group-hover:scale-105 shadow-xs ${
                  mod.comingSoon || locked ? 'bg-gray-100 grayscale opacity-70' : iconBg
                }`}
              >
                <ModuleColorIcon moduleKey={mod.key} className="w-8 h-8" />
              </div>

              <div className="space-y-1.5 min-w-0 w-full">
                <p className="text-xs font-bold text-gray-900 line-clamp-2 leading-snug">
                  {mod.name}
                </p>

                {mod.isCore ? (
                  <span className="inline-block px-2 py-0.5 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold">
                    Core
                  </span>
                ) : mod.comingSoon ? (
                  <span className="inline-block px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold">
                    Coming Soon
                  </span>
                ) : locked ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold">
                    <Lock className="w-2.5 h-2.5" />
                    Upgrade to use
                  </span>
                ) : enabled ? (
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                    Enabled
                  </span>
                ) : (
                  <span className="inline-block px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 text-[10px] font-semibold">
                    Available
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Multi-Step Module Showcase Modal */}
      {selectedModule && selectedMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl overflow-hidden shadow-2xl border border-purple-100">
            {/* Visual Banner */}
            <div className={`relative h-40 bg-gradient-to-r ${selectedMeta.gradient} p-6 flex flex-col justify-between`}>
              <img
                src={selectedMeta.bannerImage}
                alt=""
                className="absolute inset-0 w-full h-full object-cover object-right opacity-[0.16]"
              />
              <div className="relative z-10 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                  {selectedModule.isCore
                    ? 'Core Module'
                    : selectedModule.comingSoon
                      ? 'Unavailable · Coming Soon'
                      : selectedLocked
                        ? 'Included in Pro'
                        : selectedEnabled
                        ? 'Active in School'
                        : 'Optional Module'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedModule(null)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative z-10 flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-white/95 flex items-center justify-center shadow-md shrink-0">
                  <ModuleColorIcon moduleKey={selectedModule.key} className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">
                    {selectedModule.name}
                  </h2>
                  <p className="text-xs text-white/85">{selectedMeta.tagline}</p>
                </div>
              </div>
            </div>

            {/* Step Content */}
            <div className="p-6 space-y-5">
              {/* Step Indicator */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {['Overview', 'Key Features', 'Access & Setup'].map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setModalStep(idx)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                        modalStep === idx
                          ? 'bg-[var(--krakye-tint)] text-[var(--krakye-purple)]'
                          : 'text-gray-400 hover:text-gray-600'
                      }`}
                    >
                      {idx + 1}. {label}
                    </button>
                  ))}
                </div>
              </div>

              {modalStep === 0 && (
                <div className="space-y-3 min-h-[120px]">
                  <p className="text-sm text-gray-700 leading-relaxed">
                    {selectedModule.description}
                  </p>
                  <div className="rounded-2xl bg-[var(--krakye-tint)]/60 border border-purple-100 p-3.5 text-xs text-[var(--krakye-purple)] font-medium">
                    {selectedMeta.workflowNote}
                  </div>
                </div>
              )}

              {modalStep === 1 && (
                <div className="space-y-2.5 min-h-[120px]">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
                    What you can do
                  </p>
                  <ul className="space-y-2">
                    {selectedMeta.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-xs text-gray-700">
                        <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3" />
                        </span>
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {modalStep === 2 && (
                <div className="space-y-3 min-h-[120px]">
                  <div>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                      Available on Apps
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedModule.apps.map((app) => (
                        <span
                          key={app}
                          className="px-3 py-1 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-semibold capitalize"
                        >
                          {app} App
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1.5">
                      Dependencies
                    </p>
                    <p className="text-xs text-gray-600">
                      {selectedModule.dependencies.length > 0
                        ? `Enabling this module also ensures ${selectedModule.dependencies.join(', ')} is active.`
                        : 'No extra dependencies required.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Footer Navigation & CTA */}
              <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {modalStep > 0 && (
                    <button
                      type="button"
                      onClick={() => setModalStep((s) => s - 1)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-semibold text-gray-600 hover:bg-gray-100 transition cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {modalStep < 2 ? (
                    <button
                      type="button"
                      onClick={() => setModalStep((s) => s + 1)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold transition cursor-pointer shadow-sm"
                    >
                      Next
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : selectedModule.isCore ? (
                    <span className="px-4 py-2 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold">
                      Core · Always Active
                    </span>
                  ) : selectedModule.comingSoon ? (
                    <span className="px-4 py-2 rounded-xl bg-gray-100 text-gray-500 text-xs font-semibold">
                      Unavailable · Coming Soon
                    </span>
                  ) : selectedLocked ? (
                    managesBilling(bootstrap) ? (
                      <Link
                        href="/dashboard/billing"
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold transition shadow-sm"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Upgrade to Pro
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        Pro Plan · Ask the School Owner
                      </span>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={savingKey === selectedModule.key}
                      onClick={() => void handleToggleModule(selectedModule)}
                      className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold transition cursor-pointer shadow-sm disabled:opacity-60 ${
                        selectedEnabled
                          ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                          : 'bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white'
                      }`}
                    >
                      {savingKey === selectedModule.key && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      {selectedEnabled ? 'Disable Module' : 'Add Module'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

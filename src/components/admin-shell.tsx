'use client';

import {
  Bell,
  BookMarked,
  BookOpen,
  Building2,
  CalendarDays,
  Camera,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  FileCheck2,
  Home,
  Layers,
  LifeBuoy,
  LogOut,
  Megaphone,
  Search,
  ShoppingBag,
  Sparkles,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  CalendarOff,
  Settings,
  ShieldCheck,
  CheckCheck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { SubscriptionBanner } from '@/components/subscription-banner';
import { PANEL_PAGE_MODULES } from '@/lib/admin-access';
import { BootLoader } from '@/components/boot-loader';
import { useAdmin } from '@/lib/admin-context';
import {
  getNotifications,
  globalSearch,
  markNotificationsRead,
  updateSchoolDetails,
  uploadSchoolCrest,
  type GlobalSearchResult,
  type WorkspaceNotification,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

interface SubNavItem {
  label: string;
  href: string;
}

interface NavItem {
  label: string;
  href: string;
  icon: typeof Home;
  moduleKey?: string;
  /** For staff with a role: the module that gives access to this item. */
  accessKey?: string;
  /** Only full administrators see it (school-wide or billing pages). */
  adminOnly?: boolean;
  /** Everyone sees it: staff with a role get their own profile there. */
  everyone?: boolean;
  children?: SubNavItem[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', href: '/dashboard', icon: Home, adminOnly: true },
  {
    label: 'Academics',
    href: '/dashboard/academics-setup',
    icon: CalendarDays,
    accessKey: 'directory',
    children: [
      { label: 'Academic Years', href: '/dashboard/academics-setup' },
      { label: 'Grade Levels', href: '/dashboard/academics-setup/grades' },
      { label: 'Classes', href: '/dashboard/academics-setup/classes' },
      { label: 'Subjects', href: '/dashboard/academics-setup/subjects' },
    ],
  },
  {
    label: 'People',
    href: '/dashboard/people',
    icon: Users,
    accessKey: 'directory',
    children: [
      { label: 'Students', href: '/dashboard/people/students' },
      { label: 'Teachers', href: '/dashboard/people/teachers' },
      { label: 'Parents', href: '/dashboard/people/parents' },
    ],
  },
  { label: 'Admissions', href: '/dashboard/admissions', icon: UserCheck, moduleKey: 'admissions' },
  { label: 'Attendance', href: '/dashboard/attendance', icon: CheckSquare, moduleKey: 'attendance' },
  { label: 'Fees', href: '/dashboard/fees', icon: CreditCard, moduleKey: 'fees' },
  { label: 'Assessment', href: '/dashboard/assessment', icon: BookOpen, moduleKey: 'academics' },
  { label: 'Timetable', href: '/dashboard/timetable', icon: Clock, moduleKey: 'timetable' },
  { label: 'News', href: '/dashboard/news', icon: Megaphone, moduleKey: 'messaging' },
  { label: 'Library', href: '/dashboard/library', icon: BookMarked, moduleKey: 'library' },
  { label: 'Clubs', href: '/dashboard/clubs', icon: Sparkles, moduleKey: 'clubs' },
  { label: 'Hostels', href: '/dashboard/hostels', icon: Building2, moduleKey: 'hostels' },
  { label: 'Leaves', href: '/dashboard/leaves', icon: CalendarOff, moduleKey: 'leaves' },
  { label: 'HR & Staff', href: '/dashboard/hr', icon: UserCog, moduleKey: 'hr' },
  { label: 'Documents', href: '/dashboard/documents', icon: FileCheck2, moduleKey: 'documents' },
  { label: 'School Shop', href: '/dashboard/shop', icon: ShoppingBag, moduleKey: 'shop' },
  { label: 'Support', href: '/dashboard/support', icon: LifeBuoy, moduleKey: 'support' },
  { label: 'Users & Roles', href: '/dashboard/users', icon: ShieldCheck, adminOnly: true },
  { label: 'Modules', href: '/dashboard/modules', icon: Layers, adminOnly: true },
  { label: 'Billing', href: '/dashboard/billing', icon: Wallet, adminOnly: true },
  { label: 'Settings', href: '/dashboard/settings', icon: Settings, everyone: true },
];

/** The nav a member sees: everything for administrators, only their role's modules otherwise. */
function navFor(bootstrap: NonNullable<ReturnType<typeof useAdmin>['bootstrap']>): NavItem[] {
  const enabledSet = new Set(bootstrap.school.enabledModules);
  const isFullAdmin = bootstrap.user.role === 'school_admin';
  const granted = new Set((bootstrap.access?.modules ?? []).map((grant) => grant.module));
  return NAV_ITEMS.filter((item) => {
    if (item.moduleKey && !enabledSet.has(item.moduleKey)) return false;
    if (isFullAdmin || item.everyone) return true;
    if (item.adminOnly) return false;
    const key = item.accessKey ?? item.moduleKey;
    return Boolean(key && granted.has(key));
  });
}

/** Whether a staff member with a role may open this page. */
function canOpenPage(bootstrap: NonNullable<ReturnType<typeof useAdmin>['bootstrap']>, pathname: string): boolean {
  if (bootstrap.user.role === 'school_admin') return true;
  if (pathname === '/dashboard/settings') return true;
  const granted = new Set((bootstrap.access?.modules ?? []).map((grant) => grant.module));
  const match = Object.keys(PANEL_PAGE_MODULES).find(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return Boolean(match && granted.has(PANEL_PAGE_MODULES[match]));
}

function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { bootstrap, loading, refreshBootstrap, signOut } = useAdmin();
  const [collapsed, setCollapsed] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [crestModalOpen, setCrestModalOpen] = useState(false);
  const [uploadingCrest, setUploadingCrest] = useState(false);
  const crestInputRef = useRef<HTMLInputElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  // Global search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Notifications state
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const notificationsRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoadingNotifications(true);
    try {
      const res = await getNotifications(token);
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore background fetch failure
    } finally {
      setLoadingNotifications(false);
    }
  }, []);

  useEffect(() => {
    if (bootstrap) {
      void Promise.resolve().then(() => loadNotifications());
    }
  }, [bootstrap, loadNotifications]);

  // Staff with a role land on (and stay within) their own modules.
  useEffect(() => {
    if (!bootstrap || canOpenPage(bootstrap, pathname)) return;
    const first = navFor(bootstrap)[0];
    router.replace(first ? (first.children?.[0]?.href ?? first.href) : '/dashboard/settings?tab=profile');
  }, [bootstrap, pathname, router]);

  useEffect(() => {
    Promise.resolve().then(() => {
      setOpenGroup(null);
      setProfileMenuOpen(false);
      setSearchOpen(false);
      setNotificationsOpen(false);
    });
  }, [pathname]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        if (searchQuery.trim().length >= 2) {
          setSearchOpen(true);
        }
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
        setCrestModalOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [searchQuery]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      Promise.resolve().then(() => {
        setSearchResults([]);
        setSearching(false);
      });
      return;
    }

    const token = getAccessToken();
    if (!token) return;

    Promise.resolve().then(() => {
      setSearching(true);
    });
    const timer = setTimeout(() => {
      globalSearch(token, q)
        .then((res) => {
          setSearchResults(res.results);
          setSearchOpen(true);
        })
        .catch(() => {
          setSearchResults([]);
        })
        .finally(() => {
          setSearching(false);
        });
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handleMarkAllRead() {
    const token = getAccessToken();
    if (!token) return;
    try {
      await markNotificationsRead(token);
      setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  }

  async function handleRemoveCrest() {
    const token = getAccessToken();
    if (!token) return;
    setUploadingCrest(true);
    try {
      await updateSchoolDetails(token, { crestUrl: null });
      await refreshBootstrap();
    } catch {
      // ignore
    } finally {
      setUploadingCrest(false);
    }
  }

  async function handleCrestChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const token = getAccessToken();
    if (!token) return;

    setUploadingCrest(true);
    try {
      await uploadSchoolCrest(token, file);
      await refreshBootstrap();
    } catch {
      // ignore or handle silently for now
    } finally {
      setUploadingCrest(false);
    }
  }

  if (loading || !bootstrap) {
    return (
      <BootLoader />
    );
  }

  const isFullAdmin = bootstrap.user.role === 'school_admin';
  const visibleNav = navFor(bootstrap);
  const initials = `${bootstrap.user.firstName[0] ?? ''}${bootstrap.user.lastName[0] ?? ''}`.toUpperCase();
  const formattedSchoolName = toTitleCase(bootstrap.school.name);

  function toggleGroup(label: string, currentlyOpen: boolean) {
    setOpenGroup(currentlyOpen ? '' : label);
  }

  return (
    <div className="min-h-screen flex bg-[var(--krakye-bg)]">
      {/* Left Collapsible Sidebar */}
      <aside
        className={`${
          collapsed ? 'w-20' : 'w-64'
        } krakye-sidebar relative z-40 shrink-0 bg-[#3d0fa8] bg-gradient-to-b from-[#4510b8] to-[#26075f] text-white flex flex-col justify-between pb-5 transition-all duration-200`}
      >
        {/* Edge Collapse Handle (vertical middle, attached to sidebar right edge) */}
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full border border-white/25 bg-[#350c92] shadow-md shadow-black/20 flex items-center justify-center text-white/80 hover:text-white hover:bg-[#4a14c4] hover:border-white/40 transition cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        <div>
          {/* Top School Header (Compact Crest & Name) */}
          <div className="px-3.5 py-3.5 mb-2 border-b border-white/15">
            <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
              <input
                ref={crestInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleCrestChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingCrest}
                onClick={() => setCrestModalOpen(true)}
                title="View school crest"
                className="relative inline-flex items-center justify-center group cursor-pointer disabled:opacity-60 shrink-0"
              >
                {bootstrap.school.crestUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={bootstrap.school.crestUrl}
                    alt={`${formattedSchoolName} crest`}
                    className="w-9 h-9 rounded-full object-contain border-2 border-white/50 bg-white p-0.5"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-white/15 border-2 border-white/40 flex items-center justify-center group-hover:border-white/70 transition">
                    <span className="text-xs font-bold text-white">
                      {uploadingCrest ? '...' : formattedSchoolName[0] ?? 'K'}
                    </span>
                  </div>
                )}
                {!collapsed && (
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white text-[var(--krakye-purple-deep)] border border-[var(--krakye-purple-deep)] flex items-center justify-center shadow-xs opacity-0 group-hover:opacity-100 transition">
                    <Camera className="w-2.5 h-2.5" />
                  </span>
                )}
              </button>

              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p
                    title={formattedSchoolName}
                    className="text-xs font-bold text-white leading-tight truncate"
                  >
                    {formattedSchoolName}
                  </p>
                  <p className="text-[10px] text-white/60 truncate mt-0.5">
                    Code:{' '}
                    <span className="font-semibold text-white">
                      {bootstrap.school.code}
                    </span>
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Navigation */}
          <nav className="space-y-0.5 px-3">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const hasChildren = Boolean(item.children?.length);
              const isSubActive = (href: string) => {
                if (href === '/dashboard/academics-setup') {
                  return (
                    pathname === href ||
                    pathname.startsWith('/dashboard/academics-setup/terms/')
                  );
                }
                return pathname === href || pathname.startsWith(`${href}/`);
              };
              const isGroupActive =
                item.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`) ||
                    Boolean(item.children?.some((child) => isSubActive(child.href)));
              const isOpen = openGroup !== null ? openGroup === item.label : isGroupActive;

              if (hasChildren && !collapsed) {
                return (
                  <div key={item.label} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(item.label, isOpen)}
                      className={`w-full relative flex items-center justify-between px-3 py-1.5 rounded-lg text-[15px] font-medium transition cursor-pointer ${
                        isGroupActive
                          ? 'text-white font-semibold'
                          : 'text-white/70 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={1.8} />
                        <span>{item.label}</span>
                      </span>
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="ml-[18px] pl-3 border-l border-white/15 space-y-px my-0.5">
                        {item.children!.map((sub) => {
                          const subActive = isSubActive(sub.href);
                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              className={`relative block px-3 py-1.5 rounded-lg text-[15px] font-medium transition ${
                                subActive
                                  ? 'bg-white/15 text-white font-semibold'
                                  : 'text-white/65 hover:bg-white/10 hover:text-white'
                              }`}
                            >
                              {subActive && (
                                <span className="absolute -left-[13px] top-1 bottom-1 w-[3px] rounded-full bg-[#f5a623]" />
                              )}
                              {sub.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={collapsed ? item.label : undefined}
                  className={`relative flex items-center ${
                    collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } py-1.5 rounded-lg text-[15px] font-medium transition group ${
                    isGroupActive
                      ? 'bg-white/15 text-white font-semibold'
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {isGroupActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#f5a623]" />
                  )}
                  <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={1.8} />
                  {!collapsed && <span>{item.label}</span>}
                  {collapsed && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-full top-1/2 z-50 ml-4 -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#2b0873] px-3 py-1.5 text-[13px] font-semibold text-white opacity-0 shadow-lg shadow-purple-950/30 transition duration-100 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                    >
                      <span className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 border-b border-l border-white/10 bg-[#2b0873]" />
                      {item.label}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-[var(--krakye-surface)]/80 backdrop-blur-sm border-b border-[var(--krakye-border)]/70 px-6 flex items-center justify-between gap-4 relative z-30">
          <div className="relative w-full max-w-sm" ref={searchRef}>
            <Search className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onFocus={() => {
                if (searchQuery.trim().length >= 2) setSearchOpen(true);
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim().length >= 2) {
                  setSearchOpen(true);
                } else {
                  setSearchOpen(false);
                }
              }}
              placeholder="Search students, staff, classes... (⌘K)"
              className="w-full pl-10 pr-4 py-2 text-xs rounded-full bg-[var(--krakye-bg)] border border-transparent focus:border-[var(--krakye-purple)]/40 focus:bg-white focus:outline-none transition"
            />

            {searchOpen && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[var(--krakye-surface)] border border-[var(--krakye-border)] shadow-xl overflow-hidden z-50">
                {searching ? (
                  <div className="px-4 py-3 text-xs text-[var(--krakye-muted)]">Searching...</div>
                ) : searchResults.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-[var(--krakye-muted)]">
                    No matching records found for &ldquo;{searchQuery.trim()}&rdquo;
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-[var(--krakye-border)]/50">
                    {searchResults.map((item) => (
                      <button
                        key={`${item.type}-${item.id}`}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                          router.push(item.href);
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-[var(--krakye-tint)]/60 flex items-center justify-between gap-3 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--krakye-text)] truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[var(--krakye-muted)] truncate">
                            {item.subtitle}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-semibold capitalize shrink-0">
                          {item.type}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  const next = !notificationsOpen;
                  setNotificationsOpen(next);
                  if (next) void loadNotifications();
                }}
                className="relative w-9 h-9 rounded-full bg-[var(--krakye-bg)] flex items-center justify-center text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] transition cursor-pointer"
              >
                <Bell className="w-4 h-4" strokeWidth={1.8} />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--krakye-purple)] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-[var(--krakye-surface)] border border-[var(--krakye-border)] shadow-xl overflow-hidden z-50">
                  <div className="px-4 py-2.5 border-b border-[var(--krakye-border)]/70 flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--krakye-text)]">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>

                  {loadingNotifications && notifications.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-[var(--krakye-muted)]">
                      Loading notifications...
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-[var(--krakye-muted)]">
                      You&apos;re all caught up!
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-[var(--krakye-border)]/50">
                      {notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            router.push(item.href);
                          }}
                          className={`w-full px-4 py-3 text-left hover:bg-[var(--krakye-tint)]/60 flex items-start gap-2.5 transition cursor-pointer ${
                            item.unread ? 'bg-[var(--krakye-tint)]/30' : ''
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                              !item.unread
                                ? 'bg-transparent'
                                : item.type === 'billing'
                                  ? 'bg-amber-500'
                                  : 'bg-[var(--krakye-purple)]'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[var(--krakye-text)] truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[var(--krakye-muted)] line-clamp-2 mt-0.5">
                              {item.message}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2.5 pl-2 pr-1.5 py-1 rounded-full hover:bg-[var(--krakye-bg)] transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 bg-[var(--krakye-purple)] text-white text-xs font-bold flex items-center justify-center border-2 border-[var(--krakye-purple)]/40">
                  {bootstrap.user.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={bootstrap.user.photoUrl}
                      alt={`${bootstrap.user.firstName} ${bootstrap.user.lastName}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-[var(--krakye-text)]">
                    {bootstrap.user.firstName} {bootstrap.user.lastName}
                  </p>
                  <p className="text-[11px] text-[var(--krakye-muted)]">Admin</p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--krakye-muted)] hidden sm:block" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-[var(--krakye-surface)] border border-[var(--krakye-border)] shadow-lg py-1.5 z-40">
                  <div className="px-3.5 py-2 border-b border-[var(--krakye-border)]/70">
                    <p className="text-xs font-bold text-[var(--krakye-text)] truncate">
                      {bootstrap.user.firstName} {bootstrap.user.lastName}
                    </p>
                    <p className="text-[11px] text-[var(--krakye-muted)] truncate">
                      {bootstrap.user.email}
                    </p>
                  </div>
                  {isFullAdmin && (
                    <Link
                      href="/dashboard/settings?tab=school"
                      onClick={() => setProfileMenuOpen(false)}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)] transition"
                    >
                      <Building2 className="w-3.5 h-3.5 text-[var(--krakye-muted)]" />
                      School Settings
                    </Link>
                  )}
                  {isFullAdmin && (
                    <Link
                      href="/dashboard/settings?tab=payments"
                      onClick={() => setProfileMenuOpen(false)}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)] transition"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-[var(--krakye-muted)]" />
                      Online Payments
                    </Link>
                  )}
                  <Link
                    href="/dashboard/settings?tab=profile"
                    onClick={() => setProfileMenuOpen(false)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)] transition"
                  >
                    <Settings className="w-3.5 h-3.5 text-[var(--krakye-muted)]" />
                    Profile &amp; Security
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      signOut();
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <SubscriptionBanner subscription={bootstrap.subscription} />

        {/* Page Content */}
        <main className="flex-1 p-6 sm:p-8 overflow-y-auto">{children}</main>
      </div>

      {/* School Crest View Modal */}
      {crestModalOpen && (
        <div
          onClick={() => setCrestModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[var(--krakye-surface)] rounded-3xl p-7 sm:p-8 shadow-2xl border border-purple-100 text-center relative"
          >
            <button
              type="button"
              onClick={() => setCrestModalOpen(false)}
              aria-label="Close modal"
              className="absolute right-4 top-4 p-2 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mt-1 flex flex-col items-center">
              {bootstrap.school.crestUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={bootstrap.school.crestUrl}
                  alt={`${formattedSchoolName} crest`}
                  className="w-64 h-64 sm:w-72 sm:h-72 rounded-full object-contain border-2 border-[var(--krakye-purple)]/40 bg-[var(--krakye-tint)]/30 p-3 shadow-md"
                />
              ) : (
                <div className="w-64 h-64 sm:w-72 sm:h-72 rounded-full bg-[var(--krakye-tint)]/60 border-2 border-[var(--krakye-purple)]/40 flex items-center justify-center shadow-md">
                  <span className="text-7xl font-bold text-[var(--krakye-purple)]">
                    {formattedSchoolName[0] ?? 'K'}
                  </span>
                </div>
              )}

              <h2 className="mt-5 text-lg font-bold text-[var(--krakye-text)]">
                {formattedSchoolName}
              </h2>
              <p className="text-xs text-[var(--krakye-muted)] mt-0.5">
                Code: <span className="font-semibold text-[var(--krakye-text)]">{bootstrap.school.code}</span>
              </p>

              {isFullAdmin && (
              <div className="mt-6 flex items-center justify-center gap-2.5 w-full">
                <button
                  type="button"
                  disabled={uploadingCrest}
                  onClick={() => crestInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer shadow-sm shadow-purple-600/20"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {uploadingCrest
                    ? 'Uploading...'
                    : bootstrap.school.crestUrl
                      ? 'Change Crest'
                      : 'Upload Crest'}
                </button>
                {bootstrap.school.crestUrl && (
                  <button
                    type="button"
                    disabled={uploadingCrest}
                    onClick={handleRemoveCrest}
                    className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 transition cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

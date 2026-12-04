'use client';

interface ModuleIconProps {
  moduleKey: string;
  className?: string;
}

export function ModuleColorIcon({ moduleKey, className = 'w-8 h-8' }: ModuleIconProps) {
  switch (moduleKey) {
    case 'directory':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="17" r="6" fill="#7C3AED" />
          <path d="M8 35c0-5.5 4.5-9 10-9s10 3.5 10 9v2H8v-2z" fill="#A78BFA" />
          <circle cx="32" cy="19" r="5" fill="#4F46E5" />
          <path d="M25 35c0-4.2 3.2-7 7-7 4 0 8 2.8 8 7v2H25v-2z" fill="#818CF8" />
        </svg>
      );
    case 'admissions':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="10" y="9" width="28" height="32" rx="5" fill="#10B981" />
          <rect x="17" y="6" width="14" height="6" rx="3" fill="#047857" />
          <rect x="15" y="17" width="18" height="19" rx="3" fill="#ECFDF5" />
          <path
            d="M19 26.5l3.5 3.5 6.5-7"
            stroke="#059669"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'attendance':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="7" y="10" width="34" height="30" rx="6" fill="#EEF2FF" stroke="#6366F1" strokeWidth="2" />
          <path d="M7 16a6 6 0 0 1 6-6h22a6 6 0 0 1 6 6v4H7v-4z" fill="#6366F1" />
          <rect x="15" y="6" width="4" height="7" rx="2" fill="#4338CA" />
          <rect x="29" y="6" width="4" height="7" rx="2" fill="#4338CA" />
          <circle cx="24" cy="29" r="7" fill="#22C55E" />
          <path
            d="M21 29l2.2 2.2 4-4.4"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'fees':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="13" width="36" height="24" rx="5" fill="#F59E0B" />
          <rect x="6" y="19" width="36" height="5" fill="#B45309" />
          <rect x="11" y="28" width="11" height="4" rx="2" fill="#FEF3C7" />
          <circle cx="34" cy="30" r="4" fill="#FDE68A" />
        </svg>
      );
    case 'academics':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M24 10L6 19l18 9 18-9-18-9z" fill="#5E17EB" />
          <path d="M13 24.5V33c0 3.3 4.9 6 11 6s11-2.7 11-6v-8.5L24 30l-11-5.5z" fill="#A78BFA" />
          <path d="M39 20v11" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="39" cy="32.5" r="2.2" fill="#FBBF24" />
        </svg>
      );
    case 'library':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="9" y="11" width="9" height="27" rx="2" fill="#EF4444" />
          <rect x="19" y="8" width="10" height="30" rx="2" fill="#3B82F6" />
          <rect x="30" y="13" width="9" height="25" rx="2" fill="#F59E0B" />
          <rect x="11" y="16" width="5" height="2" rx="1" fill="#FEE2E2" />
          <rect x="21" y="14" width="6" height="2" rx="1" fill="#DBEAFE" />
          <rect x="32" y="18" width="5" height="2" rx="1" fill="#FEF3C7" />
        </svg>
      );
    case 'clubs':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M15 11h18v10a9 9 0 0 1-18 0V11z" fill="#F59E0B" />
          <path d="M15 13h-4a3 3 0 0 0 0 6h4M33 13h4a3 3 0 0 1 0 6h-4" stroke="#D97706" strokeWidth="2.5" />
          <rect x="21" y="29" width="6" height="6" fill="#D97706" />
          <rect x="16" y="35" width="16" height="4" rx="2" fill="#B45309" />
          <path d="M24 14l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5L24 14z" fill="#FEF3C7" />
        </svg>
      );
    case 'shop':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M11 16h26l3 23H8l3-23z" fill="#EC4899" />
          <path d="M17 16v-3a7 7 0 0 1 14 0v3" stroke="#9D174D" strokeWidth="3" strokeLinecap="round" />
          <circle cx="18" cy="23" r="2" fill="#FCE7F3" />
          <circle cx="30" cy="23" r="2" fill="#FCE7F3" />
        </svg>
      );
    case 'hostels':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M8 21L24 9l16 12v18H8V21z" fill="#6366F1" />
          <path d="M6 21l18-13 18 13" stroke="#4338CA" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="20" y="26" width="8" height="13" rx="1.5" fill="#FDE68A" />
          <rect x="13" y="22" width="5" height="5" rx="1" fill="#E0E7FF" />
          <rect x="30" y="22" width="5" height="5" rx="1" fill="#E0E7FF" />
        </svg>
      );
    case 'leaves':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M10 34C10 19 22 10 38 10c0 16-9 28-24 28-1.5 0-2.8-.2-4-.6z" fill="#14B8A6" />
          <path d="M12 36c6-7 13-13 22-18" stroke="#CCFBF1" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'hr':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="15" width="32" height="23" rx="5" fill="#0EA5E9" />
          <path d="M18 15v-3a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3" stroke="#0369A1" strokeWidth="3" />
          <rect x="8" y="22" width="32" height="4" fill="#0284C7" />
          <rect x="21" y="21" width="6" height="6" rx="1.5" fill="#FEF08A" />
        </svg>
      );
    case 'documents':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M7 14a4 4 0 0 1 4-4h8l3 4h15a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V14z" fill="#F97316" />
          <rect x="13" y="20" width="22" height="14" rx="2" fill="#FFF7ED" />
          <rect x="16" y="24" width="12" height="2.2" rx="1" fill="#FB923C" />
          <rect x="16" y="28.5" width="16" height="2.2" rx="1" fill="#FDBA74" />
        </svg>
      );
    case 'support':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="15" stroke="#F43F5E" strokeWidth="6" />
          <circle cx="24" cy="24" r="8" fill="#FFF1F2" />
          <path d="M24 6v7M24 35v7M6 24h7M35 24h7" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'timetable':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="16" fill="#3B82F6" />
          <circle cx="24" cy="24" r="12" fill="#EFF6FF" />
          <path d="M24 16v8l5 3" stroke="#1D4ED8" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'messaging':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M8 13a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5H19l-8 6v-6a5 5 0 0 1-3-4.6V13z" fill="#8B5CF6" />
          <circle cx="18" cy="21" r="2.2" fill="#FFFFFF" />
          <circle cx="24" cy="21" r="2.2" fill="#FFFFFF" />
          <circle cx="30" cy="21" r="2.2" fill="#FFFFFF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="8" width="14" height="14" rx="4" fill="#7C3AED" />
          <rect x="26" y="8" width="14" height="14" rx="4" fill="#EC4899" />
          <rect x="8" y="26" width="14" height="14" rx="4" fill="#10B981" />
          <rect x="26" y="26" width="14" height="14" rx="4" fill="#F59E0B" />
        </svg>
      );
  }
}

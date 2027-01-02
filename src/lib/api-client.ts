import { clearTokens, getRefreshToken, saveTokens } from './auth-storage';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') || 'http://localhost:4000';

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Fired on window whenever the API refuses a request because the subscription lapsed (HTTP 402). */
export const SUBSCRIPTION_REQUIRED_EVENT = 'krakye:subscription-required';

let refreshInFlight: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        clearTokens();
        return null;
      }

      const tokens = (await response.json()) as { accessToken: string; refreshToken: string };
      saveTokens(tokens);
      return tokens.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { accessToken?: string } = {},
): Promise<T> {
  const { accessToken, headers, ...rest } = options;

  const execute = (token?: string) =>
    fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: {
        ...(rest.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });

  let response = await execute(accessToken);

  if (response.status === 401 && accessToken) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      response = await execute(newToken);
    }
  }

  const data = (await response.json().catch(() => ({}))) as T & ApiErrorBody;

  if (!response.ok) {
    if (response.status === 402 && typeof window !== 'undefined') {
      // The school's subscription lapsed: let the shell refresh its status banner.
      window.dispatchEvent(new Event(SUBSCRIPTION_REQUIRED_EVENT));
    }
    throw new ApiClientError(
      response.status,
      data.error?.code || 'REQUEST_FAILED',
      data.error?.message || `Request failed with status ${response.status}`,
      data.error?.details,
    );
  }

  return data;
}

export interface LoginRequest {
  email: string;
  password: string;
  schoolCode?: string;
  /** School Owner signs in with email and password; Staff Member also gives the school code. */
  accountType?: 'owner' | 'staff';
}

/** How a member may use the admin panel (Users & Roles). */
export type AdminPanelAccess = 'full' | 'limited' | 'paused' | 'none';
export type ModuleAccessLevel = 'view' | 'edit';

export interface ModuleGrant {
  module: string;
  access: ModuleAccessLevel;
}

export interface MemberAccess {
  adminPanel: AdminPanelAccess;
  role: { id: string; name: string } | null;
  /** The role's modules while it is in effect; empty for full administrators. */
  modules: ModuleGrant[];
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: 'school_admin' | 'teacher' | 'parent' | 'staff';
  };
  /** Present on login; register-school always makes a full administrator. */
  access?: MemberAccess;
  school: {
    id: string;
    name: string;
    code: string;
    enabledModules: string[];
  };
  accessToken: string;
  refreshToken: string;
}

export interface BootstrapResponse {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone?: string;
    photoUrl?: string;
    role: string;
    permissions: string[];
    /** The root user, who registered the school: the only one who sees and manages billing. */
    isSchoolOwner?: boolean;
  };
  access?: MemberAccess;
  school: {
    id: string;
    name: string;
    code: string;
    slug: string;
    crestUrl?: string;
    /** How parents reach the school, shown in the Parent app. */
    contact?: SchoolContact;
    settings: {
      country?: string;
      timezone: string;
      currency: string;
      academicCalendarType: 'terms' | 'semesters';
      teacherAttendanceStartTime?: string;
      registerRemindersEnabled?: boolean;
      registerReminderTime?: string;
      teacherAttendanceGeofence?: {
        latitude: number;
        longitude: number;
        radiusMeters: number;
      };
    };
    enabledModules: string[];
    /** Modules switched on but not included in the current plan. */
    lockedModules?: string[];
  };
  subscription?: SubscriptionInfo;
  widgets: Array<{
    key: string;
    name: string;
    description: string;
  }>;
}

export interface RegisterSchoolRequest {
  schoolName: string;
  country: string;
  enabledModules?: string[];
  admin: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    phone?: string;
  };
}

export interface ModuleDefinition {
  key: string;
  name: string;
  description: string;
  isCore: boolean;
  defaultEnabled: boolean;
  comingSoon?: boolean;
  dependencies: string[];
  apps: ('admin' | 'teacher' | 'parent')[];
}

export function login(payload: LoginRequest): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function registerSchool(payload: RegisterSchoolRequest): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/v1/auth/register-school', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyEmail(token: string): Promise<{ verified: boolean }> {
  return apiRequest<{ verified: boolean }>('/api/v1/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function resendVerification(email: string): Promise<{ sent: boolean }> {
  return apiRequest<{ sent: boolean }>('/api/v1/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function forgotPassword(email: string, schoolCode?: string): Promise<{ sent: boolean }> {
  return apiRequest<{ sent: boolean }>('/api/v1/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email, ...(schoolCode ? { schoolCode } : {}) }),
  });
}

export function resetPassword(token: string, password: string): Promise<{ reset: boolean }> {
  return apiRequest<{ reset: boolean }>('/api/v1/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export function acceptInvite(
  token: string,
  password: string,
): Promise<{ accepted: boolean; email?: string }> {
  return apiRequest<{ accepted: boolean; email?: string }>('/api/v1/auth/accept-invite', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

// --- Online fee payments ---

export type PayoutAccountType = 'bank' | 'mobile_money';

export interface PayoutAccount {
  id: string;
  /** New online payments go into the active account; exactly one is active while payments are on. */
  active: boolean;
  type: PayoutAccountType;
  bankCode: string;
  bankName: string;
  accountNumberLast4: string;
  accountName: string | null;
  connectedAt: string;
}

export interface OnlinePaymentCharges {
  paystackFeePercent: number;
  commissionPercent: number;
  /** What a parent pays for GHS 1,000 of fees. */
  example: { currency: string; amount: number; serviceCharge: number; total: number };
}

export interface PayoutAccountsResponse {
  accounts: PayoutAccount[];
  /** How many accounts a school may keep. */
  limit: number;
}

export function getPayoutAccounts(
  accessToken: string,
): Promise<PayoutAccountsResponse & { charges: OnlinePaymentCharges }> {
  return apiRequest('/api/v1/fees/online/payout-accounts', { accessToken });
}

export function getPayoutBanks(
  accessToken: string,
  type: PayoutAccountType,
): Promise<{ banks: { name: string; code: string }[] }> {
  return apiRequest(`/api/v1/fees/online/payout-banks?type=${type}`, { accessToken });
}

/** Connects another account. Needs the administrator's password. */
export function addPayoutAccount(
  accessToken: string,
  payload: { type: PayoutAccountType; bankCode: string; accountNumber: string; password: string },
): Promise<PayoutAccountsResponse> {
  return apiRequest('/api/v1/fees/online/payout-accounts', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

/** Makes this the account new online payments go into. Needs the administrator's password. */
export function activatePayoutAccount(
  accessToken: string,
  accountId: string,
  password: string,
): Promise<PayoutAccountsResponse> {
  return apiRequest(`/api/v1/fees/online/payout-accounts/${accountId}/activate`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ password }),
  });
}

/**
 * Removes an account. Needs the administrator's password. The active one can only go when it is
 * the last (online payments then stop).
 */
export function removePayoutAccount(accessToken: string, accountId: string, password: string): Promise<PayoutAccountsResponse> {
  return apiRequest(`/api/v1/fees/online/payout-accounts/${accountId}`, {
    method: 'DELETE',
    accessToken,
    body: JSON.stringify({ password }),
  });
}

// --- Users & Roles ---

export type StaffType = 'teaching' | 'non_teaching';
/** 'none' = no admin panel, 'admin' = Administrator, otherwise a role id. */
export type AccessChoice = 'none' | 'admin' | (string & {});

export interface AssignableModule {
  key: string;
  name: string;
  description: string;
  /** Switched on for the school (and in its plan). */
  enabled: boolean;
}

export interface AccessRole {
  id: string;
  name: string;
  description: string | null;
  modules: ModuleGrant[];
  memberCount: number;
}

export interface StaffPerson {
  membershipId: string;
  userId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  photoUrl: string | null;
  staffType: StaffType | null;
  isAdministrator: boolean;
  accessRole: { id: string; name: string } | null;
  status: 'active' | 'invited' | 'suspended';
  invitePending: boolean;
}

export interface AccessRoleInput {
  name: string;
  description?: string | null;
  modules: ModuleGrant[];
}

export interface CreateStaffPersonInput {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  staffType: StaffType;
  access: AccessChoice;
  sendInvite?: boolean;
}

export function getAssignableModules(accessToken: string): Promise<{ modules: AssignableModule[] }> {
  return apiRequest('/api/v1/access/modules', { accessToken });
}

export function getAccessRoles(accessToken: string): Promise<{ roles: AccessRole[] }> {
  return apiRequest('/api/v1/access/roles', { accessToken });
}

export function createAccessRole(
  accessToken: string,
  payload: AccessRoleInput,
): Promise<{ role: AccessRole }> {
  return apiRequest('/api/v1/access/roles', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateAccessRole(
  accessToken: string,
  roleId: string,
  payload: Partial<AccessRoleInput>,
): Promise<{ role: AccessRole }> {
  return apiRequest(`/api/v1/access/roles/${roleId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteAccessRole(accessToken: string, roleId: string): Promise<{ deleted: boolean }> {
  return apiRequest(`/api/v1/access/roles/${roleId}`, { method: 'DELETE', accessToken });
}

export function getStaffPeople(accessToken: string): Promise<{ people: StaffPerson[] }> {
  return apiRequest('/api/v1/access/people', { accessToken });
}

export function createStaffPerson(
  accessToken: string,
  payload: CreateStaffPersonInput,
): Promise<{ person: StaffPerson; inviteSent: boolean }> {
  return apiRequest('/api/v1/access/people', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateStaffPerson(
  accessToken: string,
  membershipId: string,
  payload: { access?: AccessChoice; staffType?: StaffType; status?: 'active' | 'suspended' },
): Promise<{ person: StaffPerson; inviteSent: boolean }> {
  return apiRequest(`/api/v1/access/people/${membershipId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function resendStaffInvite(
  accessToken: string,
  membershipId: string,
): Promise<{ inviteSent: boolean }> {
  return apiRequest(`/api/v1/access/people/${membershipId}/invite`, {
    method: 'POST',
    accessToken,
  });
}

export interface UpdateProfileRequest {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  photoUrl?: string | null;
}

export interface UserProfileResponse {
  id: string;
  email?: string;
  firstName: string;
  lastName: string;
  phone?: string;
  photoUrl?: string;
}

export function updateProfile(
  accessToken: string,
  payload: UpdateProfileRequest,
): Promise<UserProfileResponse> {
  return apiRequest<UserProfileResponse>('/api/v1/auth/me', {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function changePassword(
  accessToken: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ changed: boolean }> {
  return apiRequest<{ changed: boolean }>('/api/v1/auth/change-password', {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export function getModules(): Promise<{ modules: ModuleDefinition[] }> {
  return apiRequest<{ modules: ModuleDefinition[] }>('/api/v1/modules', {
    method: 'GET',
  });
}

export function getBootstrap(accessToken: string): Promise<BootstrapResponse> {
  return apiRequest<BootstrapResponse>('/api/v1/bootstrap?app=admin', {
    method: 'GET',
    accessToken,
  });
}

export function updateSchoolModules(
  accessToken: string,
  enabledModules: string[],
): Promise<{ schoolId: string; enabledModules: string[] }> {
  return apiRequest<{ schoolId: string; enabledModules: string[] }>('/api/v1/school/modules', {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify({ enabledModules }),
  });
}

// ---------------------------------------------------------------------------
// Subscription billing (the school paying Krakye)
// ---------------------------------------------------------------------------

export type PlanKey = 'standard' | 'pro';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'expired' | 'canceled';

export interface SubscriptionInfo {
  status: SubscriptionStatus;
  isActive: boolean;
  accessMode: 'full' | 'read_only';
  isTrial: boolean;
  planKey: PlanKey;
  planName: string;
  billingCycle: 'annual';
  entitledModules: string[];
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  graceEndsAt: string | null;
  daysRemaining: number;
  graceDaysRemaining: number;
  /** Set when Standard was paid during the trial: Pro modules stay on until this date. */
  proModulesUntil?: string | null;
  /** The switched-on modules that lock at proModulesUntil, by name. */
  proModulesLocking?: string[];
}

export interface SubscriptionPlan {
  key: PlanKey;
  name: string;
  priceGhs: number;
  billingCycle: 'annual';
  tagline: string;
  features: string[];
  modules: string[];
  highlighted?: boolean;
}

export interface PlanQuote {
  planKey: PlanKey;
  kind: 'new' | 'renewal' | 'upgrade';
  amount: number;
  currency: string;
  allowed: boolean;
  reason?: 'DOWNGRADE_AT_RENEWAL';
  periodStart: string;
  periodEnd: string;
}

export interface SubscriptionPayment {
  id: string;
  reference: string;
  kind: 'new' | 'renewal' | 'upgrade';
  planKey: PlanKey;
  planName: string;
  amount: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed';
  channel: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string | null;
  createdAt: string;
}

export function getBillingPlans(): Promise<{
  currency: string;
  trialDays: number;
  graceDays: number;
  plans: SubscriptionPlan[];
}> {
  return apiRequest('/api/v1/billing/plans', { method: 'GET' });
}

export function getBillingSubscription(
  accessToken: string,
): Promise<{ subscription: SubscriptionInfo; quotes: PlanQuote[] }> {
  return apiRequest('/api/v1/billing/subscription', { method: 'GET', accessToken });
}

export function getBillingPayments(
  accessToken: string,
): Promise<{ payments: SubscriptionPayment[] }> {
  return apiRequest('/api/v1/billing/payments', { method: 'GET', accessToken });
}

export function startBillingCheckout(
  accessToken: string,
  planKey: PlanKey,
): Promise<{ reference: string; authorizationUrl: string; quote: PlanQuote }> {
  return apiRequest('/api/v1/billing/checkout', {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ planKey }),
  });
}

export function verifyBillingPayment(
  accessToken: string,
  reference: string,
): Promise<{ payment: SubscriptionPayment; subscription: SubscriptionInfo | null }> {
  return apiRequest('/api/v1/billing/verify', {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ reference }),
  });
}

export interface SchoolContact {
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  officeHours?: string;
}

export interface UpdateSchoolDetailsRequest {
  name?: string;
  crestUrl?: string | null;
  /** An empty string clears a field. */
  contact?: SchoolContact;
  settings?: {
    country?: string;
    timezone?: string;
    currency?: string;
    academicCalendarType?: 'terms' | 'semesters';
    teacherAttendanceStartTime?: string;
    registerRemindersEnabled?: boolean;
    registerReminderTime?: string;
    teacherAttendanceGeofence?: {
      latitude: number;
      longitude: number;
      radiusMeters: number;
    } | null;
  };
}

export function updateSchoolDetails(
  accessToken: string,
  payload: UpdateSchoolDetailsRequest,
): Promise<{ school: BootstrapResponse['school'] }> {
  return apiRequest<{ school: BootstrapResponse['school'] }>('/api/v1/school', {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export interface GlobalSearchResult {
  id: string;
  type: 'student' | 'teacher' | 'parent' | 'class' | 'subject' | 'announcement' | 'book' | 'document';
  title: string;
  subtitle: string;
  href: string;
}

export function globalSearch(
  accessToken: string,
  query: string,
): Promise<{ results: GlobalSearchResult[] }> {
  const params = new URLSearchParams({ q: query });
  return apiRequest<{ results: GlobalSearchResult[] }>(`/api/v1/search?${params.toString()}`, {
    method: 'GET',
    accessToken,
  });
}

export interface WorkspaceNotification {
  id: string;
  type: 'leave' | 'support' | 'document' | 'announcement' | 'billing' | 'grades' | 'signoff';
  title: string;
  message: string;
  href: string;
  createdAt: string;
  unread: boolean;
}

export function getNotifications(accessToken: string): Promise<{
  notifications: WorkspaceNotification[];
  unreadCount: number;
  lastReadAt: string | null;
}> {
  return apiRequest<{
    notifications: WorkspaceNotification[];
    unreadCount: number;
    lastReadAt: string | null;
  }>('/api/v1/notifications', {
    method: 'GET',
    accessToken,
  });
}

/** Marks one notification read, when it is opened. */
export function markNotificationRead(accessToken: string, notificationId: string): Promise<{ id: string; read: boolean }> {
  return apiRequest<{ id: string; read: boolean }>(
    `/api/v1/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'POST', accessToken },
  );
}

export function markNotificationsRead(accessToken: string): Promise<{ readAt: string }> {
  return apiRequest<{ readAt: string }>('/api/v1/notifications/read-all', {
    method: 'POST',
    accessToken,
  });
}

// --- Directory: Academic Years & Terms ---
export type AcademicYearStatus = 'planned' | 'active' | 'completed' | 'archived';

export interface AcademicYear {
  _id: string;
  schoolId: string;
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: AcademicYearStatus;
}

export type TermStatus = 'upcoming' | 'active' | 'completed';

export interface TermLifecycleEvent {
  action: 'closed' | 'reopened';
  reason?: string;
  actorUserId: string;
  occurredAt: string;
}

export interface TermWriteOverrideEvent {
  action: 'enabled' | 'disabled';
  reason: string;
  actorUserId: string;
  occurredAt: string;
}

export interface Term {
  _id: string;
  schoolId: string;
  academicYearId: string;
  name: string;
  sequence: number;
  startDate: string;
  endDate: string;
  resumptionDate?: string;
  status?: TermStatus;
  isCurrent: boolean;
  lifecycleEvents?: TermLifecycleEvent[];
  writeOverrideEvents?: TermWriteOverrideEvent[];
}

export interface TermWriteStatus {
  dateState: 'upcoming' | 'active' | 'ended';
  schoolLocalDate: string;
  timeZone: string;
  writeLocked: boolean;
  adminOverrideActive: boolean;
  restrictionReason: 'not_started' | 'ended' | 'closed' | 'admin_correction' | null;
}

export interface TermOverviewResponse {
  term: Term;
  academicYear: AcademicYear;
  termAccess: TermWriteStatus;
  stats: {
    assessmentCount: number;
    eventCount: number;
    attendanceRate: number | null;
    /** Missing until the API that sends it is live. */
    attendance?: { students: AttendanceMarks; teachers: AttendanceMarks };
  };
}

/** Attendance marks in a term, by status. */
export interface AttendanceMarks {
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
}

export interface TermSubjectReadiness {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  teacherAssigned: boolean;
  assessmentCount: number;
  assessmentsWithCompleteGrades: number;
  expectedGrades: number;
  recordedGrades: number;
  weightsComplete: boolean;
  teacherSignedOff: boolean;
  classTeacherReviewed: boolean;
  complete: boolean;
  blockers: string[];
}

export interface TermClassReadiness {
  classSectionId: string;
  className: string;
  enrolledStudents: number;
  subjects: TermSubjectReadiness[];
  dailyAttendance: {
    expectedDays: number;
    completeDays: number;
    expectedRecords: number;
    recordedRecords: number;
    /** School days with the register not (fully) taken. */
    missingDates: string[];
  };
  periodAttendance: {
    expectedPeriods: number;
    completePeriods: number;
    expectedRecords: number;
    recordedRecords: number;
  };
  classTeacherReviewed: boolean;
  adminApproved: boolean;
  reportReleased: boolean;
  complete: boolean;
  blockers: string[];
}

export interface TermReadiness {
  termId: string;
  status: string;
  dateState: 'upcoming' | 'active' | 'ended';
  dateRangePassed: boolean;
  canClose: boolean;
  summary: {
    classCount: number;
    completedClasses: number;
    subjectCount: number;
    completedSubjects: number;
    assessmentCount: number;
    assessmentsWithCompleteGrades: number;
    dailyAttendance: { expectedDays: number; completeDays: number };
    periodAttendance: { expectedPeriods: number; completePeriods: number };
    reportsReleased: number;
    reportsExpected: number;
  };
  blockers: string[];
  classes: TermClassReadiness[];
}

export function getAcademicYears(accessToken: string): Promise<{ academicYears: AcademicYear[] }> {
  return apiRequest<{ academicYears: AcademicYear[] }>('/api/v1/directory/academic-years', {
    method: 'GET',
    accessToken,
  });
}

export function createAcademicYear(
  accessToken: string,
  payload: {
    name: string;
    description?: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    status?: AcademicYearStatus;
  },
): Promise<{ academicYear: AcademicYear }> {
  return apiRequest<{ academicYear: AcademicYear }>('/api/v1/directory/academic-years', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateAcademicYear(
  accessToken: string,
  yearId: string,
  payload: {
    name?: string;
    description?: string | null;
    startDate?: string;
    endDate?: string;
    isCurrent?: boolean;
    status?: AcademicYearStatus;
  },
): Promise<{ academicYear: AcademicYear }> {
  return apiRequest<{ academicYear: AcademicYear }>(
    `/api/v1/directory/academic-years/${yearId}`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export function deleteAcademicYear(
  accessToken: string,
  yearId: string,
): Promise<{ deleted: boolean; yearId: string }> {
  return apiRequest<{ deleted: boolean; yearId: string }>(
    `/api/v1/directory/academic-years/${yearId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function getTerms(
  accessToken: string,
  academicYearId?: string,
): Promise<{ terms: Term[] }> {
  const query = academicYearId ? `?academicYearId=${encodeURIComponent(academicYearId)}` : '';
  return apiRequest<{ terms: Term[] }>(`/api/v1/directory/terms${query}`, {
    method: 'GET',
    accessToken,
  });
}

export function createTerm(
  accessToken: string,
  payload: {
    academicYearId: string;
    name: string;
    sequence: number;
    startDate: string;
    endDate: string;
    resumptionDate?: string;
    status?: TermStatus;
    isCurrent: boolean;
  },
): Promise<{ term: Term }> {
  return apiRequest<{ term: Term }>('/api/v1/directory/terms', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateTerm(
  accessToken: string,
  termId: string,
  payload: {
    name?: string;
    sequence?: number;
    startDate?: string;
    endDate?: string;
    resumptionDate?: string | null;
    status?: Exclude<TermStatus, 'completed'>;
    isCurrent?: boolean;
  },
): Promise<{ term: Term }> {
  return apiRequest<{ term: Term }>(`/api/v1/directory/terms/${termId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function getTermReadiness(
  accessToken: string,
  termId: string,
): Promise<{ readiness: TermReadiness }> {
  return apiRequest<{ readiness: TermReadiness }>(
    `/api/v1/directory/terms/${termId}/readiness`,
    { method: 'GET', accessToken },
  );
}

export function closeTerm(
  accessToken: string,
  termId: string,
): Promise<{ term: Term; readiness: TermReadiness }> {
  return apiRequest<{ term: Term; readiness: TermReadiness }>(
    `/api/v1/directory/terms/${termId}/close`,
    { method: 'POST', accessToken },
  );
}

export function reopenTerm(
  accessToken: string,
  termId: string,
  reason: string,
): Promise<{ term: Term }> {
  return apiRequest<{ term: Term }>(`/api/v1/directory/terms/${termId}/reopen`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ reason }),
  });
}

export function updateTermWriteOverride(
  accessToken: string,
  termId: string,
  payload: { enabled: boolean; reason: string },
): Promise<{ term: Term }> {
  return apiRequest<{ term: Term }>(
    `/api/v1/directory/terms/${termId}/write-override`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export function getTermOverview(
  accessToken: string,
  termId: string,
): Promise<TermOverviewResponse> {
  return apiRequest<TermOverviewResponse>(`/api/v1/directory/terms/${termId}/overview`, {
    method: 'GET',
    accessToken,
  });
}

export function deleteTerm(
  accessToken: string,
  termId: string,
): Promise<{ deleted: boolean; termId: string }> {
  return apiRequest<{ deleted: boolean; termId: string }>(`/api/v1/directory/terms/${termId}`, {
    method: 'DELETE',
    accessToken,
  });
}

// --- Directory: Grade Levels, Classes, Subjects, Members ---
export interface GradeLevel {
  _id: string;
  schoolId: string;
  name: string;
  code: string;
  order: number;
}

export interface ClassSection {
  _id: string;
  schoolId: string;
  academicYearId: string;
  gradeLevelId: string;
  name: string;
  section: string;
  capacity?: number;
  homeroomTeacherId?: string;
}

export interface Subject {
  _id: string;
  schoolId: string;
  name: string;
  code: string;
  description?: string;
  isActive: boolean;
}

export interface SchoolMember {
  membershipId: string;
  userId: string;
  email?: string;
  firstName: string;
  lastName: string;
  dateOfBirth?: string;
  phone?: string;
  photoUrl?: string;
  mustSetPassword?: boolean;
  role: 'school_admin' | 'teacher' | 'parent' | 'staff';
  /** "teaching" also marks a teacher who was made an Administrator. */
  staffType?: 'teaching' | 'non_teaching';
  status: string;
}

export type StudentStatus = 'applicant' | 'active' | 'graduated' | 'transferred' | 'inactive';
export type GuardianRelationship = 'mother' | 'father' | 'guardian' | 'other';

export interface StudentGuardian {
  userId: string;
  relationship: GuardianRelationship;
  isPrimary: boolean;
}

export interface Student {
  _id: string;
  schoolId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  dateOfBirth?: string;
  gender?: 'male' | 'female' | 'other';
  photoUrl?: string;
  status: StudentStatus;
  guardians: StudentGuardian[];
}

export function getGradeLevels(accessToken: string): Promise<{ gradeLevels: GradeLevel[] }> {
  return apiRequest<{ gradeLevels: GradeLevel[] }>('/api/v1/directory/grade-levels', {
    method: 'GET',
    accessToken,
  });
}

export function createGradeLevel(
  accessToken: string,
  payload: { name: string; code?: string; order: number },
): Promise<{ gradeLevel: GradeLevel }> {
  return apiRequest<{ gradeLevel: GradeLevel }>('/api/v1/directory/grade-levels', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateGradeLevel(
  accessToken: string,
  gradeLevelId: string,
  payload: { name?: string; code?: string; order?: number },
): Promise<{ gradeLevel: GradeLevel }> {
  return apiRequest<{ gradeLevel: GradeLevel }>(
    `/api/v1/directory/grade-levels/${gradeLevelId}`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export function deleteGradeLevel(
  accessToken: string,
  gradeLevelId: string,
): Promise<{ deleted: boolean; gradeLevelId: string }> {
  return apiRequest<{ deleted: boolean; gradeLevelId: string }>(
    `/api/v1/directory/grade-levels/${gradeLevelId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function getClasses(
  accessToken: string,
  filters?: { academicYearId?: string; gradeLevelId?: string },
): Promise<{ classes: ClassSection[] }> {
  const params = new URLSearchParams();
  if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
  if (filters?.gradeLevelId) params.set('gradeLevelId', filters.gradeLevelId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ classes: ClassSection[] }>(`/api/v1/directory/classes${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createClassSection(
  accessToken: string,
  payload: {
    academicYearId: string;
    gradeLevelId: string;
    name: string;
    section?: string;
    capacity?: number;
    homeroomTeacherId?: string;
  },
): Promise<{ classSection: ClassSection }> {
  return apiRequest<{ classSection: ClassSection }>('/api/v1/directory/classes', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateClassSection(
  accessToken: string,
  classSectionId: string,
  payload: {
    gradeLevelId?: string;
    name?: string;
    section?: string;
    capacity?: number | null;
    homeroomTeacherId?: string | null;
  },
): Promise<{ classSection: ClassSection }> {
  return apiRequest<{ classSection: ClassSection }>(
    `/api/v1/directory/classes/${classSectionId}`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export interface ClassOverviewResponse {
  classSection: ClassSection;
  academicYear: AcademicYear;
  gradeLevel: GradeLevel | null;
  terms: Term[];
  selectedTerm: Term | null;
  stats: {
    enrolledStudents: number;
    subjectCount: number;
    teacherCount: number;
    assessmentCount: number;
    attendanceRate: number | null;
  };
}

export function getClassOverview(
  accessToken: string,
  classSectionId: string,
  termId?: string,
): Promise<ClassOverviewResponse> {
  const qs = termId ? `?termId=${encodeURIComponent(termId)}` : '';
  return apiRequest<ClassOverviewResponse>(
    `/api/v1/directory/classes/${classSectionId}/overview${qs}`,
    {
      method: 'GET',
      accessToken,
    },
  );
}

export function deleteClassSection(
  accessToken: string,
  classSectionId: string,
): Promise<{ deleted: boolean; classSectionId: string }> {
  return apiRequest<{ deleted: boolean; classSectionId: string }>(
    `/api/v1/directory/classes/${classSectionId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function getSubjects(accessToken: string): Promise<{ subjects: Subject[] }> {
  return apiRequest<{ subjects: Subject[] }>('/api/v1/directory/subjects', {
    method: 'GET',
    accessToken,
  });
}

export function createSubject(
  accessToken: string,
  payload: { name: string; code: string; description?: string },
): Promise<{ subject: Subject }> {
  return apiRequest<{ subject: Subject }>('/api/v1/directory/subjects', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateSubject(
  accessToken: string,
  subjectId: string,
  payload: { name?: string; code?: string; description?: string | null },
): Promise<{ subject: Subject }> {
  return apiRequest<{ subject: Subject }>(`/api/v1/directory/subjects/${subjectId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteSubject(
  accessToken: string,
  subjectId: string,
): Promise<{ deleted: boolean; subjectId: string }> {
  return apiRequest<{ deleted: boolean; subjectId: string }>(
    `/api/v1/directory/subjects/${subjectId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function getMembers(
  accessToken: string,
  role?: 'school_admin' | 'teacher' | 'parent' | 'staff',
): Promise<{ members: SchoolMember[] }> {
  const qs = role ? `?role=${encodeURIComponent(role)}` : '';
  return apiRequest<{ members: SchoolMember[] }>(`/api/v1/directory/members${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createMember(
  accessToken: string,
  payload: {
    firstName: string;
    lastName: string;
    dateOfBirth?: string;
    email?: string;
    password?: string;
    phone?: string;
    photoUrl?: string;
    role: 'teacher' | 'parent' | 'staff' | 'school_admin';
  },
): Promise<{ member: SchoolMember }> {
  return apiRequest<{ member: SchoolMember }>('/api/v1/directory/members', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateMember(
  accessToken: string,
  membershipId: string,
  payload: {
    firstName?: string;
    lastName?: string;
    dateOfBirth?: string | null;
    email?: string | null;
    phone?: string | null;
    photoUrl?: string | null;
    status?: 'active' | 'suspended';
  },
): Promise<{ member: SchoolMember }> {
  return apiRequest<{ member: SchoolMember }>(
    `/api/v1/directory/members/${membershipId}`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export function deleteMember(
  accessToken: string,
  membershipId: string,
): Promise<{ deleted: boolean; membershipId: string }> {
  return apiRequest<{ deleted: boolean; membershipId: string }>(
    `/api/v1/directory/members/${membershipId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function getStudents(
  accessToken: string,
  status?: StudentStatus,
): Promise<{ students: Student[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<{ students: Student[] }>(`/api/v1/directory/students${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createStudent(
  accessToken: string,
  payload: {
    studentNumber?: string;
    firstName: string;
    lastName: string;
    middleName?: string;
    dateOfBirth?: string;
    gender?: 'male' | 'female' | 'other';
    photoUrl?: string;
  },
): Promise<{ student: Student }> {
  return apiRequest<{ student: Student }>('/api/v1/directory/students', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateStudent(
  accessToken: string,
  studentId: string,
  payload: {
    firstName?: string;
    lastName?: string;
    middleName?: string | null;
    dateOfBirth?: string | null;
    gender?: 'male' | 'female' | 'other' | null;
    status?: StudentStatus;
    photoUrl?: string | null;
  },
): Promise<{ student: Student }> {
  return apiRequest<{ student: Student }>(`/api/v1/directory/students/${studentId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteStudent(
  accessToken: string,
  studentId: string,
): Promise<{ deleted: boolean; studentId: string }> {
  return apiRequest<{ deleted: boolean; studentId: string }>(
    `/api/v1/directory/students/${studentId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function linkStudentGuardian(
  accessToken: string,
  studentId: string,
  payload: {
    userId: string;
    relationship: GuardianRelationship;
    isPrimary: boolean;
  },
): Promise<{ student: Student }> {
  return apiRequest<{ student: Student }>(
    `/api/v1/directory/students/${studentId}/guardians`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export function updateStudentGuardian(
  accessToken: string,
  studentId: string,
  userId: string,
  payload: { relationship: GuardianRelationship },
): Promise<{ student: Student }> {
  return apiRequest<{ student: Student }>(
    `/api/v1/directory/students/${studentId}/guardians/${userId}`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export function unlinkStudentGuardian(
  accessToken: string,
  studentId: string,
  userId: string,
): Promise<{ student: Student }> {
  return apiRequest<{ student: Student }>(
    `/api/v1/directory/students/${studentId}/guardians/${userId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export type EnrollmentStatus =
  | 'pending'
  | 'enrolled'
  | 'transferred'
  | 'withdrawn'
  | 'graduated';

export interface Enrollment {
  _id: string;
  schoolId: string;
  studentId: string;
  academicYearId: string;
  classSectionId: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  notes?: string;
}

export function getEnrollments(
  accessToken: string,
  params?: {
    academicYearId?: string;
    classSectionId?: string;
    studentId?: string;
    status?: EnrollmentStatus;
  },
): Promise<{ enrollments: Enrollment[] }> {
  const qs = new URLSearchParams();
  if (params?.academicYearId) qs.set('academicYearId', params.academicYearId);
  if (params?.classSectionId) qs.set('classSectionId', params.classSectionId);
  if (params?.studentId) qs.set('studentId', params.studentId);
  if (params?.status) qs.set('status', params.status);
  const query = qs.toString();
  return apiRequest<{ enrollments: Enrollment[] }>(
    `/api/v1/admissions/enrollments${query ? `?${query}` : ''}`,
    {
      method: 'GET',
      accessToken,
    },
  );
}

export function createEnrollment(
  accessToken: string,
  payload: {
    studentId: string;
    academicYearId: string;
    classSectionId: string;
    status?: 'pending' | 'enrolled';
    notes?: string;
  },
): Promise<{ enrollment: Enrollment }> {
  return apiRequest<{ enrollment: Enrollment }>('/api/v1/admissions/enrollments', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateEnrollment(
  accessToken: string,
  enrollmentId: string,
  payload: {
    classSectionId?: string;
    status?: EnrollmentStatus;
    notes?: string;
  },
): Promise<{ enrollment: Enrollment }> {
  return apiRequest<{ enrollment: Enrollment }>(
    `/api/v1/admissions/enrollments/${enrollmentId}`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type AttendanceSession = 'daily' | 'morning' | 'afternoon';

export interface AttendanceSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
}

export interface ClassRosterItem {
  enrollmentId: string;
  enrolledAt: string;
  student: {
    _id: string;
    studentNumber: string;
    firstName: string;
    lastName: string;
    middleName?: string;
    gender?: 'male' | 'female' | 'other';
    photoUrl?: string;
    status: StudentStatus;
  };
}

export interface StudentAttendanceRecord {
  _id: string;
  studentId: string | { _id: string; studentNumber: string; firstName: string; lastName: string };
  date: string;
  session: AttendanceSession;
  status: AttendanceStatus;
  remarks?: string;
}

export interface AttendanceHoliday {
  title: string;
  category: 'holiday' | 'vacation';
  startDate: string;
  endDate?: string;
  description?: string;
}

export interface TeacherAttendanceRecord {
  _id: string;
  teacherUserId:
    | string
    | { _id: string; firstName: string; lastName: string; email?: string; phone?: string; photoUrl?: string };
  date: string;
  status: AttendanceStatus;
  checkInTime?: string;
  remarks?: string;
}

export function getClassRoster(
  accessToken: string,
  classSectionId: string,
): Promise<{ classSection: ClassSection; roster: ClassRosterItem[] }> {
  return apiRequest<{ classSection: ClassSection; roster: ClassRosterItem[] }>(
    `/api/v1/admissions/classes/${classSectionId}/roster`,
    {
      method: 'GET',
      accessToken,
    },
  );
}

export type RegisterStatus = 'recorded' | 'partial' | 'not_recorded' | 'no_students';

export interface ClassRegister {
  classSectionId: string;
  name: string;
  gradeLevelName?: string;
  teacher: { id: string; name: string } | null;
  enrolled: number;
  marked: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  status: RegisterStatus;
  lastMarkedAt: string | null;
  lastReminder: { at: string; phonesReached: number } | null;
}

export interface ClassRegistersResponse {
  date: string;
  today: string;
  academicYearId: string | null;
  isWeekend: boolean;
  term: { id: string; name: string } | null;
  holiday: { title: string; category: string } | null;
  classes: ClassRegister[];
}

/** Which classes have recorded the daily register on a date (default: the school's today). */
export function getClassRegisters(accessToken: string, date?: string): Promise<ClassRegistersResponse> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest<ClassRegistersResponse>(`/api/v1/attendance/registers${qs}`, { accessToken });
}

export interface RegisterReminderResult {
  reminded: { classSectionId: string; teacherName: string; phonesReached: number }[];
  skipped: { classSectionId: string; reason: 'recorded' | 'no_teacher' | 'no_students' | 'recently_reminded' }[];
}

/** Pushes a reminder to class teachers. Leave classSectionIds out to remind every unrecorded class. */
export function remindClassRegisters(
  accessToken: string,
  date: string,
  classSectionIds?: string[],
): Promise<RegisterReminderResult> {
  return apiRequest<RegisterReminderResult>('/api/v1/attendance/registers/remind', {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ date, ...(classSectionIds ? { classSectionIds } : {}) }),
  });
}

export function getClassAttendance(
  accessToken: string,
  classSectionId: string,
  date?: string,
  session: AttendanceSession = 'daily',
  range?: { from?: string; to?: string },
): Promise<{
  classSectionId: string;
  date: string | null;
  session: AttendanceSession;
  holiday: AttendanceHoliday | null;
  summary: AttendanceSummary;
  records: StudentAttendanceRecord[];
}> {
  const params = new URLSearchParams({ session });
  if (date) params.set('date', date);
  if (range?.from) params.set('from', range.from);
  if (range?.to) params.set('to', range.to);
  return apiRequest(`/api/v1/attendance/classes/${classSectionId}?${params.toString()}`, {
    method: 'GET',
    accessToken,
  });
}

export function markClassAttendance(
  accessToken: string,
  classSectionId: string,
  payload: {
    date: string;
    session: AttendanceSession;
    records: Array<{ studentId: string; status: AttendanceStatus; remarks?: string }>;
  },
): Promise<{
  classSectionId: string;
  date: string;
  session: AttendanceSession;
  summary: AttendanceSummary;
  records: StudentAttendanceRecord[];
}> {
  return apiRequest(`/api/v1/attendance/classes/${classSectionId}/mark`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function getStudentAttendance(
  accessToken: string,
  studentId: string,
  params?: { from?: string; to?: string },
): Promise<{
  studentId: string;
  summary: AttendanceSummary & { attendanceRate: number };
  records: StudentAttendanceRecord[];
  holidays: AttendanceHoliday[];
}> {
  const qs = new URLSearchParams();
  if (params?.from) qs.set('from', params.from);
  if (params?.to) qs.set('to', params.to);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/api/v1/attendance/students/${studentId}${query}`, {
    method: 'GET',
    accessToken,
  });
}

export function getTeacherAttendance(
  accessToken: string,
  date?: string,
  range?: { from?: string; to?: string },
): Promise<{
  date: string | null;
  holiday: AttendanceHoliday | null;
  summary: AttendanceSummary;
  records: TeacherAttendanceRecord[];
}> {
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  if (range?.from) params.set('from', range.from);
  if (range?.to) params.set('to', range.to);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest(`/api/v1/attendance/teachers${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function markTeacherAttendance(
  accessToken: string,
  payload: {
    date: string;
    records: Array<{
      teacherUserId: string;
      status: AttendanceStatus;
      checkInTime?: string;
      remarks?: string;
    }>;
  },
): Promise<{
  date: string;
  summary: AttendanceSummary;
  records: TeacherAttendanceRecord[];
}> {
  return apiRequest('/api/v1/attendance/teachers/mark', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

// --- Uploads (Cloudinary) ---
export async function uploadSchoolCrest(
  accessToken: string,
  file: File,
): Promise<{ crestUrl: string; publicId: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const send = (token: string) =>
    fetch(`${API_BASE_URL}/api/v1/uploads/school-crest`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });

  let response = await send(accessToken);
  if (response.status === 401) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      response = await send(newToken);
    }
  }

  const data = (await response.json().catch(() => ({}))) as {
    crestUrl?: string;
    publicId?: string;
  } & ApiErrorBody;

  if (!response.ok || !data.crestUrl) {
    throw new ApiClientError(
      response.status,
      data.error?.code || 'UPLOAD_FAILED',
      data.error?.message || 'Failed to upload school crest',
    );
  }

  return { crestUrl: data.crestUrl, publicId: data.publicId || '' };
}

export async function uploadImage(
  accessToken: string,
  file: File,
): Promise<{ url: string; publicId: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const send = (token: string) =>
    fetch(`${API_BASE_URL}/api/v1/uploads/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });

  let response = await send(accessToken);
  if (response.status === 401) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      response = await send(newToken);
    }
  }

  const data = (await response.json().catch(() => ({}))) as {
    url?: string;
    publicId?: string;
  } & ApiErrorBody;

  if (!response.ok || !data.url) {
    throw new ApiClientError(
      response.status,
      data.error?.code || 'UPLOAD_FAILED',
      data.error?.message || 'Failed to upload image',
    );
  }

  return { url: data.url, publicId: data.publicId || '' };
}

export interface DocumentUploadResult {
  url: string;
  publicId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export async function uploadDocument(
  accessToken: string,
  file: File,
): Promise<DocumentUploadResult> {
  const formData = new FormData();
  formData.append('file', file);

  const send = (token: string) =>
    fetch(`${API_BASE_URL}/api/v1/uploads/document`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });

  let response = await send(accessToken);
  if (response.status === 401) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      response = await send(newToken);
    }
  }

  const data = (await response.json().catch(() => ({}))) as Partial<DocumentUploadResult> &
    ApiErrorBody;

  if (!response.ok || !data.url) {
    throw new ApiClientError(
      response.status,
      data.error?.code || 'UPLOAD_FAILED',
      data.error?.message || 'Failed to upload document',
    );
  }

  return {
    url: data.url,
    publicId: data.publicId ?? '',
    originalName: data.originalName ?? file.name,
    mimeType: data.mimeType ?? file.type,
    sizeBytes: data.sizeBytes ?? file.size,
  };
}

// --- Fees ---
export type FeeScope = 'grade_level' | 'school_wide' | 'student';
export type FeeCategory =
  | 'tuition'
  | 'levy'
  | 'exam'
  | 'transport'
  | 'uniform'
  | 'boarding'
  | 'other';
export type InvoiceStatus = 'unpaid' | 'partial' | 'paid' | 'waived' | 'cancelled';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'mobile_money' | 'card' | 'other';

export interface FeeItem {
  label: string;
  amount: number;
}

export interface FeeStructure {
  _id: string;
  schoolId: string;
  academicYearId: string;
  termId?: string;
  /** Older fee items name one grade or student; newer ones use the lists below. */
  gradeLevelId?: string;
  studentId?: string;
  gradeLevelIds?: string[];
  studentIds?: string[];
  scope: FeeScope;
  category: FeeCategory;
  name: string;
  currency: string;
  items: FeeItem[];
  totalAmount: number;
  dueDate?: string;
  status: 'draft' | 'published';
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceStudentRef {
  _id: string;
  firstName: string;
  lastName: string;
  studentNumber: string;
  photoUrl?: string;
}

export interface Invoice {
  _id: string;
  schoolId: string;
  invoiceNumber: string;
  studentId: string | InvoiceStudentRef;
  academicYearId: string;
  termId?: string;
  feeStructureId?: string;
  currency: string;
  items: FeeItem[];
  totalAmount: number;
  discount: number;
  discountReason?: string;
  paidAmount: number;
  balance: number;
  status: InvoiceStatus;
  dueDate?: string;
  issuedAt: string;
  createdAt: string;
}

export interface Payment {
  _id: string;
  schoolId: string;
  invoiceId?: string;
  studentId: string | InvoiceStudentRef;
  receiptNumber: string;
  amount: number;
  currency?: string;
  transactionAmount?: number;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  paidAt: string;
}

export interface StudentFeeSummary {
  studentId: string;
  totals: {
    totalBilled: number;
    totalDiscount: number;
    totalPaid: number;
    totalBalance: number;
  };
  invoices: Invoice[];
  balancesByYear: Array<{
    academicYearId: string;
    currency: string;
    balance: number;
  }>;
  payments: Array<
    Payment & {
      invoiceId?: string;
      invoiceNumber?: string;
      currency: string;
    }
  >;
}

export interface SchoolFeeSummary {
  totals: {
    totalBilled: number;
    totalDiscount: number;
    totalPaid: number;
    totalBalance: number;
    unpaidCount: number;
    partialCount: number;
    paidCount: number;
    waivedCount: number;
  };
  /** Students billed in the period, by whether they have paid. */
  standing: { students: number; cleared: number; partial: number; unpaid: number };
  /** Owed on every bill from every year, whatever the period. */
  totalOwed: number;
  recentPayments: Payment[];
}

export type PaymentSource = 'all' | 'online' | 'in_person';

export interface PaymentListItem extends Payment {
  isOnline: boolean;
  /** Paystack details for payments a parent made online. */
  online: {
    reference: string;
    serviceCharge: number;
    parentPaid: number;
    channel: string | null;
    disputed: boolean;
    /** The payout account it went into. */
    paidInto: { bankName: string; accountNumberLast4: string } | null;
  } | null;
}

export interface PaymentListResponse {
  payments: PaymentListItem[];
  page: number;
  limit: number;
  total: number;
  /** Totals for the whole filter (not just this page), per currency. */
  totals: {
    currency: string;
    amount: number;
    count: number;
    onlineAmount: number;
    onlineCount: number;
    /** Received since midnight, and since the 1st of the month, in the school's time zone. */
    todayAmount: number;
    todayCount: number;
    monthAmount: number;
    monthCount: number;
  }[];
  /** Online payments taken back by Paystack, and ones a parent is disputing. Null for In Person. */
  online: { reversedCount: number; reversedAmount: number; disputedCount: number } | null;
}

export function getPayments(
  accessToken: string,
  params: { source: PaymentSource; search?: string; page: number; limit: number },
): Promise<PaymentListResponse> {
  const query = new URLSearchParams({
    source: params.source,
    page: String(params.page),
    limit: String(params.limit),
    ...(params.search ? { search: params.search } : {}),
  });
  return apiRequest<PaymentListResponse>(`/api/v1/fees/payments?${query.toString()}`, { accessToken });
}

export const EXPENSE_CATEGORIES = [
  'salaries',
  'utilities',
  'feeding',
  'teaching_materials',
  'stationery',
  'repairs',
  'transport',
  'rent',
  'cleaning',
  'events',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
  _id: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  currency: string;
  paidTo?: string;
  method: PaymentMethod;
  reference?: string;
  /** YYYY-MM-DD */
  spentOn: string;
  recordedBy: string | null;
  createdAt: string;
}

export interface ExpenseInput {
  category: ExpenseCategory;
  description: string;
  amount: number;
  paidTo?: string;
  method: PaymentMethod;
  reference?: string;
  spentOn: string;
}

export interface ExpenseListResponse {
  expenses: Expense[];
  page: number;
  limit: number;
  total: number;
  currency: string;
  /** The total of the rows the category and search filters show, across every page. */
  listAmount: number;
  /** For the whole period, whatever the category or search. */
  summary: {
    spent: number;
    expenseCount: number;
    feesIn: number;
    paymentCount: number;
    balance: number;
    byCategory: { category: ExpenseCategory; amount: number; count: number }[];
  };
}

export function getExpenses(
  accessToken: string,
  params: { from?: string; to?: string; category?: ExpenseCategory; search?: string; page: number; limit: number },
): Promise<ExpenseListResponse> {
  const query = new URLSearchParams({ page: String(params.page), limit: String(params.limit) });
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.category) query.set('category', params.category);
  if (params.search) query.set('search', params.search);
  return apiRequest<ExpenseListResponse>(`/api/v1/fees/expenses?${query.toString()}`, { accessToken });
}

export function createExpense(accessToken: string, payload: ExpenseInput): Promise<{ expense: Expense }> {
  return apiRequest<{ expense: Expense }>('/api/v1/fees/expenses', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateExpense(accessToken: string, expenseId: string, payload: Partial<ExpenseInput>): Promise<{ expense: Expense }> {
  return apiRequest<{ expense: Expense }>(`/api/v1/fees/expenses/${expenseId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteExpense(accessToken: string, expenseId: string): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>(`/api/v1/fees/expenses/${expenseId}`, { method: 'DELETE', accessToken });
}

export type ExportDataset = 'pupils' | 'parents' | 'staff' | 'fee-balances' | 'payments' | 'expenses' | 'results';

/** A spreadsheet as the API sends it: dates as YYYY-MM-DD, money as plain numbers. */
export interface ExportFile {
  fileName: string;
  sheets: {
    name: string;
    columns: { header: string; kind: 'text' | 'number' | 'money' | 'date'; width: number }[];
    rows: (string | number | null)[][];
  }[];
}

export function getExport(
  accessToken: string,
  dataset: ExportDataset,
  params: { academicYearId?: string; termId?: string; from?: string; to?: string } = {},
): Promise<ExportFile> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  const qs = query.toString();
  return apiRequest<ExportFile>(`/api/v1/exports/${dataset}${qs ? `?${qs}` : ''}`, { accessToken });
}

export function getFeeSummary(
  accessToken: string,
  period: { academicYearId?: string; termId?: string } = {},
): Promise<SchoolFeeSummary> {
  const params = new URLSearchParams();
  if (period.academicYearId) params.set('academicYearId', period.academicYearId);
  if (period.termId) params.set('termId', period.termId);
  const qs = params.size > 0 ? `?${params.toString()}` : '';
  return apiRequest<SchoolFeeSummary>(`/api/v1/fees/summary${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function getStudentFeeSummary(
  accessToken: string,
  studentId: string,
): Promise<StudentFeeSummary> {
  return apiRequest<StudentFeeSummary>(`/api/v1/fees/students/${studentId}/summary`, {
    method: 'GET',
    accessToken,
  });
}

export function getFeeStructures(
  accessToken: string,
  /** With a term, full-year fees of its year are included too. */
  filters?: { academicYearId?: string; termId?: string; scope?: FeeScope; status?: 'draft' | 'published' },
): Promise<{ feeStructures: FeeStructure[] }> {
  const params = new URLSearchParams();
  if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
  if (filters?.termId) params.set('termId', filters.termId);
  if (filters?.scope) params.set('scope', filters.scope);
  if (filters?.status) params.set('status', filters.status);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ feeStructures: FeeStructure[] }>(`/api/v1/fees/structures${qs}`, {
    method: 'GET',
    accessToken,
  });
}

/** Every grade level a fee item applies to, whether stored as a list or the older single field. */
export function feeGradeLevelIds(structure: FeeStructure): string[] {
  return [...new Set([...(structure.gradeLevelIds ?? []), ...(structure.gradeLevelId ? [structure.gradeLevelId] : [])])];
}

/** Every student a fee item applies to, whether stored as a list or the older single field. */
export function feeStudentIds(structure: FeeStructure): string[] {
  return [...new Set([...(structure.studentIds ?? []), ...(structure.studentId ? [structure.studentId] : [])])];
}

export function createFeeStructure(
  accessToken: string,
  payload: {
    academicYearId: string;
    termId?: string;
    scope: FeeScope;
    category?: FeeCategory;
    gradeLevelIds?: string[];
    studentIds?: string[];
    name: string;
    currency?: string;
    amount?: number;
    items?: FeeItem[];
    dueDate?: string;
  },
): Promise<{ feeStructure: FeeStructure }> {
  return apiRequest<{ feeStructure: FeeStructure }>('/api/v1/fees/structures', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateFeeStructure(
  accessToken: string,
  structureId: string,
  payload: {
    name?: string;
    category?: FeeCategory;
    amount?: number;
    items?: FeeItem[];
    dueDate?: string | null;
    status?: 'draft' | 'published';
  },
): Promise<{ feeStructure: FeeStructure }> {
  return apiRequest<{ feeStructure: FeeStructure }>(`/api/v1/fees/structures/${structureId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteFeeStructure(accessToken: string, structureId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/fees/structures/${structureId}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function generateInvoicesForStructure(
  accessToken: string,
  structureId: string,
): Promise<{ feeStructure: FeeStructure; created: number; skipped: number }> {
  return apiRequest<{ feeStructure: FeeStructure; created: number; skipped: number }>(
    `/api/v1/fees/structures/${structureId}/generate-invoices`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function getInvoices(
  accessToken: string,
  filters?: {
    studentId?: string;
    status?: InvoiceStatus;
    academicYearId?: string;
    /** Full-year bills of its year are included too. */
    termId?: string;
    feeStructureId?: string;
    gradeLevelId?: string;
  },
): Promise<{ invoices: Invoice[] }> {
  const params = new URLSearchParams();
  if (filters?.studentId) params.set('studentId', filters.studentId);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
  if (filters?.termId) params.set('termId', filters.termId);
  if (filters?.feeStructureId) params.set('feeStructureId', filters.feeStructureId);
  if (filters?.gradeLevelId) params.set('gradeLevelId', filters.gradeLevelId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ invoices: Invoice[] }>(`/api/v1/fees/invoices${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createInvoice(
  accessToken: string,
  payload: {
    studentId: string;
    academicYearId: string;
    termId?: string;
    feeStructureId?: string;
    items?: FeeItem[];
    dueDate?: string;
    discount?: number;
    discountReason?: string;
  },
): Promise<{ invoice: Invoice }> {
  return apiRequest<{ invoice: Invoice }>('/api/v1/fees/invoices', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function getInvoiceDetail(
  accessToken: string,
  invoiceId: string,
): Promise<{ invoice: Invoice; payments: Payment[] }> {
  return apiRequest<{ invoice: Invoice; payments: Payment[] }>(`/api/v1/fees/invoices/${invoiceId}`, {
    method: 'GET',
    accessToken,
  });
}

export function updateInvoice(
  accessToken: string,
  invoiceId: string,
  payload: {
    discount?: number;
    discountReason?: string;
    status?: 'cancelled';
    dueDate?: string | null;
  },
): Promise<{ invoice: Invoice }> {
  return apiRequest<{ invoice: Invoice }>(`/api/v1/fees/invoices/${invoiceId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function recordStudentPayment(
  accessToken: string,
  studentId: string,
  payload: {
    amount: number;
    method: PaymentMethod;
    currency: string;
    reference?: string;
    paidAt?: string;
    notes: string;
  },
): Promise<{ payment: Payment }> {
  return apiRequest(
    `/api/v1/fees/students/${studentId}/payments`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

// --- Academics: Assessments, Grades & Report Cards ---
export type AssessmentType = 'class_test' | 'quiz' | 'assignment' | 'midterm' | 'exam' | 'final_exam';

export interface Assessment {
  _id: string;
  schoolId: string;
  academicYearId: string;
  termId: string;
  classSectionId: string;
  subjectId: string;
  name: string;
  type: AssessmentType;
  maxScore: number;
  weight?: number;
  date: string;
  createdByName?: string | null;
  createdAt: string;
}

export interface GradeEntryResult {
  _id: string;
  assessmentId: string | { _id: string; name: string; type: AssessmentType; date: string; maxScore: number };
  studentId: string | { _id: string; studentNumber: string; firstName: string; lastName: string };
  classSectionId: string | { _id: string; name: string; section?: string };
  subjectId: string | { _id: string; name: string; code: string };
  termId: string;
  score: number;
  maxScore: number;
  percentage: number;
  remarks?: string;
}

export interface GradeSignoffSubject {
  subjectId: string;
  subjectName: string;
  teacherUserId: string;
  teacherName: string;
  assessmentCount: number;
  weightTotal: number;
  weightsComplete: boolean;
  gradesEntered: number;
  gradesExpected: number;
  complete: boolean;
  signedOff: boolean;
  signedAt?: string;
  classTeacherSignedOff: boolean;
  classTeacherSignedAt?: string;
  canSignOff: boolean;
  canClassTeacherSignOff: boolean;
  /** An administrator may send a signed-off subject back to its teacher until results are released. */
  canSendBack?: boolean;
  /** An administrator may return a class-reviewed subject to the class teacher. */
  canSendBackToClassTeacher?: boolean;
  /** Set while a subject sent back for changes waits to be signed off again. */
  sentBack?: GradeReviewRequest;
  /** Set while a subject returned to the class teacher waits for their review again. */
  returnedToClassTeacher?: GradeReviewRequest;
  /** How many steps its sign-off conversation has. */
  reviewEventCount?: number;
}

export type GradeReviewRole = 'subject_teacher' | 'class_teacher' | 'admin';

export interface GradeReviewRequest {
  at: string;
  note?: string;
  by?: { name: string; role: GradeReviewRole };
}

/** One step in a subject's sign-off conversation. */
export interface GradeReviewEvent {
  id: string;
  kind: 'signed_off' | 'reviewed' | 'sent_back';
  at: string;
  from: { id: string; name: string; role: GradeReviewRole };
  to: { role: GradeReviewRole; id?: string; name?: string } | null;
  note: string | null;
}

export interface GradeSignoffWorkflow {
  classSectionId: string;
  className: string;
  termId: string;
  termName: string;
  status:
    | 'awaiting_subject_signoffs'
    | 'awaiting_class_teacher'
    | 'awaiting_admin'
    | 'pending_release'
    | 'released';
  subjects: GradeSignoffSubject[];
  /** The class teacher, who reviews each subject after its teacher. */
  classTeacher?: { id: string; name: string } | null;
  subjectCount: number;
  signedSubjectCount: number;
  classTeacherSignedSubjectCount: number;
  completeSubjectCount: number;
  classTeacherSignedAt?: string;
  adminSignedAt?: string;
  canAdminSignOff: boolean;
  releasedAt?: string;
  canRelease: boolean;
}

/**
 * A subject's result, as the API works it out: the weighted percentage of its assessments for the
 * term, and a letter grade for the subject (single assessments have no letter). Provisional until
 * every assessment is graded and the weights add up to 100.
 */
export interface ReportCardSubjectGroup {
  subject: { _id: string; name: string; code: string };
  /** Only once complete: every assessment graded and weights at 100%. */
  percentage: number | null;
  /** Marks earned so far, out of `scoreOutOf` (the weight graded so far). */
  score: number | null;
  scoreOutOf: number;
  /** @deprecated use `percentage` */
  averagePercentage: number;
  letterGrade: string | null;
  provisional: boolean;
  assessmentCount: number;
  gradedCount: number;
  weightTotal: number | null;
  weightsComplete: boolean;
  termCount: number;
  assessments: Array<{
    _id: string;
    score: number;
    maxScore: number;
    percentage: number;
    remarks?: string;
    termId: string;
    assessmentId: { _id: string; name: string; type: AssessmentType; date: string; weight?: number; maxScore: number };
  }>;
  pendingAssessments: Array<{ _id: string; name: string; type: AssessmentType; date: string; maxScore: number; weight?: number }>;
}

export type ResultStatus = 'in_progress' | 'awaiting_admin' | 'pending_release' | 'released';

export interface ReportCardTerm {
  termId: string;
  termName: string;
  classSectionId: string;
  className: string;
  status: ResultStatus;
  final: boolean;
  average: number | null;
  letterGrade: string | null;
}

/** One subject in a term's results table: SBA + exam = total (out of 100), grade and rank in the subject. */
/** One assessment of a subject in a term, with what the pupil got on it. */
export interface ReportCardAssessment {
  id: string;
  name: string;
  type: string;
  date: string;
  maxScore: number;
  /** Its share of the subject's 100; null when no weight is set. */
  weight: number | null;
  /** The raw score, out of `maxScore`; null when not graded. */
  score: number | null;
  percentage: number | null;
  /** What it adds to the subject total (weight × percentage); null when not graded or unweighted. */
  marks: number | null;
}

export interface TermSubjectResult {
  subjectId: string;
  name: string;
  code?: string;
  teacherName: string | null;
  /** The subject teacher's user id, for their profile page. */
  teacherUserId?: string | null;
  /** Every assessment of the subject this term, oldest first. */
  assessments?: ReportCardAssessment[];
  teacherPhotoUrl: string | null;
  /** Marks from school-based assessment (everything but exams), out of `sbaOutOf`. */
  sba: number | null;
  sbaOutOf: number;
  /** Marks from the exam, out of `examOutOf`. */
  exam: number | null;
  examOutOf: number;
  score: number | null;
  scoreOutOf: number;
  /** The total out of 100; only once complete. */
  percentage: number | null;
  letterGrade: string | null;
  /** The grade's remark on the school's scale, e.g. "Excellent". */
  gradeRemark?: string | null;
  provisional: boolean;
  gradedCount: number;
  assessmentCount: number;
  weightsComplete: boolean;
  signedOff: boolean;
  /** Position in the class for this subject; only once signed off. */
  rank: number | null;
}

export interface TermResults {
  termId: string;
  termName: string;
  classSectionId: string;
  className: string;
  status: ResultStatus;
  final: boolean;
  /** Every subject is fully graded and signed off. */
  allSignedOff: boolean;
  classSize: number;
  subjects: TermSubjectResult[];
  /** Every subject's total added up, and the class position on it; only once all is signed off. */
  rawScore: number | null;
  rawScoreOutOf: number | null;
  classPosition: number | null;
  /** The class teacher's and headteacher's remarks, conduct and interest (any can be empty). */
  notes?: ReportCardNotes | null;
  /** Days present out of days the class's attendance was taken; null when none was taken. */
  attendance?: { present: number; total: number } | null;
  /** The date the next term begins (YYYY-MM-DD), if known. */
  nextTermBegins?: string | null;
  /** The pupil's bill: only for staff with fees access and the pupil's parents. */
  bill?: ReportCardBill;
}

export interface ReportCardNotes {
  classTeacherRemark: string | null;
  conduct: string | null;
  interest: string | null;
  headteacherRemark: string | null;
}

export interface ReportNotesResponse {
  notes: (ReportCardNotes & { studentId: string })[];
  released: boolean;
  suggestions: { conduct: string[]; interest: string[]; classTeacherRemark: string[]; headteacherRemark: string[] };
}

export function getReportNotes(
  accessToken: string,
  query: { termId: string; classSectionId: string },
): Promise<ReportNotesResponse> {
  const params = new URLSearchParams(query);
  return apiRequest<ReportNotesResponse>(`/api/v1/academics/report-notes?${params.toString()}`, { method: 'GET', accessToken });
}

/** Saves a pupil's report card remarks for a term (null clears a field). */
export function saveReportNote(
  accessToken: string,
  payload: { termId: string; classSectionId: string; studentId: string } & Partial<ReportCardNotes>,
): Promise<{ note: ReportCardNotes & { studentId: string } }> {
  return apiRequest<{ note: ReportCardNotes & { studentId: string } }>('/api/v1/academics/report-notes', {
    method: 'PUT',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export interface ReportCardTermBill {
  termName: string;
  currency: string;
  items: { label: string; amount: number }[];
  total: number;
  discount: number;
  paid: number;
  balance: number;
  /** Earlier bills still owed, carried onto this bill as arrears. */
  arrearsItems: { label: string; termName: string | null; amount: number }[];
  arrears: number;
  /** Balance plus arrears. */
  totalToPay: number;
}

/** The bill printed on a report card: this term's, and next term's with arrears carried in. */
export interface ReportCardBill {
  thisTerm: ReportCardTermBill | null;
  nextTerm: ReportCardTermBill | null;
}

/** The report card's letterhead and the pupil's details. */
export interface ReportCardProfile {
  school: { name: string; crestUrl: string | null; contact: SchoolContact };
  student: {
    firstName: string;
    middleName: string | null;
    lastName: string;
    studentNumber: string;
    dateOfBirth: string | null;
    gender: 'male' | 'female' | 'other' | null;
    photoUrl: string | null;
  };
  guardians: { name: string; relationship: string; isPrimary: boolean }[];
}

export interface ReportCardResponse {
  /** Older API versions leave it out. */
  profile?: ReportCardProfile;
  studentId: string;
  termId: string | null;
  subjects: ReportCardSubjectGroup[];
  /** Only once every subject's result is complete. */
  overall: { average: number; letterGrade: string; gradeRemark?: string | null } | null;
  terms: ReportCardTerm[];
  termResults: TermResults[];
  gradeScale: { min: number; grade: string; remark?: string }[];
}

/** The class's pupils whose report card for the term is held from parents and teachers for fees. */
export function getReportCardHolds(
  accessToken: string,
  query: { termId: string; classSectionId: string },
): Promise<{ studentIds: string[] }> {
  return apiRequest<{ studentIds: string[] }>(
    `/api/v1/academics/report-card-holds?termId=${query.termId}&classSectionId=${query.classSectionId}`,
    { method: 'GET', accessToken },
  );
}

export interface ClassResultsSubject {
  subjectId: string;
  name: string;
  code?: string;
  assessmentCount: number;
  weightTotal: number;
  weightsComplete: boolean;
}

export interface ClassResultsRow {
  student: { _id: string; firstName: string; lastName: string; studentNumber: string; photoUrl?: string };
  enrollmentStatus: string | null;
  results: Array<{
    subjectId: string;
    score: number | null;
    scoreOutOf: number;
    percentage: number | null;
    letterGrade: string | null;
    provisional: boolean;
    gradedCount: number;
    assessmentCount: number;
    /** With a single subject asked for: what each assessment adds, by id (null: not graded). */
    assessmentMarks?: Record<string, number | null>;
  }>;
  /** Marks earned across subjects so far; positions rank on this. */
  total: number | null;
  average: number | null;
  letterGrade: string | null;
  provisional: boolean;
  position: number | null;
}

export interface ClassResultsResponse {
  termId: string;
  termName: string;
  classSectionId: string;
  className: string;
  status: ResultStatus;
  final: boolean;
  subjects: ClassResultsSubject[];
  /** With a single subject asked for: its assessments, oldest first, with the weight each counts for. */
  assessments?: Array<{
    _id: string;
    name: string;
    type: string;
    date: string;
    maxScore: number;
    weight: number;
    weightSet: boolean;
  }>;
  rows: ClassResultsRow[];
  gradeScale: { min: number; grade: string }[];
}

/** Every pupil's weighted subject results for a term, with positions, worked out by the API. */
export function getClassResults(
  accessToken: string,
  query: { termId: string; classSectionId: string; subjectId?: string },
): Promise<ClassResultsResponse> {
  const params = new URLSearchParams({ termId: query.termId, classSectionId: query.classSectionId });
  if (query.subjectId) params.set('subjectId', query.subjectId);
  return apiRequest<ClassResultsResponse>(`/api/v1/academics/class-results?${params.toString()}`, {
    method: 'GET',
    accessToken,
  });
}

export function getAssessments(
  accessToken: string,
  filters?: { termId?: string; classSectionId?: string; subjectId?: string },
): Promise<{ assessments: Assessment[] }> {
  const params = new URLSearchParams();
  if (filters?.termId) params.set('termId', filters.termId);
  if (filters?.classSectionId) params.set('classSectionId', filters.classSectionId);
  if (filters?.subjectId) params.set('subjectId', filters.subjectId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ assessments: Assessment[] }>(`/api/v1/academics/assessments${qs}`, {
    method: 'GET',
    accessToken,
  });
}

/** Deletes an assessment with no scores yet. The Exam can't be deleted. */
export function deleteAssessment(accessToken: string, assessmentId: string): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>(`/api/v1/academics/assessments/${encodeURIComponent(assessmentId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function createAssessment(
  accessToken: string,
  payload: {
    termId: string;
    classSectionId: string;
    subjectId: string;
    name: string;
    type: AssessmentType;
    maxScore: number;
    weight?: number;
    date: string;
  },
): Promise<{ assessment: Assessment }> {
  return apiRequest<{ assessment: Assessment }>('/api/v1/academics/assessments', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

/** Change an assessment's name, maximum score or weight (null clears the weight). */
export function updateAssessment(
  accessToken: string,
  assessmentId: string,
  payload: { name?: string; maxScore?: number; weight?: number | null },
): Promise<{ assessment: Assessment }> {
  return apiRequest<{ assessment: Assessment }>(`/api/v1/academics/assessments/${assessmentId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function saveAssessmentGrades(
  accessToken: string,
  assessmentId: string,
  grades: Array<{ studentId: string; score: number; remarks?: string }>,
): Promise<{ assessmentId: string; results: GradeEntryResult[] }> {
  return apiRequest<{ assessmentId: string; results: GradeEntryResult[] }>(
    `/api/v1/academics/assessments/${assessmentId}/grades`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ grades }),
    },
  );
}

export function getExamResults(
  accessToken: string,
  filters?: {
    termId?: string;
    classSectionId?: string;
    subjectId?: string;
    studentId?: string;
    search?: string;
  },
): Promise<{ results: GradeEntryResult[] }> {
  const params = new URLSearchParams();
  if (filters?.termId) params.set('termId', filters.termId);
  if (filters?.classSectionId) params.set('classSectionId', filters.classSectionId);
  if (filters?.subjectId) params.set('subjectId', filters.subjectId);
  if (filters?.studentId) params.set('studentId', filters.studentId);
  if (filters?.search) params.set('search', filters.search);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ results: GradeEntryResult[] }>(`/api/v1/academics/results${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function getGradeSignoffs(
  accessToken: string,
  filters: { termId: string; classSectionId?: string },
): Promise<{ workflows: GradeSignoffWorkflow[] }> {
  const params = new URLSearchParams({ termId: filters.termId });
  if (filters.classSectionId) params.set('classSectionId', filters.classSectionId);
  return apiRequest<{ workflows: GradeSignoffWorkflow[] }>(
    `/api/v1/academics/grade-signoffs?${params.toString()}`,
    { method: 'GET', accessToken },
  );
}

export function approveGradeSignoff(
  accessToken: string,
  payload: { termId: string; classSectionId: string },
): Promise<{ workflow: GradeSignoffWorkflow }> {
  return apiRequest<{ workflow: GradeSignoffWorkflow }>('/api/v1/academics/grade-signoffs/admin', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

/** Reopens a signed-off subject so its teacher can correct it; the teacher is notified. */
export interface GradeSignoffReminderResult {
  reminded: { teacherUserId: string; teacherName: string; tasks: string[]; phonesReached: number }[];
  skipped: { teacherUserId: string; teacherName: string; reason: 'recently_reminded' }[];
  subjectsWithoutTeacher: number;
}

/** Reminds every teacher who still has grades to enter, sign off or review for the term. */
export function remindGradeSignoffs(
  accessToken: string,
  payload: { termId: string },
): Promise<GradeSignoffReminderResult> {
  return apiRequest<GradeSignoffReminderResult>('/api/v1/academics/grade-signoffs/remind', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function sendBackGradeSignoff(
  accessToken: string,
  payload: {
    termId: string;
    classSectionId: string;
    subjectId: string;
    /** Who it goes to: the subject teacher (the default) or the class teacher. */
    to?: 'subject_teacher' | 'class_teacher';
    note?: string;
  },
): Promise<{ workflow: GradeSignoffWorkflow }> {
  return apiRequest<{ workflow: GradeSignoffWorkflow }>('/api/v1/academics/grade-signoffs/send-back', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

/** A subject's sign-off conversation for a class and term, oldest first. */
export function getGradeReviewThread(
  accessToken: string,
  query: { termId: string; classSectionId: string; subjectId: string },
): Promise<{ events: GradeReviewEvent[] }> {
  const params = new URLSearchParams(query);
  return apiRequest<{ events: GradeReviewEvent[] }>(`/api/v1/academics/grade-signoffs/thread?${params.toString()}`, {
    method: 'GET',
    accessToken,
  });
}

export interface NextTermBillCoverage {
  feesEnabled: boolean;
  /** The term after this one; null when none is set up yet. */
  nextTerm: { id: string; name: string; academicYearId: string } | null;
  /** Next term is in a new year: fees by grade reach pupils once they're promoted into it. */
  lastTermOfYear: boolean;
  classes: ClassNextTermFees[];
}

/** One class's pupils and next term's fees: `ready` once everyone is billed. */
export interface ClassNextTermFees {
  classSectionId: string;
  students: number;
  billed: number;
  missing: {
    studentId: string;
    name: string;
    nextGradeLevelId: string | null;
  }[];
  fees: { name: string; pupils: number; total: number; currency: string }[];
  ready: boolean;
}

/** Whether pupils can still be admitted into a year's classes (not once every term, or the year, is closed). */
export function getAdmissionsStatus(
  accessToken: string,
  academicYearId: string,
): Promise<{ open: boolean; closedReason: string | null }> {
  return apiRequest(`/api/v1/admissions/admissions-status?academicYearId=${encodeURIComponent(academicYearId)}`, {
    method: 'GET',
    accessToken,
  });
}

/** For each class, who has been billed for next term and who is missing (report cards carry the bill). */
export function getNextTermBills(accessToken: string, termId: string): Promise<NextTermBillCoverage> {
  return apiRequest<NextTermBillCoverage>(`/api/v1/academics/next-term-bills?termId=${encodeURIComponent(termId)}`, {
    method: 'GET',
    accessToken,
  });
}

/** Releases every approved gradebook in the term that isn't released yet. */
export function releaseAllGradeSignoffs(
  accessToken: string,
  payload: { termId: string },
): Promise<{
  released: { classSectionId: string; className: string }[];
  /** Approved classes held back because items are still open, with what's left. */
  blocked: { classSectionId: string; className: string; issues: string[] }[];
}> {
  return apiRequest('/api/v1/academics/grade-signoffs/release-all', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function releaseGradeSignoff(
  accessToken: string,
  payload: { termId: string; classSectionId: string },
): Promise<{ workflow: GradeSignoffWorkflow }> {
  return apiRequest<{ workflow: GradeSignoffWorkflow }>('/api/v1/academics/grade-signoffs/release', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateExamResult(
  accessToken: string,
  resultId: string,
  payload: { score?: number; remarks?: string },
): Promise<{ result: GradeEntryResult }> {
  return apiRequest<{ result: GradeEntryResult }>(`/api/v1/academics/results/${resultId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteExamResult(
  accessToken: string,
  resultId: string,
): Promise<{ deleted: boolean; resultId: string }> {
  return apiRequest<{ deleted: boolean; resultId: string }>(
    `/api/v1/academics/results/${resultId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

/** A pupil's results for a term (pass its id) or a whole academic year (pass `{ academicYearId }`). */
export function getStudentReportCard(
  accessToken: string,
  studentId: string,
  period?: string | { termId?: string; academicYearId?: string },
): Promise<ReportCardResponse> {
  const filters = typeof period === 'string' ? { termId: period } : period ?? {};
  const params = new URLSearchParams();
  if (filters.termId) params.set('termId', filters.termId);
  if (filters.academicYearId) params.set('academicYearId', filters.academicYearId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<ReportCardResponse>(
    `/api/v1/academics/students/${studentId}/report-card${qs}`,
    {
      method: 'GET',
      accessToken,
    },
  );
}

// --- Academic Year Overview, Key Dates & Subject-Teacher Assignments ---
export interface AcademicYearOverview {
  yearId: string;
  enrolledCount: number;
  pendingCount: number;
  classCount: number;
  termCount: number;
  activeTermCount: number;
  assessmentCount: number;
  eventCount: number;
  /** Pupils to promote, repeat or graduate before the year can be closed. */
  toPromote: { total: number; classes: { classSectionId: string; className: string; pupils: number }[] };
}

export type AcademicEventCategory =
  | 'registration'
  | 'admission'
  | 'assessment'
  | 'examination'
  | 'holiday'
  | 'vacation'
  | 'resumption'
  | 'report_card'
  | 'event';

export interface AcademicEvent {
  _id: string;
  schoolId: string;
  academicYearId: string;
  termId?: string;
  title: string;
  category: AcademicEventCategory;
  startDate: string;
  endDate?: string;
  description?: string;
}

export interface SubjectAssignment {
  _id: string;
  schoolId: string;
  academicYearId: string;
  classSectionId: string | { _id: string; name: string; section?: string };
  subjectId: string | { _id: string; name: string; code: string };
  teacherUserId: string | { _id: string; firstName: string; lastName: string; email?: string; photoUrl?: string } | null;
}

export function getAcademicYearOverview(
  accessToken: string,
  yearId: string,
): Promise<AcademicYearOverview> {
  return apiRequest<AcademicYearOverview>(`/api/v1/directory/academic-years/${yearId}/overview`, {
    method: 'GET',
    accessToken,
  });
}

export function getAcademicEvents(
  accessToken: string,
  filters?: string | { academicYearId?: string; termId?: string },
): Promise<{ events: AcademicEvent[] }> {
  const params = new URLSearchParams();
  if (typeof filters === 'string') {
    if (filters) params.set('academicYearId', filters);
  } else if (filters) {
    if (filters.academicYearId) params.set('academicYearId', filters.academicYearId);
    if (filters.termId) params.set('termId', filters.termId);
  }
  const queryStr = params.toString();
  const qs = queryStr ? `?${queryStr}` : '';
  return apiRequest<{ events: AcademicEvent[] }>(`/api/v1/directory/academic-events${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createAcademicEvent(
  accessToken: string,
  payload: {
    academicYearId: string;
    termId?: string;
    title: string;
    category: AcademicEventCategory;
    startDate: string;
    endDate?: string;
    description?: string;
  },
): Promise<{ event: AcademicEvent }> {
  return apiRequest<{ event: AcademicEvent }>('/api/v1/directory/academic-events', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteAcademicEvent(
  accessToken: string,
  eventId: string,
): Promise<{ deleted: boolean; eventId: string }> {
  return apiRequest<{ deleted: boolean; eventId: string }>(
    `/api/v1/directory/academic-events/${eventId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function getSubjectAssignments(
  accessToken: string,
  filters?: {
    academicYearId?: string;
    classSectionId?: string;
    subjectId?: string;
    teacherUserId?: string;
  },
): Promise<{ assignments: SubjectAssignment[] }> {
  const params = new URLSearchParams();
  if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
  if (filters?.classSectionId) params.set('classSectionId', filters.classSectionId);
  if (filters?.subjectId) params.set('subjectId', filters.subjectId);
  if (filters?.teacherUserId) params.set('teacherUserId', filters.teacherUserId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ assignments: SubjectAssignment[] }>(
    `/api/v1/directory/subject-assignments${qs}`,
    {
      method: 'GET',
      accessToken,
    },
  );
}

export function upsertSubjectAssignment(
  accessToken: string,
  payload: { classSectionId: string; subjectId: string; teacherUserId: string },
): Promise<{ assignment: SubjectAssignment }> {
  return apiRequest<{ assignment: SubjectAssignment }>('/api/v1/directory/subject-assignments', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteSubjectAssignment(
  accessToken: string,
  assignmentId: string,
): Promise<{ deleted: boolean; assignmentId: string }> {
  return apiRequest<{ deleted: boolean; assignmentId: string }>(
    `/api/v1/directory/subject-assignments/${assignmentId}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function unassignSubjectTeacher(
  accessToken: string,
  assignmentId: string,
): Promise<{ assignment: SubjectAssignment }> {
  return apiRequest<{ assignment: SubjectAssignment }>(
    `/api/v1/directory/subject-assignments/${assignmentId}/teacher`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify({ teacherUserId: null }),
    },
  );
}

export interface PromotionDecision {
  studentId: string;
  action: 'promote' | 'repeat' | 'graduate';
  targetClassSectionId?: string;
}

export interface PromotionClass {
  classSectionId: string;
  name: string;
  section: string;
  gradeLevelId: string;
  gradeLevelName: string;
  gradeLevelOrder: number;
  /** The school's highest level: its pupils graduate. */
  isTopLevel: boolean;
  students: number;
}

export interface PromotionOverview {
  sourceYear: { id: string; name: string; endDate: string };
  /** Years that start after this one ends and haven't ended; the first is the default. */
  targetYears: { id: string; name: string; startDate: string; endDate: string }[];
  /** The year's terms in order. */
  terms: { id: string; name: string; closed: boolean }[];
  openTerms: string[];
  allTermsClosed: boolean;
  /** Earlier terms are closed, and every class in the last one is approved (or it is closed too). */
  canPromote: boolean;
  /** Why pupils can't be promoted; null when they can. */
  blockedReason: string | null;
  classes: PromotionClass[];
}

export interface PromotionResult {
  promoted: number;
  repeated: number;
  graduated: number;
  skipped: { studentId: string; reason: string }[];
}

export function getPromotionOverview(accessToken: string, academicYearId: string): Promise<PromotionOverview> {
  return apiRequest<PromotionOverview>(
    `/api/v1/admissions/promotion?academicYearId=${encodeURIComponent(academicYearId)}`,
    { method: 'GET', accessToken },
  );
}

/** Promote, repeat or graduate pupils into a later year; pupils who can't move come back in `skipped`. */
export function promoteStudents(
  accessToken: string,
  payload: { sourceAcademicYearId: string; targetAcademicYearId: string; decisions: PromotionDecision[] },
): Promise<PromotionResult> {
  return apiRequest<PromotionResult>('/api/v1/admissions/promotions', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

// --- Performance Analytics ---
export interface PerformanceGroupItem {
  id: string;
  average: number;
  count: number;
}

export interface PerformanceAnalyticsResponse {
  overallAverage: number | null;
  totalEntries: number;
  byClass: PerformanceGroupItem[];
  bySubject: PerformanceGroupItem[];
  byTerm: PerformanceGroupItem[];
  topStudents: PerformanceGroupItem[];
  supportStudents: PerformanceGroupItem[];
}

export function getPerformanceAnalytics(
  accessToken: string,
  filters?: {
    academicYearId?: string;
    termId?: string;
    classSectionId?: string;
    subjectId?: string;
    studentId?: string;
  },
): Promise<PerformanceAnalyticsResponse> {
  const params = new URLSearchParams();
  if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
  if (filters?.termId) params.set('termId', filters.termId);
  if (filters?.classSectionId) params.set('classSectionId', filters.classSectionId);
  if (filters?.subjectId) params.set('subjectId', filters.subjectId);
  if (filters?.studentId) params.set('studentId', filters.studentId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<PerformanceAnalyticsResponse>(`/api/v1/academics/performance${qs}`, {
    method: 'GET',
    accessToken,
  });
}

// --- Messaging & Announcements ---
export type AnnouncementCategory = 'general' | 'academic' | 'fee' | 'event' | 'urgent';
export type AnnouncementAudience = 'all' | 'teachers' | 'parents' | 'class' | 'individual';

export interface Announcement {
  _id: string;
  schoolId: string;
  title: string;
  body: string;
  imageUrl?: string;
  category: AnnouncementCategory;
  audience: AnnouncementAudience;
  classSectionId?: string;
  targetUserId?: string;
  targetStudentId?: string;
  senderUserId: string;
  publishedAt: string;
}

export function getAnnouncements(
  accessToken: string,
  filters?: {
    audience?: AnnouncementAudience;
    classSectionId?: string;
    targetUserId?: string;
    targetStudentId?: string;
  },
): Promise<{ announcements: Announcement[] }> {
  const params = new URLSearchParams();
  if (filters?.audience) params.set('audience', filters.audience);
  if (filters?.classSectionId) params.set('classSectionId', filters.classSectionId);
  if (filters?.targetUserId) params.set('targetUserId', filters.targetUserId);
  if (filters?.targetStudentId) params.set('targetStudentId', filters.targetStudentId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ announcements: Announcement[] }>(
    `/api/v1/messaging/announcements${qs}`,
    { method: 'GET', accessToken },
  );
}

export function createAnnouncement(
  accessToken: string,
  payload: {
    title: string;
    body: string;
    imageUrl?: string;
    category?: AnnouncementCategory;
    audience?: AnnouncementAudience;
    classSectionId?: string;
    targetUserId?: string;
    targetStudentId?: string;
  },
): Promise<{ announcement: Announcement }> {
  return apiRequest<{ announcement: Announcement }>('/api/v1/messaging/announcements', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateAnnouncement(
  accessToken: string,
  announcementId: string,
  payload: {
    title?: string;
    body?: string;
    imageUrl?: string | null;
    category?: AnnouncementCategory;
    audience?: AnnouncementAudience;
    classSectionId?: string | null;
  },
): Promise<{ announcement: Announcement }> {
  return apiRequest<{ announcement: Announcement }>(
    `/api/v1/messaging/announcements/${announcementId}`,
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}

export function deleteAnnouncement(
  accessToken: string,
  announcementId: string,
): Promise<{ deleted: boolean; announcementId: string }> {
  return apiRequest<{ deleted: boolean; announcementId: string }>(
    `/api/v1/messaging/announcements/${announcementId}`,
    { method: 'DELETE', accessToken },
  );
}

// --- Timetable ---
export interface TimetableSlot {
  _id: string;
  schoolId: string;
  academicYearId: string;
  termId?: string;
  classSectionId: string;
  subjectId: string;
  teacherUserId: string | { _id: string; firstName: string; lastName: string } | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room?: string;
}

export function getTimetableSlots(
  accessToken: string,
  filters?: {
    academicYearId?: string;
    termId?: string;
    classSectionId?: string;
    teacherUserId?: string;
    subjectId?: string;
  },
): Promise<{ slots: TimetableSlot[] }> {
  const params = new URLSearchParams();
  if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
  if (filters?.termId) params.set('termId', filters.termId);
  if (filters?.classSectionId) params.set('classSectionId', filters.classSectionId);
  if (filters?.teacherUserId) params.set('teacherUserId', filters.teacherUserId);
  if (filters?.subjectId) params.set('subjectId', filters.subjectId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ slots: TimetableSlot[] }>(`/api/v1/timetable/slots${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createTimetableSlot(
  accessToken: string,
  payload: {
    academicYearId: string;
    termId: string;
    classSectionId: string;
    subjectId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    room?: string;
  },
): Promise<{ slot: TimetableSlot }> {
  return apiRequest<{ slot: TimetableSlot }>('/api/v1/timetable/slots', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteTimetableSlot(
  accessToken: string,
  slotId: string,
): Promise<{ deleted: boolean; slotId: string }> {
  return apiRequest<{ deleted: boolean; slotId: string }>(
    `/api/v1/timetable/slots/${slotId}`,
    { method: 'DELETE', accessToken },
  );
}

// --- Library ---
export interface LibraryBook {
  _id: string;
  schoolId: string;
  title: string;
  author: string;
  imageUrl?: string;
  isbn?: string;
  category?: string;
  totalCopies: number;
  availableCopies: number;
}

export interface LibraryLoan {
  _id: string;
  schoolId: string;
  bookId: string | { _id: string; title: string; author: string; isbn?: string };
  studentId: string | { _id: string; firstName: string; lastName: string; studentNumber: string };
  borrowedAt: string;
  dueDate: string;
  returnedAt?: string;
  status: 'borrowed' | 'returned' | 'overdue';
  notes?: string;
}

export function getLibraryBooks(accessToken: string): Promise<{ books: LibraryBook[] }> {
  return apiRequest<{ books: LibraryBook[] }>('/api/v1/library/books', {
    method: 'GET',
    accessToken,
  });
}

export function createLibraryBook(
  accessToken: string,
  payload: {
    title: string;
    author: string;
    imageUrl?: string;
    isbn?: string;
    category?: string;
    totalCopies: number;
  },
): Promise<{ book: LibraryBook }> {
  return apiRequest<{ book: LibraryBook }>('/api/v1/library/books', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateLibraryBook(
  accessToken: string,
  bookId: string,
  payload: {
    title?: string;
    author?: string;
    imageUrl?: string | null;
    isbn?: string | null;
    category?: string | null;
    totalCopies?: number;
  },
): Promise<{ book: LibraryBook }> {
  return apiRequest<{ book: LibraryBook }>(`/api/v1/library/books/${bookId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteLibraryBook(
  accessToken: string,
  bookId: string,
): Promise<{ deleted: boolean; bookId: string }> {
  return apiRequest<{ deleted: boolean; bookId: string }>(`/api/v1/library/books/${bookId}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function getLibraryLoans(
  accessToken: string,
  filters?: { studentId?: string; bookId?: string; status?: 'borrowed' | 'returned' | 'overdue' },
): Promise<{ loans: LibraryLoan[] }> {
  const params = new URLSearchParams();
  if (filters?.studentId) params.set('studentId', filters.studentId);
  if (filters?.bookId) params.set('bookId', filters.bookId);
  if (filters?.status) params.set('status', filters.status);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ loans: LibraryLoan[] }>(`/api/v1/library/loans${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function borrowLibraryBook(
  accessToken: string,
  payload: { bookId: string; studentId: string; dueDate: string; notes?: string },
): Promise<{ loan: LibraryLoan }> {
  return apiRequest<{ loan: LibraryLoan }>('/api/v1/library/loans', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function returnLibraryBook(
  accessToken: string,
  loanId: string,
): Promise<{ loan: LibraryLoan }> {
  return apiRequest<{ loan: LibraryLoan }>(`/api/v1/library/loans/${loanId}/return`, {
    method: 'PATCH',
    accessToken,
  });
}

// --- Clubs & Societies ---
export type ClubRole = 'member' | 'president' | 'secretary' | 'captain';

export interface Club {
  _id: string;
  schoolId: string;
  name: string;
  description?: string;
  imageUrl?: string;
  patronTeacherUserId?: string;
  meetingSchedule?: string;
  isActive: boolean;
}

export interface ClubDetails extends Omit<Club, 'patronTeacherUserId'> {
  patronTeacherUserId?: string | {
    _id: string;
    firstName: string;
    lastName: string;
    email?: string;
    photoUrl?: string;
  } | null;
}

export interface ClubMembership {
  _id: string;
  schoolId: string;
  clubId: string | { _id: string; name: string; meetingSchedule?: string };
  studentId: string | {
    _id: string;
    firstName: string;
    lastName: string;
    studentNumber: string;
    photoUrl?: string;
  };
  role: ClubRole;
  joinedAt: string;
}

export function getClubs(
  accessToken: string,
  patronTeacherUserId?: string,
): Promise<{ clubs: Club[] }> {
  const qs = patronTeacherUserId
    ? `?patronTeacherUserId=${encodeURIComponent(patronTeacherUserId)}`
    : '';
  return apiRequest<{ clubs: Club[] }>(`/api/v1/clubs${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function getClub(accessToken: string, clubId: string): Promise<{ club: ClubDetails }> {
  return apiRequest<{ club: ClubDetails }>(`/api/v1/clubs/${clubId}`, {
    method: 'GET',
    accessToken,
  });
}

export function createClub(
  accessToken: string,
  payload: {
    name: string;
    description?: string;
    imageUrl?: string;
    patronTeacherUserId?: string;
    meetingSchedule?: string;
  },
): Promise<{ club: Club }> {
  return apiRequest<{ club: Club }>('/api/v1/clubs', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateClub(
  accessToken: string,
  clubId: string,
  payload: {
    name?: string;
    description?: string | null;
    imageUrl?: string | null;
    patronTeacherUserId?: string | null;
    meetingSchedule?: string | null;
    isActive?: boolean;
  },
): Promise<{ club: Club }> {
  return apiRequest<{ club: Club }>(`/api/v1/clubs/${clubId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteClub(
  accessToken: string,
  clubId: string,
): Promise<{ deleted: boolean; clubId: string }> {
  return apiRequest<{ deleted: boolean; clubId: string }>(`/api/v1/clubs/${clubId}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function getClubMemberships(
  accessToken: string,
  filters?: { clubId?: string; studentId?: string },
): Promise<{ memberships: ClubMembership[] }> {
  const params = new URLSearchParams();
  if (filters?.clubId) params.set('clubId', filters.clubId);
  if (filters?.studentId) params.set('studentId', filters.studentId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ memberships: ClubMembership[] }>(`/api/v1/clubs/memberships${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function addClubMembership(
  accessToken: string,
  payload: { clubId: string; studentId: string; role?: ClubRole },
): Promise<{ membership: ClubMembership }> {
  return apiRequest<{ membership: ClubMembership }>('/api/v1/clubs/memberships', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function removeClubMembership(
  accessToken: string,
  membershipId: string,
): Promise<{ deleted: boolean; membershipId: string }> {
  return apiRequest<{ deleted: boolean; membershipId: string }>(
    `/api/v1/clubs/memberships/${membershipId}`,
    { method: 'DELETE', accessToken },
  );
}

// --- Hostels / Halls ---
export interface Hostel {
  _id: string;
  schoolId: string;
  name: string;
  gender: 'mixed' | 'male' | 'female';
  housemasterUserId?: string;
  capacity: number;
  description?: string;
}

export interface HostelDetails extends Omit<Hostel, 'housemasterUserId'> {
  housemasterUserId?:
    | string
    | {
        _id: string;
        firstName: string;
        lastName: string;
        email?: string;
        photoUrl?: string;
      }
    | null;
}

export interface HostelAllocation {
  _id: string;
  schoolId: string;
  hostelId: string | { _id: string; name: string; gender: string };
  studentId:
    | string
    | {
        _id: string;
        firstName: string;
        lastName: string;
        studentNumber: string;
        photoUrl?: string;
      };
  academicYearId?: string;
  roomNumber: string;
  bedNumber?: string;
  status: 'active' | 'vacated';
  allocatedAt: string;
}

export function getHostels(
  accessToken: string,
  housemasterUserId?: string,
): Promise<{ hostels: Hostel[] }> {
  const qs = housemasterUserId
    ? `?housemasterUserId=${encodeURIComponent(housemasterUserId)}`
    : '';
  return apiRequest<{ hostels: Hostel[] }>(`/api/v1/hostels${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function getHostel(
  accessToken: string,
  hostelId: string,
): Promise<{ hostel: HostelDetails }> {
  return apiRequest<{ hostel: HostelDetails }>(`/api/v1/hostels/${hostelId}`, {
    method: 'GET',
    accessToken,
  });
}

export function createHostel(
  accessToken: string,
  payload: {
    name: string;
    gender: 'mixed' | 'male' | 'female';
    housemasterUserId?: string;
    capacity: number;
    description?: string;
  },
): Promise<{ hostel: Hostel }> {
  return apiRequest<{ hostel: Hostel }>('/api/v1/hostels', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateHostel(
  accessToken: string,
  hostelId: string,
  payload: {
    name?: string;
    gender?: 'mixed' | 'male' | 'female';
    housemasterUserId?: string | null;
    capacity?: number;
    description?: string | null;
  },
): Promise<{ hostel: Hostel }> {
  return apiRequest<{ hostel: Hostel }>(`/api/v1/hostels/${hostelId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteHostel(
  accessToken: string,
  hostelId: string,
): Promise<{ deleted: boolean; hostelId: string }> {
  return apiRequest<{ deleted: boolean; hostelId: string }>(`/api/v1/hostels/${hostelId}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function getHostelAllocations(
  accessToken: string,
  filters?: { hostelId?: string; studentId?: string; status?: 'active' | 'vacated' },
): Promise<{ allocations: HostelAllocation[] }> {
  const params = new URLSearchParams();
  if (filters?.hostelId) params.set('hostelId', filters.hostelId);
  if (filters?.studentId) params.set('studentId', filters.studentId);
  if (filters?.status) params.set('status', filters.status);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ allocations: HostelAllocation[] }>(`/api/v1/hostels/allocations${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function allocateHostelRoom(
  accessToken: string,
  payload: {
    hostelId: string;
    studentId: string;
    academicYearId?: string;
    roomNumber: string;
    bedNumber?: string;
  },
): Promise<{ allocation: HostelAllocation }> {
  return apiRequest<{ allocation: HostelAllocation }>('/api/v1/hostels/allocations', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function vacateHostelAllocation(
  accessToken: string,
  allocationId: string,
): Promise<{ allocation: HostelAllocation }> {
  return apiRequest<{ allocation: HostelAllocation }>(
    `/api/v1/hostels/allocations/${allocationId}/vacate`,
    { method: 'PATCH', accessToken },
  );
}

// --- Staff Leave Management ---
export type LeaveType = 'annual' | 'sick' | 'maternity' | 'study' | 'other';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest {
  _id: string;
  schoolId: string;
  teacherUserId:
    | string
    | { _id: string; firstName: string; lastName: string; email?: string; photoUrl?: string };
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
}

export function getLeaveRequests(
  accessToken: string,
  filters?: { teacherUserId?: string; status?: LeaveStatus },
): Promise<{ leaves: LeaveRequest[] }> {
  const params = new URLSearchParams();
  if (filters?.teacherUserId) params.set('teacherUserId', filters.teacherUserId);
  if (filters?.status) params.set('status', filters.status);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ leaves: LeaveRequest[] }>(`/api/v1/leaves${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createLeaveRequest(
  accessToken: string,
  payload: {
    teacherUserId: string;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  },
): Promise<{ leave: LeaveRequest }> {
  return apiRequest<{ leave: LeaveRequest }>('/api/v1/leaves', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateLeaveStatus(
  accessToken: string,
  leaveId: string,
  status: LeaveStatus,
): Promise<{ leave: LeaveRequest }> {
  return apiRequest<{ leave: LeaveRequest }>(`/api/v1/leaves/${leaveId}/status`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify({ status }),
  });
}

// --- HR & Staff Records ---
export type EmploymentType = 'permanent' | 'contract' | 'part_time';
export type EmploymentStatus = 'active' | 'on_leave' | 'suspended' | 'resigned' | 'retired';

export interface StaffRecord {
  _id: string;
  schoolId: string;
  teacherUserId:
    | string
    | { _id: string; firstName: string; lastName: string; email?: string; photoUrl?: string };
  employeeCode?: string;
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  department?: string;
  designation?: string;
  hireDate?: string;
  qualifications?: string;
}

export function getStaffRecords(
  accessToken: string,
  teacherUserId?: string,
): Promise<{ records: StaffRecord[] }> {
  const qs = teacherUserId ? `?teacherUserId=${encodeURIComponent(teacherUserId)}` : '';
  return apiRequest<{ records: StaffRecord[] }>(`/api/v1/hr/records${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function upsertStaffRecord(
  accessToken: string,
  teacherUserId: string,
  payload: {
    employmentType: EmploymentType;
    employmentStatus: EmploymentStatus;
    department?: string;
    designation?: string;
    hireDate?: string;
    qualifications?: string;
  },
): Promise<{ record: StaffRecord }> {
  return apiRequest<{ record: StaffRecord }>(`/api/v1/hr/records/${teacherUserId}`, {
    method: 'PUT',
    accessToken,
    body: JSON.stringify(payload),
  });
}

// --- Document Repository ---
export type DocumentOwnerType = 'student' | 'teacher' | 'parent' | 'school';

export interface DocumentRecord {
  _id: string;
  schoolId: string;
  ownerType: DocumentOwnerType;
  ownerId?: string;
  title: string;
  category: string;
  fileUrl: string;
  publicId?: string;
  originalName?: string;
  mimeType?: string;
  sizeBytes?: number;
  status: 'pending' | 'verified';
  createdAt: string;
}

export function getDocuments(
  accessToken: string,
  filters?: { ownerType?: DocumentOwnerType; ownerId?: string },
): Promise<{ documents: DocumentRecord[] }> {
  const params = new URLSearchParams();
  if (filters?.ownerType) params.set('ownerType', filters.ownerType);
  if (filters?.ownerId) params.set('ownerId', filters.ownerId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ documents: DocumentRecord[] }>(`/api/v1/documents${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createDocumentRecord(
  accessToken: string,
  payload: {
    ownerType: DocumentOwnerType;
    ownerId?: string;
    title: string;
    category: string;
    fileUrl: string;
    publicId?: string;
    originalName?: string;
    mimeType?: string;
    sizeBytes?: number;
  },
): Promise<{ document: DocumentRecord }> {
  return apiRequest<{ document: DocumentRecord }>('/api/v1/documents', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function verifyDocumentRecord(
  accessToken: string,
  documentId: string,
  status: 'pending' | 'verified',
): Promise<{ document: DocumentRecord }> {
  return apiRequest<{ document: DocumentRecord }>(`/api/v1/documents/${documentId}/verify`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify({ status }),
  });
}

export function deleteDocumentRecord(
  accessToken: string,
  documentId: string,
): Promise<{ deleted: boolean; documentId: string }> {
  return apiRequest<{ deleted: boolean; documentId: string }>(
    `/api/v1/documents/${documentId}`,
    { method: 'DELETE', accessToken },
  );
}

// --- School Shop ---
export interface ShopItem {
  _id: string;
  schoolId: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  sku?: string;
  imageUrl?: string;
  description?: string;
}

export interface ShopOrder {
  _id: string;
  schoolId: string;
  itemId: string | { _id: string; name: string; category: string; price: number };
  studentId: string | { _id: string; firstName: string; lastName: string; studentNumber: string };
  quantity: number;
  totalAmount: number;
  amountPaid?: number;
  status: 'paid' | 'pending';
  purchasedAt: string;
}

export function getShopItems(accessToken: string): Promise<{ items: ShopItem[] }> {
  return apiRequest<{ items: ShopItem[] }>('/api/v1/shop/items', {
    method: 'GET',
    accessToken,
  });
}

export function getShopItem(
  accessToken: string,
  itemId: string,
): Promise<{ item: ShopItem }> {
  return apiRequest<{ item: ShopItem }>(`/api/v1/shop/items/${itemId}`, {
    method: 'GET',
    accessToken,
  });
}

export function createShopItem(
  accessToken: string,
  payload: {
    name: string;
    category: string;
    price: number;
    stock: number;
    sku?: string;
    imageUrl?: string;
    description?: string;
  },
): Promise<{ item: ShopItem }> {
  return apiRequest<{ item: ShopItem }>('/api/v1/shop/items', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateShopItem(
  accessToken: string,
  itemId: string,
  payload: {
    name?: string;
    category?: string;
    price?: number;
    stock?: number;
    sku?: string | null;
    imageUrl?: string | null;
    description?: string | null;
  },
): Promise<{ item: ShopItem }> {
  return apiRequest<{ item: ShopItem }>(`/api/v1/shop/items/${itemId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteShopItem(
  accessToken: string,
  itemId: string,
): Promise<{ deleted: boolean; itemId: string }> {
  return apiRequest<{ deleted: boolean; itemId: string }>(`/api/v1/shop/items/${itemId}`, {
    method: 'DELETE',
    accessToken,
  });
}

export function getShopOrders(
  accessToken: string,
  studentId?: string,
): Promise<{ orders: ShopOrder[] }> {
  const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : '';
  return apiRequest<{ orders: ShopOrder[] }>(`/api/v1/shop/orders${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createShopOrder(
  accessToken: string,
  payload: {
    itemId: string;
    studentId: string;
    quantity: number;
    amountPaid?: number;
    status?: 'paid' | 'pending';
  },
): Promise<{ order: ShopOrder }> {
  return apiRequest<{ order: ShopOrder }>('/api/v1/shop/orders', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateShopOrder(
  accessToken: string,
  orderId: string,
  payload: {
    quantity?: number;
    amountPaid?: number;
    status?: 'paid' | 'pending';
  },
): Promise<{ order: ShopOrder }> {
  return apiRequest<{ order: ShopOrder }>(`/api/v1/shop/orders/${orderId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function deleteShopOrder(
  accessToken: string,
  orderId: string,
): Promise<{ deleted: boolean; orderId: string }> {
  return apiRequest<{ deleted: boolean; orderId: string }>(`/api/v1/shop/orders/${orderId}`, {
    method: 'DELETE',
    accessToken,
  });
}

// --- Help & Support ---
export type TicketCategory = 'technical' | 'billing' | 'academic' | 'general';
export type TicketPriority = 'low' | 'medium' | 'high';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  _id: string;
  schoolId: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdByUserId:
    | string
    | { _id: string; firstName: string; lastName: string; email?: string; phone?: string; photoUrl?: string };
  /** Teacher, parent or other staff; null if they're no longer at the school. */
  requesterRole?: 'school_admin' | 'teacher' | 'parent' | 'staff' | null;
  createdAt: string;
}

export function getSupportTickets(
  accessToken: string,
  status?: TicketStatus,
): Promise<{ tickets: SupportTicket[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<{ tickets: SupportTicket[] }>(`/api/v1/support/tickets${qs}`, {
    method: 'GET',
    accessToken,
  });
}

export function createSupportTicket(
  accessToken: string,
  payload: {
    subject: string;
    description: string;
    category?: TicketCategory;
    priority?: TicketPriority;
  },
): Promise<{ ticket: SupportTicket }> {
  return apiRequest<{ ticket: SupportTicket }>('/api/v1/support/tickets', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function updateSupportTicketStatus(
  accessToken: string,
  ticketId: string,
  status: TicketStatus,
): Promise<{ ticket: SupportTicket }> {
  return apiRequest<{ ticket: SupportTicket }>(`/api/v1/support/tickets/${ticketId}/status`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify({ status }),
  });
}

/**
 * Whether this user manages the school's billing: only the root user does. An older API that
 * does not say yet is taken as yes for administrators, so the owner never loses Billing.
 */
export function managesBilling(bootstrap: Pick<BootstrapResponse, 'user'>): boolean {
  return bootstrap.user.role === 'school_admin' && bootstrap.user.isSchoolOwner !== false;
}

/** One band of a grading scale: a percentage from `min` up earns `grade`, described by `remark`. */
export interface GradeBand {
  min: number;
  grade: string;
  remark?: string;
}

export type GradingPresetKey = 'standard' | 'ges_basic' | 'ges_standards' | 'waec';

export interface GradingScaleResponse {
  preset: GradingPresetKey | 'custom';
  bands: GradeBand[];
  presets: { key: GradingPresetKey; name: string; description: string; bands: GradeBand[] }[];
}

export function getGradingScale(accessToken: string): Promise<GradingScaleResponse> {
  return apiRequest<GradingScaleResponse>('/api/v1/academics/grading-scale', { method: 'GET', accessToken });
}

/** Sets the school's scale: a ready-made one (optionally edited), or `custom` with its own bands. */
export function saveGradingScale(
  accessToken: string,
  payload: { preset: GradingPresetKey | 'custom'; bands?: GradeBand[] },
): Promise<{ preset: string; bands: GradeBand[] }> {
  return apiRequest<{ preset: string; bands: GradeBand[] }>('/api/v1/academics/grading-scale', {
    method: 'PUT',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export type ImportKind = 'students' | 'teachers';

export interface ImportResult {
  /** `errors`: the row is skipped. `warnings`: worth a look, but the row imports. */
  rows: { row: number; label: string; errors: string[]; warnings?: string[] }[];
  valid: number;
  invalid: number;
  /** Set when the import ran (not just checked). */
  imported?: number;
}

/** Checks (commit false) or imports (commit true) pupils or teachers from spreadsheet rows. */
export function importPeople(
  accessToken: string,
  kind: ImportKind,
  payload: { rows: Record<string, string>[]; commit: boolean; sendWelcome?: boolean },
): Promise<ImportResult> {
  return apiRequest<ImportResult>(`/api/v1/directory/import/${kind}`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

// ─── Parent concerns ─────────────────────────────────────────────────────────

export type ConcernTopic = 'performance' | 'attendance' | 'other';
export type ConcernStatus = 'open' | 'in_progress' | 'resolved';

/** A parent's general concern about their child; the school sets a status and replies once. */
export interface Concern {
  _id: string;
  topic: ConcernTopic;
  message: string;
  status: ConcernStatus;
  createdAt: string;
  updatedAt: string;
  student: { _id: string; firstName: string; lastName: string; photoUrl?: string } | null;
  className?: string;
  parent?: { _id: string; firstName: string; lastName: string; phone?: string; photoUrl?: string } | null;
  classTeacherName?: string;
  reply: { text: string; at: string; byName?: string } | null;
}

export function getConcerns(accessToken: string): Promise<{ concerns: Concern[] }> {
  return apiRequest<{ concerns: Concern[] }>('/api/v1/directory/concerns', { method: 'GET', accessToken });
}

export function updateConcern(
  accessToken: string,
  concernId: string,
  payload: { status?: ConcernStatus; reply?: string },
): Promise<{ concern: Concern }> {
  return apiRequest<{ concern: Concern }>(`/api/v1/directory/concerns/${concernId}`, {
    method: 'PATCH',
    accessToken,
    body: JSON.stringify(payload),
  });
}

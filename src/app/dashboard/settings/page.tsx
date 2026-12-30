'use client';

import { StyledSelect } from '@/components/styled-select';

import {
  Building2,
  Camera,
  Clock,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  MapPin,
  Save,
  User,
  X,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CountryPicker } from '@/components/country-picker';
import { OnlinePaymentsSettings } from '@/components/fees/online-payments-settings';
import { GradingScaleSettings } from '@/components/academics/grading-scale-settings';
import { ExportDataSettings } from '@/components/settings/export-data-settings';
import { useAdmin } from '@/lib/admin-context';
import {
  ApiClientError,
  changePassword,
  updateProfile,
  updateSchoolDetails,
  uploadImage,
  uploadSchoolCrest,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { TimePicker } from '@/components/time-picker';
import { SchoolLocationPicker } from '@/components/school-location-picker';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';

type Tab = 'school' | 'grading' | 'payments' | 'export' | 'profile' | 'security';

function isTab(value: string | null): value is Tab {
  return (
    value === 'school' ||
    value === 'grading' ||
    value === 'payments' ||
    value === 'export' ||
    value === 'profile' ||
    value === 'security'
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  const { bootstrap, refreshBootstrap } = useAdmin();
  const isFullAdmin = bootstrap?.user.role === 'school_admin';
  // The tab follows ?tab= in the address, also when a link changes it while Settings is open.
  const searchTab = useSearchParams().get('tab');
  const [tab, setTab] = useState<Tab>(isTab(searchTab) ? searchTab : 'school');
  const [seenSearchTab, setSeenSearchTab] = useState(searchTab);
  if (searchTab !== seenSearchTab) {
    setSeenSearchTab(searchTab);
    setTab(isTab(searchTab) ? searchTab : 'school');
  }
  // Staff with a role only manage their own profile here.
  const activeTab: Tab =
    !isFullAdmin && (tab === 'school' || tab === 'grading' || tab === 'payments' || tab === 'export') ? 'profile' : tab;

  // --- School tab state ---
  const [schoolName, setSchoolName] = useState(bootstrap?.school.name ?? '');
  const [crestUrl, setCrestUrl] = useState(bootstrap?.school.crestUrl ?? '');
  const [country, setCountry] = useState(bootstrap?.school.settings.country ?? 'GH');
  const [currency, setCurrency] = useState(bootstrap?.school.settings.currency ?? 'GHS');
  const [timezone, setTimezone] = useState(bootstrap?.school.settings.timezone ?? 'Africa/Accra');
  const [calendarType, setCalendarType] = useState<'terms' | 'semesters'>(
    bootstrap?.school.settings.academicCalendarType ?? 'terms',
  );
  const [teacherAttendanceStartTime, setTeacherAttendanceStartTime] = useState(
    bootstrap?.school.settings.teacherAttendanceStartTime ?? '08:00',
  );
  const [registerRemindersEnabled, setRegisterRemindersEnabled] = useState(
    bootstrap?.school.settings.registerRemindersEnabled ?? true,
  );
  const [registerReminderTime, setRegisterReminderTime] = useState(
    bootstrap?.school.settings.registerReminderTime ?? '09:00',
  );
  const [geofenceLatitude, setGeofenceLatitude] = useState(
    bootstrap?.school.settings.teacherAttendanceGeofence?.latitude.toString() ?? '',
  );
  const [geofenceLongitude, setGeofenceLongitude] = useState(
    bootstrap?.school.settings.teacherAttendanceGeofence?.longitude.toString() ?? '',
  );
  const [geofenceRadius, setGeofenceRadius] = useState(
    bootstrap?.school.settings.teacherAttendanceGeofence?.radiusMeters.toString() ?? '100',
  );
  // The pin on the map, once both coordinates are valid numbers.
  const geofencePoint = (() => {
    const lat = Number(geofenceLatitude);
    const lng = Number(geofenceLongitude);
    if (!geofenceLatitude.trim() || !geofenceLongitude.trim()) return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { latitude: lat, longitude: lng };
  })();
  const [contactPhone, setContactPhone] = useState(bootstrap?.school.contact?.phone ?? '');
  const [contactWhatsapp, setContactWhatsapp] = useState(bootstrap?.school.contact?.whatsapp ?? '');
  const [contactEmail, setContactEmail] = useState(bootstrap?.school.contact?.email ?? '');
  const [contactAddress, setContactAddress] = useState(bootstrap?.school.contact?.address ?? '');
  const [contactHours, setContactHours] = useState(bootstrap?.school.contact?.officeHours ?? '');
  const [uploadingCrest, setUploadingCrest] = useState(false);
  const [savingSchool, setSavingSchool] = useState(false);
  const crestInputRef = useRef<HTMLInputElement | null>(null);

  // --- Profile tab state ---
  const [firstName, setFirstName] = useState(bootstrap?.user.firstName ?? '');
  const [lastName, setLastName] = useState(bootstrap?.user.lastName ?? '');
  const [phone, setPhone] = useState(bootstrap?.user.phone ?? '');
  const [photoUrl, setPhotoUrl] = useState(bootstrap?.user.photoUrl ?? '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // --- Security tab state ---
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!bootstrap) return;
    Promise.resolve().then(() => {
      setSchoolName(bootstrap.school.name ?? '');
      setCrestUrl(bootstrap.school.crestUrl ?? '');
      setContactPhone(bootstrap.school.contact?.phone ?? '');
      setContactWhatsapp(bootstrap.school.contact?.whatsapp ?? '');
      setContactEmail(bootstrap.school.contact?.email ?? '');
      setContactAddress(bootstrap.school.contact?.address ?? '');
      setContactHours(bootstrap.school.contact?.officeHours ?? '');
      setCountry(bootstrap.school.settings.country ?? 'GH');
      setCurrency(bootstrap.school.settings.currency ?? 'GHS');
      setTimezone(bootstrap.school.settings.timezone ?? 'Africa/Accra');
      setCalendarType(bootstrap.school.settings.academicCalendarType ?? 'terms');
      setTeacherAttendanceStartTime(
        bootstrap.school.settings.teacherAttendanceStartTime ?? '08:00',
      );
      setRegisterRemindersEnabled(bootstrap.school.settings.registerRemindersEnabled ?? true);
      setRegisterReminderTime(bootstrap.school.settings.registerReminderTime ?? '09:00');
      setGeofenceLatitude(
        bootstrap.school.settings.teacherAttendanceGeofence?.latitude.toString() ?? '',
      );
      setGeofenceLongitude(
        bootstrap.school.settings.teacherAttendanceGeofence?.longitude.toString() ?? '',
      );
      setGeofenceRadius(
        bootstrap.school.settings.teacherAttendanceGeofence?.radiusMeters.toString() ?? '100',
      );
      setFirstName(bootstrap.user.firstName ?? '');
      setLastName(bootstrap.user.lastName ?? '');
      setPhone(bootstrap.user.phone ?? '');
      setPhotoUrl(bootstrap.user.photoUrl ?? '');
    });
  }, [bootstrap]);

  if (!bootstrap) return null;

  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase();

  async function handleCrestChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const token = getAccessToken();
    if (!token) return;

    setUploadingCrest(true);
    try {
      const result = await uploadSchoolCrest(token, file);
      if (result.crestUrl) {
        setCrestUrl(result.crestUrl);
      }
      await refreshBootstrap();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Failed to upload school crest.',
      );
    } finally {
      setUploadingCrest(false);
    }
  }

  async function handleSchoolSave(e: FormEvent) {
    e.preventDefault();
    if (!schoolName.trim()) {
      toast.error('School name is required.');
      return;
    }

    const latitude = geofenceLatitude.trim();
    const longitude = geofenceLongitude.trim();
    if (Boolean(latitude) !== Boolean(longitude)) {
      toast.error('Enter both geofence coordinates, or leave both blank to disable geofencing.');
      return;
    }

    let teacherAttendanceGeofence: {
      latitude: number;
      longitude: number;
      radiusMeters: number;
    } | null = null;
    if (latitude && longitude) {
      const parsedLatitude = Number(latitude);
      const parsedLongitude = Number(longitude);
      const parsedRadius = Number(geofenceRadius);
      if (
        !Number.isFinite(parsedLatitude) ||
        parsedLatitude < -90 ||
        parsedLatitude > 90 ||
        !Number.isFinite(parsedLongitude) ||
        parsedLongitude < -180 ||
        parsedLongitude > 180
      ) {
        toast.error('Enter valid latitude and longitude coordinates.');
        return;
      }
      if (!Number.isFinite(parsedRadius) || parsedRadius < 1 || parsedRadius > 20000) {
        toast.error('Geofence radius must be between 1 and 20,000 metres.');
        return;
      }
      teacherAttendanceGeofence = {
        latitude: parsedLatitude,
        longitude: parsedLongitude,
        radiusMeters: parsedRadius,
      };
    }

    setSavingSchool(true);
    const token = getAccessToken();
    if (!token) return;

    try {
      await updateSchoolDetails(token, {
        name: schoolName.trim(),
        crestUrl: crestUrl || null,
        contact: {
          phone: contactPhone.trim(),
          whatsapp: contactWhatsapp.trim(),
          email: contactEmail.trim(),
          address: contactAddress.trim(),
          officeHours: contactHours.trim(),
        },
        settings: {
          country: country.trim().toUpperCase(),
          currency: currency.trim().toUpperCase(),
          timezone: timezone.trim(),
          academicCalendarType: calendarType,
          teacherAttendanceStartTime,
          teacherAttendanceGeofence,
          registerRemindersEnabled,
          registerReminderTime,
        },
      });
      await refreshBootstrap();
      toast.success('School settings updated.');
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Failed to save school settings.',
      );
    } finally {
      setSavingSchool(false);
    }
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const token = getAccessToken();
    if (!token) return;

    setUploadingPhoto(true);
    try {
      const result = await uploadImage(token, file);
      setPhotoUrl(result.url);
      await updateProfile(token, { photoUrl: result.url });
      await refreshBootstrap();
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleProfileSave(e: FormEvent) {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      toast.error('First name and last name are required.');
      return;
    }
    setSavingProfile(true);
    const token = getAccessToken();
    if (!token) return;

    try {
      await updateProfile(token, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim() || null,
        photoUrl: photoUrl || null,
      });
      await refreshBootstrap();
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSave(e: FormEvent) {
    e.preventDefault();

    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    setSavingPassword(true);
    const token = getAccessToken();
    if (!token) return;

    try {
      await changePassword(token, currentPassword, newPassword);
      toast.success('Password changed. Use it next time you sign in.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold text-[var(--krakye-text)]">Settings</h1>
        <p className="text-sm text-[var(--krakye-muted)] mt-1">
          Manage your school details, administrator profile, and account security.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex w-fit max-w-full gap-1 p-1 overflow-x-auto bg-[var(--krakye-bg)] rounded-xl border border-[var(--krakye-border)]">
        {(
          [
            { id: 'school', label: 'School', icon: Building2 },
            { id: 'grading', label: 'Grading', icon: GraduationCap },
            { id: 'payments', label: 'Online Payments', icon: CreditCard },
            { id: 'export', label: 'Export Data', icon: Download },
            { id: 'profile', label: 'Profile', icon: User },
            { id: 'security', label: 'Security', icon: KeyRound },
          ] as { id: Tab; label: string; icon: typeof User }[]
        )
          .filter(({ id }) => isFullAdmin || (id !== 'school' && id !== 'grading' && id !== 'payments' && id !== 'export'))
          .map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`shrink-0 flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-full transition cursor-pointer ${
                activeTab === id
                  ? 'bg-[var(--krakye-surface)] text-[var(--krakye-purple)] shadow-sm'
                  : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
      </div>

      {/* School Tab */}
      {activeTab === 'school' && (
        <form
          onSubmit={handleSchoolSave}
          className="bg-[var(--krakye-surface)] rounded-2xl border border-[var(--krakye-border)] overflow-hidden lg:grid lg:grid-cols-[220px_minmax(0,1fr)]"
        >
          {/* School Crest section */}
          <div className="p-6 border-b lg:border-b-0 lg:border-r border-[var(--krakye-border)]/70 lg:flex lg:flex-col lg:items-center lg:justify-start lg:text-center">
            <p className="text-xs font-semibold text-[var(--krakye-text)] tracking-wide mb-4">
              School Crest
            </p>
            <div className="flex items-center gap-5 lg:flex-col">
              <div className="relative">
                <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-[var(--krakye-purple)]/40 bg-[var(--krakye-tint)]/50 text-[var(--krakye-purple)] text-2xl font-bold flex items-center justify-center shrink-0 p-1">
                  {crestUrl ? (
                    <NextImage
                      src={crestUrl} width={80} height={80} unoptimized={!canOptimizeImage(crestUrl)}
                      alt={`${schoolName} crest`}
                      className="w-full h-full object-contain rounded-full"
                    />
                  ) : (
                    (schoolName[0]?.toUpperCase() ?? 'K')
                  )}
                </div>
                {uploadingCrest && (
                  <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>

              <div className="space-y-2 lg:flex lg:flex-col lg:items-center">
                <input
                  ref={crestInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/svg+xml"
                  onChange={handleCrestChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingCrest}
                  onClick={() => crestInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-sm font-medium hover:bg-purple-100 transition disabled:opacity-60 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {uploadingCrest ? 'Uploading...' : 'Upload crest'}
                </button>
                {crestUrl && (
                  <button
                    type="button"
                    onClick={() => setCrestUrl('')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
                <p className="text-xs text-[var(--krakye-muted)]">PNG, JPG, WebP or SVG</p>
              </div>
            </div>
          </div>

          {/* School Details section */}
          <div className="p-6 space-y-4">
            <p className="text-xs font-semibold text-[var(--krakye-text)] tracking-wide mb-2">
              School Details
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="schoolName"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  School Name
                </label>
                <input
                  id="schoolName"
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                  School Code
                </label>
                <input
                  type="text"
                  disabled
                  value={bootstrap.school.code}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)] text-[var(--krakye-muted)] cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                  School Slug
                </label>
                <input
                  type="text"
                  disabled
                  value={bootstrap.school.slug}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)] text-[var(--krakye-muted)] cursor-not-allowed"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="country"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Country
                </label>
                <CountryPicker id="country" value={country} onChange={setCountry} />
              </div>
              <div>
                <label
                  htmlFor="currency"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Currency
                </label>
                <input
                  id="currency"
                  type="text"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  placeholder="GHS"
                  className="w-full px-3.5 py-2.5 text-sm uppercase rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div>
                <label
                  htmlFor="timezone"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Timezone
                </label>
                <input
                  id="timezone"
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Africa/Accra"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div>
                <label
                  htmlFor="calendarType"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Academic Calendar
                </label>
                <StyledSelect
                  id="calendarType"
                  value={calendarType}
                  onChange={(e) => setCalendarType(e.target.value as 'terms' | 'semesters')}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                >
                  <option value="terms">Terms</option>
                  <option value="semesters">Semesters</option>
                </StyledSelect>
              </div>
            </div>

            <div className="border-t border-[var(--krakye-border)]/70 pt-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[var(--krakye-text)] tracking-wide">
                  Contact Details
                </p>
                <p className="text-xs text-[var(--krakye-muted)] mt-1">
                  Parents see these on the Contact School screen in the Parent app, and can call,
                  message or email the school from there. Leave a field blank to hide it.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="contactPhone"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Phone
                </label>
                <input
                  id="contactPhone"
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="0302 123 456"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div>
                <label
                  htmlFor="contactWhatsapp"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  WhatsApp
                </label>
                <input
                  id="contactWhatsapp"
                  type="tel"
                  value={contactWhatsapp}
                  onChange={(e) => setContactWhatsapp(e.target.value)}
                  placeholder="024 000 0000"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="contactEmail"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Email
                </label>
                <input
                  id="contactEmail"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="office@school.edu.gh"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="contactAddress"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Address
                </label>
                <input
                  id="contactAddress"
                  type="text"
                  value={contactAddress}
                  onChange={(e) => setContactAddress(e.target.value)}
                  placeholder="12 School Road, Accra"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="contactHours"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Office Hours
                </label>
                <input
                  id="contactHours"
                  type="text"
                  value={contactHours}
                  onChange={(e) => setContactHours(e.target.value)}
                  placeholder="Mon to Fri, 7:30am to 4pm"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              </div>
            </div>

            <div className="border-t border-[var(--krakye-border)]/70 pt-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[var(--krakye-text)] tracking-wide">
                  Teacher Attendance
                </p>
                <p className="text-xs text-[var(--krakye-muted)] mt-1">
                  Attendance time uses the school timezone. Geofencing is optional.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="teacherAttendanceStartTime"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Late After
                  </label>
                  <TimePicker
                    id="teacherAttendanceStartTime"
                    value={teacherAttendanceStartTime}
                    onChange={setTeacherAttendanceStartTime}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-text)]">
                  <MapPin className="w-3.5 h-3.5" />
                  School Location
                </p>
                <SchoolLocationPicker
                  latitude={geofencePoint?.latitude ?? null}
                  longitude={geofencePoint?.longitude ?? null}
                  radiusMeters={Number(geofenceRadius)}
                  onChange={(lat, lng) => {
                    setGeofenceLatitude(String(lat));
                    setGeofenceLongitude(String(lng));
                  }}
                  onClear={() => {
                    setGeofenceLatitude('');
                    setGeofenceLongitude('');
                  }}
                />
              </div>

              {/* The radius only means something once the school is on the map. */}
              {geofencePoint ? (
                <div className="max-w-xs">
                  <label
                    htmlFor="geofenceRadius"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                  >
                    Check-In Radius (Metres)
                  </label>
                  <input
                    id="geofenceRadius"
                    type="number"
                    min="1"
                    max="20000"
                    step="1"
                    value={geofenceRadius}
                    onChange={(e) => setGeofenceRadius(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                  />
                  <p className="mt-1.5 text-xs text-[var(--krakye-muted)]">
                    How far from the pin teachers can check in. 100 m suits most schools.
                  </p>
                </div>
              ) : null}

              <details className="group">
                <summary className="cursor-pointer text-xs font-semibold text-[var(--krakye-purple)] hover:underline">
                  Enter coordinates instead
                </summary>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="geofenceLatitude"
                    className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                  >
                    School Latitude
                  </label>
                  <input
                    id="geofenceLatitude"
                    type="number"
                    min="-90"
                    max="90"
                    step="any"
                    inputMode="decimal"
                    value={geofenceLatitude}
                    onChange={(e) => setGeofenceLatitude(e.target.value)}
                    placeholder="e.g. 5.6037"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                  />
                </div>
                  <div>
                  <label
                    htmlFor="geofenceLongitude"
                    className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                  >
                    School Longitude
                  </label>
                  <input
                    id="geofenceLongitude"
                    type="number"
                    min="-180"
                    max="180"
                    step="any"
                    inputMode="decimal"
                    value={geofenceLongitude}
                    onChange={(e) => setGeofenceLongitude(e.target.value)}
                    placeholder="e.g. -0.1870"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                  />
                </div>
                </div>
              </details>
              <p className="text-xs text-[var(--krakye-muted)]">
                Check-ins after the Late After time are marked late. With no school location set,
                teachers can check in without location verification.
              </p>
            </div>

            <div className="border-t border-[var(--krakye-border)]/70 pt-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[var(--krakye-text)] tracking-wide">
                    Daily Register Reminder
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)] mt-1">
                    Every school weekday, class teachers who have not recorded the register by this
                    time get a reminder on their phone. Weekends, holidays and days outside a term are
                    skipped.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={registerRemindersEnabled}
                  aria-label="Daily register reminder"
                  onClick={() => setRegisterRemindersEnabled((on) => !on)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                    registerRemindersEnabled ? 'bg-[var(--krakye-purple)]' : 'bg-gray-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      registerRemindersEnabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div
                  className={registerRemindersEnabled ? '' : 'pointer-events-none opacity-50'}
                  aria-disabled={!registerRemindersEnabled}
                >
                  <label
                    htmlFor="registerReminderTime"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Remind At
                  </label>
                  <TimePicker
                    id="registerReminderTime"
                    value={registerReminderTime}
                    onChange={setRegisterReminderTime}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingSchool || uploadingCrest}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer shadow-sm shadow-purple-600/20"
              >
                <Save className="w-4 h-4" />
                {savingSchool ? 'Saving...' : 'Save school details'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleProfileSave}
          className="bg-[var(--krakye-surface)] rounded-2xl border border-[var(--krakye-border)] overflow-hidden lg:grid lg:grid-cols-[220px_minmax(0,1fr)]"
        >
          {/* Photo section */}
          <div className="p-6 border-b lg:border-b-0 lg:border-r border-[var(--krakye-border)]/70 lg:flex lg:flex-col lg:items-center lg:justify-center lg:text-center">
            <p className="text-xs font-semibold text-[var(--krakye-text)] tracking-wide mb-4">
              Profile Photo
            </p>
            <div className="flex items-center gap-5 lg:flex-col">
              <div className="relative">
                <div className="w-20 h-20 rounded-full overflow-hidden bg-[var(--krakye-purple)] text-white text-2xl font-bold flex items-center justify-center shrink-0">
                  {photoUrl ? (
                    <NextImage
                      src={photoUrl} width={80} height={80} unoptimized={!canOptimizeImage(photoUrl)}
                      alt="Profile photo"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
                {uploadingPhoto && (
                  <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>

              <div className="space-y-2 lg:flex lg:flex-col lg:items-center">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-sm font-medium hover:bg-purple-100 transition disabled:opacity-60 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {uploadingPhoto ? 'Uploading...' : 'Upload photo'}
                </button>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
                <p className="text-xs text-[var(--krakye-muted)]">JPG, PNG or WebP · Max 10 MB</p>
              </div>
            </div>
          </div>

          {/* Name section */}
          <div className="p-6 space-y-4">
            <p className="text-xs font-semibold text-[var(--krakye-text)] tracking-wide mb-2">
              Personal Information
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="firstName"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  First Name
                </label>
                <input
                  id="firstName"
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div>
                <label
                  htmlFor="lastName"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Last Name
                </label>
                <input
                  id="lastName"
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
              <div>
                <label
                  htmlFor="phone"
                  className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                >
                  Phone Number
                </label>
                <input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
                <p className="text-xs text-[var(--krakye-muted)] mt-1">
                  Account phone number; it must not be assigned to another user.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={bootstrap.user.email}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)] text-[var(--krakye-muted)] cursor-not-allowed"
                />
                <p className="text-xs text-[var(--krakye-muted)] mt-1">
                  Email address cannot be changed here.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingProfile || uploadingPhoto}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer shadow-sm shadow-purple-600/20"
              >
                <Save className="w-4 h-4" />
                {savingProfile ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      )}

      {activeTab === 'grading' && <GradingScaleSettings />}

      {activeTab === 'payments' && <OnlinePaymentsSettings />}

      {activeTab === 'export' && <ExportDataSettings />}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <form
          onSubmit={handlePasswordSave}
          className="bg-[var(--krakye-surface)] rounded-2xl border border-[var(--krakye-border)] p-6 space-y-4"
        >
          <p className="text-xs font-semibold text-[var(--krakye-text)] tracking-wide mb-2">
            Change Password
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="currentPassword"
                className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
              >
                Current Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="currentPassword"
                  type={showCurrent ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]"
                >
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="newPassword"
                className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="newPassword"
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="confirmPassword"
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer shadow-sm shadow-purple-600/20"
            >
              <KeyRound className="w-4 h-4" />
              {savingPassword ? 'Updating...' : 'Update password'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

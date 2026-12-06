'use client';

import { StyledSelect } from '@/components/styled-select';

import {
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MapPin,
  Save,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CountryPicker } from '@/components/country-picker';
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

type Tab = 'school' | 'profile' | 'security';

export default function SettingsPage() {
  const { bootstrap, refreshBootstrap } = useAdmin();
  const isFullAdmin = bootstrap?.user.role === 'school_admin';
  const [tab, setTab] = useState<Tab>('school');
  // Staff with a role only manage their own profile here.
  const activeTab: Tab = !isFullAdmin && tab === 'school' ? 'profile' : tab;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t === 'school' || t === 'profile' || t === 'security') {
      Promise.resolve().then(() => {
        setTab(t);
      });
    }
  }, []);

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
  const [geofenceLatitude, setGeofenceLatitude] = useState(
    bootstrap?.school.settings.teacherAttendanceGeofence?.latitude.toString() ?? '',
  );
  const [geofenceLongitude, setGeofenceLongitude] = useState(
    bootstrap?.school.settings.teacherAttendanceGeofence?.longitude.toString() ?? '',
  );
  const [geofenceRadius, setGeofenceRadius] = useState(
    bootstrap?.school.settings.teacherAttendanceGeofence?.radiusMeters.toString() ?? '100',
  );
  const [uploadingCrest, setUploadingCrest] = useState(false);
  const [savingSchool, setSavingSchool] = useState(false);
  const [schoolSuccess, setSchoolSuccess] = useState(false);
  const [schoolError, setSchoolError] = useState<string | null>(null);
  const crestInputRef = useRef<HTMLInputElement | null>(null);

  // --- Profile tab state ---
  const [firstName, setFirstName] = useState(bootstrap?.user.firstName ?? '');
  const [lastName, setLastName] = useState(bootstrap?.user.lastName ?? '');
  const [phone, setPhone] = useState(bootstrap?.user.phone ?? '');
  const [photoUrl, setPhotoUrl] = useState(bootstrap?.user.photoUrl ?? '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // --- Security tab state ---
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (!bootstrap) return;
    Promise.resolve().then(() => {
      setSchoolName(bootstrap.school.name ?? '');
      setCrestUrl(bootstrap.school.crestUrl ?? '');
      setCountry(bootstrap.school.settings.country ?? 'GH');
      setCurrency(bootstrap.school.settings.currency ?? 'GHS');
      setTimezone(bootstrap.school.settings.timezone ?? 'Africa/Accra');
      setCalendarType(bootstrap.school.settings.academicCalendarType ?? 'terms');
      setTeacherAttendanceStartTime(bootstrap.school.settings.teacherAttendanceStartTime ?? '08:00');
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
    setSchoolError(null);
    try {
      const result = await uploadSchoolCrest(token, file);
      if (result.crestUrl) {
        setCrestUrl(result.crestUrl);
      }
      await refreshBootstrap();
    } catch (err) {
      setSchoolError(err instanceof ApiClientError ? err.message : 'Failed to upload school crest.');
    } finally {
      setUploadingCrest(false);
    }
  }

  async function handleSchoolSave(e: FormEvent) {
    e.preventDefault();
    if (!schoolName.trim()) {
      setSchoolError('School name is required.');
      return;
    }

    const latitude = geofenceLatitude.trim();
    const longitude = geofenceLongitude.trim();
    if (Boolean(latitude) !== Boolean(longitude)) {
      setSchoolError('Enter both geofence coordinates, or leave both blank to disable geofencing.');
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
        setSchoolError('Enter valid latitude and longitude coordinates.');
        return;
      }
      if (!Number.isFinite(parsedRadius) || parsedRadius < 1 || parsedRadius > 20000) {
        setSchoolError('Geofence radius must be between 1 and 20,000 metres.');
        return;
      }
      teacherAttendanceGeofence = {
        latitude: parsedLatitude,
        longitude: parsedLongitude,
        radiusMeters: parsedRadius,
      };
    }

    setSchoolError(null);
    setSchoolSuccess(false);
    setSavingSchool(true);
    const token = getAccessToken();
    if (!token) return;

    try {
      await updateSchoolDetails(token, {
        name: schoolName.trim(),
        crestUrl: crestUrl || null,
        settings: {
          country: country.trim().toUpperCase(),
          currency: currency.trim().toUpperCase(),
          timezone: timezone.trim(),
          academicCalendarType: calendarType,
          teacherAttendanceStartTime,
          teacherAttendanceGeofence,
        },
      });
      await refreshBootstrap();
      setSchoolSuccess(true);
      setTimeout(() => setSchoolSuccess(false), 3000);
    } catch (err) {
      setSchoolError(err instanceof ApiClientError ? err.message : 'Failed to save school settings.');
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
    setProfileError(null);
    try {
      const result = await uploadImage(token, file);
      setPhotoUrl(result.url);
      await updateProfile(token, { photoUrl: result.url });
      await refreshBootstrap();
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err) {
      setProfileError(err instanceof ApiClientError ? err.message : 'Failed to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleProfileSave(e: FormEvent) {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      setProfileError('First name and last name are required.');
      return;
    }
    setProfileError(null);
    setProfileSuccess(false);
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
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err) {
      setProfileError(err instanceof ApiClientError ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSave(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setSavingPassword(true);
    const token = getAccessToken();
    if (!token) return;

    try {
      await changePassword(token, currentPassword, newPassword);
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(false), 4000);
    } catch (err) {
      setPasswordError(
        err instanceof ApiClientError ? err.message : 'Failed to change password.',
      );
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold text-[var(--krakye-text)]">Settings</h1>
        <p className="text-sm text-[var(--krakye-muted)] mt-1">
          Manage your school details, administrator profile, and account security.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-[var(--krakye-bg)] rounded-xl border border-[var(--krakye-border)]">
        {(
          [
            { id: 'school', label: 'School', icon: Building2 },
            { id: 'profile', label: 'Profile', icon: User },
            { id: 'security', label: 'Security', icon: KeyRound },
          ] as { id: Tab; label: string; icon: typeof User }[]
        ).filter(({ id }) => isFullAdmin || id !== 'school').map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-full transition cursor-pointer ${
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
          className="bg-[var(--krakye-surface)] rounded-2xl border border-[var(--krakye-border)] overflow-hidden"
        >
          {/* School Crest section */}
          <div className="p-6 border-b border-[var(--krakye-border)]/70">
            <p className="text-xs font-semibold text-[var(--krakye-text)] uppercase tracking-wide mb-4">
              School Crest
            </p>
            <div className="flex items-center gap-5">
              <div className="relative">
                <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-[var(--krakye-purple)]/40 bg-[var(--krakye-tint)]/50 text-[var(--krakye-purple)] text-2xl font-bold flex items-center justify-center shrink-0 p-1">
                  {crestUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={crestUrl}
                      alt={`${schoolName} crest`}
                      className="w-full h-full object-contain rounded-full"
                    />
                  ) : (
                    schoolName[0]?.toUpperCase() ?? 'K'
                  )}
                </div>
                {uploadingCrest && (
                  <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>

              <div className="space-y-2">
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
            <p className="text-xs font-semibold text-[var(--krakye-text)] uppercase tracking-wide mb-2">
              School Details
            </p>

            <div>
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

            <div className="grid grid-cols-2 gap-4">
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

            <div className="grid grid-cols-2 gap-4">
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
            </div>

            <div className="grid grid-cols-2 gap-4">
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
                <p className="text-xs font-semibold text-[var(--krakye-text)] uppercase tracking-wide">
                  Teacher Attendance
                </p>
                <p className="text-xs text-[var(--krakye-muted)] mt-1">
                  Attendance time uses the school timezone. Geofencing is optional.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="teacherAttendanceStartTime"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Late after
                  </label>
                  <input
                    id="teacherAttendanceStartTime"
                    type="time"
                    required
                    value={teacherAttendanceStartTime}
                    onChange={(e) => setTeacherAttendanceStartTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition"
                  />
                </div>
                <div>
                  <label
                    htmlFor="geofenceRadius"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Geofence radius (metres)
                  </label>
                  <input
                    id="geofenceRadius"
                    type="number"
                    min="1"
                    max="20000"
                    step="1"
                    value={geofenceRadius}
                    onChange={(e) => setGeofenceRadius(e.target.value)}
                    disabled={!geofenceLatitude.trim() && !geofenceLongitude.trim()}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition disabled:opacity-50"
                  />
                </div>
              </div>
              <p className="text-xs text-[var(--krakye-muted)]">
                Check-ins after this time are marked late.
              </p>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="geofenceLatitude"
                    className="block text-xs font-semibold text-[var(--krakye-text)] mb-1.5"
                  >
                    School latitude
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
                    School longitude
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
              <p className="text-xs text-[var(--krakye-muted)]">
                Leave both coordinates blank to allow check-in without location verification.
              </p>
            </div>

            {schoolError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                {schoolError}
              </div>
            )}

            {schoolSuccess && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                School settings updated successfully.
              </div>
            )}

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
          className="bg-[var(--krakye-surface)] rounded-2xl border border-[var(--krakye-border)] overflow-hidden"
        >
          {/* Photo section */}
          <div className="p-6 border-b border-[var(--krakye-border)]/70">
            <p className="text-xs font-semibold text-[var(--krakye-text)] uppercase tracking-wide mb-4">
              Profile Photo
            </p>
            <div className="flex items-center gap-5">
              <div className="relative">
                <div className="w-20 h-20 rounded-full overflow-hidden bg-[var(--krakye-purple)] text-white text-2xl font-bold flex items-center justify-center shrink-0">
                  {photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoUrl} alt="Profile photo" className="w-full h-full object-cover" />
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

              <div className="space-y-2">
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
            <p className="text-xs font-semibold text-[var(--krakye-text)] uppercase tracking-wide mb-2">
              Personal Information
            </p>

            <div className="grid grid-cols-2 gap-4">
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

            {profileError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                {profileError}
              </div>
            )}

            {profileSuccess && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Profile updated successfully.
              </div>
            )}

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

      {/* Security Tab */}
      {activeTab === 'security' && (
        <form
          onSubmit={handlePasswordSave}
          className="bg-[var(--krakye-surface)] rounded-2xl border border-[var(--krakye-border)] p-6 space-y-4"
        >
          <p className="text-xs font-semibold text-[var(--krakye-text)] uppercase tracking-wide mb-2">
            Change Password
          </p>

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

          {passwordError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {passwordError}
            </div>
          )}

          {passwordSuccess && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              Password changed successfully. Use it on your next sign in.
            </div>
          )}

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

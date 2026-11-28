'use client';

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CountryPicker, getCountryLabel } from '@/components/country-picker';
import { ApiClientError, registerSchool } from '@/lib/api-client';
import { saveTokens } from '@/lib/auth-storage';

export default function RegisterSchoolPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: School details
  const [schoolName, setSchoolName] = useState('');
  const [country, setCountry] = useState('GH');

  // Step 2: Admin account
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 3: Terms agreement
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function goToStep2() {
    setError(null);
    if (schoolName.trim().length < 2) {
      setError('Please enter your school name.');
      return;
    }
    setStep(2);
  }

  function goToStep3(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!firstName.trim() || !lastName.trim()) {
      setError('Please enter your first and last name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setStep(3);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!agreedToTerms) {
      setError('Please accept the Terms of Service and Privacy Policy to continue.');
      return;
    }
    setIsSubmitting(true);

    try {
      const res = await registerSchool({
        schoolName: schoolName.trim(),
        country,
        admin: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        },
      });

      saveTokens({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      });

      router.replace('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to reach the Krakye API. Make sure the backend server is running.');
      }
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-8 bg-[var(--krakye-bg)]">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 bg-[var(--krakye-surface)] rounded-3xl shadow-xl shadow-purple-950/5 overflow-hidden border border-purple-100/60">
        {/* Left Progress & Brand Panel */}
        <section className="md:col-span-4 p-8 flex flex-col justify-between text-white bg-gradient-to-br from-[#7B2FF7] via-[#6E2CF2] to-[#5E17EB] relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
          <div className="absolute -bottom-16 -left-10 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />

          <div className="relative z-10 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" strokeWidth={1.8} />
            </div>
            <span className="text-xl font-bold tracking-tight">krakye</span>
          </div>

          <div className="relative z-10 my-8 space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-purple-200">
                School Onboarding
              </p>
              <h1 className="text-2xl font-bold leading-snug mt-1">
                Launch your school in minutes.
              </h1>
            </div>

            <ol className="space-y-3 text-xs">
              {[
                { num: 1, label: 'School Profile' },
                { num: 2, label: 'Admin Account' },
                { num: 3, label: 'Terms Agreement' },
              ].map((item) => {
                const active = step === item.num;
                const done = step > item.num;
                return (
                  <li key={item.num} className="flex items-center gap-3">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-semibold transition ${
                        done
                          ? 'bg-white text-[var(--krakye-purple-deep)]'
                          : active
                            ? 'bg-white/25 text-white ring-2 ring-white'
                            : 'bg-white/10 text-purple-200'
                      }`}
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : item.num}
                    </span>
                    <span className={active || done ? 'font-semibold text-white' : 'text-purple-200'}>
                      {item.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="relative z-10 text-xs text-purple-200/90">
            Choose and customize modules once you&apos;re inside.
          </div>
        </section>

        {/* Right Form Panel */}
        <section className="md:col-span-8 p-8 sm:p-10 flex flex-col justify-between">
          <div>
            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-[var(--krakye-text)]">School details</h2>
                  <p className="text-sm text-[var(--krakye-muted)] mt-1">
                    Tell us about your school to get started.
                  </p>
                </div>

                <div>
                  <label htmlFor="schoolName" className="block text-xs font-semibold mb-1.5">
                    School Name
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="schoolName"
                      type="text"
                      required
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="e.g. Krakye Elite Academy"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="country" className="block text-xs font-semibold mb-1.5">
                    Country
                  </label>
                  <CountryPicker id="country" value={country} onChange={setCountry} />
                </div>

                <div className="pt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={goToStep2}
                    className="py-2.5 px-5 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                  >
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <form onSubmit={goToStep3} className="space-y-4">
                <div className="mb-5">
                  <h2 className="text-2xl font-bold text-[var(--krakye-text)]">
                    Administrator account
                  </h2>
                  <p className="text-sm text-[var(--krakye-muted)] mt-1">
                    Create the primary admin login for{' '}
                    <span className="font-semibold">{schoolName}</span>.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="firstName" className="block text-xs font-semibold mb-1.5">
                      First Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="firstName"
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Kwame"
                        className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)]"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="lastName" className="block text-xs font-semibold mb-1.5">
                      Last Name
                    </label>
                    <input
                      id="lastName"
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Mensah"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="adminEmail" className="block text-xs font-semibold mb-1.5">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="adminEmail"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@school.edu"
                        className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="phone" className="block text-xs font-semibold mb-1.5">
                      Phone (Optional)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+233 20 000 0000"
                        className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="adminPassword" className="block text-xs font-semibold mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="adminPassword"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="py-2.5 px-4 rounded-xl text-sm font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                  <button
                    type="submit"
                    className="py-2.5 px-5 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                  >
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {step === 3 && (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <h2 className="text-2xl font-bold text-[var(--krakye-text)]">
                    Review &amp; Terms Agreement
                  </h2>
                  <p className="text-sm text-[var(--krakye-muted)] mt-1">
                    Confirm your details and accept the terms to create your school workspace.
                  </p>
                </div>

                <div className="rounded-2xl bg-[var(--krakye-tint)] border border-purple-100 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--krakye-muted)]">School</span>
                    <span className="font-semibold text-[var(--krakye-text)]">{schoolName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--krakye-muted)]">Country</span>
                    <span className="font-semibold text-[var(--krakye-text)]">
                      {getCountryLabel(country)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--krakye-muted)]">Administrator</span>
                    <span className="font-semibold text-[var(--krakye-text)]">
                      {firstName} {lastName} ({email})
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[var(--krakye-border)] p-4 space-y-2 text-xs text-[var(--krakye-muted)] leading-relaxed">
                  <div className="flex items-center gap-2 font-semibold text-[var(--krakye-text)]">
                    <ShieldCheck className="w-4 h-4 text-[var(--krakye-purple)]" />
                    <span>SaaS &amp; Module Billing Notice</span>
                  </div>
                  <p>
                    Your school starts with core workspace access. Once signed in, you can enable or
                    disable modules anytime—pricing is based on the active modules you choose.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-[var(--krakye-purple)] cursor-pointer"
                  />
                  <span className="text-xs text-[var(--krakye-muted)] leading-relaxed">
                    I agree to the{' '}
                    <span className="font-semibold text-[var(--krakye-text)]">
                      Krakye Terms of Service
                    </span>{' '}
                    and{' '}
                    <span className="font-semibold text-[var(--krakye-text)]">Privacy Policy</span>.
                  </span>
                </label>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="py-2.5 px-4 rounded-xl text-sm font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="py-2.5 px-5 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer shadow-sm shadow-purple-600/20"
                  >
                    {isSubmitting ? 'Registering school...' : 'Register School'}
                    {!isSubmitting && <ArrowRight className="w-4 h-4" />}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="mt-7 pt-5 border-t border-[var(--krakye-border)] text-center text-xs text-[var(--krakye-muted)]">
            Already registered?{' '}
            <Link href="/login" className="font-semibold text-[var(--krakye-purple)] hover:underline">
              Sign in instead
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { OFFICE_GROUPS } from '../../constants/options';
import { useDocTrack } from '../../context/DocTrackContext';
import type { UserRole } from '../../types/doctrack';
import { ChmsuSeal } from '../common/StatusBadge';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            hd?: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            options: Record<string, string | number | boolean>
          ) => void;
        };
      };
    };
  }
}

const GoogleLogo: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.94H1.29v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.3 14.3A7.22 7.22 0 0 1 4.92 12c0-.8.14-1.57.38-2.3V6.6H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.4l4.01-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l4.01 3.1C6.24 6.87 8.88 4.76 12 4.76z"
    />
  </svg>
);

export const WorkspaceAccessPage: React.FC = () => {
  const { authConfig, configError, loginWithCredentials, registerAccount, signInWithGoogle } =
    useDocTrack();

  const offices = authConfig?.offices ?? [];
  const usersCount = authConfig?.stats?.usersCount ?? 0;
  const needsInitialSetup = authConfig !== null && usersCount === 0;
  const allowedDomains = authConfig?.googleAllowedDomains ?? ['chmsu.edu.ph'];
  const primaryDomain = allowedDomains[0] || 'chmsu.edu.ph';
  const domainLabel = allowedDomains.map((d) => `@${d}`).join(' / ');

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Login Form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Registration / Initial Setup Form
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [regRole, setRegRole] = useState<UserRole>('regular');
  const [regOfficeGroup, setRegOfficeGroup] = useState('');
  const [regOfficeId, setRegOfficeId] = useState('');
  const [newOfficeName, setNewOfficeName] = useState('');
  const [newOfficeCode, setNewOfficeCode] = useState('');
  const [regRoleTitle, setRegRoleTitle] = useState('');

  // First-time University Google Sign-In Onboarding State
  const [pendingGoogleAuth, setPendingGoogleAuth] = useState<{
    credential: string;
    email: string;
    name: string;
  } | null>(null);
  const [googleRole, setGoogleRole] = useState<UserRole>('regular');
  const [googleOfficeGroup, setGoogleOfficeGroup] = useState('');
  const [googleOfficeId, setGoogleOfficeId] = useState('');
  const [googleRoleTitle, setGoogleRoleTitle] = useState('');
  const [googleOnboardingBusy, setGoogleOnboardingBusy] = useState(false);
  const [googleOnboardingError, setGoogleOnboardingError] = useState('');

  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const availableOfficeGroups = (() => {
    const groups: string[] = [...OFFICE_GROUPS];
    for (const o of offices) {
      if (o.officeGroup && !groups.includes(o.officeGroup)) {
        groups.push(o.officeGroup);
      }
    }
    if (offices.some((o) => !o.officeGroup)) {
      groups.push('Other Offices');
    }
    return groups;
  })();

  const getOfficesForGroup = (group: string) => {
    if (!group) return [];
    if (group === 'Other Offices') return offices.filter((o) => !o.officeGroup);
    return offices.filter((o) => o.officeGroup === group);
  };

  const filteredRegOffices = getOfficesForGroup(regOfficeGroup);
  const filteredGoogleOffices = getOfficesForGroup(googleOfficeGroup);

  useEffect(() => {
    if (regOfficeId && !filteredRegOffices.some((o) => o.id === regOfficeId)) {
      setRegOfficeId('');
    }
  }, [regOfficeGroup, regOfficeId, filteredRegOffices]);

  useEffect(() => {
    if (googleOfficeId && !filteredGoogleOffices.some((o) => o.id === googleOfficeId)) {
      setGoogleOfficeId('');
    }
  }, [googleOfficeGroup, googleOfficeId, filteredGoogleOffices]);

  useEffect(() => {
    const clientId = authConfig?.googleClientId;
    if (!clientId || !googleBtnRef.current || needsInitialSetup) return;

    const tryInit = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return false;
      window.google.accounts.id.initialize({
        client_id: clientId,
        hd: allowedDomains.length === 1 ? primaryDomain : undefined,
        callback: async (response) => {
          setSubmitting(true);
          setErrorMsg('');
          try {
            const result = await signInWithGoogle({ credential: response.credential });
            if (result.requiresOnboarding && result.googleProfile) {
              setPendingGoogleAuth({
                credential: response.credential,
                email: result.googleProfile.email,
                name: result.googleProfile.name,
              });
              setGoogleRole('regular');
              setGoogleOfficeGroup('');
              setGoogleOfficeId('');
              setGoogleRoleTitle('');
              setGoogleOnboardingError('');
            }
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
          } finally {
            setSubmitting(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        text: 'continue_with',
        shape: 'rectangular',
      });
      return true;
    };

    if (!tryInit()) {
      const timer = setInterval(() => {
        if (tryInit()) clearInterval(timer);
      }, 300);
      return () => clearInterval(timer);
    }
  }, [
    authConfig?.googleClientId,
    allowedDomains.length,
    primaryDomain,
    mode,
    needsInitialSetup,
    signInWithGoogle,
  ]);

  const handleCompleteGoogleOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleAuth) return;
    setGoogleOnboardingError('');
    if (!googleOfficeGroup) {
      setGoogleOnboardingError('Please select your Office Group first.');
      return;
    }
    if (!googleOfficeId) {
      setGoogleOnboardingError('Please select your Office.');
      return;
    }
    setGoogleOnboardingBusy(true);
    try {
      await signInWithGoogle({
        credential: pendingGoogleAuth.credential,
        onboarding: {
          role: googleRole,
          officeId: googleOfficeId,
          roleTitle: googleRoleTitle.trim(),
        },
      });
      setPendingGoogleAuth(null);
    } catch (err) {
      setGoogleOnboardingError(
        err instanceof Error ? err.message : 'Unable to complete registration.'
      );
    } finally {
      setGoogleOnboardingBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!loginEmail.trim() || !loginPassword) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithCredentials(loginEmail.trim(), loginPassword);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid email address or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!regName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!regEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    const creatingOffice = offices.length === 0;
    if (creatingOffice && (!newOfficeName.trim() || !newOfficeCode.trim())) {
      setErrorMsg('Please enter both an Office / Unit Name and Office Code.');
      return;
    }
    if (!creatingOffice && !regOfficeGroup) {
      setErrorMsg('Please select an Office Group first.');
      return;
    }
    if (!creatingOffice && !regOfficeId) {
      setErrorMsg('Please select your Office.');
      return;
    }

    const effectiveRole: UserRole = needsInitialSetup ? 'admin' : regRole;

    setSubmitting(true);
    try {
      await registerAccount({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        role: effectiveRole,
        officeId: creatingOffice ? undefined : regOfficeId,
        newOfficeName: creatingOffice ? newOfficeName.trim() : undefined,
        newOfficeCode: creatingOffice ? newOfficeCode.trim().toUpperCase() : undefined,
        roleTitle:
          regRoleTitle.trim() ||
          (effectiveRole === 'admin'
            ? 'System Administrator'
            : effectiveRole === 'approver'
              ? 'Office Reviewing Officer'
              : 'Faculty / Staff'),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const creatingOffice = offices.length === 0;

  return (
    <div className="min-h-screen bg-[#F3F6F3] flex flex-col">
      {/* Institutional Header */}
      <header className="border-b border-chmsu-950/15 bg-gradient-to-r from-chmsu-950 via-chmsu-900 to-chmsu-800 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3.5">
            <ChmsuSeal size="lg" />
            <div>
              <div className="flex items-center gap-2.5">
                <span className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
                  CHMSU DocTrack
                </span>
                <span className="hidden rounded-full bg-gold-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-gold-200 ring-1 ring-gold-400/40 sm:inline-block">
                  Talisay Campus
                </span>
              </div>
              <p className="text-xs text-chmsu-100/90 sm:text-sm">
                Document Tracking &amp; Records Routing System · Carlos Hilado Memorial State
                University
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:py-12">
        {needsInitialSetup ? (
          /* INITIAL ADMINISTRATOR SETUP WIZARD (Only shown before first admin exists) */
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-chmsu-100 text-chmsu-800">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-chmsu-700">
                  Initial System Setup
                </span>
                <h1 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
                  Create Administrator Account
                </h1>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Configure the primary System Administrator account and initial administrative office
              to initialize CHMSU DocTrack. Additional offices, approval paths, and staff accounts
              can be managed from the Admin Portal after signing in.
            </p>

            {errorMsg && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Administrator Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Full name"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Institutional Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="name@chmsu.edu.ph"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {creatingOffice ? (
                  <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Primary Office / Unit <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          required
                          value={newOfficeName}
                          onChange={(e) => setNewOfficeName(e.target.value)}
                          placeholder="Office name (e.g., Information and Communications Technology Unit)"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-chmsu-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          required
                          value={newOfficeCode}
                          onChange={(e) => setNewOfficeCode(e.target.value.toUpperCase())}
                          placeholder="Code (e.g., ICT)"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono-code text-sm uppercase text-slate-900 focus:border-chmsu-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Office Group <span className="text-rose-500">*</span>
                      </label>
                      <select
                        required
                        value={regOfficeGroup}
                        onChange={(e) => {
                          setRegOfficeGroup(e.target.value);
                          setRegOfficeId('');
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                      >
                        <option value="">-- Select Office Group --</option>
                        {availableOfficeGroups.map((group) => (
                          <option key={group} value={group}>
                            {group}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Office <span className="text-rose-500">*</span>
                      </label>
                      <select
                        required
                        disabled={!regOfficeGroup}
                        value={regOfficeId}
                        onChange={(e) => setRegOfficeId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="">
                          {regOfficeGroup ? '-- Select Office --' : '-- Select an Office Group first --'}
                        </option>
                        {filteredRegOffices.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Position / Title
                  </label>
                  <input
                    type="text"
                    value={regRoleTitle}
                    onChange={(e) => setRegRoleTitle(e.target.value)}
                    placeholder="e.g., Systems Administrator"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 pr-9 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showRegPw ? 'Hide password' : 'Show password'}
                    >
                      {showRegPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type={showRegPw ? 'text' : 'password'}
                    required
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-chmsu-700 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Initializing System...
                  </>
                ) : (
                  <>
                    Complete Setup &amp; Sign In
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          /* STANDARD INSTITUTIONAL AUTH PORTAL */
          <div className="grid w-full items-stretch gap-8 lg:grid-cols-12">
            {/* LEFT BRANDING PANEL */}
            <div className="hidden flex-col justify-between rounded-2xl bg-gradient-to-br from-chmsu-950 via-chmsu-900 to-chmsu-800 p-8 text-white shadow-sm lg:col-span-5 lg:flex">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-gold-200 ring-1 ring-white/15">
                  <Building2 className="h-3.5 w-3.5" />
                  CHMSU Talisay Campus Portal
                </div>
                <h1 className="mt-5 font-display text-3xl font-extrabold leading-tight tracking-tight">
                  Streamlined Campus Document Routing &amp; Tracking
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-chmsu-100/85">
                  Submit, route, verify, sign, and monitor official university documents across
                  colleges and administrative offices with real-time accountability.
                </p>

                <div className="mt-8 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-gold-300">
                      <FileCheck2 className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">
                        Multi-Stage Approval Routing
                      </div>
                      <p className="mt-0.5 text-xs text-chmsu-100/80">
                        Track every office handoff, turnaround duration, and signed release copy in
                        real time.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-gold-300">
                      <ClipboardCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">
                        Automated Duplicate Screening
                      </div>
                      <p className="mt-0.5 text-xs text-chmsu-100/80">
                        Detects duplicate file hashes and overlapping filings prior to official
                        registration.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-gold-300">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">
                        Role-Based Access &amp; Audit Trail
                      </div>
                      <p className="mt-0.5 text-xs text-chmsu-100/80">
                        Every submission, approval, return, and download is recorded for campus
                        records compliance.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-white/15 pt-5 text-xs text-chmsu-200/80">
                Carlos Hilado Memorial State University · Talisay City, Negros Occidental
              </div>
            </div>

            {/* RIGHT AUTH FORM CARD */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:col-span-7">
              <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                  }}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition cursor-pointer ${
                    mode === 'login'
                      ? 'bg-chmsu-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <KeyRound className="h-4 w-4" />
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg('');
                  }}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition cursor-pointer ${
                    mode === 'register'
                      ? 'bg-chmsu-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="h-4 w-4" />
                  Create Account
                </button>
              </div>

              <div className="mt-6">
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
                  {mode === 'login' ? 'Sign In' : 'Create an Account'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {mode === 'login'
                    ? 'Enter your institutional email and password to access your workspace.'
                    : 'Register your personnel or student account for campus document tracking.'}
                </p>
              </div>

              {/* University Google Account Sign-In */}
              <div className="mt-5">
                {authConfig?.googleOAuthConfigured ? (
                  <div className="flex flex-col items-center gap-1.5">
                    <div ref={googleBtnRef} className="flex justify-center" />
                    <span className="text-[11px] text-slate-500">
                      Sign in using your official university Google account ({domainLabel})
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (configError) {
                          setErrorMsg(`Backend connection error: ${configError}`);
                        } else {
                          setErrorMsg(
                            `University Google Sign-In (${domainLabel}) requires GOOGLE_CLIENT_ID in your server environment variables (Authorized JavaScript Origin: ${window.location.origin}).`
                          );
                        }
                      }}
                      className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-2xs transition hover:border-slate-400 hover:bg-slate-50 cursor-pointer"
                    >
                      <GoogleLogo className="h-4 w-4" />
                      <span>Continue with University Google Account ({domainLabel})</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="relative my-5 flex items-center">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  or continue with email &amp; password
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              {(errorMsg || configError) && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{errorMsg || `Server connection error: ${configError}`}</span>
                </div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@chmsu.edu.ph"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-chmsu-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-chmsu-600/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showLoginPw ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-chmsu-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-chmsu-600/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPw((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                      >
                        {showLoginPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-chmsu-700 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Signing in...
                      </>
                    ) : (
                      <>
                        Sign In
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>

                  <p className="text-center text-xs text-slate-500">
                    Need an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setErrorMsg('');
                      }}
                      className="font-bold text-chmsu-700 hover:underline cursor-pointer"
                    >
                      Register here
                    </button>
                  </p>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3.5">
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder="Enter your full name"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Email Address <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="name@chmsu.edu.ph"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Account Type
                      </label>
                      <select
                        value={regRole}
                        onChange={(e) => setRegRole(e.target.value as UserRole)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                      >
                        <option value="regular">Regular User (Faculty / Student / Staff)</option>
                        <option value="approver">Office Staff / Approver</option>
                      </select>
                    </div>

                    {!creatingOffice ? (
                      <>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Office Group <span className="text-rose-500">*</span>
                          </label>
                          <select
                            required
                            value={regOfficeGroup}
                            onChange={(e) => {
                              setRegOfficeGroup(e.target.value);
                              setRegOfficeId('');
                            }}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                          >
                            <option value="">-- Select Office Group --</option>
                            {availableOfficeGroups.map((group) => (
                              <option key={group} value={group}>
                                {group}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Office <span className="text-rose-500">*</span>
                          </label>
                          <select
                            required
                            disabled={!regOfficeGroup}
                            value={regOfficeId}
                            onChange={(e) => setRegOfficeId(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                          >
                            <option value="">
                              {regOfficeGroup
                                ? '-- Select Office --'
                                : '-- Select an Office Group first --'}
                            </option>
                            {filteredRegOffices.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    ) : (
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Office / College <span className="text-rose-500">*</span>
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            required
                            value={newOfficeName}
                            onChange={(e) => setNewOfficeName(e.target.value)}
                            placeholder="Office Name"
                            className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-xs text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                          />
                          <input
                            type="text"
                            required
                            value={newOfficeCode}
                            onChange={(e) => setNewOfficeCode(e.target.value.toUpperCase())}
                            placeholder="Code"
                            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 font-mono-code text-xs uppercase text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Position / Title (Optional)
                      </label>
                      <input
                        type="text"
                        value={regRoleTitle}
                        onChange={(e) => setRegRoleTitle(e.target.value)}
                        placeholder="e.g., Faculty Member, Administrative Officer, Student"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showRegPw ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Min. 6 characters"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 pr-9 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPw((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          aria-label={showRegPw ? 'Hide password' : 'Show password'}
                        >
                          {showRegPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Confirm Password <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type={showRegPw ? 'text' : 'password'}
                        required
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-chmsu-700 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating Account...
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        Create Account
                      </>
                    )}
                  </button>

                  <p className="text-center text-xs text-slate-500">
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg('');
                      }}
                      className="font-bold text-chmsu-700 hover:underline cursor-pointer"
                    >
                      Sign in
                    </button>
                  </p>
                </form>
              )}
            </div>
          </div>
        )}
      </main>
      {/* First-Time University Google Account Profile Completion Modal */}
      {pendingGoogleAuth && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <GoogleLogo className="h-5 w-5" />
                <div>
                  <h3 className="font-display text-sm font-extrabold text-slate-900">
                    Complete Your University Profile
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Verified Google account · Select your campus office to finish
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingGoogleAuth(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCompleteGoogleOnboarding} className="space-y-3.5 p-5 text-xs">
              <div className="rounded-xl border border-chmsu-200 bg-chmsu-50/70 px-3.5 py-2.5">
                <div className="font-bold text-slate-900">{pendingGoogleAuth.name}</div>
                <div className="font-mono-code text-[11px] text-chmsu-800">
                  {pendingGoogleAuth.email}
                </div>
              </div>

              {googleOnboardingError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  {googleOnboardingError}
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Account Type</label>
                <select
                  value={googleRole}
                  onChange={(e) => setGoogleRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="regular">Regular User (Faculty / Student / Staff)</option>
                  <option value="approver">Office Staff / Approver</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Office Group <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={googleOfficeGroup}
                  onChange={(e) => {
                    setGoogleOfficeGroup(e.target.value);
                    setGoogleOfficeId('');
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                >
                  <option value="">-- Select Office Group --</option>
                  {availableOfficeGroups.map((group) => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Office <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  disabled={!googleOfficeGroup}
                  value={googleOfficeId}
                  onChange={(e) => setGoogleOfficeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {googleOfficeGroup
                      ? '-- Select Office --'
                      : '-- Select an Office Group first --'}
                  </option>
                  {filteredGoogleOffices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Position / Title (Optional)
                </label>
                <input
                  type="text"
                  value={googleRoleTitle}
                  onChange={(e) => setGoogleRoleTitle(e.target.value)}
                  placeholder="e.g., Faculty Member, Student, Administrative Staff"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-chmsu-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingGoogleAuth(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={googleOnboardingBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-chmsu-700 px-4 py-2 font-bold text-white hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
                >
                  {googleOnboardingBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Complete Sign-In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

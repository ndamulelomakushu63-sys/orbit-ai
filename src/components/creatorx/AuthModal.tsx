import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, AlertCircle, CheckCircle } from 'lucide-react';
import { supabase, supabaseUrl, supabaseAnonKey, dbFetchProfileById, dbUpsertProfile } from '../../services/supabase';
import { useCreatorX } from '../../services/creatorxState';
import { UserPlan, UserProfile } from '../../types';
import { CreatorXLoader } from './CreatorXLoader';

type AuthFormMode = 'login' | 'signup' | 'forgot' | 'reset';

function isFetchOrServerError(err?: any, status?: number, data?: any): boolean {
  if (typeof status === 'number' && status >= 500) return true;
  if (typeof status === 'number' && !data) return true;
  if (data?.code === 'SUPABASE_FETCH_FAILED') return true;
  if (!err) return false;
  if (err?.name === 'AbortError') return false;
  const msg = String(err?.message || err || '').toLowerCase();
  const name = String(err?.name || '').toLowerCase();
  return (
    name === 'typeerror' ||
    name.includes('authretryablefetcherror') ||
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror') ||
    msg.includes('load failed')
  );
}

function isNetworkFailureMessage(err: any): boolean {
  const msg = typeof err?.message === 'string' ? err.message.trim().toLowerCase() : '';
  const name = String(err?.name || '').toLowerCase();
  return (
    name.includes('authretryablefetcherror') ||
    !msg ||
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror') ||
    msg.includes('load failed')
  );
}

async function diagnoseSupabaseAuthError(err: any, fallback: string, apiStatus?: number): Promise<string> {
  if (err?.name === 'AbortError') {
    return 'The request timed out. Please check your internet connection and try again.';
  }
  if (!isNetworkFailureMessage(err)) {
    return (typeof err?.message === 'string' && err.message.trim()) || fallback;
  }

  let host = 'Supabase';
  try {
    host = new URL(supabaseUrl).hostname;
  } catch {}

  let healthStatus: number | null = null;
  try {
    const probeController = new AbortController();
    const probeTimer = setTimeout(() => probeController.abort(), 4000);
    try {
      const probeRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
        method: 'GET',
        headers: { apikey: supabaseAnonKey },
        signal: probeController.signal
      });
      healthStatus = probeRes.status;
    } finally {
      clearTimeout(probeTimer);
    }
  } catch {
    healthStatus = null;
  }

  console.error('[CreatorX Auth] Supabase connectivity failure', {
    host,
    apiStatus: apiStatus ?? null,
    healthStatus,
    errorName: err?.name || 'Error'
  });

  if (healthStatus === 401 || healthStatus === 403) {
    return `Supabase (${host}) rejected the API key (HTTP ${healthStatus}). Verify VITE_SUPABASE_ANON_KEY and SUPABASE_ANON_KEY in Vercel.`;
  }
  if (healthStatus !== null && healthStatus >= 500) {
    return `Supabase project (${host}) returned HTTP ${healthStatus}. Check whether the Supabase project is paused or experiencing an outage.`;
  }
  if (healthStatus !== null && healthStatus < 500) {
    return `Authentication endpoint on ${host} could not complete the request (health HTTP ${healthStatus}). Check Supabase Auth URL and CORS configuration.`;
  }
  return `Unable to connect to ${host} from your browser. Verify your internet/VPN connection, VITE_SUPABASE_URL, or whether the Supabase project is paused.`;
}

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    setAuthModalOpen,
    authModalMode,
    authModalPrefillEmail,
    authSessionToken,
    setCurrentUser,
    setAuthSessionToken
  } = useCreatorX();

  const [mode, setMode] = useState<AuthFormMode>(authModalMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setEmail(authModalPrefillEmail !== null ? authModalPrefillEmail : '');
      setPassword('');
      setConfirmPassword('');
      setErrorMsg(null);
      setSuccessMsg(null);
      setShowPassword(false);
    }
  }, [authModalOpen, authModalMode, authModalPrefillEmail]);

  useEffect(() => {
    if (!authModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authModalOpen, setAuthModalOpen]);

  if (!authModalOpen) return null;

  const isRegister = mode === 'signup';
  const isForgot = mode === 'forgot';
  const isReset = mode === 'reset';

  const switchMode = (nextMode: AuthFormMode) => {
    setMode(nextMode);
    setPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    setTimeout(() => {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 120);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000);

    try {
      if (isForgot) {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          setErrorMsg('Please enter a valid email address.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }

        let apiRes: Response | null = null;
        let apiData: any = null;
        let apiFetchErr: any = null;

        try {
          apiRes = await fetch('/api/auth/forgot-password', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({ email: cleanEmail })
          });
          apiData = await apiRes.json().catch(() => null);
        } catch (err) {
          apiFetchErr = err;
        }

        if (apiRes && apiRes.ok && apiData?.success) {
          setSuccessMsg(apiData.message || 'Check your email for the Creator X password recovery link.');
        } else if (apiRes && apiRes.status >= 400 && apiRes.status < 500 && apiData?.code !== 'SUPABASE_FETCH_FAILED') {
          setErrorMsg(apiData?.error || 'Could not send recovery email. Please try again.');
          setLoading(false);
          return;
        } else if (isFetchOrServerError(apiFetchErr, apiRes?.status, apiData)) {
          const origin = typeof window !== 'undefined' ? window.location.origin : 'https://creatorx.app';
          const { error: sbErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
            redirectTo: `${origin}/?type=recovery`
          });
          if (sbErr) {
            setErrorMsg(await diagnoseSupabaseAuthError(sbErr, 'Could not send recovery email. Please try again.', apiRes?.status));
            setLoading(false);
            return;
          }
          setSuccessMsg('If an account matches that email, a password recovery link has been sent.');
        } else {
          setErrorMsg(apiData?.error || 'Could not send recovery email. Please try again.');
          setLoading(false);
          return;
        }
      } else if (isReset) {
        if (password.length < 6) {
          setErrorMsg('New password must be at least 6 characters.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('Passwords do not match.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }

        const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        const recoveryToken = sessionData?.session?.access_token || authSessionToken;

        let updated = false;
        const { error: sbErr } = await supabase.auth.updateUser({ password }).catch((err) => ({ error: err }));
        if (!sbErr) {
          updated = true;
        } else if (recoveryToken) {
          const res = await fetch('/api/auth/update-password', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${recoveryToken}`
            },
            signal: controller.signal,
            body: JSON.stringify({ newPassword: password })
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.success) {
            setErrorMsg(data?.error || await diagnoseSupabaseAuthError(sbErr, 'Recovery session expired. Please request a new reset link.', res.status));
            setLoading(false);
            return;
          }
          updated = true;
        } else {
          setErrorMsg(await diagnoseSupabaseAuthError(sbErr, 'Recovery session expired. Please request a new reset link.'));
          setLoading(false);
          return;
        }

        if (updated) {
          if (typeof window !== 'undefined') {
            try {
              window.history.replaceState({}, '', window.location.pathname);
            } catch {}
          }
          setSuccessMsg('Password updated! You can now continue on Creator X.');
          setTimeout(() => {
            setAuthModalOpen(false);
          }, 900);
        }
      } else if (isRegister) {
        const cleanName = name.trim();
        const rawHandle = username.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
        const cleanEmail = email.trim().toLowerCase();

        if (!cleanName) {
          setErrorMsg('Please enter your full name.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }
        if (!rawHandle || rawHandle.length < 3) {
          setErrorMsg('Username must be at least 3 characters (letters, numbers, or underscores).');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          setErrorMsg('Please enter a valid email address.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }

        let apiRes: Response | null = null;
        let apiData: any = null;
        let apiFetchErr: any = null;

        try {
          apiRes = await fetch('/api/auth/signup', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              email: cleanEmail,
              password,
              name: cleanName,
              username: rawHandle
            })
          });
          apiData = await apiRes.json().catch(() => null);
        } catch (err) {
          apiFetchErr = err;
        }

        if (apiRes && apiRes.ok && apiData?.success && apiData?.user) {
          if (apiData.source === 'supabase' && apiData.sessionToken && apiData.refreshToken) {
            await supabase.auth
              .setSession({
                access_token: apiData.sessionToken,
                refresh_token: apiData.refreshToken
              })
              .catch(() => {});
          }
          setAuthSessionToken(apiData.sessionToken || null);
          setCurrentUser(apiData.user);
          setSuccessMsg(
            apiData.requiresEmailConfirmation
              ? 'Account created! Check your email to confirm.'
              : 'Account created successfully!'
          );
          setTimeout(() => {
            setAuthModalOpen(false);
          }, 750);
        } else if (apiRes && apiRes.status >= 400 && apiRes.status < 500 && apiData?.code !== 'SUPABASE_FETCH_FAILED') {
          setErrorMsg(apiData?.error || 'Could not create your account. Please verify your details.');
          setLoading(false);
          return;
        } else if (isFetchOrServerError(apiFetchErr, apiRes?.status, apiData)) {
          const { data: sbData, error: sbErr } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
              data: {
                name: cleanName,
                username: rawHandle,
                avatar_url: ''
              }
            }
          });

          if (sbErr || !sbData?.user) {
            setErrorMsg(await diagnoseSupabaseAuthError(sbErr, 'Could not create your account. Please try again.', apiRes?.status));
            setLoading(false);
            return;
          }

          const newUser: UserProfile = {
            uid: sbData.user.id,
            name: cleanName,
            email: cleanEmail,
            username: rawHandle,
            avatarUrl: '',
            bio: 'Creating on Creator X.',
            plan: UserPlan.FREE,
            balance: 0,
            referralCode: `CX-${sbData.user.id.substring(0, 6).toUpperCase()}`,
            agentStatus: false,
            createdAt: sbData.user.created_at || new Date().toISOString()
          };

          if (sbData.session?.access_token) {
            await dbUpsertProfile(newUser).catch(() => false);
          }

          setAuthSessionToken(sbData.session?.access_token || null);
          setCurrentUser(newUser);
          setSuccessMsg(
            !sbData.session
              ? 'Account created! Check your email to confirm.'
              : 'Account created successfully!'
          );
          setTimeout(() => {
            setAuthModalOpen(false);
          }, 750);
        } else {
          setErrorMsg(apiData?.error || 'Could not create your account. Please verify your details.');
          setLoading(false);
          return;
        }
      } else {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          setErrorMsg('Please enter a valid email address.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }
        if (!password) {
          setErrorMsg('Please enter your password.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }

        let apiRes: Response | null = null;
        let apiData: any = null;
        let apiFetchErr: any = null;

        try {
          apiRes = await fetch('/api/auth/login', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              email: cleanEmail,
              password
            })
          });
          apiData = await apiRes.json().catch(() => null);
        } catch (err) {
          apiFetchErr = err;
        }

        if (apiRes && apiRes.ok && apiData?.success && apiData?.user) {
          if (apiData.source === 'supabase' && apiData.sessionToken && apiData.refreshToken) {
            await supabase.auth
              .setSession({
                access_token: apiData.sessionToken,
                refresh_token: apiData.refreshToken
              })
              .catch(() => {});
          }
          setAuthSessionToken(apiData.sessionToken || null);
          setCurrentUser(apiData.user);
          setSuccessMsg('Signed in successfully!');
          setTimeout(() => {
            setAuthModalOpen(false);
          }, 750);
        } else if (apiRes && apiRes.status >= 400 && apiRes.status < 500 && apiData?.code !== 'SUPABASE_FETCH_FAILED') {
          setErrorMsg(apiData?.error || 'Invalid email or password.');
          setLoading(false);
          return;
        } else if (isFetchOrServerError(apiFetchErr, apiRes?.status, apiData)) {
          const { data: sbData, error: sbErr } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password
          });

          if (sbErr || !sbData?.user) {
            setErrorMsg(await diagnoseSupabaseAuthError(sbErr, 'Invalid email or password.', apiRes?.status));
            setLoading(false);
            return;
          }

          const u = sbData.user;
          const dbProfile = await dbFetchProfileById(u.id).catch(() => null);
          const cleanHandle =
            dbProfile?.username ||
            u.user_metadata?.username ||
            u.email?.split('@')[0] ||
            'creator';

          const profile: UserProfile = {
            uid: u.id,
            name: dbProfile?.name || u.user_metadata?.name || cleanHandle,
            email: dbProfile?.email || u.email || cleanEmail,
            username: cleanHandle,
            avatarUrl: dbProfile?.avatarUrl || u.user_metadata?.avatar_url || '',
            bio: dbProfile?.bio || u.user_metadata?.bio || 'Creating on Creator X.',
            plan: dbProfile?.plan || UserPlan.FREE,
            balance: Number(dbProfile?.balance ?? 0),
            referralCode: dbProfile?.referralCode || `CX-${u.id.substring(0, 6).toUpperCase()}`,
            agentStatus: Boolean(dbProfile?.agentStatus),
            createdAt: dbProfile?.createdAt || u.created_at || new Date().toISOString()
          };

          setAuthSessionToken(sbData.session?.access_token || null);
          setCurrentUser(profile);
          setSuccessMsg('Signed in successfully!');
          setTimeout(() => {
            setAuthModalOpen(false);
          }, 750);
        } else {
          setErrorMsg(apiData?.error || 'Invalid email or password.');
          setLoading(false);
          return;
        }
      }
    } catch (err: any) {
      setErrorMsg(await diagnoseSupabaseAuthError(err, 'Unable to connect to authentication. Please try again.'));
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const headingText = isRegister
    ? 'Create account'
    : isForgot
      ? 'Reset password'
      : isReset
        ? 'Set new password'
        : 'Sign in';

  const subtitleText = isRegister
    ? 'Your creativity deserves to be discovered.'
    : isForgot
      ? 'Enter your email for a password recovery link.'
      : isReset
        ? 'Choose a new password for your account.'
        : 'Welcome back to Creator X.';

  const submitLabel = loading
    ? 'Please wait...'
    : isRegister
      ? 'Create account'
      : isForgot
        ? 'Send recovery link'
        : isReset
          ? 'Update password'
          : 'Sign in';

  const loaderLabel = isRegister
    ? 'Creating your Creator X account...'
    : isForgot
      ? 'Sending password recovery link...'
      : isReset
        ? 'Updating your password...'
        : 'Signing you in...';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cx-auth-heading"
      className="fixed inset-0 z-[90] w-full h-[100dvh] bg-white text-black flex flex-col overflow-hidden pt-safe pb-safe animate-fade-in"
    >
      {/* Minimal Header */}
      <header className="shrink-0 w-full h-14 px-5 sm:px-8 flex items-center justify-between">
        <span className="text-[15px] font-bold tracking-[0.08em] uppercase text-black select-none whitespace-nowrap">
          CREATOR <span className="text-red-600">X</span>
        </span>
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          className="min-w-[40px] min-h-[40px] -mr-1.5 flex items-center justify-center text-black hover:opacity-70 transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 rounded-lg"
          aria-label="Close"
        >
          <X className="w-5 h-5 stroke-[1.75]" />
        </button>
      </header>

      {/* Scrollable Auth Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="w-full max-w-[380px] mx-auto px-5 sm:px-6 pt-2 sm:pt-7 pb-5 min-h-full flex flex-col justify-between">
          <div>
            {/* Compact Heading */}
            <div className="space-y-1">
              <h1
                id="cx-auth-heading"
                className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-black leading-snug"
              >
                {headingText}
              </h1>
              <p className="text-[12.5px] sm:text-[13px] text-black leading-snug">
                {subtitleText}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-3.5 py-2 px-3 rounded-lg bg-red-50 text-red-700 text-[12px] font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 stroke-[1.75] text-red-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="mt-3.5 py-2 px-3 rounded-lg bg-blue-50 text-blue-700 text-[12px] font-medium flex items-start gap-2"
              >
                <CheckCircle className="w-4 h-4 stroke-[1.75] text-blue-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
              {isRegister && (
                <>
                  <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                    <label
                      htmlFor="cx-auth-name"
                      className="block text-[12px] font-medium text-black mb-0.5"
                    >
                      Full name
                    </label>
                    <input
                      id="cx-auth-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      onFocus={handleInputFocus}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full min-h-[38px] py-1.5 bg-transparent text-[14px] text-black placeholder-neutral-400 focus:outline-none"
                    />
                  </div>

                  <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                    <label
                      htmlFor="cx-auth-username"
                      className="block text-[12px] font-medium text-black mb-0.5"
                    >
                      Username
                    </label>
                    <input
                      id="cx-auth-username"
                      type="text"
                      required
                      minLength={3}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoComplete="username"
                      value={username}
                      onFocus={handleInputFocus}
                      onChange={(e) => {
                        const raw = e.target.value.toLowerCase();
                        const stripped = raw.replace(/^@+/, '').replace(/[^a-z0-9_]/g, '').slice(0, 20);
                        setUsername(raw.startsWith('@') ? (stripped ? `@${stripped}` : '@') : stripped);
                      }}
                      placeholder="@username"
                      className="w-full min-h-[38px] py-1.5 bg-transparent text-[14px] text-black placeholder-neutral-400 focus:outline-none"
                    />
                  </div>
                </>
              )}

              {!isReset && (
                <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                  <label
                    htmlFor="cx-auth-email"
                    className="block text-[12px] font-medium text-black mb-0.5"
                  >
                    Email address
                  </label>
                  <input
                    id="cx-auth-email"
                    type="email"
                    required
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="email"
                    value={email}
                    onFocus={handleInputFocus}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[38px] py-1.5 bg-transparent text-[14px] text-black placeholder-neutral-400 focus:outline-none"
                  />
                </div>
              )}

              {!isForgot && (
                <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                  <div className="flex items-center justify-between mb-0.5">
                    <label
                      htmlFor="cx-auth-password"
                      className="block text-[12px] font-medium text-black"
                    >
                      {isReset ? 'New password' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-[11.5px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 min-h-[38px]">
                    <input
                      id="cx-auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={isRegister || isReset ? 'new-password' : 'current-password'}
                      value={password}
                      onFocus={handleInputFocus}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        isRegister
                          ? 'At least 6 characters'
                          : isReset
                            ? 'At least 6 characters'
                            : 'Enter your password'
                      }
                      className="w-full py-1.5 bg-transparent text-[14px] text-black placeholder-neutral-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="min-w-[36px] min-h-[36px] -mr-1 flex items-center justify-center text-black hover:opacity-70 transition-opacity cursor-pointer shrink-0"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {isReset && (
                <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                  <label
                    htmlFor="cx-auth-confirm-password"
                    className="block text-[12px] font-medium text-black mb-0.5"
                  >
                    Confirm new password
                  </label>
                  <input
                    id="cx-auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onFocus={handleInputFocus}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full min-h-[38px] py-1.5 bg-transparent text-[14px] text-black placeholder-neutral-400 focus:outline-none"
                  />
                </div>
              )}

              <div className="pt-2.5">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-[42px] bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-semibold text-[13.5px] rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <span>{submitLabel}</span>
                  {!loading && <span aria-hidden="true">→</span>}
                </button>
              </div>
            </form>
          </div>

          {/* Centered Bottom Switch Section */}
          <div className="pt-5 pb-1 text-center">
            {isForgot || isReset ? (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="min-h-[40px] px-3 text-[13px] text-black transition-colors cursor-pointer"
              >
                Remembered your password?{' '}
                <span className="font-semibold text-blue-600 hover:underline">Sign in</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode(isRegister ? 'login' : 'signup')}
                className="min-h-[40px] px-3 text-[13px] text-black transition-colors cursor-pointer"
              >
                {isRegister ? (
                  <>
                    Already have an account?{' '}
                    <span className="font-semibold text-blue-600 hover:underline">Sign in</span>
                  </>
                ) : (
                  <>
                    Don&apos;t have an account?{' '}
                    <span className="font-semibold text-blue-600 hover:underline">Create account</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {loading && (
        <CreatorXLoader
          variant="overlay"
          theme="light"
          showWordmark
          timeoutMs={14000}
          label={loaderLabel}
          onSkip={() => setLoading(false)}
          skipLabel="Cancel"
        />
      )}
    </div>
  );
};

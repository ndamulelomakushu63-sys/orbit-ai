import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, AlertCircle, CheckCircle } from 'lucide-react';
import { supabase } from '../../services/supabase';
import { useCreatorX } from '../../services/creatorxState';
import { CreatorXLoader } from './CreatorXLoader';

type AuthFormMode = 'login' | 'signup' | 'forgot' | 'reset';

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
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
      if (isForgot) {
        const cleanEmail = email.trim();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          setErrorMsg('Please enter a valid email address.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }

        const response = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ email: cleanEmail })
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.success) {
          setErrorMsg(data?.error || 'Could not send recovery email. Please try again.');
          setLoading(false);
          return;
        }
        setSuccessMsg(data.message || 'Check your email for the Creator X password recovery link.');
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
            setErrorMsg(data?.error || sbErr?.message || 'Recovery session expired. Please request a new reset link.');
            setLoading(false);
            return;
          }
          updated = true;
        } else {
          setErrorMsg(sbErr?.message || 'Recovery session expired. Please request a new reset link.');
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
        if (!name.trim()) {
          setErrorMsg('Please enter your full name.');
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }

        const rawHandle = username.replace(/^@+/, '');
        const cleanUsername = (rawHandle || name).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'creator';

        const response = await fetch('/api/auth/signup', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            email: email.trim(),
            password,
            name: name.trim(),
            username: cleanUsername
          })
        });

        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.success || !data?.user) {
          setErrorMsg(data?.error || 'Could not create your account. Please verify your details.');
          setLoading(false);
          return;
        }

        if (data.source === 'supabase' && data.sessionToken && data.refreshToken) {
          supabase.auth.setSession({
            access_token: data.sessionToken,
            refresh_token: data.refreshToken
          }).catch(() => {});
        }

        setAuthSessionToken(data.sessionToken || null);
        setCurrentUser(data.user);
        setSuccessMsg(data.requiresEmailConfirmation ? 'Account created! Check your email to confirm.' : 'Account created successfully!');
        setTimeout(() => {
          setAuthModalOpen(false);
        }, 750);
      } else {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            email: email.trim(),
            password
          })
        });

        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.success || !data?.user) {
          setErrorMsg(data?.error || 'Invalid email or password.');
          setLoading(false);
          return;
        }

        if (data.source === 'supabase' && data.sessionToken && data.refreshToken) {
          supabase.auth.setSession({
            access_token: data.sessionToken,
            refresh_token: data.refreshToken
          }).catch(() => {});
        }

        setAuthSessionToken(data.sessionToken || null);
        setCurrentUser(data.user);
        setSuccessMsg('Signed in successfully!');
        setTimeout(() => {
          setAuthModalOpen(false);
        }, 750);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setErrorMsg('The request timed out. Please check your connection and try again.');
      } else {
        const msg =
          typeof err?.message === 'string' && !err.message.toLowerCase().includes('failed to fetch')
            ? err.message
            : 'Unable to connect to the authentication service. Please try again.';
        setErrorMsg(msg);
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const headingText = isRegister
    ? 'Create your account.'
    : isForgot
      ? 'Reset password.'
      : isReset
        ? 'Set new password.'
        : 'Sign in.';

  const subtitleText = isRegister
    ? 'Your creativity deserves to be discovered.'
    : isForgot
      ? 'Enter your email address and we will send you a password recovery link.'
      : isReset
        ? 'Choose a new password for your Creator X account.'
        : 'Welcome back to Creator X.';

  const submitLabel = loading
    ? 'Processing...'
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
      <header className="shrink-0 w-full h-16 px-6 sm:px-10 flex items-center justify-between">
        <span className="text-[18px] font-bold tracking-[0.08em] uppercase text-black select-none whitespace-nowrap">
          CREATOR <span className="text-red-600">X</span>
        </span>
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-neutral-900 hover:text-black transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 rounded-lg"
          aria-label="Close"
        >
          <X className="w-6 h-6 stroke-[1.75]" />
        </button>
      </header>

      {/* Scrollable Auth Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="w-full max-w-[420px] mx-auto px-6 sm:px-8 pt-6 sm:pt-12 pb-8 min-h-full flex flex-col justify-between">
          <div>
            {/* Main Heading */}
            <div className="space-y-2">
              <h1
                id="cx-auth-heading"
                className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-black leading-tight [text-wrap:balance]"
              >
                {headingText}
              </h1>
              <p className="text-[15px] text-neutral-900 leading-snug">
                {subtitleText}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-5 py-2.5 px-3 rounded-xl bg-red-50 text-red-700 text-[13px] font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 stroke-[1.75] text-red-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="mt-5 py-2.5 px-3 rounded-xl bg-blue-50 text-blue-700 text-[13px] font-medium flex items-start gap-2"
              >
                <CheckCircle className="w-4 h-4 stroke-[1.75] text-blue-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-9 sm:mt-10 space-y-6">
              {isRegister && (
                <>
                  <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                    <label
                      htmlFor="cx-auth-name"
                      className="block text-[13px] font-medium text-neutral-900 mb-1"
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
                      className="w-full min-h-[44px] py-2 bg-transparent text-[16px] text-black placeholder-neutral-400 focus:outline-none"
                    />
                  </div>

                  <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                    <label
                      htmlFor="cx-auth-username"
                      className="block text-[13px] font-medium text-neutral-900 mb-1"
                    >
                      Username
                    </label>
                    <input
                      id="cx-auth-username"
                      type="text"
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
                      className="w-full min-h-[44px] py-2 bg-transparent text-[16px] text-black placeholder-neutral-400 focus:outline-none"
                    />
                  </div>
                </>
              )}

              {!isReset && (
                <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                  <label
                    htmlFor="cx-auth-email"
                    className="block text-[13px] font-medium text-neutral-900 mb-1"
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
                    placeholder="Enter your email address"
                    className="w-full min-h-[44px] py-2 bg-transparent text-[16px] text-black placeholder-neutral-400 focus:outline-none"
                  />
                </div>
              )}

              {!isForgot && (
                <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="cx-auth-password"
                      className="block text-[13px] font-medium text-neutral-900"
                    >
                      {isReset ? 'New password' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 min-h-[44px]">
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
                          ? 'Create a password'
                          : isReset
                            ? 'Enter new password (min 6 chars)'
                            : 'Enter your password'
                      }
                      className="w-full py-2 bg-transparent text-[16px] text-black placeholder-neutral-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-neutral-900 hover:text-black transition-colors cursor-pointer shrink-0"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                    </button>
                  </div>
                </div>
              )}

              {isReset && (
                <div className="border-b border-neutral-200 focus-within:border-blue-600 transition-colors">
                  <label
                    htmlFor="cx-auth-confirm-password"
                    className="block text-[13px] font-medium text-neutral-900 mb-1"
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
                    className="w-full min-h-[44px] py-2 bg-transparent text-[16px] text-black placeholder-neutral-400 focus:outline-none"
                  />
                </div>
              )}

              <div className="pt-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-[50px] bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-semibold text-[15px] rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <span>{submitLabel}</span>
                  {!loading && <span aria-hidden="true">→</span>}
                </button>
              </div>
            </form>
          </div>

          {/* Centered Bottom Switch Section */}
          <div className="pt-8 pb-2 text-center">
            {isForgot || isReset ? (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="min-h-[44px] px-3 text-[14px] text-neutral-900 transition-colors cursor-pointer"
              >
                Remembered your password?{' '}
                <span className="font-semibold text-blue-600 hover:underline">Back to sign in</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode(isRegister ? 'login' : 'signup')}
                className="min-h-[44px] px-3 text-[14px] text-neutral-900 transition-colors cursor-pointer"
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
          timeoutMs={12000}
          label={loaderLabel}
          onSkip={() => setLoading(false)}
          skipLabel="Cancel"
        />
      )}
    </div>
  );
};

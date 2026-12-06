import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, ShieldCheck, X } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { Player } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: Record<string, string | number>
          ) => void;
        };
      };
    };
  }
}

interface GoogleAuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: Player) => void;
  promptReason?: string;
}

export const GoogleAuthModal: React.FC<GoogleAuthModalProps> = ({
  open,
  onClose,
  onSuccess,
  promptReason,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneWa, setPhoneWa] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [configLoading, setConfigLoading] = useState(true);
  const [gsiReady, setGsiReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string>('');
  const gsiBtnRef = useRef<HTMLDivElement | null>(null);
  const handleGoogleTokenRef = useRef<(idToken: string) => void>(() => {});

  const completeAuth = (token: string, user: Player) => {
    setAuthToken(token);
    setPassword('');
    setConfirmPassword('');
    onSuccess(user);
    onClose();
  };

  const handleGoogleToken = async (idToken: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.googleLogin({ idToken });
      completeAuth(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    } finally {
      setLoading(false);
    }
  };

  handleGoogleTokenRef.current = handleGoogleToken;

  // Pre-fetch public OAuth config immediately on app mount
  useEffect(() => {
    let active = true;
    api
      .getPublicConfig()
      .then((cfg) => {
        if (!active) return;
        setGoogleClientId(cfg.googleClientId || '');
        setConfigLoading(false);
      })
      .catch(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Render the Google Identity Services button AFTER modal & gsiBtnRef are mounted
  useEffect(() => {
    if (!open || configLoading || !googleClientId) return;
    let cancelled = false;
    let pollTimer: number | null = null;

    const tryRender = (): boolean => {
      if (cancelled || !gsiBtnRef.current || !window.google?.accounts?.id) {
        return false;
      }
      gsiBtnRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => {
          if (response.credential) {
            handleGoogleTokenRef.current(response.credential);
          }
        },
      });
      window.google.accounts.id.renderButton(gsiBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'rectangular',
        width: 400,
        text: authMode === 'register' ? 'signup_with' : 'continue_with',
      });
      setGsiReady(true);
      return true;
    };

    if (!tryRender()) {
      setGsiReady(false);
      let attempts = 0;
      pollTimer = window.setInterval(() => {
        attempts += 1;
        if (tryRender() || attempts >= 50) {
          if (pollTimer !== null) window.clearInterval(pollTimer);
        }
      }, 100);
    }

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [open, configLoading, googleClientId, authMode]);

  if (!open) return null;

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (authMode === 'register') {
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
      setLoading(true);
      try {
        const res = await api.emailRegister({
          name: name.trim(),
          email: email.trim(),
          password,
          phoneWa: phoneWa.trim() || undefined,
        });
        completeAuth(res.token, res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Pendaftaran akun gagal.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const res = await api.emailLogin({
        email: email.trim(),
        password,
      });
      completeAuth(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal. Periksa email & password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#212120]/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-auth-title"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto border-2 border-[#212120] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 bg-[#212120] px-6 py-5 text-white">
          <div>
            <span className="font-display inline-block bg-[#E0FF4F] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-[#212120]">
              SMASHCOURT ACCOUNT
            </span>
            <h2
              id="google-auth-title"
              className="font-display mt-2 text-lg font-extrabold uppercase tracking-tight text-white"
            >
              {authMode === 'login' ? 'Masuk ke SmashCourt' : 'Daftar Akun Baru'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#C5C5C4]">
              {promptReason ||
                'Satu akun untuk booking lapangan real-time, riwayat main, dan promo GOR.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#C5C5C4] transition-colors hover:text-white"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs: Masuk / Daftar */}
        <div className="grid grid-cols-2 border-b border-[#212120]/15 bg-[#EFF0EC]">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setError(null);
            }}
            className={`font-display py-3 text-xs font-black uppercase tracking-wider transition-colors ${
              authMode === 'login'
                ? 'border-b-2 border-[#212120] bg-white text-[#212120]'
                : 'text-[#4F4F4E] hover:text-[#212120]'
            }`}
          >
            Masuk (Login)
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setError(null);
            }}
            className={`font-display py-3 text-xs font-black uppercase tracking-wider transition-colors ${
              authMode === 'register'
                ? 'border-b-2 border-[#212120] bg-white text-[#212120]'
                : 'text-[#4F4F4E] hover:text-[#212120]'
            }`}
          >
            Daftar (Register)
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 border-l-4 border-[#BC2D3B] bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#BC2D3B]">
              {error}
            </div>
          )}

          {/* Option 1: Official Google Sign-In (Gmail) */}
          {googleClientId && (
            <div className="mb-5">
              <div className="flex flex-col items-center border border-[#212120]/15 bg-[#FAFAFA] px-3 py-4">
                <div ref={gsiBtnRef} className="min-h-[44px]" />
                {!gsiReady && (
                  <p className="mt-2 text-xs text-[#4F4F4E]">
                    Menyiapkan tombol Google Sign-In...
                  </p>
                )}
              </div>

              <div className="relative my-5 flex items-center justify-center">
                <div className="w-full border-t border-[#212120]/15" />
                <span className="absolute bg-white px-3 text-[10px] font-bold uppercase tracking-widest text-[#4F4F4E]">
                  Atau Email &amp; Password
                </span>
              </div>
            </div>
          )}

          {/* Option 2: Manual Email & Password Form */}
          <form onSubmit={handleManualSubmit} className="space-y-3.5">
            {authMode === 'register' && (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-[#212120]">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Budi Santoso"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full border border-[#212120]/25 px-3.5 py-2.5 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">
                    No. WhatsApp <span className="font-normal text-[#4F4F4E]">(Opsional)</span>
                  </label>
                  <input
                    type="tel"
                    placeholder="0812xxxxxxxx"
                    value={phoneWa}
                    onChange={(e) => setPhoneWa(e.target.value)}
                    className="mt-1 w-full border border-[#212120]/25 px-3.5 py-2.5 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-[#212120]">Alamat Email</label>
              <input
                type="email"
                required
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full border border-[#212120]/25 px-3.5 py-2.5 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
              />
            </div>

            <div
              className={
                authMode === 'register'
                  ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2'
                  : 'space-y-3.5'
              }
            >
              <div>
                <label className="text-xs font-bold text-[#212120]">Password</label>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="Minimal 6 karakter"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full border border-[#212120]/25 py-2.5 pr-10 pl-3.5 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-2.5 right-2.5 p-1 text-[#4F4F4E] hover:text-[#212120]"
                    aria-label="Tampilkan/Sembunyikan password"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {authMode === 'register' && (
                <div>
                  <label className="text-xs font-bold text-[#212120]">Konfirmasi Password</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="Ulangi password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full border border-[#212120]/25 px-3.5 py-2.5 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="font-display mt-2 flex w-full items-center justify-center gap-2 bg-[#212120] py-3 text-xs font-black uppercase tracking-wider text-[#E0FF4F] transition-colors hover:bg-[#00434A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memverifikasi...
                </>
              ) : authMode === 'login' ? (
                'Masuk dengan Email & Password'
              ) : (
                'Daftar Akun Sekarang'
              )}
            </button>
          </form>

          <div className="mt-5 flex items-center gap-2 border-t border-[#212120]/15 pt-4 text-xs text-[#4F4F4E]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#00434A]" />
            <span>Sesi login terenkripsi dan aman.</span>
          </div>
        </div>
      </div>
    </div>
  );
};

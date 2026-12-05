import React, { useEffect, useRef, useState } from 'react';
import { X, ArrowRight, ShieldCheck } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { Player, UserRole } from '../types';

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

const QUICK_ACCOUNTS: Array<{
  label: string;
  sub: string;
  email: string;
  name: string;
  phoneWa: string;
  roleOverride: UserRole;
}> = [
  {
    label: 'Budi Santoso',
    sub: 'budi.santoso@gmail.com · Pemain Loyal (4/5 Stamp)',
    email: 'budi.santoso@gmail.com',
    name: 'Budi Santoso',
    phoneWa: '081234567890',
    roleOverride: 'player',
  },
  {
    label: 'Sari Wijaya',
    sub: 'sari.wijaya@gmail.com · Pemain Reguler',
    email: 'sari.wijaya@gmail.com',
    name: 'Sari Wijaya',
    phoneWa: '081398765432',
    roleOverride: 'player',
  },
  {
    label: 'Hendra Wijaya',
    sub: 'hendra.owner@gmail.com · Owner GOR Senayan',
    email: 'hendra.owner@gmail.com',
    name: 'Hendra Wijaya (Owner)',
    phoneWa: '08119001122',
    roleOverride: 'owner',
  },
  {
    label: 'Rina Kasir',
    sub: 'rina.kasir@gmail.com · Kasir Lapangan',
    email: 'rina.kasir@gmail.com',
    name: 'Rina Kasir',
    phoneWa: '08118877665',
    roleOverride: 'cashier',
  },
  {
    label: 'Super Admin Platform',
    sub: 'admin.platform@smashcourt.id · Verifikasi KYC & Tenant',
    email: 'admin.platform@smashcourt.id',
    name: 'Super Admin Platform',
    phoneWa: '08110000999',
    roleOverride: 'super_admin',
  },
];

export const GoogleAuthModal: React.FC<GoogleAuthModalProps> = ({
  open,
  onClose,
  onSuccess,
  promptReason,
}) => {
  const [customEmail, setCustomEmail] = useState('');
  const [customName, setCustomName] = useState('');
  const [customWa, setCustomWa] = useState('');
  const [loading, setLoading] = useState(false);
  const [configLoading, setConfigLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string>('');
  const gsiBtnRef = useRef<HTMLDivElement | null>(null);

  const handleLogin = async (payload: {
    idToken?: string;
    email?: string;
    name?: string;
    phoneWa?: string;
    roleOverride?: UserRole;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.googleLogin(payload);
      setAuthToken(res.token);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    setConfigLoading(true);
    api
      .getPublicConfig()
      .then((cfg) => {
        if (!active) return;
        setGoogleClientId(cfg.googleClientId || '');
        setConfigLoading(false);
        if (!cfg.googleClientId) return;

        const renderGsi = () => {
          if (!active || !gsiBtnRef.current || !window.google?.accounts?.id) return;
          gsiBtnRef.current.innerHTML = '';
          window.google.accounts.id.initialize({
            client_id: cfg.googleClientId,
            callback: (response) => {
              if (response.credential) {
                handleLogin({ idToken: response.credential });
              }
            },
          });
          window.google.accounts.id.renderButton(gsiBtnRef.current, {
            theme: 'filled_black',
            size: 'large',
            shape: 'rectangular',
            width: 360,
            text: 'continue_with',
          });
        };

        if (window.google?.accounts?.id) {
          renderGsi();
        } else {
          const existing = document.querySelector<HTMLScriptElement>(
            'script[src="https://accounts.google.com/gsi/client"]'
          );
          if (existing) {
            existing.addEventListener('load', renderGsi, { once: true });
          } else {
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.defer = true;
            script.onload = renderGsi;
            document.head.appendChild(script);
          }
        }
      })
      .catch(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customEmail.trim()) {
      setError('Masukkan alamat Gmail Anda.');
      return;
    }
    handleLogin({
      email: customEmail.trim(),
      name: customName.trim() || undefined,
      phoneWa: customWa.trim() || undefined,
      roleOverride: 'player',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#212120]/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-auth-title"
    >
      <div className="w-full max-w-md border-2 border-[#212120] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 bg-[#212120] px-6 py-5 text-white">
          <div>
            <span className="font-display inline-block bg-[#E0FF4F] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-[#212120]">
              SMASHCOURT ACCOUNT
            </span>
            <h2
              id="google-auth-title"
              className="font-display mt-2 text-lg font-extrabold uppercase tracking-tight text-white"
            >
              Masuk ke SmashCourt
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#C5C5C4]">
              {promptReason ||
                'Satu akun Google untuk booking cepat, riwayat bermain lintas GOR, dompet voucher, dan stamp loyalitas.'}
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

        <div className="p-6">
          {error && (
            <div className="mb-4 border-l-4 border-[#BC2D3B] bg-red-50 px-3.5 py-2.5 text-sm font-medium text-[#BC2D3B]">
              {error}
            </div>
          )}

          {configLoading ? (
            <div className="flex h-24 items-center justify-center border border-[#212120]/15 bg-[#FAFAFA] text-xs font-semibold text-[#4F4F4E]">
              Memuat layanan autentikasi Google...
            </div>
          ) : googleClientId ? (
            /* PRODUCTION GOOGLE SIGN-IN VIEW */
            <div className="space-y-5">
              <div className="flex flex-col items-center border border-[#212120]/15 bg-[#FAFAFA] px-4 py-6">
                <div ref={gsiBtnRef} className="min-h-[44px]" />
                {loading && (
                  <p className="mt-3 text-xs font-semibold text-[#00434A]">
                    Memverifikasi sesi Google Anda...
                  </p>
                )}
              </div>

              <div className="space-y-2 border-t border-[#212120]/15 pt-4 text-xs text-[#4F4F4E]">
                <div className="flex items-center gap-2 font-semibold text-[#212120]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#00434A]" />
                  <span>Satu Pintu Login untuk Semua Peran (RBAC)</span>
                </div>
                <p>
                  Hak akses <strong>Pemain</strong>, <strong>Kasir</strong>, <strong>Owner GOR</strong>, maupun <strong>Super Admin</strong> dideteksi otomatis dari alamat Gmail yang terdaftar.
                </p>
              </div>
            </div>
          ) : (
            /* LOCAL DEMO FALLBACK (only shown when GOOGLE_CLIENT_ID is empty) */
            <>
              <div>
                <p className="text-xs font-semibold text-[#4F4F4E]">
                  Mode Demo Lokal — Pilih Akun (1-Klik)
                </p>
                <div className="mt-2 divide-y divide-slate-100 border border-[#212120]/15">
                  {QUICK_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={loading}
                      onClick={() => handleLogin(acc)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FAFAFA] disabled:opacity-50"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#212120]">
                          {acc.label}
                        </div>
                        <div className="truncate text-xs text-[#4F4F4E]">
                          {acc.sub}
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleCustomSubmit}
                className="mt-5 border-t border-[#212120]/15 pt-4"
              >
                <p className="text-xs font-semibold text-[#4F4F4E]">
                  Atau Daftar / Masuk dengan Gmail Lain
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="email"
                    required
                    placeholder="nama@gmail.com"
                    value={customEmail}
                    onChange={(e) => setCustomEmail(e.target.value)}
                    className="border border-[#212120]/25 px-3 py-2 text-sm text-[#212120] focus:border-[#212120] focus:outline-none sm:col-span-2"
                  />
                  <input
                    type="text"
                    placeholder="Nama Lengkap"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="border border-[#212120]/25 px-3 py-2 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
                  />
                  <input
                    type="tel"
                    placeholder="No. WhatsApp (08...)"
                    value={customWa}
                    onChange={(e) => setCustomWa(e.target.value)}
                    className="border border-[#212120]/25 px-3 py-2 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-xs text-[#4F4F4E]">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    No. WA menautkan riwayat walk-in
                  </span>
                  <button
                    type="submit"
                    disabled={loading}
                    className="shrink-0 whitespace-nowrap bg-[#212120] px-4 py-2 text-sm font-semibold text-[#E0FF4F] transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {loading ? 'Memproses...' : 'Masuk Gmail'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

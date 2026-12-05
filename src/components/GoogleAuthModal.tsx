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
    api
      .getPublicConfig()
      .then((cfg) => {
        if (!active || !cfg.googleClientId) return;
        setGoogleClientId(cfg.googleClientId);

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
      .catch(() => {});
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-auth-title"
    >
      <div className="w-full max-w-lg rounded-none border border-[#212120]/15 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#212120]/15 pb-4">
          <div>
            <h2
              id="google-auth-title"
              className="text-lg font-bold tracking-tight text-[#212120]"
            >
              Lanjutkan dengan Google (Gmail)
            </h2>
            <p className="mt-1 text-sm text-[#4F4F4E]">
              {promptReason ||
                'Satu akun untuk riwayat bermain lintas GOR, dompet voucher, dan stamp loyalitas.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-none p-2 text-[#4F4F4E] transition-colors hover:bg-[#EFF0EC] hover:text-[#212120]"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Official Google Identity Services Button (Live when GOOGLE_CLIENT_ID is set) */}
        {googleClientId && (
          <div className="mt-4 flex flex-col items-center border-b border-[#212120]/15 pb-4">
            <div ref={gsiBtnRef} />
            <p className="mt-2 text-xs text-[#4F4F4E]">
              Verifikasi langsung melalui Google OAuth 2.0 (Live)
            </p>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-none border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-4">
          <p className="text-xs font-semibold text-[#4F4F4E]">
            Pilih Akun Google (1-Klik)
          </p>
          <div className="mt-2 divide-y divide-slate-100 rounded-none border border-[#212120]/15">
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
              className="rounded-none border border-[#212120]/25 px-3 py-2 text-sm text-[#212120] focus:border-[#212120] focus:outline-none sm:col-span-2"
            />
            <input
              type="text"
              placeholder="Nama Lengkap"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="rounded-none border border-[#212120]/25 px-3 py-2 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
            />
            <input
              type="tel"
              placeholder="No. WhatsApp (08...)"
              value={customWa}
              onChange={(e) => setCustomWa(e.target.value)}
              className="rounded-none border border-[#212120]/25 px-3 py-2 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-xs text-[#4F4F4E]">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              No. WA otomatis menautkan riwayat walk-in
            </span>
            <button
              type="submit"
              disabled={loading}
              className="shrink-0 whitespace-nowrap rounded-none bg-[#212120] px-4 py-2 text-sm font-semibold text-[#E0FF4F] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Memproses...' : 'Masuk Gmail'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

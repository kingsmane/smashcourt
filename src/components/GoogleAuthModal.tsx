import React, { useState } from 'react';
import { X, ArrowRight, ShieldCheck } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { Player, UserRole } from '../types';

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

  if (!open) return null;

  const handleLogin = async (payload: {
    email: string;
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
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2
              id="google-auth-title"
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              Lanjutkan dengan Google (Gmail)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {promptReason ||
                'Satu akun untuk riwayat bermain lintas GOR, dompet voucher, dan stamp loyalitas.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-4">
          <p className="text-xs font-semibold text-slate-500">
            Pilih Akun Google (1-Klik)
          </p>
          <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {QUICK_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={loading}
                onClick={() => handleLogin(acc)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900">
                    {acc.label}
                  </div>
                  <div className="truncate text-xs text-slate-500">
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
          className="mt-5 border-t border-slate-200 pt-4"
        >
          <p className="text-xs font-semibold text-slate-500">
            Atau Daftar / Masuk dengan Gmail Lain
          </p>
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="email"
              required
              placeholder="nama@gmail.com"
              value={customEmail}
              onChange={(e) => setCustomEmail(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0B1915] focus:outline-none sm:col-span-2"
            />
            <input
              type="text"
              placeholder="Nama Lengkap"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0B1915] focus:outline-none"
            />
            <input
              type="tel"
              placeholder="No. WhatsApp (08...)"
              value={customWa}
              onChange={(e) => setCustomWa(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0B1915] focus:outline-none"
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              No. WA otomatis menautkan riwayat walk-in
            </span>
            <button
              type="submit"
              disabled={loading}
              className="shrink-0 whitespace-nowrap rounded-lg bg-[#0B1915] px-4 py-2 text-sm font-semibold text-[#C5F82A] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Memproses...' : 'Masuk Gmail'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Receipt,
  Ticket,
  Upload,
  UserCheck,
} from 'lucide-react';
import { api, formatHourRange, formatRp } from '../lib/api';
import type { Player } from '../types';

interface PlayerPortalProps {
  currentUser: Player | null;
  onRequestAuth: (reason: string) => void;
  onUserUpdated: (user: Player) => void;
}

export const PlayerPortal: React.FC<PlayerPortalProps> = ({
  currentUser,
  onRequestAuth,
  onUserUpdated,
}) => {
  const [tab, setTab] = useState<'active' | 'history' | 'vouchers'>('active');
  const [data, setData] = useState<Awaited<
    ReturnType<typeof api.getPlayerDashboard>
  > | null>(null);
  const [loading, setLoading] = useState(false);
  const [waEdit, setWaEdit] = useState('');
  const [savingWa, setSavingWa] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadDashboard = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const res = await api.getPlayerDashboard();
      setData(res);
      setWaEdit(res.player.phoneWa || '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [currentUser]);

  const handleSaveWa = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWa(true);
    setNotice(null);
    try {
      const res = await api.updateProfile({ phoneWa: waEdit });
      onUserUpdated(res.user);
      await loadDashboard();
      setNotice('Nomor WhatsApp diperbarui & transaksi walk-in yang cocok otomatis ditautkan.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal memperbarui nomor WA.');
    } finally {
      setSavingWa(false);
    }
  };

  const handleProofFile = (bookingId: string, file: File | null) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setNotice('Gunakan gambar PNG, JPG, atau WEBP untuk bukti transfer.');
      return;
    }
    if (file.size > 1_500_000) {
      setNotice('Ukuran file bukti bayar maksimal 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      try {
        await api.uploadProof(bookingId, result);
        await loadDashboard();
        setNotice('Bukti bayar berhasil diunggah. Menunggu konfirmasi kasir GOR.');
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Gagal mengunggah bukti bayar.');
      }
    };
    reader.readAsDataURL(file);
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-10">
          <UserCheck className="mx-auto h-10 w-10 text-[#0B1915]" />
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900">
            Portal Pemain (Akun Google)
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Masuk 1-klik dengan Gmail untuk melihat pesanan aktif, unggah bukti transfer, melacak riwayat bermain beserta rincian nota kantin, dan mengumpulkan Stamp Loyalitas di setiap GOR.
          </p>
          <button
            type="button"
            onClick={() =>
              onRequestAuth('Masuk dengan Google untuk membuka riwayat main & dompet voucher Anda.')
            }
            className="mt-6 rounded-lg bg-[#0B1915] px-6 py-3 text-sm font-bold text-[#C5F82A] transition-opacity hover:opacity-90"
          >
            Lanjutkan dengan Google (Gmail)
          </button>
        </div>
      </div>
    );
  }

  const activeBookings =
    data?.bookings.filter((b) => b.status !== 'paid' && b.status !== 'cancelled') ?? [];
  const historyBookings = data?.bookings ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Player Profile Header */}
      <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6">
        <div>
          <p className="text-xs font-semibold text-emerald-700">
            Akun Google Terverifikasi · Lintas GOR
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            {currentUser.name}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">{currentUser.email}</p>
        </div>

        <form onSubmit={handleSaveWa} className="flex flex-wrap items-end gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              No. WhatsApp (Penautan Walk-in)
            </label>
            <input
              type="tel"
              value={waEdit}
              onChange={(e) => setWaEdit(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="mt-1 w-48 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0B1915] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingWa}
            className="rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-bold text-[#C5F82A] disabled:opacity-50"
          >
            {savingWa ? 'Menyimpan...' : 'Simpan WA'}
          </button>
        </form>
      </div>

      {notice && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {notice}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="mt-6 flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 sm:w-fit">
        {[
          { id: 'active', label: `Pesanan Aktif (${activeBookings.length})` },
          { id: 'history', label: `Riwayat Main (${historyBookings.length})` },
          { id: 'vouchers', label: 'Dompet Voucher & Stamp' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as 'active' | 'history' | 'vouchers')}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="mt-6 h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : tab === 'active' ? (
        <div className="mt-6 space-y-4">
          {activeBookings.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Tidak ada pesanan yang menunggu pembayaran saat ini.
            </div>
          ) : (
            activeBookings.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="text-xs font-semibold text-amber-700">
                      Menunggu Konfirmasi / Pelunasan · Kode{' '}
                      <span className="font-mono">{b.id}</span>
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">
                      {b.tenantName} — {b.courtName}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {b.date} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatHourRange(b.startHour, b.endHour)}
                      </span>
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Sisa Bayar</div>
                    <div className="font-mono text-xl font-extrabold tabular-nums text-slate-900">
                      {formatRp(Math.max(0, b.totalAmount - b.paidAmount))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="font-semibold text-slate-900">
                      Rekening Tujuan Transfer:
                    </div>
                    {b.bankAccounts.map((acc) => (
                      <div key={acc.accountNumber} className="font-mono">
                        {acc.bankName} {acc.accountNumber} a.n. {acc.accountHolder}
                      </div>
                    ))}
                    {b.holdExpiresAt && (
                      <div className="flex items-center gap-1 pt-1 text-amber-700">
                        <Clock className="h-3.5 w-3.5" />
                        Batas hold sementara hingga{' '}
                        {new Date(b.holdExpiresAt).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-bold text-[#C5F82A] transition-opacity hover:opacity-90">
                      <Upload className="h-3.5 w-3.5" />
                      {b.proofUrl ? 'Ganti Bukti Transfer' : 'Unggah Bukti Bayar'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleProofFile(b.id, e.target.files?.[0] ?? null)
                        }
                      />
                    </label>
                    <a
                      href={`https://wa.me/${b.tenantWhatsapp}?text=${encodeURIComponent(
                        `Halo ${b.tenantName}, saya kirim bukti bayar booking ${b.id} (${b.courtName} ${formatHourRange(
                          b.startHour,
                          b.endHour
                        )}).`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Kirim WA Admin
                    </a>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'history' ? (
        <div className="mt-6 space-y-4">
          {historyBookings.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Belum ada riwayat bermain pada akun Google ini.
            </div>
          ) : (
            historyBookings.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono">{b.date}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {formatHourRange(b.startHour, b.endHour)}
                      </span>
                      <span>·</span>
                      <span
                        className={
                          b.status === 'paid'
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-amber-700'
                        }
                      >
                        {b.status === 'paid' ? 'Lunas' : 'Menunggu / DP'}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {b.tenantName} — {b.courtName}
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-base font-extrabold tabular-nums text-slate-900">
                      {formatRp(b.totalAmount)}
                    </div>
                    {b.discountAmount > 0 && (
                      <div className="text-xs font-medium text-emerald-700">
                        Hemat {formatRp(b.discountAmount)}
                      </div>
                    )}
                  </div>
                </div>

                {b.openBillItems.length > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Receipt className="h-3.5 w-3.5 text-slate-400" />
                      Rincian Nota Kantin (Open Bill):
                    </div>
                    <div className="mt-1.5 space-y-1 text-xs text-slate-600">
                      {b.openBillItems.map((ob) => (
                        <div key={ob.id} className="flex justify-between">
                          <span>
                            {ob.qty}x {ob.itemName}
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatRp(ob.subtotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Stamp Loyalty Cards */}
          <div className="space-y-4 lg:col-span-6">
            <h2 className="text-base font-bold text-slate-900">
              Kartu Stamp Loyalitas per GOR
            </h2>
            {data?.loyaltyByTenant.map((item) => (
              <div
                key={item.tenantId}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.tenantName}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Main {item.targetVisits}x lunas, booking berikutnya otomatis diskon{' '}
                      <strong className="font-mono tabular-nums text-emerald-700">
                        {formatRp(item.rewardAmount)}
                      </strong>
                    </p>
                  </div>
                  <span className="font-mono text-sm font-extrabold tabular-nums text-[#0B1915]">
                    {item.paidVisits % item.targetVisits}/{item.targetVisits}
                  </span>
                </div>

                <div className="mt-3 flex gap-2">
                  {Array.from({ length: item.targetVisits }).map((_, idx) => {
                    const filled =
                      item.readyToClaim ||
                      idx < item.paidVisits % item.targetVisits;
                    return (
                      <div
                        key={idx}
                        className={`flex h-9 flex-1 items-center justify-center rounded-lg border text-xs font-bold ${
                          filled
                            ? 'border-[#0B1915] bg-[#0B1915] text-[#C5F82A]'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
                        }`}
                      >
                        {filled ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                      </div>
                    );
                  })}
                </div>

                {item.readyToClaim ? (
                  <p className="mt-2.5 text-xs font-semibold text-emerald-700">
                    Reward siap digunakan otomatis pada pesanan Anda berikutnya di GOR ini!
                  </p>
                ) : (
                  <p className="mt-2.5 text-xs text-slate-500">
                    Sisa {item.remainingForReward}x kunjungan lunas lagi untuk klaim diskon otomatis.
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Voucher Wallet */}
          <div className="space-y-4 lg:col-span-6">
            <h2 className="text-base font-bold text-slate-900">
              Dompet Voucher Tenant
            </h2>
            {data?.walletVouchers.map((v) => (
              <div
                key={v.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Ticket className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{v.tenantName}</span>
                    <span>·</span>
                    <span>Sisa kuota akun: {v.remainingQuota}x</span>
                  </div>
                  <div className="mt-1 font-mono text-lg font-extrabold text-slate-900">
                    {v.code}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{v.title}</p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Berlaku {String(v.validStartHour).padStart(2, '0')}:00–
                    {String(v.validEndHour).padStart(2, '0')}:00 · Min. {v.minHours} jam
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono text-sm font-extrabold text-emerald-700">
                  {v.discountType === 'percent'
                    ? `-${v.discountValue}%`
                    : `-${formatRp(v.discountValue)}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

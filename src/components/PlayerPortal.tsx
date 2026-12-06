import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Receipt,
  Sparkles,
  Ticket,
  Upload,
  UserCheck,
} from 'lucide-react';
import { api, formatHourRange, formatRp } from '../lib/api';
import { ConfirmDialog, type ConfirmDialogState } from './ConfirmDialog';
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
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const askConfirm = (opts: Omit<ConfirmDialogState, 'open'>) => {
    setConfirmState({ open: true, ...opts });
  };

  const runConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
    } finally {
      setConfirmBusy(false);
      setConfirmState(null);
    }
  };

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

  const handleSaveWa = (e: React.FormEvent) => {
    e.preventDefault();
    if (savingWa) return;
    askConfirm({
      title: 'Simpan Nomor WhatsApp',
      message: `Simpan nomor WhatsApp "${waEdit}" untuk profil akun Anda dan penautan otomatis riwayat walk-in?`,
      confirmLabel: 'Ya, Simpan WA',
      variant: 'primary',
      onConfirm: async () => {
        setSavingWa(true);
        setNotice(null);
        try {
          const res = await api.updateProfile({ phoneWa: waEdit });
          onUserUpdated(res.user);
          await loadDashboard();
          setNotice({
            type: 'success',
            text: 'Nomor WhatsApp diperbarui & transaksi walk-in yang cocok otomatis ditautkan.',
          });
        } catch (err) {
          setNotice({
            type: 'error',
            text: err instanceof Error ? err.message : 'Gagal memperbarui nomor WA.',
          });
        } finally {
          setSavingWa(false);
        }
      },
    });
  };

  const handleProofFile = (bookingId: string, file: File | null) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setNotice({
        type: 'error',
        text: 'Gunakan gambar PNG, JPG, atau WEBP untuk bukti transfer.',
      });
      return;
    }
    if (file.size > 1_500_000) {
      setNotice({ type: 'error', text: 'Ukuran file bukti bayar maksimal 1.5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      askConfirm({
        title: 'Konfirmasi Unggah Bukti Transfer',
        message: `Unggah file "${file.name}" sebagai bukti pembayaran untuk verifikasi kasir GOR?`,
        confirmLabel: 'Ya, Unggah Bukti',
        variant: 'primary',
        onConfirm: async () => {
          try {
            await api.uploadProof(bookingId, result);
            await loadDashboard();
            setNotice({
              type: 'success',
              text: 'Bukti bayar berhasil diunggah. Menunggu konfirmasi kasir GOR.',
            });
          } catch (err) {
            setNotice({
              type: 'error',
              text: err instanceof Error ? err.message : 'Gagal mengunggah bukti bayar.',
            });
          }
        },
      });
    };
    reader.readAsDataURL(file);
  };

  if (!currentUser) {
    const benefits = [
      {
        num: '01',
        icon: Award,
        title: 'Stamp Loyalitas & Diskon Otomatis',
        desc: 'Setiap kunjungan lunas otomatis menambah stempel loyalitas. Main 5x, booking berikutnya langsung mendapat potongan harga otomatis di GOR favorit Anda.',
      },
      {
        num: '02',
        icon: Ticket,
        title: 'Dompet Voucher & Tarif Member',
        desc: 'Akses kode promo jam sepi (weekday pagi/siang) serta tarif khusus Member Rutin bulanan yang lebih hemat dibanding tarif umum.',
      },
      {
        num: '03',
        icon: CalendarCheck,
        title: 'Booking 1-Klik & Jadwal Rutin',
        desc: 'Data nama dan WhatsApp cukup diisi sekali. Pesan slot reguler, gabung sesi Mabar, atau kunci jadwal mingguan tanpa antre chat admin.',
      },
      {
        num: '04',
        icon: Receipt,
        title: 'Riwayat Main & Nota Kantin Lengkap',
        desc: 'Pantau pesanan aktif, unggah bukti transfer, dan lihat rincian nota POS kantin—termasuk transaksi walk-in yang otomatis tertaut lewat nomor WA Anda.',
      },
    ];

    return (
      <div className="bg-[#FAFAFA] text-[#212120]">
        <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:px-8">
          {/* Top Racqon Split Callout */}
          <div className="grid grid-cols-1 border border-[#212120] bg-[#212120] text-white lg:grid-cols-12">
            <div className="p-8 sm:p-10 lg:col-span-8">
              <div className="font-display inline-flex items-center gap-2 bg-[#E0FF4F] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#212120]">
                <Sparkles className="h-3.5 w-3.5" />
                AKUN PEMAIN &amp; KEUNTUNGAN BERLANGGANAN
              </div>
              <h1 className="font-display mt-5 text-3xl font-black uppercase leading-tight sm:text-4xl">
                Satu Akun Google Untuk{' '}
                <span className="text-[#E0FF4F]">Semua GOR &amp; Reward.</span>
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#C5C5C4]">
                Masuk 1-klik dengan akun Gmail Anda untuk melihat pesanan aktif, mengunggah bukti transfer, menikmati tarif Member Rutin, serta mengumpulkan Stamp Loyalitas di seluruh GOR mitra SmashCourt.
              </p>
            </div>
            <div className="flex flex-col items-start justify-center border-t border-white/15 bg-[#282827] p-8 lg:col-span-4 lg:border-t-0 lg:border-l">
              <UserCheck className="h-8 w-8 text-[#E0FF4F]" />
              <div className="font-display mt-3 text-xs font-bold uppercase tracking-wider text-white">
                Gratis &amp; Aktif Instan
              </div>
              <p className="mt-1 text-xs text-[#C5C5C4]">
                Tanpa password baru, langsung terhubung lintas GOR.
              </p>
              <button
                type="button"
                onClick={() =>
                  onRequestAuth(
                    'Masuk dengan Google untuk membuka pesanan aktif, riwayat main & dompet voucher Anda.'
                  )
                }
                className="font-display mt-6 inline-flex w-full items-center justify-between gap-2 rounded-full bg-[#E0FF4F] py-2 pr-2 pl-5 text-[11px] font-black uppercase tracking-wider text-[#212120] transition-colors hover:bg-[#BCD73C]"
              >
                <span>Login</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#212120] text-[#E0FF4F]">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </button>
            </div>
          </div>

          {/* 4 Benefits Grid */}
          <div className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#212120]/15 pb-4">
              <div>
                <span className="font-display text-[10px] font-bold uppercase tracking-widest text-[#00434A]">
                  KENAPA HARUS PUNYA AKUN &amp; BERLANGGANAN?
                </span>
                <h2 className="font-display mt-1 text-2xl font-black uppercase text-[#212120]">
                  Keuntungan Pemain Terdaftar &amp; Member
                </h2>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 border-t border-l border-[#212120]/20 md:grid-cols-2">
              {benefits.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.num}
                    className="border-r border-b border-[#212120]/20 bg-white p-7 transition-colors hover:bg-[#EFF0EC]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display bg-[#E0FF4F] px-2.5 py-1 text-xs font-black text-[#212120]">
                        {item.num}
                      </span>
                      <Icon className="h-5 w-5 text-[#212120]" />
                    </div>
                    <h3 className="font-display mt-5 text-base font-extrabold uppercase text-[#212120]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4F4F4E]">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    );
  }

  const activeBookings =
    data?.bookings.filter((b) => b.status !== 'paid' && b.status !== 'cancelled') ?? [];
  const historyBookings = data?.bookings ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Player Profile Header */}
      <div className="flex flex-wrap items-center justify-between gap-6 rounded-none border border-[#212120]/15 bg-white p-6">
        <div>
          <p className="text-xs font-semibold text-emerald-700">
            Akun Google Terverifikasi · Lintas GOR
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#212120]">
            {currentUser.name}
          </h1>
          <p className="mt-0.5 text-sm text-[#4F4F4E]">{currentUser.email}</p>
        </div>

        <form onSubmit={handleSaveWa} className="flex flex-wrap items-end gap-2">
          <div>
            <label className="block text-xs font-semibold text-[#4F4F4E]">
              No. WhatsApp (Penautan Walk-in)
            </label>
            <input
              type="tel"
              value={waEdit}
              onChange={(e) => setWaEdit(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="mt-1 w-48 rounded-none border border-[#212120]/25 px-3 py-2 font-display text-xs text-[#212120] focus:border-[#212120] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingWa}
            className="inline-flex items-center gap-2 rounded-none bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F] disabled:opacity-50"
          >
            {savingWa && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {savingWa ? 'Menyimpan...' : 'Simpan WA'}
          </button>
        </form>
      </div>

      {notice && (
        <div
          role="alert"
          className={`mt-4 flex items-center justify-between gap-3 rounded-none border-l-4 px-4 py-3 text-sm font-semibold ${
            notice.type === 'success'
              ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
              : 'border-red-600 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="mt-6 flex items-center gap-1 rounded-none bg-slate-200/70 p-1 sm:w-fit">
        {[
          { id: 'active', label: `Pesanan Aktif (${activeBookings.length})` },
          { id: 'history', label: `Riwayat Main (${historyBookings.length})` },
          { id: 'vouchers', label: 'Dompet Voucher & Stamp' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as 'active' | 'history' | 'vouchers')}
            className={`whitespace-nowrap rounded-none px-4 py-2 text-xs font-bold transition-colors ${
              tab === item.id
                ? 'bg-white text-[#212120] shadow-xs'
                : 'text-[#4F4F4E] hover:text-[#212120]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="mt-6 h-56 animate-pulse rounded-none border border-[#212120]/15 bg-white" />
      ) : tab === 'active' ? (
        <div className="mt-6 space-y-4">
          {activeBookings.length === 0 ? (
            <div className="rounded-none border border-[#212120]/15 bg-white p-10 text-center text-sm text-[#4F4F4E]">
              Tidak ada pesanan yang menunggu pembayaran saat ini.
            </div>
          ) : (
            activeBookings.map((b) => (
              <div
                key={b.id}
                className="rounded-none border border-[#212120]/15 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="text-xs font-semibold text-amber-700">
                      Menunggu Konfirmasi / Pelunasan · Kode{' '}
                      <span className="font-display">{b.id}</span>
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-[#212120]">
                      {b.tenantName} — {b.courtName}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#4F4F4E]">
                      {b.date} ·{' '}
                      <span className="font-display tabular-nums">
                        {formatHourRange(b.startHour, b.endHour)}
                      </span>
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-[#4F4F4E]">Sisa Bayar</div>
                    <div className="font-display text-xl font-extrabold tabular-nums text-[#212120]">
                      {formatRp(Math.max(0, b.totalAmount - b.paidAmount))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1 text-xs text-[#4F4F4E]">
                    <div className="font-semibold text-[#212120]">
                      Rekening Tujuan Transfer:
                    </div>
                    {b.bankAccounts.map((acc) => (
                      <div key={acc.accountNumber} className="font-display">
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
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-none bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F] transition-opacity hover:opacity-90">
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
                      className="rounded-none border border-[#212120]/25 px-4 py-2 text-xs font-semibold text-[#212120] hover:bg-[#FAFAFA]"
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
            <div className="rounded-none border border-[#212120]/15 bg-white p-10 text-center text-sm text-[#4F4F4E]">
              Belum ada riwayat bermain pada akun Google ini.
            </div>
          ) : (
            historyBookings.map((b) => (
              <div
                key={b.id}
                className="rounded-none border border-[#212120]/15 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#4F4F4E]">
                      <span className="font-display">{b.date}</span>
                      <span>·</span>
                      <span className="font-display tabular-nums">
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
                    <h3 className="mt-1 text-base font-bold text-[#212120]">
                      {b.tenantName} — {b.courtName}
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-base font-extrabold tabular-nums text-[#212120]">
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
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#212120]">
                      <Receipt className="h-3.5 w-3.5 text-slate-400" />
                      Rincian Nota Kantin (Open Bill):
                    </div>
                    <div className="mt-1.5 space-y-1 text-xs text-[#4F4F4E]">
                      {b.openBillItems.map((ob) => (
                        <div key={ob.id} className="flex justify-between">
                          <span>
                            {ob.qty}x {ob.itemName}
                          </span>
                          <span className="font-display tabular-nums">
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
            <h2 className="text-base font-bold text-[#212120]">
              Kartu Stamp Loyalitas per GOR
            </h2>
            {data?.loyaltyByTenant.map((item) => (
              <div
                key={item.tenantId}
                className="rounded-none border border-[#212120]/15 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#212120]">
                      {item.tenantName}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#4F4F4E]">
                      Main {item.targetVisits}x lunas, booking berikutnya otomatis diskon{' '}
                      <strong className="font-display tabular-nums text-emerald-700">
                        {formatRp(item.rewardAmount)}
                      </strong>
                    </p>
                  </div>
                  <span className="font-display text-sm font-extrabold tabular-nums text-[#212120]">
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
                        className={`flex h-9 flex-1 items-center justify-center rounded-none border text-xs font-bold ${
                          filled
                            ? 'border-[#212120] bg-[#212120] text-[#E0FF4F]'
                            : 'border-[#212120]/15 bg-[#FAFAFA] text-slate-400'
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
                  <p className="mt-2.5 text-xs text-[#4F4F4E]">
                    Sisa {item.remainingForReward}x kunjungan lunas lagi untuk klaim diskon otomatis.
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Voucher Wallet */}
          <div className="space-y-4 lg:col-span-6">
            <h2 className="text-base font-bold text-[#212120]">
              Dompet Voucher Tenant
            </h2>
            {data?.walletVouchers.map((v) => (
              <div
                key={v.id}
                className="flex items-start justify-between gap-4 rounded-none border border-[#212120]/15 bg-white p-5"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#4F4F4E]">
                    <Ticket className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{v.tenantName}</span>
                    <span>·</span>
                    <span>Sisa kuota akun: {v.remainingQuota}x</span>
                  </div>
                  <div className="mt-1 font-display text-lg font-extrabold text-[#212120]">
                    {v.code}
                  </div>
                  <p className="mt-0.5 text-xs text-[#4F4F4E]">{v.title}</p>
                  <p className="mt-1 font-display text-[11px] text-[#4F4F4E]">
                    Berlaku {String(v.validStartHour).padStart(2, '0')}:00–
                    {String(v.validEndHour).padStart(2, '0')}:00 · Min. {v.minHours} jam
                  </p>
                </div>
                <div className="shrink-0 text-right font-display text-sm font-extrabold text-emerald-700">
                  {v.discountType === 'percent'
                    ? `-${v.discountValue}%`
                    : `-${formatRp(v.discountValue)}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <ConfirmDialog
        state={confirmState}
        busy={confirmBusy}
        onCancel={() => !confirmBusy && setConfirmState(null)}
        onConfirm={runConfirm}
      />
    </div>
  );
};

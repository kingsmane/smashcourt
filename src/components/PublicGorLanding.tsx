import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  LocateFixed,
  MapPin,
  QrCode,
  Search,
  Tag,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  floorTypeLabel,
  formatHourRange,
  formatRp,
} from '../lib/api';
import type {
  Court,
  Player,
  PriceQuote,
  PublicTenantCard,
  SubscriptionPlan,
  Tenant,
  TenantVoucher,
} from '../types';

interface PublicGorLandingProps {
  currentUser: Player | null;
  onRequestAuth: (reason: string, onAuthed?: (u: Player) => void) => void;
  onBookingCreated: () => void;
  onSelectTenantWorkspace: (tenantId: string) => void;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const PublicGorLanding: React.FC<PublicGorLandingProps> = ({
  currentUser,
  onRequestAuth,
  onBookingCreated,
  onSelectTenantWorkspace,
}) => {
  const [tenants, setTenants] = useState<PublicTenantCard[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Geolocation
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<string>('');
  const [cityFilter, setCityFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState('nearest');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected GOR Public Link Detail (app.com/{slug-gor})
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>(todayStr());
  const [scheduleData, setScheduleData] = useState<{
    tenant: Tenant;
    courts: Court[];
    vouchers: TenantVoucher[];
    paymentSettings: {
      manualEnabled: boolean;
      bankAccounts: Array<{
        bankName: string;
        accountNumber: string;
        accountHolder: string;
      }>;
      staticQrisEnabled: boolean;
      pgEnabled: boolean;
      convenienceFee: number;
    } | null;
    occupiedSlots: Array<{
      id: string;
      courtId: string;
      startHour: number;
      endHour: number;
      bookingType: string;
      status: string;
      publicLabel: string;
      mabarQuota: number | null;
      mabarJoined: number;
      mabarFeePerPerson: number | null;
    }>;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Booking drawer state
  const [selectedSlot, setSelectedSlot] = useState<{
    court: Court;
    startHour: number;
    duration: number;
  } | null>(null);
  const [voucherCode, setVoucherCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'pg_qris' | 'manual_transfer' | 'static_qris'>('pg_qris');
  const [phoneWa, setPhoneWa] = useState('');
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<{
    bookingId: string;
    status: string;
    totalAmount: number;
    method: string;
  } | null>(null);

  // Register GOR Self-Service Modal
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    name: '',
    city: 'Jakarta Selatan',
    address: '',
    whatsappNumber: '',
    planId: 'growth',
  });
  const [regError, setRegError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  useEffect(() => {
    if (currentUser?.phoneWa) {
      setPhoneWa(currentUser.phoneWa);
    }
  }, [currentUser]);

  const loadDirectory = async () => {
    setLoading(true);
    try {
      const [dirRes, planRes] = await Promise.all([
        api.getPublicTenants({
          lat: coords?.lat,
          lng: coords?.lng,
          city: cityFilter,
          q: searchQuery,
          floor: floorFilter,
          availableOnly,
          sortBy,
        }),
        api.getPlans(),
      ]);
      setTenants(dirRes.tenants);
      setCities(dirRes.cities);
      setPlans(planRes.plans);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDirectory();
  }, [coords, cityFilter, floorFilter, availableOnly, sortBy, searchQuery]);

  const loadSchedule = async (slug: string, date: string) => {
    const data = await api.getPublicSchedule(slug, date);
    setScheduleData(data);
    if (data.paymentSettings?.pgEnabled) {
      setPaymentMethod('pg_qris');
    } else {
      setPaymentMethod('manual_transfer');
    }
  };

  useEffect(() => {
    if (selectedSlug) {
      loadSchedule(selectedSlug, scheduleDate);
    }
  }, [selectedSlug, scheduleDate]);

  useEffect(() => {
    if (!selectedSlot || !scheduleData) {
      setQuote(null);
      return;
    }
    const endHour = Math.min(
      scheduleData.tenant.closeHour,
      selectedSlot.startHour + selectedSlot.duration
    );
    api
      .getPriceQuote({
        tenantId: scheduleData.tenant.id,
        courtId: selectedSlot.court.id,
        date: scheduleDate,
        startHour: selectedSlot.startHour,
        endHour,
        customerType: 'umum',
        voucherCode: voucherCode.trim() || undefined,
        paymentMethod,
      })
      .then(setQuote)
      .catch(() => setQuote(null));
  }, [selectedSlot, scheduleDate, voucherCode, paymentMethod, currentUser, scheduleData]);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Browser tidak mendukung GPS. Gunakan filter kota di bawah.');
      return;
    }
    setGeoStatus('Mendeteksi koordinat Anda...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setGeoStatus('Lokasi terdeteksi — diurutkan dari GOR terdekat.');
      },
      () => {
        setGeoStatus(
          'Izin GPS tidak diberikan. Menampilkan GOR aktif di semua kota.'
        );
      },
      { timeout: 6000 }
    );
  };

  const executeOnlineBooking = async (userObj: Player) => {
    if (!selectedSlot || !scheduleData) return;
    const wa = phoneWa.trim() || userObj.phoneWa;
    if (wa.length < 9) {
      setBookingError('Masukkan nomor WhatsApp aktif Anda (cukup sekali untuk pesanan pertama).');
      return;
    }
    setBookingBusy(true);
    setBookingError(null);
    try {
      const endHour = Math.min(
        scheduleData.tenant.closeHour,
        selectedSlot.startHour + selectedSlot.duration
      );
      const res = await api.createOnlineBooking({
        tenantId: scheduleData.tenant.id,
        courtId: selectedSlot.court.id,
        date: scheduleDate,
        startHour: selectedSlot.startHour,
        endHour,
        phoneWa: wa,
        voucherCode: voucherCode.trim() || undefined,
        paymentMethod,
      });
      setBookingSuccess({
        bookingId: res.booking.id,
        status: res.booking.status,
        totalAmount: res.booking.totalAmount,
        method: paymentMethod,
      });
      await loadSchedule(scheduleData.tenant.slug, scheduleDate);
      onBookingCreated();
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Gagal membuat pesanan.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleConfirmBookingClick = () => {
    if (!currentUser) {
      onRequestAuth(
        'Masuk 1-klik dengan Gmail untuk menyimpan riwayat main & klaim voucher GOR.',
        (authedUser) => {
          if (authedUser.phoneWa) {
            setPhoneWa(authedUser.phoneWa);
          }
        }
      );
      return;
    }
    executeOnlineBooking(currentUser);
  };

  const handleJoinMabar = async (bookingId: string) => {
    if (!currentUser) {
      onRequestAuth('Masuk dengan Google (Gmail) untuk bergabung ke Sesi Mabar.');
      return;
    }
    try {
      await api.joinMabar(bookingId, true);
      if (scheduleData) {
        await loadSchedule(scheduleData.tenant.slug, scheduleDate);
      }
      onBookingCreated();
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Gagal gabung Mabar.');
    }
  };

  const handleRegisterGor = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegBusy(true);
    setRegError(null);
    try {
      const res = await api.registerTenant(regForm);
      setRegisterOpen(false);
      setRegForm({
        name: '',
        city: 'Jakarta Selatan',
        address: '',
        whatsappNumber: '',
        planId: 'growth',
      });
      await loadDirectory();
      onSelectTenantWorkspace(res.tenant.id);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Pendaftaran GOR gagal.');
    } finally {
      setRegBusy(false);
    }
  };

  // =========================================================================
  // VIEW B: ZERO-FRICTION PUBLIC GOR LINK SCHEDULE (app.com/{slug-gor})
  // =========================================================================
  if (selectedSlug && scheduleData) {
    const { tenant, courts, occupiedSlots, vouchers, paymentSettings } = scheduleData;
    const hours = Array.from(
      { length: tenant.closeHour - tenant.openHour },
      (_, i) => tenant.openHour + i
    );
    const activeCourts = courts.filter((c) => c.status === 'active');

    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <button
              type="button"
              onClick={() => {
                setSelectedSlug(null);
                setSelectedSlot(null);
                setBookingSuccess(null);
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Daftar GOR
            </button>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {tenant.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {tenant.address} · {tenant.city} · Buka {String(tenant.openHour).padStart(2, '0')}:00–
              {String(tenant.closeHour).padStart(2, '0')}:00
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(
                  `${window.location.origin}/#gor/${tenant.slug}`
                );
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
              }}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedLink ? 'Tautan Disalin' : `smashcourt.id/${tenant.slug}`}
            </button>
            <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5">
              <Calendar className="h-4 w-4 text-slate-500" />
              <input
                type="date"
                value={scheduleDate}
                onChange={(e) => {
                  setScheduleDate(e.target.value);
                  setSelectedSlot(null);
                  setBookingSuccess(null);
                }}
                className="text-sm font-medium text-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Privacy-safe Public Schedule Matrix */}
          <div className="lg:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Cek jadwal publik tanpa login · Slot terisi disembunyikan demi privasi penyewa
              </span>
              <div className="flex items-center gap-4">
                <span className="font-medium text-emerald-700">Kosong (Klik untuk Pesan)</span>
                <span className="text-slate-400">·</span>
                <span className="font-medium text-slate-500">Terisi</span>
                <span className="text-slate-400">·</span>
                <span className="font-medium text-slate-900">Mabar Terbuka</span>
              </div>
            </div>

            <div className="matrix-scroll overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#0B1915] text-white">
                    <th className="sticky left-0 z-10 min-w-[140px] bg-[#0B1915] px-4 py-3 text-xs font-semibold">
                      Lapangan
                    </th>
                    {hours.map((h) => (
                      <th
                        key={h}
                        className="min-w-[78px] px-2 py-3 text-center font-mono text-xs font-medium tabular-nums text-slate-200"
                      >
                        {String(h).padStart(2, '0')}:00
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeCourts.map((court) => (
                    <tr key={court.id}>
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-3">
                        <div className="text-sm font-bold text-slate-900">
                          {court.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {floorTypeLabel(court.floorType)}
                        </div>
                      </td>
                      {hours.map((h) => {
                        const occupied = occupiedSlots.find(
                          (s) => s.courtId === court.id && h >= s.startHour && h < s.endHour
                        );
                        const isSelected =
                          selectedSlot &&
                          selectedSlot.court.id === court.id &&
                          h >= selectedSlot.startHour &&
                          h < selectedSlot.startHour + selectedSlot.duration;

                        if (occupied) {
                          if (occupied.bookingType === 'mabar') {
                            return (
                              <td key={h} className="border-r border-slate-100 p-1">
                                <button
                                  type="button"
                                  onClick={() => handleJoinMabar(occupied.id)}
                                  title="Klik untuk ikut Sesi Mabar"
                                  className="flex h-12 w-full flex-col items-center justify-center rounded-lg bg-[#0B1915] px-1 text-[11px] font-semibold text-[#C5F82A] transition-opacity hover:opacity-90"
                                >
                                  <span>Mabar</span>
                                  <span className="font-mono text-[10px] tabular-nums text-slate-300">
                                    {occupied.mabarJoined}/{occupied.mabarQuota}
                                  </span>
                                </button>
                              </td>
                            );
                          }
                          return (
                            <td key={h} className="border-r border-slate-100 p-1">
                              <div className="flex h-12 w-full items-center justify-center rounded-lg bg-slate-100 text-[11px] font-medium text-slate-400">
                                Terisi
                              </div>
                            </td>
                          );
                        }

                        return (
                          <td key={h} className="border-r border-slate-100 p-1">
                            <button
                              type="button"
                              onClick={() => {
                                setBookingSuccess(null);
                                setBookingError(null);
                                setSelectedSlot({
                                  court,
                                  startHour: h,
                                  duration: 1,
                                });
                              }}
                              className={`flex h-12 w-full items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                                isSelected
                                  ? 'border-[#0B1915] bg-[#C5F82A] text-[#0B1915]'
                                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100'
                              }`}
                            >
                              {isSelected ? 'Dipilih' : 'Kosong'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Active Vouchers for this GOR */}
            {vouchers.length > 0 && (
              <div className="mt-6 border-t border-slate-200 pt-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Promo & Voucher Aktif di {tenant.name}
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {vouchers.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
                    >
                      <div>
                        <div className="font-mono text-sm font-bold text-slate-900">
                          {v.code}
                        </div>
                        <div className="text-xs text-slate-600">{v.title}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setVoucherCode(v.code)}
                        className="shrink-0 whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                      >
                        Pakai Kode
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Booking Summary & Hybrid Checkout */}
          <div className="lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold text-slate-900">
                Ringkasan Pesanan
              </h2>

              {bookingSuccess ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="text-sm font-bold text-emerald-900">
                      {bookingSuccess.status === 'paid'
                        ? 'Pembayaran QRIS Dinamis Lunas Otomatis'
                        : 'Slot Dikunci (Menunggu Konfirmasi 20 Menit)'}
                    </div>
                    <p className="mt-1 text-xs text-emerald-800">
                      Kode Booking:{' '}
                      <span className="font-mono font-bold">
                        {bookingSuccess.bookingId}
                      </span>{' '}
                      · Total{' '}
                      <span className="font-mono font-bold tabular-nums">
                        {formatRp(bookingSuccess.totalAmount)}
                      </span>
                    </p>
                  </div>

                  {bookingSuccess.status !== 'paid' && paymentSettings && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                      <div className="font-semibold text-slate-900">
                        Instruksi Transfer Manual / QRIS Statis:
                      </div>
                      {paymentSettings.bankAccounts.map((bank) => (
                        <div key={bank.accountNumber} className="font-mono">
                          {bank.bankName} {bank.accountNumber} a.n. {bank.accountHolder}
                        </div>
                      ))}
                      <p className="pt-1 text-slate-600">
                        Unggah bukti bayar melalui tab <strong>Portal Pemain</strong> atau kirim ke WhatsApp GOR.
                      </p>
                    </div>
                  )}

                  <a
                    href={`https://wa.me/${tenant.whatsappNumber}?text=${encodeURIComponent(
                      `Halo ${tenant.name}, saya baru booking dengan kode ${bookingSuccess.bookingId} total ${formatRp(bookingSuccess.totalAmount)}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50"
                  >
                    Konfirmasi via WhatsApp (Gratis)
                  </a>
                </div>
              ) : !selectedSlot ? (
                <p className="mt-3 text-sm text-slate-500">
                  Klik kotak <strong>Kosong</strong> pada jadwal di sebelah kiri untuk memilih lapangan dan jam bermain.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 text-sm">
                    <div>
                      <div className="font-bold text-slate-900">
                        {selectedSlot.court.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {floorTypeLabel(selectedSlot.court.floorType)} · {scheduleDate}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {formatHourRange(
                        selectedSlot.startHour,
                        Math.min(
                          tenant.closeHour,
                          selectedSlot.startHour + selectedSlot.duration
                        )
                      )}
                    </div>
                  </div>

                  {/* Duration selector */}
                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Durasi Bermain
                    </label>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {[1, 2, 3].map((dur) => {
                        const blocked =
                          selectedSlot.startHour + dur > tenant.closeHour ||
                          occupiedSlots.some(
                            (s) =>
                              s.courtId === selectedSlot.court.id &&
                              selectedSlot.startHour < s.endHour &&
                              selectedSlot.startHour + dur > s.startHour
                          );
                        return (
                          <button
                            key={dur}
                            type="button"
                            disabled={blocked}
                            onClick={() =>
                              setSelectedSlot({ ...selectedSlot, duration: dur })
                            }
                            className={`rounded-lg border py-2 text-xs font-semibold transition-colors disabled:opacity-35 ${
                              selectedSlot.duration === dur
                                ? 'border-[#0B1915] bg-[#0B1915] text-[#C5F82A]'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {dur} Jam
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dynamic Price Breakdown */}
                  {quote && (
                    <div className="space-y-1.5 border-y border-slate-200 py-3 text-xs">
                      {quote.breakdown.map((b) => (
                        <div
                          key={b.hour}
                          className="flex items-center justify-between text-slate-600"
                        >
                          <span>
                            <span className="font-mono tabular-nums">{b.label}</span>{' '}
                            · {b.tier}
                          </span>
                          <span className="font-mono font-medium tabular-nums text-slate-900">
                            {formatRp(b.rate)}
                          </span>
                        </div>
                      ))}

                      {quote.loyaltyProgress.eligibleForReward ? (
                        <div className="flex items-center justify-between pt-1 font-semibold text-emerald-700">
                          <span>Reward Stamp Loyalitas</span>
                          <span className="font-mono tabular-nums">
                            -{formatRp(quote.loyaltyDiscount)}
                          </span>
                        </div>
                      ) : currentUser ? (
                        <div className="pt-1 text-slate-500">
                          Stamp Loyalitas: {quote.loyaltyProgress.completedVisits}/
                          {quote.loyaltyProgress.targetVisits} kunjungan lunas
                        </div>
                      ) : null}

                      {quote.voucherDiscount > 0 && (
                        <div className="flex items-center justify-between font-semibold text-emerald-700">
                          <span>Potongan Voucher</span>
                          <span className="font-mono tabular-nums">
                            -{formatRp(quote.voucherDiscount)}
                          </span>
                        </div>
                      )}

                      {quote.convenienceFee > 0 && (
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Biaya Layanan QRIS Dinamis</span>
                          <span className="font-mono tabular-nums">
                            {formatRp(quote.convenienceFee)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 text-sm font-extrabold text-slate-900">
                        <span>Total Bayar</span>
                        <span className="font-mono tabular-nums">
                          {formatRp(quote.finalAmount)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Voucher input */}
                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Kode Voucher Promo
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="relative flex-1">
                        <Tag className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={voucherCode}
                          onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                          placeholder="Contoh: PAGI20"
                          className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-8 font-mono text-xs text-slate-900 focus:border-[#0B1915] focus:outline-none"
                        />
                      </div>
                    </div>
                    {quote?.voucherMessage && (
                      <p className="mt-1 text-xs text-slate-600">
                        {quote.voucherMessage}
                      </p>
                    )}
                  </div>

                  {/* Hybrid Payment Selector */}
                  <div>
                    <label className="text-xs font-semibold text-slate-600">
                      Metode Pembayaran Hybrid
                    </label>
                    <div className="mt-1.5 space-y-2">
                      {paymentSettings?.pgEnabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('pg_qris')}
                          className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                            paymentMethod === 'pg_qris'
                              ? 'border-[#0B1915] bg-[#0B1915] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="font-semibold">
                              QRIS Dinamis Otomatis (Lunas Instan)
                            </div>
                            <div
                              className={
                                paymentMethod === 'pg_qris'
                                  ? 'text-slate-300'
                                  : 'text-slate-500'
                              }
                            >
                              Sub-Account PG · +Rp{paymentSettings.convenienceFee.toLocaleString('id-ID')} biaya layanan
                            </div>
                          </div>
                          <QrCode className="h-4 w-4 shrink-0" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('manual_transfer')}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                          paymentMethod === 'manual_transfer'
                            ? 'border-[#0B1915] bg-[#0B1915] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="font-semibold">
                            Transfer Bank / QRIS Statis GOR
                          </div>
                          <div
                            className={
                              paymentMethod === 'manual_transfer'
                                ? 'text-slate-300'
                                : 'text-slate-500'
                            }
                          >
                            Rp0 biaya layanan · Hold 20 menit hingga verifikasi kasir
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* WhatsApp input (captured once) */}
                  {currentUser && (
                    <div>
                      <label className="text-xs font-semibold text-slate-600">
                        Nomor WhatsApp Aktif
                      </label>
                      <input
                        type="tel"
                        value={phoneWa}
                        onChange={(e) => setPhoneWa(e.target.value)}
                        placeholder="0812xxxxxxxx"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0B1915] focus:outline-none"
                      />
                    </div>
                  )}

                  {bookingError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {bookingError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={bookingBusy}
                    onClick={handleConfirmBookingClick}
                    className="w-full rounded-lg bg-[#C5F82A] px-4 py-3 text-sm font-bold text-[#0B1915] transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {bookingBusy
                      ? 'Memproses Pesanan...'
                      : currentUser
                      ? 'Konfirmasi & Bayar Sekarang'
                      : 'Lanjutkan dengan Google untuk Pesan'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW A: PUBLIC LANDING PAGE (HERO + GEOLOCATION FINDER + PRICING)
  // =========================================================================
  return (
    <div>
      {/* Hero Banner — Padelo-inspired Deep Court Dark + Sport Volt */}
      <section className="relative overflow-hidden bg-[#0B1915] text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-8 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold tracking-wide text-[#C5F82A]">
              Platform SaaS Operasional GOR Bulu Tangkis Indonesia
            </p>
            <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
              Cari Lapangan Real-Time. Kelola GOR dalam 1 Layar.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
              Cek ketersediaan lapangan bulu tangkis di sekitar Anda secara langsung, pesan dalam 1 klik via Google, atau kelola jadwal kasir, kantin open bill, hingga layar TV beriklan mitra mulai Rp25.000/bulan.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a
                href="#direktori-gor"
                className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-[#C5F82A] px-6 py-3 text-sm font-bold text-[#0B1915] transition-opacity hover:opacity-90"
              >
                Cari Lapangan Terdekat
              </a>
              <button
                type="button"
                onClick={() => setRegisterOpen(true)}
                className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-white/25 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                Daftarkan GOR Mandiri
              </button>
            </div>
          </div>

          <div className="relative lg:col-span-6">
            <div className="relative h-64 overflow-hidden rounded-2xl border border-white/10 bg-[#132822] sm:h-80 lg:h-full lg:min-h-[360px]">
              <img
                src="/src/assets/images/hero_badminton_arena_1796457431590.jpg"
                alt="Lapangan bulu tangkis indoor karpet vinyl modern"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1915]/80 via-[#0B1915]/20 to-transparent" />
              <div className="absolute right-5 bottom-5 left-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-300">
                    Ketersediaan Real-Time
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-white">
                    Karpet Vinyl BWF · Kayu · Semen
                  </div>
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-[#C5F82A]">
                  07:00 – 23:00 WIB
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Geolocation Search & Live GOR Directory */}
      <section
        id="direktori-gor"
        className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Temukan GOR Bulu Tangkis Aktif
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Status lapangan diperbarui langsung dari matriks kasir setiap GOR.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDetectLocation}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-50"
          >
            <LocateFixed className="h-4 w-4 text-emerald-600" />
            Deteksi Lokasi GPS Saya
          </button>
        </div>

        {geoStatus && (
          <p className="mt-2 text-xs font-medium text-emerald-700">{geoStatus}</p>
        )}

        {/* Filter Bar */}
        <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama GOR, jalan, atau kota..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-[#0B1915] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              aria-label="Filter kota"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0B1915] focus:outline-none"
            >
              <option value="all">Semua Kota</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 md:col-span-4">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'vinyl', label: 'Vinyl' },
              { id: 'wood', label: 'Kayu' },
              { id: 'cement', label: 'Semen' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFloorFilter(f.id)}
                className={`flex-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  floorFilter === f.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Urutkan"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0B1915] focus:outline-none"
            >
              <option value="nearest">Terdekat</option>
              <option value="lowest_price">Harga Terendah</option>
              <option value="most_available">Tersedia Terbanyak</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#0B1915]"
            />
            Hanya tampilkan GOR yang tersedia jam ini
          </label>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {tenants.length} GOR ditemukan
          </span>
        </div>

        {/* GOR Directory Cards */}
        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : tenants.length === 0 ? (
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-slate-900">
              Tidak ada GOR yang cocok dengan filter Anda.
            </p>
            <button
              type="button"
              onClick={() => {
                setCityFilter('all');
                setFloorFilter('all');
                setAvailableOnly(false);
                setSearchQuery('');
              }}
              className="mt-3 rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-semibold text-[#C5F82A]"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {tenants.map((card) => (
              <article
                key={card.tenant.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
              >
                <div className="relative aspect-4/3 overflow-hidden bg-[#132822]">
                  <img
                    src={card.tenant.coverImage}
                    alt={card.tenant.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                  <div className="absolute right-4 bottom-3 left-4 flex items-center justify-between text-xs text-white">
                    <span className="flex items-center gap-1 font-medium">
                      <MapPin className="h-3.5 w-3.5 text-[#C5F82A]" />
                      {card.tenant.city}
                      {card.distanceKm !== null ? ` · ${card.distanceKm} km` : ''}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#C5F82A]">
                      Mulai {formatRp(card.lowestHourlyRate)}/jam
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h3 className="text-lg font-bold tracking-tight text-slate-900">
                      {card.tenant.name}
                    </h3>
                    <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                      {card.tenant.address}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                      <span>{card.floorTypes.map(floorTypeLabel).join(', ')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {String(card.tenant.openHour).padStart(2, '0')}:00–
                        {String(card.tenant.closeHour).padStart(2, '0')}:00
                      </span>
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-3 text-xs font-semibold">
                      {card.availableNowCount > 0 ? (
                        <span className="text-emerald-700">
                          {card.availableNowCount} dari {card.totalCourts} Lapangan Tersedia Sekarang
                        </span>
                      ) : card.nextAvailableHour ? (
                        <span className="text-red-700">
                          Penuh hingga {String(card.nextAvailableHour).padStart(2, '0')}:00
                        </span>
                      ) : (
                        <span className="text-red-700">Penuh hari ini</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSlug(card.tenant.slug);
                        setScheduleDate(todayStr());
                      }}
                      className="flex-1 whitespace-nowrap rounded-lg bg-[#0B1915] px-4 py-2.5 text-xs font-bold text-[#C5F82A] transition-opacity hover:opacity-90"
                    >
                      Lihat Jadwal & Pesan
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTenantWorkspace(card.tenant.id)}
                      className="whitespace-nowrap rounded-lg border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      Kasir
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* SaaS Subscription Tiers for GOR Owners (PRD §6) */}
      <section className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
                Paket Langganan Self-Service untuk Pemilik GOR
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                Lebih murah dari tarif sewa 1 jam lapangan. Jual slot iklan mitra di TV lapangan untuk menutup biaya software Anda setiap bulan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRegisterOpen(true)}
              className="whitespace-nowrap rounded-lg bg-[#0B1915] px-5 py-2.5 text-xs font-bold text-[#C5F82A] transition-opacity hover:opacity-90"
            >
              Daftarkan GOR Sekarang
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {plans.map((plan) => {
              const featured = plan.id === 'growth';
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl border p-6 ${
                    featured
                      ? 'border-[#0B1915] bg-[#0B1915] text-white'
                      : 'border-slate-200 bg-[#F4F7F5] text-slate-900'
                  }`}
                >
                  <div>
                    <div
                      className={`text-xs font-semibold ${
                        featured ? 'text-[#C5F82A]' : 'text-slate-500'
                      }`}
                    >
                      {plan.tagline}
                    </div>
                    <h3 className="mt-2 text-xl font-extrabold">{plan.name}</h3>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span className="font-mono text-3xl font-extrabold tabular-nums">
                        {formatRp(plan.priceMonthly)}
                      </span>
                      <span
                        className={`text-xs ${
                          featured ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        / bulan
                      </span>
                    </div>

                    <ul
                      className={`mt-5 space-y-2.5 border-t pt-5 text-sm ${
                        featured
                          ? 'border-white/15 text-slate-200'
                          : 'border-slate-200 text-slate-700'
                      }`}
                    >
                      <li>
                        Maksimal{' '}
                        <strong className={featured ? 'text-[#C5F82A]' : 'text-slate-900'}>
                          {plan.maxCourts === null
                            ? 'Unlimited'
                            : `${plan.maxCourts} lapangan aktif`}
                        </strong>
                      </li>
                      <li>
                        Slot iklan TV mitra:{' '}
                        <strong className={featured ? 'text-[#C5F82A]' : 'text-slate-900'}>
                          {plan.maxAds === null ? 'Unlimited' : `${plan.maxAds} iklan`}
                        </strong>
                      </li>
                      <li>
                        Akun admin/kasir:{' '}
                        <strong className={featured ? 'text-[#C5F82A]' : 'text-slate-900'}>
                          {plan.maxStaff === null ? 'Multi-kasir & Shift' : `${plan.maxStaff} akun`}
                        </strong>
                      </li>
                      <li>
                        POS Kantin Open Bill & Voucher:{' '}
                        <strong>{plan.hasPos ? 'Termasuk' : 'Upgrade ke Growth'}</strong>
                      </li>
                      <li>
                        Pembayaran:{' '}
                        <strong>
                          {plan.hasPg
                            ? 'Hybrid (Manual + QRIS Dinamis PG)'
                            : 'Manual + QRIS Statis'}
                        </strong>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setRegForm((prev) => ({ ...prev, planId: plan.id }));
                      setRegisterOpen(true);
                    }}
                    className={`mt-6 w-full rounded-lg px-4 py-2.5 text-sm font-bold transition-opacity hover:opacity-90 ${
                      featured
                        ? 'bg-[#C5F82A] text-[#0B1915]'
                        : 'bg-[#0B1915] text-white'
                    }`}
                  >
                    Mulai dengan {plan.name}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Self-Service Register GOR Modal */}
      {registerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Pendaftaran GOR Self-Service
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Otomatis membuat 2 lapangan awal, tarif standar, dan token TV Screen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {regError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {regError}
              </div>
            )}

            <form onSubmit={handleRegisterGor} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Nama GOR Bulu Tangkis
                </label>
                <input
                  type="text"
                  required
                  value={regForm.name}
                  onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                  placeholder="Contoh: GOR Cendrawasih Sport"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1915] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Kota</label>
                  <input
                    type="text"
                    required
                    value={regForm.city}
                    onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1915] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    WhatsApp Admin GOR
                  </label>
                  <input
                    type="tel"
                    required
                    value={regForm.whatsappNumber}
                    onChange={(e) =>
                      setRegForm({ ...regForm, whatsappNumber: e.target.value })
                    }
                    placeholder="62812xxxxxxx"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1915] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Alamat Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={regForm.address}
                  onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                  placeholder="Jl. Merdeka No. 12..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1915] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Paket Langganan
                </label>
                <select
                  value={regForm.planId}
                  onChange={(e) => setRegForm({ ...regForm, planId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B1915] focus:outline-none"
                >
                  <option value="starter">Starter — Rp25.000/bulan (1–2 Lapangan)</option>
                  <option value="growth">Growth — Rp50.000/bulan (3–5 Lapangan + POS)</option>
                  <option value="pro">Pro — Rp120.000/bulan (Unlimited + CRM)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setRegisterOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={regBusy}
                  className="rounded-lg bg-[#0B1915] px-5 py-2 text-xs font-bold text-[#C5F82A] disabled:opacity-50"
                >
                  {regBusy ? 'Mendaftarkan...' : 'Aktifkan GOR Sekarang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

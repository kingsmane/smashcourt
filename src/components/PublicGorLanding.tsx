import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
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
  onNavigateSection?: (section: 'landing' | 'for-owners' | 'cashier' | 'player' | 'screen' | 'owner') => void;
  initialSlug?: string | null;
  onSlugChange?: (slug: string | null) => void;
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
  onNavigateSection,
  initialSlug = null,
  onSlugChange,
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
  const [selectedSlug, setSelectedSlugState] = useState<string | null>(initialSlug);

  useEffect(() => {
    setSelectedSlugState(initialSlug ?? null);
  }, [initialSlug]);

  const setSelectedSlug = (slug: string | null) => {
    setSelectedSlugState(slug);
    onSlugChange?.(slug);
  };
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
      staticQrisUrl?: string | null;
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
    pgQris?: {
      provider: 'mayar.id' | 'xendit';
      mode: 'live' | 'simulation';
      referenceId: string;
      qrString: string;
      paymentUrl: string;
      expiresAt: string;
      amount: number;
    } | null;
  } | null>(null);
  const [simulatingMayar, setSimulatingMayar] = useState(false);

  // Register GOR Self-Service Modal
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    name: '',
    ownerEmail: '',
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
        pgQris: res.pgQris ?? null,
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
        ownerEmail: '',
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
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#212120]/15 pb-5">
          <div>
            <button
              type="button"
              onClick={() => {
                setSelectedSlug(null);
                setSelectedSlot(null);
                setBookingSuccess(null);
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4F4F4E] transition-colors hover:text-[#212120]"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Daftar GOR
            </button>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#212120] sm:text-3xl">
              {tenant.name}
            </h1>
            <p className="mt-1 text-sm text-[#4F4F4E]">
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
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-none border border-[#212120]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#212120] transition-colors hover:bg-[#FAFAFA]"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedLink ? 'Tautan Disalin' : `smashcourt.id/${tenant.slug}`}
            </button>
            <div className="flex items-center gap-2 rounded-none border border-[#212120]/25 bg-white px-3 py-1.5">
              <Calendar className="h-4 w-4 text-[#4F4F4E]" />
              <input
                type="date"
                value={scheduleDate}
                onChange={(e) => {
                  setScheduleDate(e.target.value);
                  setSelectedSlot(null);
                  setBookingSuccess(null);
                }}
                className="text-sm font-medium text-[#212120] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Privacy-safe Public Schedule Matrix */}
          <div className="lg:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4F4F4E]">
              <span>
                Cek jadwal publik tanpa login · Slot terisi disembunyikan demi privasi penyewa
              </span>
              <div className="flex items-center gap-4">
                <span className="font-medium text-emerald-700">Kosong (Klik untuk Pesan)</span>
                <span className="text-slate-400">·</span>
                <span className="font-medium text-[#4F4F4E]">Terisi</span>
                <span className="text-slate-400">·</span>
                <span className="font-medium text-[#212120]">Mabar Terbuka</span>
              </div>
            </div>

            <div className="matrix-scroll overflow-x-auto rounded-none border border-[#212120]/15 bg-white">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                    <th className="sticky left-0 z-10 min-w-[140px] bg-[#212120] px-4 py-3 text-xs font-semibold">
                      Lapangan
                    </th>
                    {hours.map((h) => (
                      <th
                        key={h}
                        className="min-w-[78px] px-2 py-3 text-center font-display text-xs font-medium tabular-nums text-slate-200"
                      >
                        {String(h).padStart(2, '0')}:00
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeCourts.map((court) => (
                    <tr key={court.id}>
                      <td className="sticky left-0 z-10 border-r border-[#212120]/15 bg-white px-4 py-3">
                        <div className="text-sm font-bold text-[#212120]">
                          {court.name}
                        </div>
                        <div className="text-xs text-[#4F4F4E]">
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
                                  className="flex h-12 w-full flex-col items-center justify-center rounded-none bg-[#212120] px-1 text-[11px] font-semibold text-[#E0FF4F] transition-opacity hover:opacity-90"
                                >
                                  <span>Mabar</span>
                                  <span className="font-display text-[10px] tabular-nums text-slate-300">
                                    {occupied.mabarJoined}/{occupied.mabarQuota}
                                  </span>
                                </button>
                              </td>
                            );
                          }
                          return (
                            <td key={h} className="border-r border-slate-100 p-1">
                              <div className="flex h-12 w-full items-center justify-center rounded-none bg-[#EFF0EC] text-[11px] font-medium text-slate-400">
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
                              className={`flex h-12 w-full items-center justify-center rounded-none border text-xs font-semibold transition-colors ${
                                isSelected
                                  ? 'border-[#212120] bg-[#E0FF4F] text-[#212120]'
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
              <div className="mt-6 border-t border-[#212120]/15 pt-5">
                <h3 className="text-sm font-bold text-[#212120]">
                  Promo & Voucher Aktif di {tenant.name}
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {vouchers.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-none border border-[#212120]/15 bg-white px-4 py-3"
                    >
                      <div>
                        <div className="font-display text-sm font-bold text-[#212120]">
                          {v.code}
                        </div>
                        <div className="text-xs text-[#4F4F4E]">{v.title}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setVoucherCode(v.code)}
                        className="shrink-0 whitespace-nowrap rounded-none border border-[#212120]/25 px-3 py-1.5 text-xs font-semibold text-[#212120] transition-colors hover:bg-[#EFF0EC]"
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
            <div className="rounded-none border border-[#212120]/15 bg-white p-5">
              <h2 className="text-base font-bold text-[#212120]">
                Ringkasan Pesanan
              </h2>

              {bookingSuccess ? (
                <div className="mt-4 space-y-4">
                  <div
                    className={`rounded-none border p-4 ${
                      bookingSuccess.status === 'paid'
                        ? 'border-emerald-300 bg-emerald-50'
                        : 'border-amber-300 bg-amber-50'
                    }`}
                  >
                    <div
                      className={`text-sm font-bold ${
                        bookingSuccess.status === 'paid' ? 'text-emerald-900' : 'text-amber-950'
                      }`}
                    >
                      {bookingSuccess.status === 'paid'
                        ? 'Pembayaran QRIS Dinamis Lunas (Mayar.id)'
                        : bookingSuccess.pgQris
                        ? 'Menunggu Pembayaran QRIS Dinamis (20 Menit)'
                        : 'Slot Dikunci (Menunggu Konfirmasi 20 Menit)'}
                    </div>
                    <p
                      className={`mt-1 text-xs ${
                        bookingSuccess.status === 'paid' ? 'text-emerald-800' : 'text-amber-900'
                      }`}
                    >
                      Kode Booking:{' '}
                      <span className="font-display font-bold">
                        {bookingSuccess.bookingId}
                      </span>{' '}
                      · Total{' '}
                      <span className="font-display font-bold tabular-nums">
                        {formatRp(bookingSuccess.totalAmount)}
                      </span>
                    </p>
                  </div>

                  {/* Realistic Mayar.id Dynamic QRIS Invoice Box */}
                  {bookingSuccess.status !== 'paid' && bookingSuccess.pgQris && (
                    <div className="space-y-3 border-2 border-[#212120] bg-[#FAFAFA] p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="bg-[#212120] px-2.5 py-1 font-display text-[10px] font-black uppercase tracking-wider text-[#E0FF4F]">
                          MAYAR.ID · QRIS DINAMIS (
                          {bookingSuccess.pgQris.mode === 'live' ? 'LIVE' : 'SIMULASI'})
                        </span>
                        <span className="font-semibold text-[#4F4F4E]">
                          {bookingSuccess.pgQris.referenceId}
                        </span>
                      </div>

                      <div className="flex flex-col items-center border border-[#212120]/15 bg-white p-4">
                        <QrCode className="h-32 w-32 text-[#212120]" />
                        <div className="mt-2 text-base font-extrabold tabular-nums text-[#212120]">
                          {formatRp(bookingSuccess.pgQris.amount)}
                        </div>
                        <div className="mt-1 max-w-full truncate font-mono text-[10px] text-[#4F4F4E]">
                          {bookingSuccess.pgQris.qrString}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={simulatingMayar}
                        onClick={async () => {
                          if (!bookingSuccess.pgQris || !scheduleData) return;
                          setSimulatingMayar(true);
                          try {
                            await api.simulateMayarWebhook(
                              bookingSuccess.bookingId,
                              bookingSuccess.pgQris.referenceId,
                              bookingSuccess.pgQris.amount
                            );
                            setBookingSuccess({
                              ...bookingSuccess,
                              status: 'paid',
                            });
                            await loadSchedule(scheduleData.tenant.slug, scheduleDate);
                            onBookingCreated();
                          } finally {
                            setSimulatingMayar(false);
                          }
                        }}
                        className="w-full bg-[#212120] py-2.5 text-xs font-bold uppercase tracking-wider text-[#E0FF4F] transition-colors hover:bg-[#00434A] disabled:opacity-50"
                      >
                        {simulatingMayar
                          ? 'Memproses Webhook Mayar.id...'
                          : 'Simulasikan Bayar Sekarang (Webhook Mayar.id)'}
                      </button>
                    </div>
                  )}

                  {bookingSuccess.status !== 'paid' &&
                    !bookingSuccess.pgQris &&
                    paymentSettings && (
                    <div className="space-y-2 rounded-none border border-[#212120]/15 bg-[#FAFAFA] p-4 text-xs text-[#212120]">
                      <div className="font-semibold text-[#212120]">
                        Instruksi Transfer Manual / QRIS Statis:
                      </div>
                      {paymentSettings.bankAccounts.map((bank) => (
                        <div key={bank.accountNumber} className="font-display">
                          {bank.bankName} {bank.accountNumber} a.n. {bank.accountHolder}
                        </div>
                      ))}
                      {paymentSettings.staticQrisUrl && (
                        <div className="pt-2">
                          <img
                            src={paymentSettings.staticQrisUrl}
                            alt="QRIS Statis GOR"
                            className="max-h-44 border border-[#212120]/20 bg-white p-2 object-contain"
                          />
                        </div>
                      )}
                      <p className="pt-1 text-[#4F4F4E]">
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
                    className="flex w-full items-center justify-center gap-2 rounded-none border border-[#212120]/25 px-4 py-2.5 text-sm font-semibold text-[#212120] transition-colors hover:bg-[#FAFAFA]"
                  >
                    Konfirmasi via WhatsApp (Gratis)
                  </a>
                </div>
              ) : !selectedSlot ? (
                <p className="mt-3 text-sm text-[#4F4F4E]">
                  Klik kotak <strong>Kosong</strong> pada jadwal di sebelah kiri untuk memilih lapangan dan jam bermain.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 text-sm">
                    <div>
                      <div className="font-bold text-[#212120]">
                        {selectedSlot.court.name}
                      </div>
                      <div className="text-xs text-[#4F4F4E]">
                        {floorTypeLabel(selectedSlot.court.floorType)} · {scheduleDate}
                      </div>
                    </div>
                    <div className="font-display text-sm font-bold tabular-nums text-[#212120]">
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
                    <label className="text-xs font-semibold text-[#4F4F4E]">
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
                            className={`rounded-none border py-2 text-xs font-semibold transition-colors disabled:opacity-35 ${
                              selectedSlot.duration === dur
                                ? 'border-[#212120] bg-[#212120] text-[#E0FF4F]'
                                : 'border-[#212120]/15 bg-white text-[#212120] hover:bg-[#FAFAFA]'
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
                    <div className="space-y-1.5 border-y border-[#212120]/15 py-3 text-xs">
                      {quote.breakdown.map((b) => (
                        <div
                          key={b.hour}
                          className="flex items-center justify-between text-[#4F4F4E]"
                        >
                          <span>
                            <span className="font-display tabular-nums">{b.label}</span>{' '}
                            · {b.tier}
                          </span>
                          <span className="font-display font-medium tabular-nums text-[#212120]">
                            {formatRp(b.rate)}
                          </span>
                        </div>
                      ))}

                      {quote.loyaltyProgress.eligibleForReward ? (
                        <div className="flex items-center justify-between pt-1 font-semibold text-emerald-700">
                          <span>Reward Stamp Loyalitas</span>
                          <span className="font-display tabular-nums">
                            -{formatRp(quote.loyaltyDiscount)}
                          </span>
                        </div>
                      ) : currentUser ? (
                        <div className="pt-1 text-[#4F4F4E]">
                          Stamp Loyalitas: {quote.loyaltyProgress.completedVisits}/
                          {quote.loyaltyProgress.targetVisits} kunjungan lunas
                        </div>
                      ) : null}

                      {quote.voucherDiscount > 0 && (
                        <div className="flex items-center justify-between font-semibold text-emerald-700">
                          <span>Potongan Voucher</span>
                          <span className="font-display tabular-nums">
                            -{formatRp(quote.voucherDiscount)}
                          </span>
                        </div>
                      )}

                      {quote.convenienceFee > 0 && (
                        <div className="flex items-center justify-between text-[#4F4F4E]">
                          <span>Biaya Layanan QRIS Dinamis</span>
                          <span className="font-display tabular-nums">
                            {formatRp(quote.convenienceFee)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 text-sm font-extrabold text-[#212120]">
                        <span>Total Bayar</span>
                        <span className="font-display tabular-nums">
                          {formatRp(quote.finalAmount)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Voucher input */}
                  <div>
                    <label className="text-xs font-semibold text-[#4F4F4E]">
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
                          className="w-full rounded-none border border-[#212120]/25 py-2 pr-3 pl-8 font-display text-xs text-[#212120] focus:border-[#212120] focus:outline-none"
                        />
                      </div>
                    </div>
                    {quote?.voucherMessage && (
                      <p className="mt-1 text-xs text-[#4F4F4E]">
                        {quote.voucherMessage}
                      </p>
                    )}
                  </div>

                  {/* Hybrid Payment Selector */}
                  <div>
                    <label className="text-xs font-semibold text-[#4F4F4E]">
                      Metode Pembayaran Hybrid
                    </label>
                    <div className="mt-1.5 space-y-2">
                      {paymentSettings?.pgEnabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('pg_qris')}
                          className={`flex w-full items-center justify-between rounded-none border px-3 py-2.5 text-left text-xs transition-colors ${
                            paymentMethod === 'pg_qris'
                              ? 'border-[#212120] bg-[#212120] text-white'
                              : 'border-[#212120]/15 bg-white text-[#212120] hover:bg-[#FAFAFA]'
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
                                  : 'text-[#4F4F4E]'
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
                        className={`flex w-full items-center justify-between rounded-none border px-3 py-2.5 text-left text-xs transition-colors ${
                          paymentMethod === 'manual_transfer'
                            ? 'border-[#212120] bg-[#212120] text-white'
                            : 'border-[#212120]/15 bg-white text-[#212120] hover:bg-[#FAFAFA]'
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
                                : 'text-[#4F4F4E]'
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
                      <label className="text-xs font-semibold text-[#4F4F4E]">
                        Nomor WhatsApp Aktif
                      </label>
                      <input
                        type="tel"
                        value={phoneWa}
                        onChange={(e) => setPhoneWa(e.target.value)}
                        placeholder="0812xxxxxxxx"
                        className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 text-sm text-[#212120] focus:border-[#212120] focus:outline-none"
                      />
                    </div>
                  )}

                  {bookingError && (
                    <div className="rounded-none border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {bookingError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={bookingBusy}
                    onClick={handleConfirmBookingClick}
                    className="w-full rounded-none bg-[#E0FF4F] px-4 py-3 text-sm font-bold text-[#212120] transition-opacity hover:opacity-90 disabled:opacity-50"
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
  // VIEW A: RACQON EDITORIAL LANDING PAGE
  // =========================================================================
  return (
    <div className="bg-[#FAFAFA] text-[#212120]">
      {/* 1. RACQON SPLIT EDITORIAL HERO — Sharp 0px Grid + Massive Unbounded H1 + Circular Lime Badge */}
      <section className="relative overflow-hidden border-b border-[#212120]/15 bg-[#FAFAFA]">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 lg:grid-cols-12">
          {/* Left Editorial Column */}
          <div className="flex flex-col justify-between border-b border-[#212120]/15 px-4 py-12 sm:px-6 lg:col-span-7 lg:border-r lg:border-b-0 lg:px-10 lg:py-16">
            <div>
              <div className="font-display inline-flex items-center gap-2 border border-[#212120] bg-[#EFF0EC] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest text-[#212120]">
                <span className="h-2 w-2 bg-[#212120]" />
                SMASHCOURT · CARI &amp; SEWA LAPANGAN
              </div>

              <h1 className="font-display mt-7 text-4xl font-black uppercase leading-[1.04] tracking-tight text-[#212120] sm:text-5xl xl:text-[62px]">
                Smash Dengan{' '}
                <span className="inline-block bg-[#212120] px-3 py-1 text-[#E0FF4F]">
                  Percaya Diri.
                </span>{' '}
                Booking GOR Real-Time.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-[#4F4F4E]">
                Cek lapangan bulu tangkis yang sedang kosong di sekitar Anda, pilih jam main, dan selesaikan booking dalam 1 klik dengan akun Google—tanpa perlu chat bolak-balik.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                <a
                  href="#direktori-gor"
                  className="font-display inline-flex items-center gap-3 rounded-full bg-[#212120] py-2 pr-2 pl-6 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#00434A]"
                >
                  <span>Cari Lapangan</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E0FF4F] text-[#212120]">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </a>

                <button
                  type="button"
                  onClick={handleDetectLocation}
                  className="font-display inline-flex items-center gap-2 border-2 border-[#212120] bg-transparent px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-[#212120] transition-colors hover:bg-[#E0FF4F]"
                >
                  <LocateFixed className="h-4 w-4" />
                  Deteksi Lokasi Terdekat
                </button>
              </div>
            </div>

            {/* Bottom Architectural Stats Strip */}
            <div className="mt-12 grid grid-cols-3 border-t border-[#212120]/15 pt-6">
              <div className="pr-4">
                <div className="font-display text-2xl font-black text-[#212120] sm:text-3xl">
                  {tenants.length || 3}+
                </div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wide text-[#4F4F4E]">
                  GOR Aktif Live
                </div>
              </div>
              <div className="border-x border-[#212120]/15 px-4">
                <div className="font-display text-2xl font-black text-[#212120] sm:text-3xl">
                  07–23
                </div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wide text-[#4F4F4E]">
                  Jam Main WIB
                </div>
              </div>
              <div className="pl-4">
                <div className="font-display text-2xl font-black text-[#212120] sm:text-3xl">
                  1-KLIK
                </div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wide text-[#4F4F4E]">
                  Booking Google
                </div>
              </div>
            </div>
          </div>

          {/* Right Full-Bleed Visual Column + Signature Floating Circular Lime Badge */}
          <div className="relative min-h-[380px] bg-[#212120] lg:col-span-5 lg:min-h-[560px]">
            <img
              src="/src/assets/images/hero_badminton_arena_1796457431590.jpg"
              alt="Lapangan bulu tangkis indoor karpet vinyl modern"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#212120] via-[#212120]/15 to-transparent" />

            {/* Signature Racqon Circular Lime Badge ("JOIN NOW!") */}
            <a
              href="#direktori-gor"
              className="font-display absolute top-6 right-6 flex h-28 w-28 flex-col items-center justify-center rounded-full border-2 border-[#212120] bg-[#E0FF4F] text-center text-[11px] font-black uppercase leading-tight text-[#212120] transition-transform hover:scale-105"
            >
              <span>PLAY</span>
              <span>NOW!</span>
              <ArrowUpRight className="mt-1 h-4 w-4" />
            </a>

            {/* Bottom Sharp Caption Block */}
            <div className="absolute right-0 bottom-0 left-0 border-t border-white/15 bg-[#212120]/90 p-6 backdrop-blur-xs">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-display text-[10px] font-bold uppercase tracking-widest text-[#E0FF4F]">
                    KARPET VINYL BWF · KAYU · SEMEN
                  </div>
                  <div className="font-display mt-1 text-base font-extrabold uppercase text-white">
                    Sinkron Langsung ke Matriks Kasir
                  </div>
                </div>
                <span className="font-display shrink-0 bg-[#E0FF4F] px-3 py-1.5 text-[11px] font-black uppercase text-[#212120]">
                  LIVE
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ELECTRIC LIME KINETIC MARQUEE STRIP */}
      <div className="overflow-hidden border-b border-[#212120] bg-[#E0FF4F] py-3.5 text-[#212120]">
        <div className="animate-racqon-marquee font-display text-xs font-black uppercase tracking-widest">
          {[0, 1].map((loop) => (
            <div key={loop} className="flex shrink-0 items-center gap-10 pr-10">
              <span>★ BOOKING LAPANGAN REAL-TIME</span>
              <span>★ KARPET VINYL BWF &amp; KAYU</span>
              <span>★ PEMBAYARAN QRIS INSTAN</span>
              <span>★ SESI MABAR OPEN PLAY</span>
              <span>★ VOUCHER JAM SEPI</span>
              <span>★ REWARD LOYALTY STAMP</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3. EXPLORE ACTIVE GOR LOCATIONS (Racqon "Explore Locations" Sharp Architectural Grid) */}
      <section
        id="direktori-gor"
        className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#212120]/15 pb-8">
          <div>
            <span className="font-display inline-block bg-[#212120] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#E0FF4F]">
              EXPLORE LOCATIONS
            </span>
            <h2 className="font-display mt-4 text-3xl font-black uppercase leading-tight text-[#212120] sm:text-4xl">
              Eksplorasi GOR Aktif
            </h2>
            <p className="mt-2 max-w-xl text-sm text-[#4F4F4E]">
              Status ketersediaan diperbarui detik-ke-detik langsung dari layar kasir masing-masing GOR.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDetectLocation}
            className="font-display inline-flex items-center gap-2 rounded-full border-2 border-[#212120] bg-white px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#212120] transition-colors hover:bg-[#E0FF4F]"
          >
            <LocateFixed className="h-4 w-4" />
            Deteksi Lokasi GPS
          </button>
        </div>

        {geoStatus && (
          <div className="mt-4 border-l-4 border-[#212120] bg-[#E0FF4F]/40 px-4 py-2 text-xs font-semibold text-[#212120]">
            {geoStatus}
          </div>
        )}

        {/* Sharp Architectural Filter Bar */}
        <div className="mt-6 grid grid-cols-1 border border-[#212120]/20 bg-white md:grid-cols-12">
          <div className="relative border-b border-[#212120]/15 md:col-span-4 md:border-r md:border-b-0">
            <Search className="pointer-events-none absolute top-3.5 left-4 h-4 w-4 text-[#4F4F4E]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama GOR, jalan, atau kota..."
              className="w-full bg-transparent py-3.5 pr-4 pl-11 text-sm text-[#212120] placeholder:text-[#8C8C89] focus:bg-[#EFF0EC]/50 focus:outline-none"
            />
          </div>

          <div className="border-b border-[#212120]/15 md:col-span-2 md:border-r md:border-b-0">
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              aria-label="Filter kota"
              className="h-full w-full bg-transparent px-4 py-3.5 text-sm font-medium text-[#212120] focus:bg-[#EFF0EC]/50 focus:outline-none"
            >
              <option value="all">Semua Kota</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-stretch border-b border-[#212120]/15 md:col-span-4 md:border-r md:border-b-0">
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
                className={`font-display flex-1 px-3 py-3 text-[11px] font-bold uppercase tracking-wider transition-colors ${
                  floorFilter === f.id
                    ? 'bg-[#212120] text-[#E0FF4F]'
                    : 'bg-white text-[#4F4F4E] hover:bg-[#EFF0EC] hover:text-[#212120]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Urutkan"
              className="h-full w-full bg-transparent px-4 py-3.5 text-sm font-medium text-[#212120] focus:bg-[#EFF0EC]/50 focus:outline-none"
            >
              <option value="nearest">Terdekat</option>
              <option value="lowest_price">Harga Terendah</option>
              <option value="most_available">Tersedia Terbanyak</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#212120]">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="h-4 w-4 accent-[#212120]"
            />
            Hanya tampilkan GOR yang tersedia jam ini
          </label>
          <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[#4F4F4E]">
            {tenants.length} Lokasi Ditemukan
          </span>
        </div>

        {/* Sharp Architectural GOR Location Cards */}
        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-96 animate-pulse border border-[#212120]/15 bg-[#EFF0EC]"
              />
            ))}
          </div>
        ) : tenants.length === 0 ? (
          <div className="mt-8 border border-[#212120]/20 bg-[#EFF0EC] p-12 text-center">
            <p className="font-display text-sm font-bold uppercase text-[#212120]">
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
              className="font-display mt-4 rounded-full bg-[#212120] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#E0FF4F]"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {tenants.map((card) => (
              <article
                key={card.tenant.id}
                className="group flex flex-col border border-[#212120]/20 bg-white transition-colors hover:border-[#212120]"
              >
                <div className="relative aspect-4/3 overflow-hidden bg-[#212120]">
                  <img
                    src={card.tenant.coverImage}
                    alt={card.tenant.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  {/* Top-Right Lime Price Tag */}
                  <div className="font-display absolute top-0 right-0 bg-[#E0FF4F] px-3.5 py-2 text-[11px] font-black uppercase tabular-nums text-[#212120]">
                    {formatRp(card.lowestHourlyRate)}/JAM
                  </div>
                  {/* Bottom-Left City Tag */}
                  <div className="absolute bottom-0 left-0 flex items-center gap-1.5 bg-[#212120] px-3.5 py-2 text-[11px] font-semibold text-white">
                    <MapPin className="h-3.5 w-3.5 text-[#E0FF4F]" />
                    <span>
                      {card.tenant.city}
                      {card.distanceKm !== null ? ` · ${card.distanceKm} km` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="font-display text-lg font-extrabold uppercase tracking-tight text-[#212120]">
                      {card.tenant.name}
                    </h3>
                    <p className="mt-1.5 line-clamp-1 text-xs text-[#4F4F4E]">
                      {card.tenant.address}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#4F4F4E]">
                      <span className="border border-[#212120]/15 bg-[#EFF0EC] px-2.5 py-1 uppercase">
                        {card.floorTypes.map(floorTypeLabel).join(' · ')}
                      </span>
                      <span className="font-display border border-[#212120]/15 px-2.5 py-1 tabular-nums text-[#212120]">
                        {String(card.tenant.openHour).padStart(2, '0')}:00–
                        {String(card.tenant.closeHour).padStart(2, '0')}:00
                      </span>
                    </div>

                    <div className="mt-4 border-t border-[#212120]/10 pt-3.5 text-xs font-bold">
                      {card.availableNowCount > 0 ? (
                        <span className="inline-flex items-center gap-2 text-[#00434A]">
                          <span className="h-2 w-2 rounded-full bg-[#198754]" />
                          {card.availableNowCount} dari {card.totalCourts} Lapangan Tersedia Sekarang
                        </span>
                      ) : card.nextAvailableHour ? (
                        <span className="text-[#BC2D3B]">
                          Penuh hingga {String(card.nextAvailableHour).padStart(2, '0')}:00
                        </span>
                      ) : (
                        <span className="text-[#BC2D3B]">Penuh hari ini</span>
                      )}
                    </div>
                  </div>

                  {/* Full-width Player Action Bar */}
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSlug(card.tenant.slug);
                        setScheduleDate(todayStr());
                      }}
                      className="font-display flex w-full items-center justify-center gap-2 bg-[#212120] px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider text-[#E0FF4F] transition-colors hover:bg-[#00434A]"
                    >
                      <span>Lihat Jadwal &amp; Pesan</span>
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 4. RINGKAS: AJAKAN KHUSUS PEMILIK GOR (Mengarah ke /untuk-gor) */}
      <section className="border-t border-[#212120] bg-[#E0FF4F] py-14 text-[#212120]">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="font-display text-[11px] font-black uppercase tracking-widest">
              UNTUK PEMILIK &amp; PENGELOLA GOR
            </div>
            <h2 className="font-display mt-2 text-2xl font-black uppercase leading-tight sm:text-4xl">
              Punya GOR Bulu Tangkis? Digitalisasi Mulai Rp25.000/Bulan.
            </h2>
            <p className="mt-2 text-sm text-[#212120]/80">
              Kelola kasir 1-layar, POS kantin open bill, QRIS Dinamis, hingga layar TV timer beriklan mitra.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection?.('for-owners')}
            className="font-display inline-flex items-center gap-3 rounded-full bg-[#212120] py-2.5 pr-2.5 pl-7 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#00434A]"
          >
            <span>Lihat Solusi Pemilik GOR</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E0FF4F] text-[#212120]">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      </section>
    </div>
  );
};
import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Loader2,
  LocateFixed,
  MapPin,
  QrCode,
  Search,
  Smartphone,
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
import { ConfirmDialog, type ConfirmDialogState } from './ConfirmDialog';
import { PublicAiChatWidget } from './PublicAiChatWidget';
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

function SimulatedQrisGraphic({ seed }: { seed: string }) {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: Array<{ x: number; y: number }> = [];
  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= size - 7;
    const inBottomLeft = r >= size - 7 && c < 7;
    return inTopLeft || inTopRight || inBottomLeft;
  };
  const finderFilled = (r: number, c: number) => {
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinder(r, c)) {
        if (finderFilled(r, c)) cells.push({ x: c, y: r });
        continue;
      }
      if ((r === 7 && c < 8) || (c === 7 && r < 8) || (r === 7 && c >= size - 8) || (c === size - 8 && r < 8) || (r === size - 8 && c < 8) || (c === 7 && r >= size - 8)) {
        continue;
      }
      const v = Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 0;
      if (v % 2 === 0 || (r === 6 && c % 2 === 0) || (c === 6 && r % 2 === 0)) {
        cells.push({ x: c, y: r });
      }
    }
  }
  return (
    <svg
      viewBox={`0 0 ${size + 2} ${size + 2}`}
      className="h-44 w-44 bg-white"
      aria-label="Kode QRIS Simulasi"
    >
      <rect x={0} y={0} width={size + 2} height={size + 2} fill="#FFFFFF" />
      {cells.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.x + 1}
          y={cell.y + 1}
          width={1}
          height={1}
          fill="#111111"
        />
      ))}
    </svg>
  );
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

  // Filters & Geolocation (auto-tracked on public page access)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationCity, setLocationCity] = useState<string | null>(null);
  const [locationSource, setLocationSource] = useState<
    'gps' | 'vercel_geo' | 'cloudflare_geo' | 'unavailable'
  >('unavailable');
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
  const [paymentMethod, setPaymentMethod] = useState<
    'pg_qris' | 'pg_ewallet' | 'pg_va' | 'manual_transfer' | 'static_qris'
  >('pg_qris');
  const [paymentChannel, setPaymentChannel] = useState<
    'qris' | 'ewallet' | 'va' | 'manual_transfer'
  >('qris');
  const [selectedEwallet, setSelectedEwallet] = useState<'GoPay' | 'OVO' | 'DANA' | 'ShopeePay'>('GoPay');
  const [selectedVaBank, setSelectedVaBank] = useState<'BCA' | 'Mandiri' | 'BNI' | 'BRI'>('BCA');
  const [copiedVa, setCopiedVa] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [phoneWa, setPhoneWa] = useState('');
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<{
    bookingId: string;
    status: string;
    totalAmount: number;
    method: string;
    channel: 'qris' | 'ewallet' | 'va' | 'manual_transfer';
    channelDetail: string;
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
      setCities(
        [...dirRes.cities].sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }))
      );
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

  const handleDetectLocation = (silent = false) => {
    if (!navigator.geolocation) {
      if (!silent) {
        setGeoStatus('Browser tidak mendukung GPS. Gunakan filter kota di bawah.');
      }
      return;
    }
    if (!silent) {
      setGeoStatus('Mendeteksi koordinat Anda...');
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocationSource('gps');
        setGeoStatus('Lokasi terdeteksi otomatis — diurutkan dari GOR terdekat.');
      },
      () => {
        if (!silent) {
          setGeoStatus(
            'Izin GPS tidak diberikan. Menampilkan GOR aktif di semua kota.'
          );
        }
      },
      { timeout: 6000, maximumAge: 300_000 }
    );
  };

  // Automatic location tracking when user accesses the public page
  useEffect(() => {
    let cancelled = false;
    api
      .getPublicLocation()
      .then((res) => {
        if (cancelled) return;
        const loc = res.location;
        if (loc.city) setLocationCity(loc.city);
        if (loc.lat != null && loc.lng != null) {
          setCoords((prev) => prev ?? { lat: loc.lat!, lng: loc.lng! });
          setLocationSource((prev) => (prev === 'gps' ? prev : loc.source));
          setGeoStatus((prev) =>
            prev
              ? prev
              : `Lokasi terdeteksi otomatis${loc.city ? ` (${loc.city})` : ''} — diurutkan dari GOR terdekat.`
          );
        }
      })
      .catch(() => {
        // Ignore network/header fallback errors
      });

    handleDetectLocation(true);
    return () => {
      cancelled = true;
    };
  }, []);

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
      const channelDetail =
        paymentChannel === 'qris'
          ? 'QRIS Nasional (Semua E-Wallet & M-Banking)'
          : paymentChannel === 'ewallet'
          ? `E-Wallet ${selectedEwallet}`
          : paymentChannel === 'va'
          ? `Virtual Account ${selectedVaBank}`
          : 'Transfer Bank Manual (Rekening GOR)';
      setBookingSuccess({
        bookingId: res.booking.id,
        status: res.booking.status,
        totalAmount: res.booking.totalAmount,
        method: paymentMethod,
        channel: paymentChannel,
        channelDetail,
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
        'Masuk dengan Google atau Email untuk menyimpan riwayat main & klaim voucher GOR.',
        (authedUser) => {
          if (authedUser.phoneWa) {
            setPhoneWa(authedUser.phoneWa);
          }
        }
      );
      return;
    }
    if (!selectedSlot || !scheduleData) return;
    const channelLabel =
      paymentChannel === 'qris'
        ? 'QRIS Otomatis'
        : paymentChannel === 'ewallet'
        ? `E-Wallet ${selectedEwallet}`
        : paymentChannel === 'va'
        ? `Virtual Account ${selectedVaBank}`
        : 'Transfer Bank Manual';
    setConfirmState({
      open: true,
      title: 'Konfirmasi Pemesanan Lapangan',
      message: `Pesan ${selectedSlot.court.name} pada ${scheduleDate} (${formatHourRange(
        selectedSlot.startHour,
        Math.min(scheduleData.tenant.closeHour, selectedSlot.startHour + selectedSlot.duration)
      )}) total ${formatRp(quote?.finalAmount || 0)} dengan metode ${channelLabel}?`,
      confirmLabel: 'Ya, Lanjutkan Bayar',
      variant: 'primary',
      onConfirm: async () => {
        await executeOnlineBooking(currentUser);
      },
    });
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

  const renderMainView = () => {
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

                  {/* Realistic Payment Simulation Box: QRIS / E-Wallet / Virtual Account */}
                  {bookingSuccess.status !== 'paid' && bookingSuccess.pgQris && (
                    <div className="space-y-3 border-2 border-[#212120] bg-[#FAFAFA] p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="bg-[#212120] px-2.5 py-1 font-display text-[10px] font-black uppercase tracking-wider text-[#E0FF4F]">
                          {bookingSuccess.channel === 'qris'
                            ? 'QRIS · SIMULASI'
                            : bookingSuccess.channel === 'ewallet'
                            ? `${bookingSuccess.channelDetail.toUpperCase()} · SIMULASI`
                            : `${bookingSuccess.channelDetail.toUpperCase()} · SIMULASI`}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#4F4F4E]">
                          {bookingSuccess.pgQris.referenceId}
                        </span>
                      </div>

                      {bookingSuccess.channel === 'qris' && (
                        <div className="flex flex-col items-center border border-[#212120]/20 bg-white p-4 text-center">
                          <div className="text-[11px] font-black uppercase tracking-wider text-[#212120]">
                            {tenant.name}
                          </div>
                          <div className="mb-2 text-[10px] text-[#4F4F4E]">
                            NMID: ID1026{bookingSuccess.bookingId.slice(-6).toUpperCase()}
                          </div>
                          <div className="border-2 border-[#212120] p-2">
                            <SimulatedQrisGraphic
                              seed={`${bookingSuccess.bookingId}-${bookingSuccess.pgQris.amount}`}
                            />
                          </div>
                          <div className="mt-2.5 text-lg font-extrabold tabular-nums text-[#212120]">
                            {formatRp(bookingSuccess.pgQris.amount)}
                          </div>
                          <div className="mt-1 text-[10px] font-semibold text-[#00434A]">
                            Mendukung: GoPay · OVO · DANA · ShopeePay · LinkAja · Semua M-Banking
                          </div>
                          <div className="mt-1 text-[10px] text-[#4F4F4E]">
                            Batas waktu bayar 20 menit · Verifikasi otomatis
                          </div>
                        </div>
                      )}

                      {bookingSuccess.channel === 'ewallet' && (
                        <div className="space-y-2 border border-[#212120]/20 bg-white p-4 text-center">
                          <div className="mx-auto flex h-12 w-12 items-center justify-center bg-[#212120] text-[#E0FF4F]">
                            <Smartphone className="h-6 w-6" />
                          </div>
                          <div className="text-sm font-extrabold text-[#212120]">
                            {bookingSuccess.channelDetail}
                          </div>
                          <div className="text-lg font-extrabold tabular-nums text-[#00434A]">
                            {formatRp(bookingSuccess.pgQris.amount)}
                          </div>
                          <p className="text-[11px] text-[#4F4F4E]">
                            Klik tombol simulasi di bawah untuk menyelesaikan pembayaran instan via{' '}
                            <strong>{bookingSuccess.channelDetail}</strong>.
                          </p>
                        </div>
                      )}

                      {bookingSuccess.channel === 'va' && (() => {
                        const vaPrefix =
                          selectedVaBank === 'BCA'
                            ? '3901'
                            : selectedVaBank === 'Mandiri'
                            ? '8801'
                            : selectedVaBank === 'BNI'
                            ? '8277'
                            : '1280';
                        const vaDigits = `${vaPrefix} ${(phoneWa || '081234567890')
                          .replace(/\D/g, '')
                          .slice(0, 12)}`;
                        return (
                          <div className="space-y-2.5 border border-[#212120]/20 bg-white p-4">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#212120]">
                                {bookingSuccess.channelDetail}
                              </span>
                              <span className="bg-[#EFF0EC] px-2 py-0.5 text-[10px] font-bold text-[#212120]">
                                OTOMATIS
                              </span>
                            </div>
                            <div className="flex items-center justify-between border border-[#212120]/20 bg-[#FAFAFA] px-3 py-2">
                              <span className="font-mono text-sm font-black tracking-wider text-[#212120]">
                                {vaDigits}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(vaDigits.replace(/\s/g, '')).catch(() => {});
                                  setCopiedVa(true);
                                  setTimeout(() => setCopiedVa(false), 2000);
                                }}
                                className="inline-flex items-center gap-1 bg-[#212120] px-2 py-1 text-[10px] font-bold text-[#E0FF4F]"
                              >
                                {copiedVa ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                {copiedVa ? 'Tersalin' : 'Salin VA'}
                              </button>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-[#4F4F4E]">Total Transfer</span>
                              <span className="font-sans text-sm font-extrabold tabular-nums text-[#212120]">
                                {formatRp(bookingSuccess.pgQris.amount)}
                              </span>
                            </div>
                          </div>
                        );
                      })()}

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
                        className="flex w-full items-center justify-center gap-2 bg-[#212120] py-2.5 text-xs font-bold uppercase tracking-wider text-[#E0FF4F] transition-colors hover:bg-[#00434A] disabled:opacity-50"
                      >
                        {simulatingMayar ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Memverifikasi Pembayaran...
                          </>
                        ) : bookingSuccess.channel === 'qris' ? (
                          'Simulasikan Scan & Bayar QRIS Sekarang'
                        ) : bookingSuccess.channel === 'ewallet' ? (
                          `Simulasikan Bayar via ${selectedEwallet} Sekarang`
                        ) : (
                          `Simulasikan Transfer ${selectedVaBank} VA Sekarang`
                        )}
                      </button>
                    </div>
                  )}

                  {bookingSuccess.status === 'paid' && (
                    <div className="flex items-start gap-2.5 border-l-4 border-emerald-600 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-900">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <div>
                        Pembayaran via <strong>{bookingSuccess.channelDetail}</strong> berhasil terverifikasi! Jadwal lapangan Anda kini berstatus <strong>LUNAS</strong> dan tampil di Portal Pemain.
                      </div>
                    </div>
                  )}

                  {bookingSuccess.status !== 'paid' &&
                    !bookingSuccess.pgQris &&
                    paymentSettings && (
                    <div className="space-y-2 rounded-none border border-[#212120]/15 bg-[#FAFAFA] p-4 text-xs text-[#212120]">
                      <div className="font-semibold text-[#212120]">
                        Instruksi Transfer Bank Manual:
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
                        Unggah bukti bayar melalui tab <strong>Pesanan Saya</strong> atau kirim ke WhatsApp GOR.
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

                  {/* Standard Indonesian Checkout Payment Selector */}
                  <div>
                    <label className="text-xs font-semibold text-[#4F4F4E]">
                      Pilih Metode Pembayaran
                    </label>
                    <div className="mt-1.5 space-y-2">
                      {/* 1. QRIS */}
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentChannel('qris');
                          setPaymentMethod('pg_qris');
                        }}
                        className={`flex w-full items-center justify-between rounded-none border px-3 py-2.5 text-left text-xs transition-colors ${
                          paymentChannel === 'qris'
                            ? 'border-[#212120] bg-[#212120] text-white'
                            : 'border-[#212120]/15 bg-white text-[#212120] hover:bg-[#FAFAFA]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-bold">
                            <span>QRIS (Semua E-Wallet &amp; M-Banking)</span>
                            <span className="bg-[#E0FF4F] px-1.5 py-0.5 text-[9px] font-black uppercase text-[#212120]">
                              Instan
                            </span>
                          </div>
                          <div
                            className={
                              paymentChannel === 'qris' ? 'text-slate-300' : 'text-[#4F4F4E]'
                            }
                          >
                            GoPay, OVO, DANA, ShopeePay, M-Banking · +Rp
                            {(paymentSettings?.convenienceFee ?? 2500).toLocaleString('id-ID')}
                          </div>
                        </div>
                        <QrCode className="h-4 w-4 shrink-0" />
                      </button>

                      {/* 2. E-Wallet */}
                      <div
                        className={`border transition-colors ${
                          paymentChannel === 'ewallet'
                            ? 'border-[#212120] bg-[#212120] text-white'
                            : 'border-[#212120]/15 bg-white text-[#212120]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentChannel('ewallet');
                            setPaymentMethod('pg_ewallet');
                          }}
                          className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs hover:opacity-95"
                        >
                          <div>
                            <div className="font-bold">E-Wallet (GoPay / OVO / DANA / ShopeePay)</div>
                            <div
                              className={
                                paymentChannel === 'ewallet' ? 'text-slate-300' : 'text-[#4F4F4E]'
                              }
                            >
                              Verifikasi otomatis instan · +Rp
                              {(paymentSettings?.convenienceFee ?? 2500).toLocaleString('id-ID')}
                            </div>
                          </div>
                          <Smartphone className="h-4 w-4 shrink-0" />
                        </button>
                        {paymentChannel === 'ewallet' && (
                          <div className="grid grid-cols-4 gap-1.5 border-t border-white/15 bg-[#282827] px-3 py-2">
                            {(['GoPay', 'OVO', 'DANA', 'ShopeePay'] as const).map((ew) => (
                              <button
                                key={ew}
                                type="button"
                                onClick={() => setSelectedEwallet(ew)}
                                className={`py-1 text-[10px] font-bold uppercase ${
                                  selectedEwallet === ew
                                    ? 'bg-[#E0FF4F] text-[#212120]'
                                    : 'border border-white/25 text-white hover:bg-white/10'
                                }`}
                              >
                                {ew}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 3. Virtual Account */}
                      <div
                        className={`border transition-colors ${
                          paymentChannel === 'va'
                            ? 'border-[#212120] bg-[#212120] text-white'
                            : 'border-[#212120]/15 bg-white text-[#212120]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentChannel('va');
                            setPaymentMethod('pg_va');
                          }}
                          className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs hover:opacity-95"
                        >
                          <div>
                            <div className="font-bold">Virtual Account (BCA / Mandiri / BNI / BRI)</div>
                            <div
                              className={
                                paymentChannel === 'va' ? 'text-slate-300' : 'text-[#4F4F4E]'
                              }
                            >
                              Nomor VA otomatis · Verifikasi otomatis instan
                            </div>
                          </div>
                          <Building2 className="h-4 w-4 shrink-0" />
                        </button>
                        {paymentChannel === 'va' && (
                          <div className="grid grid-cols-4 gap-1.5 border-t border-white/15 bg-[#282827] px-3 py-2">
                            {(['BCA', 'Mandiri', 'BNI', 'BRI'] as const).map((bank) => (
                              <button
                                key={bank}
                                type="button"
                                onClick={() => setSelectedVaBank(bank)}
                                className={`py-1 text-[10px] font-bold uppercase ${
                                  selectedVaBank === bank
                                    ? 'bg-[#E0FF4F] text-[#212120]'
                                    : 'border border-white/25 text-white hover:bg-white/10'
                                }`}
                              >
                                {bank} VA
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 4. Transfer Bank Manual */}
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentChannel('manual_transfer');
                          setPaymentMethod('manual_transfer');
                        }}
                        className={`flex w-full items-center justify-between rounded-none border px-3 py-2.5 text-left text-xs transition-colors ${
                          paymentChannel === 'manual_transfer'
                            ? 'border-[#212120] bg-[#212120] text-white'
                            : 'border-[#212120]/15 bg-white text-[#212120] hover:bg-[#FAFAFA]'
                        }`}
                      >
                        <div>
                          <div className="font-bold">Transfer Bank Manual (Rekening GOR)</div>
                          <div
                            className={
                              paymentChannel === 'manual_transfer'
                                ? 'text-slate-300'
                                : 'text-[#4F4F4E]'
                            }
                          >
                            Rp0 biaya layanan · Hold 20 menit hingga verifikasi kasir
                          </div>
                        </div>
                        <CreditCard className="h-4 w-4 shrink-0" />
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
                    className="flex w-full items-center justify-center gap-2 rounded-none bg-[#E0FF4F] px-4 py-3 text-sm font-bold text-[#212120] transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {bookingBusy && <Loader2 className="h-4 w-4 animate-spin" />}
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
        <ConfirmDialog
          state={confirmState}
          busy={confirmBusy}
          onCancel={() => !confirmBusy && setConfirmState(null)}
          onConfirm={async () => {
            if (!confirmState) return;
            setConfirmBusy(true);
            try {
              await confirmState.onConfirm();
            } finally {
              setConfirmBusy(false);
              setConfirmState(null);
            }
          }}
        />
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
                  onClick={() => handleDetectLocation(false)}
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
            onClick={() => handleDetectLocation(false)}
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

  const nearestGor = tenants.length > 0 ? tenants[0] : null;

  return (
    <>
      {renderMainView()}
      <PublicAiChatWidget
        coords={coords}
        locationCity={locationCity}
        locationSource={locationSource}
        nearestGorName={nearestGor?.tenant.name ?? null}
        nearestGorDistanceKm={nearestGor?.distanceKm ?? null}
        activeTenantSlug={selectedSlug}
        activeTenantName={scheduleData?.tenant.name ?? null}
        scheduleDate={scheduleDate}
        onRequestGps={() => handleDetectLocation(false)}
        onSelectGor={(slug, date) => {
          setSelectedSlug(slug);
          setScheduleDate(date || todayStr());
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </>
  );
};
import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  MonitorPlay,
  Plus,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  floorTypeLabel,
  formatHourRange,
  formatRp,
} from '../lib/api';
import type { Booking, BookingType, Court, PriceQuote } from '../types';

interface CashierMatrixWorkspaceProps {
  selectedTenantId: string;
  onSelectTenantId: (id: string) => void;
  onOpenCourtScreen: (slug: string, courtCode: string, token: string) => void;
  onOpenOwnerUpgrade: (tenantId: string) => void;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const CashierMatrixWorkspace: React.FC<CashierMatrixWorkspaceProps> = ({
  selectedTenantId,
  onSelectTenantId,
  onOpenCourtScreen,
  onOpenOwnerUpgrade,
}) => {
  const [tenantList, setTenantList] = useState<Array<{ id: string; name: string; planName: string }>>([]);
  const [date, setDate] = useState(todayIso());
  const [workspace, setWorkspace] = useState<Awaited<
    ReturnType<typeof api.getTenantWorkspace>
  > | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Drag-to-book state
  const [dragState, setDragState] = useState<{
    courtId: string;
    startHour: number;
    endHour: number;
  } | null>(null);

  // Quick Booking Modal (3-Click)
  const [bookingModal, setBookingModal] = useState<{
    court: Court;
    startHour: number;
    endHour: number;
  } | null>(null);
  const [quickForm, setQuickForm] = useState({
    bookingType: 'regular' as BookingType,
    customerName: '',
    customerPhone: '',
    status: 'paid' as 'paid' | 'dp' | 'waiting_confirmation',
    paidAmount: 50000,
    paymentMethod: 'cash',
    mabarQuota: 8,
    mabarFeePerPerson: 35000,
    recurringWeeks: 4,
  });
  const [quickQuote, setQuickQuote] = useState<PriceQuote | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  // Selected Booking for Open Bill POS / Settlement / Mabar Drawer
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<string>('cash');
  const [splitCount, setSplitCount] = useState<number>(4);
  const [newMabarName, setNewMabarName] = useState('');
  const [newMabarPhone, setNewMabarPhone] = useState('');
  const [posUpgradePrompt, setPosUpgradePrompt] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const [pubRes, wsRes] = await Promise.all([
        api.getPublicTenants({}),
        api.getTenantWorkspace(selectedTenantId, date),
      ]);
      setTenantList(
        pubRes.tenants.map((t) => ({
          id: t.tenant.id,
          name: t.tenant.name,
          planName: t.planName,
        }))
      );
      setWorkspace(wsRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [selectedTenantId, date]);

  useEffect(() => {
    if (!bookingModal || !workspace) {
      setQuickQuote(null);
      return;
    }
    api
      .getPriceQuote({
        tenantId: workspace.tenant.id,
        courtId: bookingModal.court.id,
        date,
        startHour: bookingModal.startHour,
        endHour: bookingModal.endHour,
        customerType: quickForm.bookingType === 'member' ? 'member' : 'umum',
      })
      .then(setQuickQuote)
      .catch(() => setQuickQuote(null));
  }, [bookingModal, quickForm.bookingType, date, workspace]);

  const activeBooking: Booking | null = workspace
    ? workspace.bookings.find((b) => b.id === activeBookingId) ||
      workspace.pendingConfirmations.find((b) => b.id === activeBookingId) ||
      null
    : null;

  useEffect(() => {
    if (activeBooking) {
      setPayAmount(Math.max(0, activeBooking.totalAmount - activeBooking.paidAmount));
      setPosUpgradePrompt(null);
    }
  }, [activeBookingId, activeBooking?.totalAmount, activeBooking?.paidAmount]);

  const handleCreateQuickBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModal || !workspace) return;
    setModalBusy(true);
    setModalError(null);
    try {
      const res = await api.createCashierBooking(workspace.tenant.id, {
        courtId: bookingModal.court.id,
        date,
        startHour: bookingModal.startHour,
        endHour: bookingModal.endHour,
        bookingType: quickForm.bookingType,
        customerName: quickForm.customerName,
        customerPhone: quickForm.customerPhone,
        status: quickForm.status,
        paidAmount: quickForm.paidAmount,
        paymentMethod: quickForm.paymentMethod,
        mabarQuota: quickForm.mabarQuota,
        mabarFeePerPerson: quickForm.mabarFeePerPerson,
        recurringWeeks: quickForm.recurringWeeks,
      });
      setBookingModal(null);
      setQuickForm((prev) => ({
        ...prev,
        customerName: '',
        customerPhone: '',
      }));
      await loadWorkspace();
      setActiveBookingId(res.booking.id);
      showToast(
        res.createdCount > 1
          ? `Member Rutin tersimpan untuk ${res.createdCount} minggu otomatis.${
              res.linkedToGmail ? ' Ditautkan ke akun Gmail pemain.' : ''
            }`
          : `Jadwal tersimpan.${res.linkedToGmail ? ' Otomatis ditautkan ke riwayat Gmail pemain.' : ''}`
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setModalBusy(false);
    }
  };

  const handleAddPosItem = async (itemId: string) => {
    if (!workspace || !activeBooking) return;
    setPosUpgradePrompt(null);
    try {
      await api.addOpenBillItem(workspace.tenant.id, activeBooking.id, {
        itemId,
        qty: 1,
      });
      await loadWorkspace();
      showToast('Item kantin ditambahkan ke Open Bill lapangan.');
    } catch (err) {
      const e = err as Error & { upgradeRequired?: boolean };
      if (e.upgradeRequired) {
        setPosUpgradePrompt(e.message);
      } else {
        showToast(e.message);
      }
    }
  };

  const handleSettlePayment = async (action?: string) => {
    if (!workspace || !activeBooking) return;
    try {
      await api.payBooking(workspace.tenant.id, activeBooking.id, {
        amount: payAmount,
        method: payMethod,
        action,
      });
      await loadWorkspace();
      showToast(
        action === 'approve_manual'
          ? 'Transfer manual disetujui. Jadwal aktif di Layar TV.'
          : 'Pembayaran dicatat ke kasir.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    }
  };

  const handleToggleMabarPaid = async (participantId: string) => {
    if (!workspace || !activeBooking) return;
    await api.updateMabarParticipant(workspace.tenant.id, activeBooking.id, {
      participantId,
    });
    await loadWorkspace();
  };

  const handleAddMabarParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !activeBooking || !newMabarName.trim()) return;
    await api.updateMabarParticipant(workspace.tenant.id, activeBooking.id, {
      addName: newMabarName.trim(),
      addPhone: newMabarPhone.trim(),
    });
    setNewMabarName('');
    setNewMabarPhone('');
    await loadWorkspace();
  };

  if (loading && !workspace) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6">
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!workspace) return null;

  const hours = Array.from(
    { length: workspace.tenant.closeHour - workspace.tenant.openHour },
    (_, i) => workspace.tenant.openHour + i
  );

  const getSlotColor = (b: Booking) => {
    if (b.bookingType === 'mabar') {
      return 'border-[#0B1915] bg-[#0B1915] text-[#C5F82A]';
    }
    if (b.bookingType === 'member') {
      return 'border-blue-400 bg-blue-100 text-blue-950';
    }
    if (b.status === 'paid') {
      return 'border-emerald-500 bg-emerald-100 text-emerald-950';
    }
    return 'border-amber-400 bg-amber-100 text-amber-950';
  };

  const getStatusText = (b: Booking) => {
    if (b.bookingType === 'mabar') {
      return `Mabar ${b.mabarParticipants.length}/${b.mabarQuota ?? 8}`;
    }
    if (b.bookingType === 'member') return 'Member Rutin';
    if (b.status === 'paid') return 'Lunas';
    if (b.status === 'waiting_confirmation') return 'Cek Transfer';
    return 'DP';
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Top Contextual Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              Kasir 1-Layar & POS Kantin
            </h1>
            <select
              value={selectedTenantId}
              onChange={(e) => {
                onSelectTenantId(e.target.value);
                setActiveBookingId(null);
              }}
              aria-label="Pilih GOR Tenant"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#0B1915] focus:outline-none"
            >
              {tenantList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.planName})
                </option>
              ))}
            </select>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Klik atau seret (drag) kotak kosong untuk input booking dalam 3 klik · Klik jadwal terisi untuk membuka Open Bill Kantin
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5">
            <Calendar className="h-4 w-4 text-slate-500" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="text-sm font-semibold text-slate-900 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {toast && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
          {toast}
        </div>
      )}

      {/* 4-column Clean Operational Metrics Row */}
      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Omzet Masuk ({date})</div>
          <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-slate-900">
            {formatRp(workspace.metrics.todayRevenue)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Total Sesi Hari Ini</div>
          <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-slate-900">
            {workspace.metrics.todayBookingCount} Jadwal
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Lapangan Aktif</div>
          <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-slate-900">
            {workspace.metrics.activeCourtsCount} / {workspace.courts.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Menunggu Konfirmasi Transfer</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="font-mono text-xl font-extrabold tabular-nums text-amber-700">
              {workspace.metrics.waitingCount} Pesanan
            </span>
            {workspace.pendingConfirmations[0] && (
              <button
                type="button"
                onClick={() => setActiveBookingId(workspace.pendingConfirmations[0].id)}
                className="text-xs font-semibold text-[#0B1915] underline"
              >
                Periksa
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Timeline Matrix (Left) + Open Bill POS / Settlement Panel (Right) */}
      <div className="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          {/* Legend */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-semibold text-slate-500">Abu-abu: Kosong</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-amber-700">Kuning: DP / Cek Transfer</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-emerald-700">Hijau: Lunas</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-blue-700">Biru: Member Rutin</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-900">Gelap: Sesi Mabar</span>
            </div>
            <span className="text-slate-500">Paket {workspace.plan.name}</span>
          </div>

          <div
            className="matrix-scroll overflow-x-auto rounded-xl border border-slate-200 bg-white select-none"
            onMouseUp={() => {
              if (dragState) {
                const court = workspace.courts.find((c) => c.id === dragState.courtId);
                if (court && court.status === 'active') {
                  const s = Math.min(dragState.startHour, dragState.endHour);
                  const e = Math.max(dragState.startHour, dragState.endHour) + 1;
                  setBookingModal({ court, startHour: s, endHour: e });
                }
                setDragState(null);
              }
            }}
            onMouseLeave={() => setDragState(null)}
          >
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-[#0B1915] text-white">
                  <th className="sticky left-0 z-10 min-w-[160px] bg-[#0B1915] px-4 py-3 text-xs font-semibold">
                    Lapangan
                  </th>
                  {hours.map((h) => (
                    <th
                      key={h}
                      className="min-w-[82px] px-2 py-3 text-center font-mono text-xs font-medium tabular-nums text-slate-200"
                    >
                      {String(h).padStart(2, '0')}:00
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {workspace.courts.map((court) => {
                  const screen = workspace.screens.find((s) => s.courtId === court.id);
                  return (
                    <tr key={court.id} className="hover:bg-slate-50/50">
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900">
                              {court.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {floorTypeLabel(court.floorType)} ·{' '}
                              {court.status === 'active' ? 'Aktif' : 'Perbaikan'}
                            </div>
                          </div>
                          {screen && court.status === 'active' && (
                            <button
                              type="button"
                              title="Buka Layar TV Lapangan"
                              onClick={() =>
                                onOpenCourtScreen(
                                  workspace.tenant.slug,
                                  court.code,
                                  screen.deviceToken
                                )
                              }
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#0B1915]"
                            >
                              <MonitorPlay className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>

                      {hours.map((h) => {
                        if (court.status !== 'active') {
                          return (
                            <td key={h} className="border-r border-slate-100 p-1">
                              <div className="flex h-14 items-center justify-center rounded-lg bg-slate-100 text-[10px] text-slate-400">
                                Perbaikan
                              </div>
                            </td>
                          );
                        }

                        const booking = workspace.bookings.find(
                          (b) => b.courtId === court.id && h >= b.startHour && h < b.endHour
                        );

                        if (booking) {
                          const isStart = h === booking.startHour;
                          const isSelected = activeBookingId === booking.id;
                          return (
                            <td key={h} className="border-r border-slate-100 p-1">
                              <button
                                type="button"
                                onClick={() => setActiveBookingId(booking.id)}
                                className={`flex h-14 w-full flex-col justify-center rounded-lg border px-2 text-left transition-all ${getSlotColor(
                                  booking
                                )} ${isSelected ? 'ring-2 ring-[#0B1915] ring-offset-1' : ''}`}
                              >
                                <div className="truncate text-[11px] font-bold">
                                  {isStart ? booking.customerName : '↳ Lanjut'}
                                </div>
                                <div className="flex items-center justify-between gap-1 text-[10px] opacity-85">
                                  <span className="truncate">{getStatusText(booking)}</span>
                                  {booking.openBillItems.length > 0 && isStart && (
                                    <span className="font-mono font-bold">+POS</span>
                                  )}
                                </div>
                              </button>
                            </td>
                          );
                        }

                        const inDrag =
                          dragState &&
                          dragState.courtId === court.id &&
                          h >= Math.min(dragState.startHour, dragState.endHour) &&
                          h <= Math.max(dragState.startHour, dragState.endHour);

                        return (
                          <td key={h} className="border-r border-slate-100 p-1">
                            <button
                              type="button"
                              onMouseDown={() =>
                                setDragState({
                                  courtId: court.id,
                                  startHour: h,
                                  endHour: h,
                                })
                              }
                              onMouseEnter={() => {
                                if (dragState && dragState.courtId === court.id) {
                                  setDragState({ ...dragState, endHour: h });
                                }
                              }}
                              onClick={() => {
                                setModalError(null);
                                setBookingModal({
                                  court,
                                  startHour: h,
                                  endHour: Math.min(workspace.tenant.closeHour, h + 1),
                                });
                              }}
                              className={`flex h-14 w-full items-center justify-center rounded-lg border text-[11px] font-medium transition-colors ${
                                inDrag
                                  ? 'border-[#0B1915] bg-[#C5F82A] font-bold text-[#0B1915]'
                                  : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-700'
                              }`}
                            >
                              {inDrag ? 'Pilih' : '+'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Active Court Open Bill + Mini POS Kantin + Settlement */}
        <div className="xl:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            {!activeBooking ? (
              <div className="py-8 text-center">
                <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
                <h2 className="mt-3 text-sm font-bold text-slate-900">
                  Open Bill & POS Kantin
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Klik salah satu jadwal terisi di matriks untuk membuka nota aktif lapangan, tambah kok/minuman, verifikasi transfer, atau split bill.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Booking Header */}
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <div className="text-base font-extrabold text-slate-900">
                      {activeBooking.customerName}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {workspace.courts.find((c) => c.id === activeBooking.courtId)?.name} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatHourRange(activeBooking.startHour, activeBooking.endHour)}
                      </span>{' '}
                      · {activeBooking.customerPhone || 'Walk-in'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold ${
                      activeBooking.status === 'paid'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {activeBooking.status === 'paid'
                      ? 'Lunas'
                      : activeBooking.status === 'waiting_confirmation'
                      ? 'Cek Transfer'
                      : 'DP / Belum Lunas'}
                  </span>
                </div>

                {/* Approve Manual Transfer Banner */}
                {activeBooking.status === 'waiting_confirmation' && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5">
                    <div className="text-xs font-bold text-amber-950">
                      Menunggu Verifikasi Pembayaran Manual
                    </div>
                    <p className="mt-1 text-xs text-amber-800">
                      Periksa mutasi rekening/bukti transfer lalu setujui agar jadwal langsung aktif di Layar TV lapangan.
                    </p>
                    {activeBooking.proofUrl && (
                      <img
                        src={activeBooking.proofUrl}
                        alt="Bukti Transfer"
                        className="mt-2 max-h-32 rounded-lg border border-amber-200 object-contain"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => handleSettlePayment('approve_manual')}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B1915] px-3 py-2 text-xs font-bold text-[#C5F82A]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve & Aktifkan Jadwal
                    </button>
                  </div>
                )}

                {/* Mabar Participant Tracker */}
                {activeBooking.bookingType === 'mabar' && (
                  <div className="border-b border-slate-200 pb-4">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                      <span className="flex items-center gap-1.5">
                        <Users className="h-4 w-4" />
                        Peserta Mabar ({activeBooking.mabarParticipants.length}/
                        {activeBooking.mabarQuota})
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {formatRp(activeBooking.mabarFeePerPerson ?? 35000)}/orang
                      </span>
                    </div>
                    <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                      {activeBooking.mabarParticipants.map((mp) => (
                        <div
                          key={mp.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                        >
                          <span className="font-medium text-slate-800">{mp.name}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleMabarPaid(mp.id)}
                            className={`rounded-md px-2 py-0.5 font-semibold ${
                              mp.paid
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600 hover:bg-amber-100'
                            }`}
                          >
                            {mp.paid ? 'Lunas' : 'Tandai Bayar'}
                          </button>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handleAddMabarParticipant} className="mt-2 flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Tambah pemain mabar..."
                        value={newMabarName}
                        onChange={(e) => setNewMabarName(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-[#0B1915] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Tambah
                      </button>
                    </form>
                  </div>
                )}

                {/* Open Bill Itemized Summary */}
                <div className="space-y-1.5 border-b border-slate-200 pb-3 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Sewa Lapangan</span>
                    <span className="font-mono font-medium tabular-nums text-slate-900">
                      {formatRp(activeBooking.baseAmount)}
                    </span>
                  </div>
                  {activeBooking.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Diskon ({activeBooking.voucherCode || 'Loyalitas'})</span>
                      <span className="font-mono tabular-nums">
                        -{formatRp(activeBooking.discountAmount)}
                      </span>
                    </div>
                  )}
                  {activeBooking.openBillItems.map((ob) => (
                    <div key={ob.id} className="flex justify-between text-slate-600">
                      <span>
                        {ob.qty}x {ob.itemName}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatRp(ob.subtotal)}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-extrabold text-slate-900">
                    <span>Total Nota</span>
                    <span className="font-mono tabular-nums">
                      {formatRp(activeBooking.totalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Sudah Dibayar</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-700">
                      {formatRp(activeBooking.paidAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-700">Sisa Tagihan</span>
                    <span className="font-mono tabular-nums text-red-700">
                      {formatRp(Math.max(0, activeBooking.totalAmount - activeBooking.paidAmount))}
                    </span>
                  </div>
                </div>

                {/* Mini POS Kantin Quick Add */}
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Mini POS Kantin (Gabung Nota)
                    </span>
                    <span className="text-[11px] text-slate-500">1-Klik Tambah</span>
                  </div>

                  {posUpgradePrompt && (
                    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                      <p>{posUpgradePrompt}</p>
                      <button
                        type="button"
                        onClick={() => onOpenOwnerUpgrade(workspace.tenant.id)}
                        className="mt-2 rounded-md bg-[#0B1915] px-3 py-1.5 font-bold text-[#C5F82A]"
                      >
                        Upgrade Paket Sekarang
                      </button>
                    </div>
                  )}

                  <div className="mt-2 grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto">
                    {workspace.posItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleAddPosItem(item.id)}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left text-xs transition-colors hover:border-[#0B1915] hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Stok {item.stock} {item.unit}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono font-bold tabular-nums text-slate-900">
                            {formatRp(item.price)}
                          </span>
                          <Plus className="h-3.5 w-3.5 text-emerald-700" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mixed Settlement + Split Bill */}
                <div className="border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Kalkulator Split Bill</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={2}
                        max={12}
                        value={splitCount}
                        onChange={(e) => setSplitCount(Math.max(2, Number(e.target.value) || 2))}
                        className="w-12 rounded border border-slate-300 px-1.5 py-0.5 text-center font-mono text-xs"
                      />
                      <span>orang =</span>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {formatRp(Math.ceil(activeBooking.totalAmount / splitCount))}/org
                      </span>
                    </div>
                  </div>

                  {activeBooking.totalAmount > activeBooking.paidAmount && (
                    <div className="mt-3 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={payAmount}
                          onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
                          className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-semibold tabular-nums"
                        />
                        <select
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                        >
                          <option value="cash">Tunai Kasir</option>
                          <option value="static_qris">QRIS Kasir</option>
                          <option value="edc">EDC / Debit</option>
                          <option value="manual_transfer">Transfer Bank</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSettlePayment()}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B1915] px-4 py-2.5 text-xs font-bold text-[#C5F82A] transition-opacity hover:opacity-90"
                      >
                        <CreditCard className="h-4 w-4" />
                        Terima Pembayaran ({formatRp(payAmount)})
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3-Click Quick Booking Modal */}
      {bookingModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Input Jadwal Cepat — {bookingModal.court.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {date} · {floorTypeLabel(bookingModal.court.floorType)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModal(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreateQuickBooking} className="mt-4 space-y-3.5">
              {/* 3 Badminton Booking Schemes */}
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
                {[
                  { id: 'regular', label: 'Sewa Reguler' },
                  { id: 'member', label: 'Member Rutin' },
                  { id: 'mabar', label: 'Sesi Mabar' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      setQuickForm({
                        ...quickForm,
                        bookingType: tab.id as BookingType,
                      })
                    }
                    className={`rounded-md py-1.5 text-xs font-bold transition-colors ${
                      quickForm.bookingType === tab.id
                        ? 'bg-[#0B1915] text-[#C5F82A]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Jam Mulai</label>
                  <select
                    value={bookingModal.startHour}
                    onChange={(e) => {
                      const sh = Number(e.target.value);
                      setBookingModal({
                        ...bookingModal,
                        startHour: sh,
                        endHour: Math.max(sh + 1, bookingModal.endHour),
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                  >
                    {hours.map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Jam Selesai</label>
                  <select
                    value={bookingModal.endHour}
                    onChange={(e) =>
                      setBookingModal({
                        ...bookingModal,
                        endHour: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                  >
                    {hours
                      .map((h) => h + 1)
                      .filter((h) => h > bookingModal.startHour)
                      .map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Nama Penyewa / Grup
                  </label>
                  <input
                    type="text"
                    required
                    value={quickForm.customerName}
                    onChange={(e) =>
                      setQuickForm({ ...quickForm, customerName: e.target.value })
                    }
                    placeholder="Contoh: Grup Pak Budi"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1915] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    No. WA (taut otomatis ke Gmail)
                  </label>
                  <input
                    type="tel"
                    value={quickForm.customerPhone}
                    onChange={(e) =>
                      setQuickForm({ ...quickForm, customerPhone: e.target.value })
                    }
                    placeholder="0812xxxxxxxx"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B1915] focus:outline-none"
                  />
                </div>
              </div>

              {quickForm.bookingType === 'member' && (
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Kunci Jadwal Rutin Mingguan (Recurring)
                  </label>
                  <select
                    value={quickForm.recurringWeeks}
                    onChange={(e) =>
                      setQuickForm({
                        ...quickForm,
                        recurringWeeks: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value={4}>4 Minggu (1 Bulan Penuh)</option>
                    <option value={8}>8 Minggu (2 Bulan)</option>
                  </select>
                </div>
              )}

              {quickForm.bookingType === 'mabar' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Kuota Pemain Mabar
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={16}
                      value={quickForm.mabarQuota}
                      onChange={(e) =>
                        setQuickForm({
                          ...quickForm,
                          mabarQuota: Number(e.target.value) || 8,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Iuran per Kepala (Rp)
                    </label>
                    <input
                      type="number"
                      step={5000}
                      value={quickForm.mabarFeePerPerson}
                      onChange={(e) =>
                        setQuickForm({
                          ...quickForm,
                          mabarFeePerPerson: Number(e.target.value) || 35000,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Live Dynamic Price Quote */}
              {quickQuote && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="space-y-1">
                    {quickQuote.breakdown.map((b) => (
                      <div key={b.hour} className="flex justify-between text-slate-600">
                        <span>
                          {b.label} · {b.tier}
                        </span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatRp(b.rate)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
                    <span>Total Tarif Lapangan</span>
                    <span className="font-mono tabular-nums">
                      {formatRp(quickQuote.baseAmount)}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Status Bayar</label>
                  <select
                    value={quickForm.status}
                    onChange={(e) =>
                      setQuickForm({
                        ...quickForm,
                        status: e.target.value as 'paid' | 'dp' | 'waiting_confirmation',
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="paid">Lunas Sekarang</option>
                    <option value="dp">DP Sebagian</option>
                    <option value="waiting_confirmation">Menunggu Konfirmasi</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Metode Bayar</label>
                  <select
                    value={quickForm.paymentMethod}
                    onChange={(e) =>
                      setQuickForm({ ...quickForm, paymentMethod: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="cash">Tunai Kasir</option>
                    <option value="static_qris">QRIS Kasir</option>
                    <option value="edc">EDC / Kartu</option>
                    <option value="manual_transfer">Transfer Bank</option>
                  </select>
                </div>
              </div>

              {quickForm.status === 'dp' && (
                <div>
                  <label className="text-xs font-semibold text-slate-700">Nominal DP (Rp)</label>
                  <input
                    type="number"
                    value={quickForm.paidAmount}
                    onChange={(e) =>
                      setQuickForm({
                        ...quickForm,
                        paidAmount: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookingModal(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={modalBusy}
                  className="rounded-lg bg-[#0B1915] px-5 py-2 text-xs font-bold text-[#C5F82A] disabled:opacity-50"
                >
                  {modalBusy ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

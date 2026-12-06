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
import { ConfirmDialog, type ConfirmDialogState } from './ConfirmDialog';
import type { Booking, BookingType, Court, Player, PriceQuote } from '../types';

interface CashierMatrixWorkspaceProps {
  currentUser?: Player | null;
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
  currentUser,
  selectedTenantId,
  onSelectTenantId,
  onOpenCourtScreen,
  onOpenOwnerUpgrade,
}) => {
  const isTenantLocked =
    (currentUser?.role === 'owner' || currentUser?.role === 'cashier') &&
    Boolean(currentUser.tenantId);
  const effectiveTenantId = isTenantLocked ? currentUser!.tenantId! : selectedTenantId;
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

  // Tutup Shift Kasir Modal State (PRD §2)
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftForm, setShiftForm] = useState({
    cashierName: 'Rina Kusuma',
    shiftLabel: 'Shift Sore / Malam (15:00–23:00)',
    notes: '',
  });
  const [shiftBusy, setShiftBusy] = useState(false);

  // Reschedule Insidental State (PRD §3.3)
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleForm, setRescheduleForm] = useState({
    date: todayIso(),
    courtId: '',
    startHour: 19,
  });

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

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const [pubRes, wsRes] = await Promise.all([
        api.getPublicTenants({}),
        api.getTenantWorkspace(effectiveTenantId, date),
      ]);
      const mapped = pubRes.tenants.map((t) => ({
        id: t.tenant.id,
        name: t.tenant.name,
        planName: t.planName,
      }));
      setTenantList(
        isTenantLocked ? mapped.filter((t) => t.id === effectiveTenantId) : mapped
      );
      setWorkspace(wsRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [effectiveTenantId, date, currentUser?.id]);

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

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setShiftBusy(true);
    try {
      await api.closeCashierShift(workspace.tenant.id, {
        date,
        cashierName: shiftForm.cashierName,
        shiftLabel: shiftForm.shiftLabel,
        notes: shiftForm.notes,
      });
      setShiftModalOpen(false);
      setShiftForm((prev) => ({ ...prev, notes: '' }));
      await loadWorkspace();
      showToast('Tutup shift kasir berhasil dicatat ke Audit Log.');
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setShiftBusy(false);
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !activeBooking) return;
    try {
      await api.rescheduleBooking(workspace.tenant.id, activeBooking.id, {
        date: rescheduleForm.date,
        courtId: rescheduleForm.courtId || activeBooking.courtId,
        startHour: Number(rescheduleForm.startHour),
      });
      setRescheduleOpen(false);
      await loadWorkspace();
      showToast('Jadwal berhasil dipindahkan (reschedule insidental).');
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleCancelBooking = (reason: string) => {
    if (!workspace || !activeBooking) return;
    askConfirm({
      title: 'Konfirmasi Pembatalan Slot',
      message: `Yakin ingin membatalkan pesanan atas nama ${activeBooking.customerName} (${formatHourRange(
        activeBooking.startHour,
        activeBooking.endHour
      )})? Slot akan dibuka kembali untuk umum.`,
      confirmLabel: 'Ya, Batalkan Slot',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.cancelBooking(workspace.tenant.id, activeBooking.id, reason);
          setActiveBookingId(null);
          await loadWorkspace();
          showToast('Pesanan dibatalkan & slot kembali tersedia.');
        } catch (err) {
          showToast((err as Error).message);
        }
      },
    });
  };

  if (loading && !workspace) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6">
        <div className="h-96 animate-pulse rounded-none border border-[#212120]/15 bg-white" />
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
      return 'border-[#212120] bg-[#212120] text-[#E0FF4F]';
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
    <div className="min-h-[calc(100vh-80px)] bg-[#EFF0EC] pb-12">
      {/* Dedicated Cashier App Top Bar */}
      <div className="border-b border-[#212120] bg-[#212120] text-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <span className="bg-[#E0FF4F] px-3 py-1 font-display text-xs font-black uppercase tracking-wider text-[#212120]">
              APP KASIR
            </span>
            <div>
              <h1 className="font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
                Kasir Lapangan &amp; POS Kantin
              </h1>
              <p className="text-xs text-[#C5C5C4] sm:text-sm">
                Klik / seret kotak kosong untuk booking 3 klik · Klik sesi terisi untuk Open Bill Kantin
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={effectiveTenantId}
              disabled={isTenantLocked}
              onChange={(e) => {
                onSelectTenantId(e.target.value);
                setActiveBookingId(null);
              }}
              aria-label="Pilih GOR Tenant"
              className="border border-white/25 bg-[#282827] px-4 py-2.5 text-sm font-semibold text-white focus:border-[#E0FF4F] focus:outline-none disabled:opacity-80"
            >
              {tenantList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.planName})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2 border border-white/25 bg-[#282827] px-3.5 py-2">
              <Calendar className="h-4 w-4 text-[#E0FF4F]" />
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="bg-transparent text-sm font-semibold text-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setShiftModalOpen(true)}
              className="bg-[#E0FF4F] px-4 py-2.5 text-sm font-bold text-[#212120] transition-colors hover:bg-[#BCD73C]"
            >
              Tutup Shift
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 pt-6 sm:px-6">
      {toast && (
        <div className="mb-4 border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950 shadow-xs">
          {toast}
        </div>
      )}

      {/* 4-column High-Legibility Operational KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="border border-[#212120]/15 border-l-4 border-l-[#212120] bg-white px-5 py-4 shadow-xs">
          <div className="text-sm font-medium text-[#4F4F4E]">Omzet Masuk ({date})</div>
          <div className="mt-1.5 font-sans text-2xl font-extrabold tabular-nums text-[#212120]">
            {formatRp(workspace.metrics.todayRevenue)}
          </div>
        </div>
        <div className="border border-[#212120]/15 border-l-4 border-l-[#00434A] bg-white px-5 py-4 shadow-xs">
          <div className="text-sm font-medium text-[#4F4F4E]">Total Sesi Hari Ini</div>
          <div className="mt-1.5 font-sans text-2xl font-extrabold tabular-nums text-[#212120]">
            {workspace.metrics.todayBookingCount} Jadwal
          </div>
        </div>
        <div className="border border-[#212120]/15 border-l-4 border-l-[#198754] bg-white px-5 py-4 shadow-xs">
          <div className="text-sm font-medium text-[#4F4F4E]">Lapangan Aktif</div>
          <div className="mt-1.5 font-sans text-2xl font-extrabold tabular-nums text-[#212120]">
            {workspace.metrics.activeCourtsCount} / {workspace.courts.length}
          </div>
        </div>
        <div className="border border-[#212120]/15 border-l-4 border-l-amber-500 bg-white px-5 py-4 shadow-xs">
          <div className="text-sm font-medium text-[#4F4F4E]">Menunggu Konfirmasi</div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="font-sans text-2xl font-extrabold tabular-nums text-amber-700">
              {workspace.metrics.waitingCount} Pesanan
            </span>
            {workspace.pendingConfirmations[0] && (
              <button
                type="button"
                onClick={() => setActiveBookingId(workspace.pendingConfirmations[0].id)}
                className="bg-[#212120] px-3 py-1 text-xs font-bold text-[#E0FF4F] hover:bg-[#00434A]"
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
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4F4F4E]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-semibold text-[#4F4F4E]">Abu-abu: Kosong</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-amber-700">Kuning: DP / Cek Transfer</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-emerald-700">Hijau: Lunas</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-blue-700">Biru: Member Rutin</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#212120]">Gelap: Sesi Mabar</span>
            </div>
            <span className="text-[#4F4F4E]">Paket {workspace.plan.name}</span>
          </div>

          <div
            className="matrix-scroll overflow-x-auto rounded-none border border-[#212120]/15 bg-white select-none"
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
                <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                  <th className="sticky left-0 z-10 min-w-[160px] bg-[#212120] px-4 py-3 text-xs font-semibold">
                    Lapangan
                  </th>
                  {hours.map((h) => (
                    <th
                      key={h}
                      className="min-w-[82px] px-2 py-3 text-center font-sans text-xs font-medium tabular-nums text-slate-200"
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
                    <tr key={court.id} className="hover:bg-[#FAFAFA]/50">
                      <td className="sticky left-0 z-10 border-r border-[#212120]/15 bg-white px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-[#212120]">
                              {court.name}
                            </div>
                            <div className="text-xs text-[#4F4F4E]">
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
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#EFF0EC] hover:text-[#212120]"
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
                              <div className="flex h-14 items-center justify-center rounded-none bg-[#EFF0EC] text-xs text-slate-400">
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
                                className={`flex h-14 w-full flex-col justify-center rounded-none border px-2 text-left transition-all ${getSlotColor(
                                  booking
                                )} ${isSelected ? 'ring-2 ring-[#212120] ring-offset-1' : ''}`}
                              >
                                <div className="truncate text-xs font-bold">
                                  {isStart ? booking.customerName : '↳ Lanjut'}
                                </div>
                                <div className="flex items-center justify-between gap-1 text-xs opacity-85">
                                  <span className="truncate">{getStatusText(booking)}</span>
                                  {booking.openBillItems.length > 0 && isStart && (
                                    <span className="font-sans font-bold">+POS</span>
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
                              className={`flex h-14 w-full items-center justify-center rounded-none border text-xs font-medium transition-colors ${
                                inDrag
                                  ? 'border-[#212120] bg-[#E0FF4F] font-bold text-[#212120]'
                                  : 'border-[#212120]/15 bg-[#FAFAFA] text-slate-400 hover:border-[#212120]/25 hover:bg-[#EFF0EC] hover:text-[#212120]'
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
          <div className="rounded-none border border-[#212120]/15 bg-white p-5">
            {!activeBooking ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#212120]/15 pb-3">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="h-5 w-5 text-[#212120]" />
                    <h2 className="text-base font-bold text-[#212120]">
                      POS Kantin &amp; Gabung Nota
                    </h2>
                  </div>
                  <span className="bg-[#E0FF4F] px-2 py-0.5 text-[11px] font-bold text-[#212120]">
                    Open Bill
                  </span>
                </div>

                <div className="border-l-4 border-[#212120] bg-[#EFF0EC] p-3 text-xs text-[#212120]">
                  <strong>Cara Gabung Pembayaran (Sewa + Kantin):</strong> Klik salah satu jadwal lapangan di matriks kiri (atau pilih sesi di bawah), lalu klik <strong>+ Tambah</strong> pada item kantin. Total sewa &amp; kantin otomatis tergabung dalam 1 nota pelunasan.
                </div>

                {/* Quick Pick Active Bookings Today */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#4F4F4E]">
                    Pilih Sesi Lapangan ({workspace.bookings.length} jadwal hari ini)
                  </div>
                  {workspace.bookings.length === 0 ? (
                    <p className="mt-1.5 text-xs text-[#4F4F4E]">
                      Belum ada jadwal hari ini. Klik kotak <strong>+</strong> pada matriks untuk membuat booking baru.
                    </p>
                  ) : (
                    <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
                      {workspace.bookings.map((b) => {
                        const courtName =
                          workspace.courts.find((c) => c.id === b.courtId)?.name || b.courtId;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setActiveBookingId(b.id)}
                            className="flex w-full items-center justify-between border border-[#212120]/20 bg-[#FAFAFA] px-3 py-2 text-left text-xs transition-colors hover:border-[#212120] hover:bg-[#E0FF4F]/30"
                          >
                            <div>
                              <div className="font-bold text-[#212120]">
                                {courtName} · {b.customerName}
                              </div>
                              <div className="text-[#4F4F4E]">
                                {formatHourRange(b.startHour, b.endHour)} · Total{' '}
                                {formatRp(b.totalAmount)}
                              </div>
                            </div>
                            <span className="bg-[#212120] px-2 py-1 text-[10px] font-bold text-[#E0FF4F]">
                              Buka Nota
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Always-Visible Katalog Kantin Preview */}
                <div className="border-t border-[#212120]/15 pt-3">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#4F4F4E]">
                    <span>Katalog POS Kantin ({workspace.posItems.length} item)</span>
                  </div>
                  {workspace.posItems.length === 0 ? (
                    <div className="mt-2 border border-[#212120]/15 bg-[#FAFAFA] p-3 text-xs text-[#4F4F4E]">
                      Belum ada produk kantin. Tambahkan produk di{' '}
                      <strong>Dasbor Pemilik → Kantin (POS)</strong>.
                    </div>
                  ) : (
                    <div className="mt-2 grid max-h-52 grid-cols-1 gap-1.5 overflow-y-auto">
                      {workspace.posItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between border border-[#212120]/15 px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#212120]">{item.name}</div>
                            <div className="text-[#4F4F4E]">
                              Stok: {item.stock} {item.unit}
                            </div>
                          </div>
                          <span className="font-bold tabular-nums text-[#212120]">
                            {formatRp(item.price)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Booking Header */}
                <div className="flex items-start justify-between gap-2 border-b border-[#212120]/15 pb-3">
                  <div>
                    <div className="text-base font-extrabold text-[#212120]">
                      {activeBooking.customerName}
                    </div>
                    <div className="mt-0.5 text-xs text-[#4F4F4E]">
                      {workspace.courts.find((c) => c.id === activeBooking.courtId)?.name} ·{' '}
                      <span className="font-sans tabular-nums">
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
                  <div className="rounded-none border border-amber-300 bg-amber-50 p-3.5">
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
                        className="mt-2 max-h-32 rounded-none border border-amber-200 object-contain"
                      />
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleSettlePayment('approve_manual')}
                        className="flex items-center justify-center gap-1.5 rounded-none bg-[#212120] px-3 py-2 text-xs font-bold text-[#E0FF4F]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelBooking('Bukti transfer ditolak kasir')}
                        className="border border-red-400 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                      >
                        Tolak Transfer
                      </button>
                    </div>
                  </div>
                )}

                {/* Reschedule Insidental & Cancel Guard (PRD §2 & §3.3) */}
                <div className="border-b border-[#212120]/15 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleForm({
                          date: activeBooking.date,
                          courtId: activeBooking.courtId,
                          startHour: activeBooking.startHour,
                        });
                        setRescheduleOpen((v) => !v);
                      }}
                      className="border border-[#212120]/25 bg-[#EFF0EC] px-3 py-1.5 text-xs font-bold text-[#212120] hover:bg-[#E0FF4F]"
                    >
                      {rescheduleOpen ? 'Tutup Reschedule' : 'Reschedule Jadwal'}
                    </button>

                    {activeBooking.status === 'paid' ? (
                      <span className="text-xs font-medium text-[#4F4F4E]">
                        Transaksi Lunas dikunci (kasir tidak dapat menghapus)
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleCancelBooking('Dibatalkan oleh kasir')}
                        className="border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Batalkan Slot
                      </button>
                    )}
                  </div>

                  {rescheduleOpen && (
                    <form
                      onSubmit={handleReschedule}
                      className="mt-3 space-y-2 border border-[#212120]/20 bg-[#FAFAFA] p-3 text-xs"
                    >
                      <div className="font-bold text-[#212120]">
                        Pindah Tanggal / Lapangan (Insidental)
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="date"
                          value={rescheduleForm.date}
                          onChange={(e) =>
                            setRescheduleForm({ ...rescheduleForm, date: e.target.value })
                          }
                          className="border border-[#212120]/25 bg-white px-2 py-1.5"
                        />
                        <select
                          value={rescheduleForm.courtId}
                          onChange={(e) =>
                            setRescheduleForm({ ...rescheduleForm, courtId: e.target.value })
                          }
                          className="border border-[#212120]/25 bg-white px-2 py-1.5"
                        >
                          {workspace.courts
                            .filter((c) => c.status === 'active')
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                        <select
                          value={rescheduleForm.startHour}
                          onChange={(e) =>
                            setRescheduleForm({
                              ...rescheduleForm,
                              startHour: Number(e.target.value),
                            })
                          }
                          className="border border-[#212120]/25 bg-white px-2 py-1.5"
                        >
                          {hours.map((h) => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, '0')}:00
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="w-full bg-[#212120] py-1.5 font-bold text-[#E0FF4F]"
                      >
                        Simpan Reschedule
                      </button>
                    </form>
                  )}
                </div>

                {/* Mabar Participant Tracker */}
                {activeBooking.bookingType === 'mabar' && (
                  <div className="border-b border-[#212120]/15 pb-4">
                    <div className="flex items-center justify-between text-xs font-bold text-[#212120]">
                      <span className="flex items-center gap-1.5">
                        <Users className="h-4 w-4" />
                        Peserta Mabar ({activeBooking.mabarParticipants.length}/
                        {activeBooking.mabarQuota})
                      </span>
                      <span className="font-sans tabular-nums text-[#4F4F4E]">
                        {formatRp(activeBooking.mabarFeePerPerson ?? 35000)}/orang
                      </span>
                    </div>
                    <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                      {activeBooking.mabarParticipants.map((mp) => (
                        <div
                          key={mp.id}
                          className="flex items-center justify-between rounded-none border border-[#212120]/15 px-3 py-1.5 text-xs"
                        >
                          <span className="font-medium text-[#212120]">{mp.name}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleMabarPaid(mp.id)}
                            className={`rounded-md px-2 py-0.5 font-semibold ${
                              mp.paid
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-[#EFF0EC] text-[#4F4F4E] hover:bg-amber-100'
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
                        className="flex-1 rounded-none border border-[#212120]/25 px-2.5 py-1.5 text-xs focus:border-[#212120] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-none bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Tambah
                      </button>
                    </form>
                  </div>
                )}

                {/* Open Bill Itemized Summary */}
                <div className="space-y-1.5 border-b border-[#212120]/15 pb-3 text-xs">
                  <div className="flex justify-between text-[#4F4F4E]">
                    <span>Sewa Lapangan</span>
                    <span className="font-display font-medium tabular-nums text-[#212120]">
                      {formatRp(activeBooking.baseAmount)}
                    </span>
                  </div>
                  {activeBooking.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Diskon ({activeBooking.voucherCode || 'Loyalitas'})</span>
                      <span className="font-sans tabular-nums">
                        -{formatRp(activeBooking.discountAmount)}
                      </span>
                    </div>
                  )}
                  {activeBooking.openBillItems.map((ob) => (
                    <div key={ob.id} className="flex justify-between text-[#4F4F4E]">
                      <span>
                        {ob.qty}x {ob.itemName}
                      </span>
                      <span className="font-sans tabular-nums text-[#212120]">
                        {formatRp(ob.subtotal)}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-extrabold text-[#212120]">
                    <span>Total Nota</span>
                    <span className="font-sans tabular-nums">
                      {formatRp(activeBooking.totalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#4F4F4E]">Sudah Dibayar</span>
                    <span className="font-sans font-semibold tabular-nums text-emerald-700">
                      {formatRp(activeBooking.paidAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-[#212120]">Sisa Tagihan</span>
                    <span className="font-sans tabular-nums text-red-700">
                      {formatRp(Math.max(0, activeBooking.totalAmount - activeBooking.paidAmount))}
                    </span>
                  </div>
                </div>

                {/* Mini POS Kantin Quick Add */}
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#212120]">
                      Mini POS Kantin (Gabung Nota)
                    </span>
                    <span className="text-xs text-[#4F4F4E]">1-Klik Tambah</span>
                  </div>

                  {posUpgradePrompt && (
                    <div className="mt-2 rounded-none border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                      <p>{posUpgradePrompt}</p>
                      <button
                        type="button"
                        onClick={() => onOpenOwnerUpgrade(workspace.tenant.id)}
                        className="mt-2 rounded-md bg-[#212120] px-3 py-1.5 font-bold text-[#E0FF4F]"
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
                        className="flex items-center justify-between rounded-none border border-[#212120]/15 px-3 py-2 text-left text-xs transition-colors hover:border-[#212120] hover:bg-[#FAFAFA]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#212120]">
                            {item.name}
                          </div>
                          <div className="text-xs text-[#4F4F4E]">
                            Stok {item.stock} {item.unit}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-sans font-bold tabular-nums text-[#212120]">
                            {formatRp(item.price)}
                          </span>
                          <Plus className="h-3.5 w-3.5 text-emerald-700" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mixed Settlement + Split Bill */}
                <div className="border-t border-[#212120]/15 pt-3">
                  <div className="flex items-center justify-between text-xs text-[#4F4F4E]">
                    <span>Kalkulator Split Bill</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={2}
                        max={12}
                        value={splitCount}
                        onChange={(e) => setSplitCount(Math.max(2, Number(e.target.value) || 2))}
                        className="w-12 rounded border border-[#212120]/25 px-1.5 py-0.5 text-center font-sans text-xs"
                      />
                      <span>orang =</span>
                      <span className="font-sans font-bold tabular-nums text-[#212120]">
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
                          className="rounded-none border border-[#212120]/25 px-3 py-2 font-sans text-xs font-semibold tabular-nums"
                        />
                        <select
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value)}
                          className="rounded-none border border-[#212120]/25 bg-white px-2.5 py-2 text-xs font-semibold"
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
                        className="flex w-full items-center justify-center gap-2 rounded-none bg-[#212120] px-4 py-2.5 text-xs font-bold text-[#E0FF4F] transition-opacity hover:opacity-90"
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
          <div className="w-full max-w-lg rounded-none border border-[#212120]/15 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-[#212120]/15 pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#212120]">
                  Input Jadwal Cepat — {bookingModal.court.name}
                </h2>
                <p className="text-xs text-[#4F4F4E]">
                  {date} · {floorTypeLabel(bookingModal.court.floorType)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModal(null)}
                className="rounded-none p-1.5 text-[#4F4F4E] hover:bg-[#EFF0EC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-3 rounded-none border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreateQuickBooking} className="mt-4 space-y-3.5">
              {/* 3 Badminton Booking Schemes */}
              <div className="grid grid-cols-3 gap-1.5 rounded-none bg-[#EFF0EC] p-1">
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
                        ? 'bg-[#212120] text-[#E0FF4F]'
                        : 'text-[#4F4F4E] hover:text-[#212120]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#212120]">Jam Mulai</label>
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
                    className="mt-1 w-full rounded-none border border-[#212120]/25 bg-white px-3 py-2 font-sans text-xs"
                  >
                    {hours.map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#212120]">Jam Selesai</label>
                  <select
                    value={bookingModal.endHour}
                    onChange={(e) =>
                      setBookingModal({
                        ...bookingModal,
                        endHour: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-none border border-[#212120]/25 bg-white px-3 py-2 font-sans text-xs"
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
                  <label className="text-xs font-semibold text-[#212120]">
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
                    className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 text-sm focus:border-[#212120] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#212120]">
                    No. WA (taut otomatis ke Gmail)
                  </label>
                  <input
                    type="tel"
                    value={quickForm.customerPhone}
                    onChange={(e) =>
                      setQuickForm({ ...quickForm, customerPhone: e.target.value })
                    }
                    placeholder="0812xxxxxxxx"
                    className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 text-sm focus:border-[#212120] focus:outline-none"
                  />
                </div>
              </div>

              {quickForm.bookingType === 'member' && (
                <div>
                  <label className="text-xs font-semibold text-[#212120]">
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
                    className="mt-1 w-full rounded-none border border-[#212120]/25 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value={4}>4 Minggu (1 Bulan Penuh)</option>
                    <option value={8}>8 Minggu (2 Bulan)</option>
                  </select>
                </div>
              )}

              {quickForm.bookingType === 'mabar' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[#212120]">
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
                      className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 font-sans text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#212120]">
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
                      className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 font-sans text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Live Dynamic Price Quote */}
              {quickQuote && (
                <div className="rounded-none border border-[#212120]/15 bg-[#FAFAFA] p-3 text-xs">
                  <div className="space-y-1">
                    {quickQuote.breakdown.map((b) => (
                      <div key={b.hour} className="flex justify-between text-[#4F4F4E]">
                        <span>
                          {b.label} · {b.tier}
                        </span>
                        <span className="font-sans tabular-nums text-[#212120]">
                          {formatRp(b.rate)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between border-t border-[#212120]/15 pt-2 text-sm font-extrabold text-[#212120]">
                    <span>Total Tarif Lapangan</span>
                    <span className="font-sans tabular-nums">
                      {formatRp(quickQuote.baseAmount)}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#212120]">Status Bayar</label>
                  <select
                    value={quickForm.status}
                    onChange={(e) =>
                      setQuickForm({
                        ...quickForm,
                        status: e.target.value as 'paid' | 'dp' | 'waiting_confirmation',
                      })
                    }
                    className="mt-1 w-full rounded-none border border-[#212120]/25 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="paid">Lunas Sekarang</option>
                    <option value="dp">DP Sebagian</option>
                    <option value="waiting_confirmation">Menunggu Konfirmasi</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#212120]">Metode Bayar</label>
                  <select
                    value={quickForm.paymentMethod}
                    onChange={(e) =>
                      setQuickForm({ ...quickForm, paymentMethod: e.target.value })
                    }
                    className="mt-1 w-full rounded-none border border-[#212120]/25 bg-white px-3 py-2 text-xs font-semibold"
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
                  <label className="text-xs font-semibold text-[#212120]">Nominal DP (Rp)</label>
                  <input
                    type="number"
                    value={quickForm.paidAmount}
                    onChange={(e) =>
                      setQuickForm({
                        ...quickForm,
                        paidAmount: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 font-sans text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookingModal(null)}
                  className="rounded-none border border-[#212120]/25 px-4 py-2 text-xs font-semibold text-[#212120]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={modalBusy}
                  className="rounded-none bg-[#212120] px-5 py-2 text-xs font-bold text-[#E0FF4F] disabled:opacity-50"
                >
                  {modalBusy ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Tutup Shift Kasir Modal (PRD §2) */}
      {shiftModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#212120]/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg border-2 border-[#212120] bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#212120] px-6 py-4 text-white">
              <div>
                <h3 className="font-display text-base font-extrabold uppercase text-[#E0FF4F]">
                  Tutup Shift Kasir ({date})
                </h3>
                <p className="text-xs text-[#C5C5C4]">{workspace.tenant.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setShiftModalOpen(false)}
                className="p-1 text-[#C5C5C4] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              <div className="grid grid-cols-3 gap-3 border border-[#212120]/15 bg-[#EFF0EC] p-4 text-center">
                <div>
                  <div className="text-xs text-[#4F4F4E]">Omzet Terbayar</div>
                  <div className="mt-1 text-base font-extrabold tabular-nums text-[#212120]">
                    {formatRp(workspace.metrics.todayRevenue)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#4F4F4E]">Total Jadwal</div>
                  <div className="mt-1 text-base font-extrabold tabular-nums text-[#212120]">
                    {workspace.metrics.todayBookingCount}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#4F4F4E]">Pending</div>
                  <div className="mt-1 text-base font-extrabold tabular-nums text-amber-700">
                    {workspace.metrics.waitingCount}
                  </div>
                </div>
              </div>

              <form onSubmit={handleCloseShift} className="mt-4 space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#212120]">Nama Kasir Bertugas</label>
                  <input
                    type="text"
                    required
                    value={shiftForm.cashierName}
                    onChange={(e) => setShiftForm({ ...shiftForm, cashierName: e.target.value })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">Label Shift</label>
                  <input
                    type="text"
                    required
                    value={shiftForm.shiftLabel}
                    onChange={(e) => setShiftForm({ ...shiftForm, shiftLabel: e.target.value })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">
                    Catatan Serah Terima / Selisih Kas
                  </label>
                  <textarea
                    rows={2}
                    value={shiftForm.notes}
                    onChange={(e) => setShiftForm({ ...shiftForm, notes: e.target.value })}
                    placeholder="Contoh: Kas fisik sesuai, stok shuttlecock aman..."
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShiftModalOpen(false)}
                    className="border border-[#212120]/25 px-4 py-2 text-xs font-bold text-[#212120]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={shiftBusy}
                    className="bg-[#212120] px-5 py-2 text-xs font-bold text-[#E0FF4F] disabled:opacity-50"
                  >
                    {shiftBusy ? 'Menyimpan...' : 'Konfirmasi Tutup Shift'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      </div>

      <ConfirmDialog
        state={confirmState}
        busy={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={runConfirm}
      />
    </div>
  );
};

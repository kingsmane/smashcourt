import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  KeyRound,
  MonitorPlay,
  Plus,
  RefreshCw,
  ShieldCheck,
  Tag,
  Users,
} from 'lucide-react';
import { api, floorTypeLabel, formatRp } from '../lib/api';
import type { Player } from '../types';

interface OwnerAdminConsoleProps {
  currentUser?: Player | null;
  selectedTenantId: string;
  onSelectTenantId: (id: string) => void;
  onOpenCourtScreen: (slug: string, courtCode: string, token: string) => void;
}

type ConsoleTab =
  | 'courts'
  | 'operations'
  | 'payments'
  | 'ads'
  | 'crm_vouchers'
  | 'super_admin';

export const OwnerAdminConsole: React.FC<OwnerAdminConsoleProps> = ({
  currentUser,
  selectedTenantId,
  onSelectTenantId,
  onOpenCourtScreen,
}) => {
  const [tab, setTab] = useState<ConsoleTab>('courts');
  const [tenants, setTenants] = useState<Array<{ id: string; name: string; planName: string }>>([]);
  const [workspace, setWorkspace] = useState<Awaited<
    ReturnType<typeof api.getTenantWorkspace>
  > | null>(null);
  const [superOverview, setSuperOverview] = useState<Awaited<
    ReturnType<typeof api.getSuperAdminOverview>
  > | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [limitAlert, setLimitAlert] = useState<string | null>(null);

  // Forms
  const [newCourtName, setNewCourtName] = useState('');
  const [newCourtFloor, setNewCourtFloor] = useState<'vinyl' | 'wood' | 'cement'>('vinyl');

  const [bankForm, setBankForm] = useState({
    bankName: 'BCA',
    accountNumber: '',
    accountHolder: '',
  });
  const [payoutAmount, setPayoutAmount] = useState(500000);

  const [adForm, setAdForm] = useState({
    partnerName: '',
    headline: '',
    subtext: '',
    mediaUrl: '/src/assets/images/ad_banner_shuttle_1796457434148.jpg',
  });

  const [voucherForm, setVoucherForm] = useState({
    code: '',
    title: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: 15,
    minHours: 1,
    validDays: 'weekday' as 'all' | 'weekday' | 'weekend',
    validStartHour: 8,
    validEndHour: 15,
    maxUsagePerPlayer: 2,
  });

  // Priority 1 Forms: Profile/GPS, Dynamic Pricing, POS Kantin, Staff
  const [profileForm, setProfileForm] = useState({
    name: '',
    city: '',
    address: '',
    whatsappNumber: '',
    openHour: 7,
    closeHour: 23,
    latitude: -6.21,
    longitude: 106.82,
  });

  const [pricingForm, setPricingForm] = useState({
    floorType: 'vinyl' as 'vinyl' | 'wood' | 'cement',
    dayType: 'weekday' as 'weekday' | 'weekend',
    startHour: 17,
    endHour: 23,
    customerType: 'umum' as 'umum' | 'member',
    hourlyRate: 95000,
  });

  const [posForm, setPosForm] = useState({
    name: '',
    category: 'shuttlecock' as 'shuttlecock' | 'minuman' | 'sewa' | 'servis',
    unit: 'slop',
    price: 115000,
    stock: 20,
  });

  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    role: 'cashier' as 'owner' | 'cashier',
    shift: 'Shift Sore (15:00–23:00)',
  });

  const flash = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(null), 4000);
  };

  const loadAll = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [pubRes, wsRes, saRes] = await Promise.all([
      api.getPublicTenants({}),
      api.getTenantWorkspace(selectedTenantId, today),
      api.getSuperAdminOverview(),
    ]);
    setTenants(
      pubRes.tenants.map((t) => ({
        id: t.tenant.id,
        name: t.tenant.name,
        planName: t.planName,
      }))
    );
    setWorkspace(wsRes);
    setSuperOverview(saRes);
    if (wsRes.paymentSettings.bankAccounts[0]) {
      setBankForm(wsRes.paymentSettings.bankAccounts[0]);
    }
    setProfileForm({
      name: wsRes.tenant.name,
      city: wsRes.tenant.city,
      address: wsRes.tenant.address,
      whatsappNumber: wsRes.tenant.whatsappNumber,
      openHour: wsRes.tenant.openHour,
      closeHour: wsRes.tenant.closeHour,
      latitude: wsRes.tenant.latitude,
      longitude: wsRes.tenant.longitude,
    });
  };

  useEffect(() => {
    loadAll();
    setLimitAlert(null);
  }, [selectedTenantId]);

  const handleAddCourt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setLimitAlert(null);
    try {
      await api.addCourt(workspace.tenant.id, {
        name: newCourtName || `Lapangan ${workspace.courts.length + 1}`,
        floorType: newCourtFloor,
      });
      setNewCourtName('');
      await loadAll();
      flash('Lapangan baru ditambahkan lengkap dengan token perangkat TV Screen.');
    } catch (err) {
      const eObj = err as Error & { upgradeRequired?: boolean };
      if (eObj.upgradeRequired) {
        setLimitAlert(eObj.message);
      } else {
        flash(eObj.message);
      }
    }
  };

  const handleUpgrade = async (planId: 'starter' | 'growth' | 'pro') => {
    if (!workspace) return;
    await api.upgradePlan(workspace.tenant.id, planId);
    setLimitAlert(null);
    await loadAll();
    flash(`Paket langganan berhasil diperbarui ke ${planId.toUpperCase()} secara mandiri.`);
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    await api.updatePaymentSettings(workspace.tenant.id, bankForm);
    await loadAll();
    flash('Rekening bank & QRIS Statis GOR berhasil disimpan.');
  };

  const handleSubmitKyc = async () => {
    if (!workspace) return;
    await api.updatePaymentSettings(workspace.tenant.id, { submitKyc: true });
    await loadAll();
    flash('Dokumen KYC Sub-Account QRIS Dinamis diajukan ke Super Admin Platform.');
  };

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    try {
      await api.requestPayout(workspace.tenant.id, payoutAmount);
      await loadAll();
      flash(`Pencairan saldo ${formatRp(payoutAmount)} diproses ke rekening GOR.`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Gagal menarik saldo.');
    }
  };

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setLimitAlert(null);
    try {
      await api.createAd(workspace.tenant.id, adForm);
      setAdForm({
        partnerName: '',
        headline: '',
        subtext: '',
        mediaUrl: '/src/assets/images/ad_banner_shuttle_1796457434148.jpg',
      });
      await loadAll();
      flash('Materi iklan mitra aktif diputar pada jeda Layar TV lapangan.');
    } catch (err) {
      const eObj = err as Error & { upgradeRequired?: boolean };
      if (eObj.upgradeRequired) {
        setLimitAlert(eObj.message);
      } else {
        flash(eObj.message);
      }
    }
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setLimitAlert(null);
    try {
      await api.createVoucher(workspace.tenant.id, voucherForm);
      setVoucherForm({ ...voucherForm, code: '', title: '' });
      await loadAll();
      flash('Voucher diskon baru aktif untuk akun pemain Gmail.');
    } catch (err) {
      const eObj = err as Error & { upgradeRequired?: boolean };
      if (eObj.upgradeRequired) {
        setLimitAlert(eObj.message);
      } else {
        flash(eObj.message);
      }
    }
  };

  const handleVerifyKyc = async (tenantId: string, approve: boolean) => {
    await api.verifyTenantKyc(tenantId, approve);
    await loadAll();
    flash(
      approve
        ? 'KYC Sub-Account QRIS Dinamis disetujui.'
        : 'Pengajuan KYC ditolak.'
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    try {
      await api.updateTenantProfile(workspace.tenant.id, {
        ...profileForm,
        openHour: Number(profileForm.openHour),
        closeHour: Number(profileForm.closeHour),
        latitude: Number(profileForm.latitude),
        longitude: Number(profileForm.longitude),
      });
      await loadAll();
      flash('Profil GOR & koordinat GPS berhasil diperbarui.');
    } catch (err) {
      flash((err as Error).message);
    }
  };

  const handleDetectGorGps = () => {
    if (!navigator.geolocation) {
      flash('Browser tidak mendukung GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProfileForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
        flash('Koordinat GPS diambil dari browser. Klik Simpan Profil untuk menerapkan.');
      },
      () => flash('Izin GPS ditolak. Masukkan latitude/longitude secara manual.')
    );
  };

  const handleAddPricingRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    try {
      await api.addPricingRule(workspace.tenant.id, {
        ...pricingForm,
        startHour: Number(pricingForm.startHour),
        endHour: Number(pricingForm.endHour),
        hourlyRate: Number(pricingForm.hourlyRate),
      });
      await loadAll();
      flash('Aturan tarif dinamis baru ditambahkan.');
    } catch (err) {
      flash((err as Error).message);
    }
  };

  const handleDeletePricingRule = async (ruleId: string) => {
    if (!workspace) return;
    await api.deletePricingRule(workspace.tenant.id, ruleId);
    await loadAll();
    flash('Aturan tarif dihapus.');
  };

  const handleAddPosItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    try {
      await api.addPosItem(workspace.tenant.id, {
        ...posForm,
        price: Number(posForm.price),
        stock: Number(posForm.stock),
      });
      setPosForm((prev) => ({ ...prev, name: '' }));
      await loadAll();
      flash('Produk kantin baru ditambahkan ke master POS.');
    } catch (err) {
      flash((err as Error).message);
    }
  };

  const handleRestockPosItem = async (itemId: string, addStock: number) => {
    if (!workspace) return;
    await api.updatePosItem(workspace.tenant.id, itemId, { addStock });
    await loadAll();
    flash(`Stok kantin ditambah +${addStock}.`);
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setLimitAlert(null);
    try {
      await api.addStaffMember(workspace.tenant.id, staffForm);
      setStaffForm((prev) => ({ ...prev, name: '', email: '' }));
      await loadAll();
      flash('Akun staf/kasir berhasil ditambahkan.');
    } catch (err) {
      const eObj = err as Error & { upgradeRequired?: boolean };
      if (eObj.upgradeRequired) {
        setLimitAlert(eObj.message);
      } else {
        flash(eObj.message);
      }
    }
  };

  const handleRemoveStaff = async (staffId: string) => {
    if (!workspace) return;
    await api.removeStaffMember(workspace.tenant.id, staffId);
    await loadAll();
    flash('Akun staf dinonaktifkan.');
  };

  const handleStaticQrisUpload = (file: File | null) => {
    if (!file || !workspace) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      flash('Gunakan file gambar PNG, JPG, atau WEBP untuk QRIS Statis.');
      return;
    }
    if (file.size > 1_500_000) {
      flash('Ukuran gambar QRIS Statis maksimal 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      try {
        await api.updatePaymentSettings(workspace.tenant.id, {
          staticQrisEnabled: true,
          staticQrisUrl: dataUrl,
        });
        await loadAll();
        flash('Gambar QRIS Statis GOR berhasil disimpan.');
      } catch (err) {
        flash((err as Error).message);
      }
    };
    reader.readAsDataURL(file);
  };

  if (!workspace || !superOverview) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="h-80 animate-pulse rounded-none border border-[#212120]/15 bg-white" />
      </div>
    );
  }

  const isSuperAdminOrDemo = !currentUser || currentUser.role === 'super_admin';
  const isTenantLocked = currentUser?.role === 'owner' && Boolean(currentUser.tenantId);

  const navMenu: Array<{
    id: ConsoleTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: 'courts', label: 'Lapangan & Paket', icon: Building2 },
    { id: 'operations', label: 'Tarif, Kantin & Staf', icon: Users },
    { id: 'payments', label: 'Pembayaran & Payout', icon: CreditCard },
    { id: 'ads', label: 'Iklan Mitra & TV', icon: MonitorPlay },
    { id: 'crm_vouchers', label: 'Voucher, CRM & Log', icon: Tag },
    ...(isSuperAdminOrDemo
      ? [
          {
            id: 'super_admin' as ConsoleTab,
            label: 'Super Admin',
            icon: ShieldCheck,
            badge:
              superOverview.stats.pendingKycCount > 0
                ? `${superOverview.stats.pendingKycCount} KYC`
                : undefined,
          },
        ]
      : []),
  ];

  const activeNav = navMenu.find((m) => m.id === tab) ?? navMenu[0];

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#EFF0EC]">
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Real App Left Sidebar */}
        <aside className="w-full shrink-0 border-b border-[#212120] bg-[#212120] text-white lg:min-h-[calc(100vh-80px)] lg:w-72 lg:border-r lg:border-b-0">
          <div className="border-b border-white/15 p-5">
            <span className="bg-[#E0FF4F] px-2.5 py-1 font-display text-xs font-black uppercase tracking-widest text-[#212120]">
              DASBOR PEMILIK
            </span>
            <label className="mt-4 block text-xs font-medium text-[#C5C5C4]">
              GOR Aktif
            </label>
            <select
              value={selectedTenantId}
              disabled={isTenantLocked}
              onChange={(e) => onSelectTenantId(e.target.value)}
              aria-label="Pilih Tenant GOR"
              className="mt-1.5 w-full border border-white/25 bg-[#282827] px-3 py-2.5 text-sm font-semibold text-white focus:border-[#E0FF4F] focus:outline-none disabled:opacity-75"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.planName})
                </option>
              ))}
            </select>
          </div>

          <nav className="p-3" aria-label="Menu Dasbor Pemilik">
            <div className="space-y-1">
              {navMenu.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center justify-between px-3.5 py-3 text-left text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#E0FF4F] text-[#212120]'
                        : 'text-[#E3E4DF] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`px-2 py-0.5 text-xs font-bold ${
                          active
                            ? 'bg-[#212120] text-[#E0FF4F]'
                            : 'bg-amber-400 text-[#212120]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Plan Quota Summary Widget */}
          <div className="m-3 border border-white/15 bg-[#282827] p-4">
            <div className="text-xs font-medium text-[#C5C5C4]">Paket Langganan</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-display text-base font-extrabold uppercase text-[#E0FF4F]">
                {workspace.plan.name}
              </span>
              <span className="text-xs font-semibold text-white">
                {formatRp(workspace.plan.priceMonthly)}/bln
              </span>
            </div>
            <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-xs text-[#C5C5C4]">
              <div className="flex justify-between">
                <span>Lapangan Aktif</span>
                <strong className="text-white">
                  {workspace.courts.filter((c) => c.status === 'active').length} /{' '}
                  {workspace.plan.maxCourts ?? '∞'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Slot Iklan TV</span>
                <strong className="text-white">
                  {workspace.ads.length} / {workspace.plan.maxAds ?? '∞'}
                </strong>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Dashboard Workspace */}
        <div className="flex-1 p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#212120]/15 pb-5">
            <div>
              <h1 className="font-display text-xl font-extrabold uppercase tracking-tight text-[#212120] sm:text-2xl">
                {activeNav.label}
              </h1>
              <p className="mt-1 text-sm text-[#4F4F4E]">
                {workspace.tenant.name} · {workspace.tenant.city} · Isolasi data per tenant
              </p>
            </div>
            <div className="flex items-center gap-3 border border-[#212120]/15 bg-white px-4 py-2.5 shadow-xs">
              <span className="text-xs font-medium text-[#4F4F4E]">Saldo QRIS Siap Tarik:</span>
              <span className="font-sans text-base font-extrabold tabular-nums text-[#00434A]">
                {formatRp(workspace.paymentSettings.pgBalance)}
              </span>
            </div>
          </div>

          {message && (
            <div className="mt-4 border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950 shadow-xs">
              {message}
            </div>
          )}

      {/* Hard Limit Enforcement Upgrade Banner (PRD §6) */}
      {limitAlert && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-none border border-amber-300 bg-amber-50 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <div className="text-sm font-bold text-amber-950">
                Batas Kuota Paket {workspace.plan.name} Tercapai (Hard Limit)
              </div>
              <p className="mt-0.5 text-xs text-amber-900">{limitAlert}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {workspace.plan.id === 'starter' && (
              <button
                type="button"
                onClick={() => handleUpgrade('growth')}
                className="whitespace-nowrap rounded-none bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F]"
              >
                Upgrade Growth (Rp50.000/bln)
              </button>
            )}
            <button
              type="button"
              onClick={() => handleUpgrade('pro')}
              className="whitespace-nowrap rounded-none border border-[#212120] bg-white px-4 py-2 text-xs font-bold text-[#212120]"
            >
              Upgrade Pro (Rp120.000/bln)
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: COURTS & SUBSCRIPTION PLAN */}
      {tab === 'courts' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-none border border-[#212120]/15 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#212120]">
                  Daftar Lapangan ({workspace.courts.filter((c) => c.status === 'active').length} /{' '}
                  {workspace.plan.maxCourts === null ? '∞' : workspace.plan.maxCourts} aktif)
                </h2>
                <span className="text-xs text-[#4F4F4E]">
                  Paket {workspace.plan.name}
                </span>
              </div>

              <div className="mt-4 divide-y divide-slate-100">
                {workspace.courts.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#212120]">
                        {c.name}{' '}
                        <span className="font-sans text-xs font-normal text-[#4F4F4E]">
                          ({c.code})
                        </span>
                      </div>
                      <div className="text-xs text-[#4F4F4E]">
                        {floorTypeLabel(c.floorType)} · Status:{' '}
                        <strong
                          className={
                            c.status === 'active'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {c.status === 'active' ? 'Aktif' : 'Perbaikan'}
                        </strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.updateCourt(workspace.tenant.id, c.id, {
                          status: c.status === 'active' ? 'maintenance' : 'active',
                        });
                        await loadAll();
                      }}
                      className="rounded-none border border-[#212120]/25 px-3 py-1.5 text-xs font-semibold text-[#212120] hover:bg-[#FAFAFA]"
                    >
                      {c.status === 'active' ? 'Set Perbaikan' : 'Aktifkan'}
                    </button>
                  </div>
                ))}
              </div>

              {/* Add Court Form (triggers Hard Limit on Starter with 2 courts!) */}
              <form
                onSubmit={handleAddCourt}
                className="mt-4 flex flex-wrap items-end gap-2 border-t border-[#212120]/15 pt-4"
              >
                <div className="flex-1 min-w-[160px]">
                  <label className="text-xs font-semibold text-[#212120]">
                    Nama Lapangan Baru
                  </label>
                  <input
                    type="text"
                    value={newCourtName}
                    onChange={(e) => setNewCourtName(e.target.value)}
                    placeholder={`Lapangan ${workspace.courts.length + 1}`}
                    className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#212120]">
                    Jenis Lantai
                  </label>
                  <select
                    value={newCourtFloor}
                    onChange={(e) =>
                      setNewCourtFloor(e.target.value as 'vinyl' | 'wood' | 'cement')
                    }
                    className="mt-1 rounded-none border border-[#212120]/25 bg-white px-3 py-2 text-xs"
                  >
                    <option value="vinyl">Karpet Vinyl</option>
                    <option value="wood">Lantai Kayu</option>
                    <option value="cement">Lantai Semen</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-none bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Lapangan
                </button>
              </form>
            </div>
          </div>

          {/* Subscription Plan Self-Service Upgrade */}
          <div className="lg:col-span-5">
            <div className="rounded-none border border-[#212120]/15 bg-white p-5">
              <h2 className="text-base font-bold text-[#212120]">
                Status Langganan SaaS
              </h2>
              <p className="mt-1 text-xs text-[#4F4F4E]">
                Aktif hingga <span className="font-display">{workspace.tenant.subscriptionExpiresAt}</span>
              </p>

              <div className="mt-4 space-y-3">
                {superOverview.plans.map((plan) => {
                  const isCurrent = plan.id === workspace.plan.id;
                  return (
                    <div
                      key={plan.id}
                      className={`flex items-center justify-between gap-3 rounded-none border p-4 ${
                        isCurrent
                          ? 'border-[#212120] bg-[#212120] text-white'
                          : 'border-[#212120]/15 bg-[#FAFAFA] text-[#212120]'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-extrabold">
                          {plan.name}{' '}
                          <span className="font-sans font-semibold tabular-nums">
                            · {formatRp(plan.priceMonthly)}/bln
                          </span>
                        </div>
                        <div
                          className={`mt-0.5 text-xs ${
                            isCurrent ? 'text-slate-300' : 'text-[#4F4F4E]'
                          }`}
                        >
                          Maks. {plan.maxCourts ?? 'Unlimited'} lapangan · {plan.maxAds ?? 'Unlimited'} iklan TV
                        </div>
                      </div>
                      {isCurrent ? (
                        <span className="text-xs font-bold text-[#E0FF4F]">Aktif</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleUpgrade(plan.id)}
                          className="shrink-0 rounded-none bg-[#212120] px-3 py-1.5 text-xs font-bold text-[#E0FF4F]"
                        >
                          Pilih Paket
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: PROFIL GPS, MATRIKS HARGA DINAMIS, MASTER POS KANTIN, STAF & SHIFT */}
      {tab === 'operations' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Profil & Koordinat GPS GOR */}
            <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#212120]">
                  Profil &amp; Koordinat GPS GOR
                </h2>
                <button
                  type="button"
                  onClick={handleDetectGorGps}
                  className="border border-[#212120]/25 bg-[#EFF0EC] px-2.5 py-1 text-xs font-bold text-[#212120] hover:bg-[#E0FF4F]"
                >
                  Ambil GPS
                </button>
              </div>
              <form onSubmit={handleSaveProfile} className="mt-4 space-y-3 text-sm">
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  placeholder="Nama GOR"
                  className="w-full border border-[#212120]/25 px-3 py-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                    placeholder="Kota"
                    className="w-full border border-[#212120]/25 px-3 py-2"
                  />
                  <input
                    type="tel"
                    value={profileForm.whatsappNumber}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, whatsappNumber: e.target.value })
                    }
                    placeholder="WA Admin"
                    className="w-full border border-[#212120]/25 px-3 py-2"
                  />
                </div>
                <input
                  type="text"
                  value={profileForm.address}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  placeholder="Alamat Lengkap"
                  className="w-full border border-[#212120]/25 px-3 py-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-[#4F4F4E]">Jam Buka</label>
                    <input
                      type="number"
                      min={5}
                      max={12}
                      value={profileForm.openHour}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, openHour: Number(e.target.value) })
                      }
                      className="mt-1 w-full border border-[#212120]/25 px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#4F4F4E]">Jam Tutup</label>
                    <input
                      type="number"
                      min={18}
                      max={24}
                      value={profileForm.closeHour}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, closeHour: Number(e.target.value) })
                      }
                      className="mt-1 w-full border border-[#212120]/25 px-3 py-1.5"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-[#4F4F4E]">Latitude</label>
                    <input
                      type="number"
                      step="0.000001"
                      value={profileForm.latitude}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, latitude: Number(e.target.value) })
                      }
                      className="mt-1 w-full border border-[#212120]/25 px-3 py-1.5 font-sans tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#4F4F4E]">Longitude</label>
                    <input
                      type="number"
                      step="0.000001"
                      value={profileForm.longitude}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, longitude: Number(e.target.value) })
                      }
                      className="mt-1 w-full border border-[#212120]/25 px-3 py-1.5 font-sans tabular-nums"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F]"
                >
                  Simpan Profil &amp; GPS
                </button>
              </form>
            </div>

            {/* Matriks Harga Dinamis (PRD §3.4) */}
            <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-7">
              <h2 className="text-base font-bold text-[#212120]">
                Matriks Harga Dinamis ({workspace.pricingRules.length} aturan)
              </h2>
              <p className="mt-1 text-xs text-[#4F4F4E]">
                Otomatis menghitung lintas jam (mis. 16:00–18:00 saat Prime Time mulai 17:00).
              </p>

              <div className="mt-3 max-h-56 overflow-y-auto border border-[#212120]/15">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFF0EC] font-bold text-[#212120]">
                    <tr>
                      <th className="px-3 py-2">Lantai</th>
                      <th className="px-3 py-2">Hari</th>
                      <th className="px-3 py-2">Jam</th>
                      <th className="px-3 py-2">Tipe</th>
                      <th className="px-3 py-2">Tarif/Jam</th>
                      <th className="px-3 py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#212120]/10">
                    {workspace.pricingRules.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-semibold">{floorTypeLabel(r.floorType)}</td>
                        <td className="px-3 py-2 capitalize">{r.dayType}</td>
                        <td className="px-3 py-2 tabular-nums">
                          {String(r.startHour).padStart(2, '0')}:00–
                          {String(r.endHour).padStart(2, '0')}:00
                        </td>
                        <td className="px-3 py-2 capitalize">{r.customerType}</td>
                        <td className="px-3 py-2 font-bold tabular-nums">
                          {formatRp(r.hourlyRate)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeletePricingRule(r.id)}
                            className="font-semibold text-red-700 hover:underline"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <form onSubmit={handleAddPricingRule} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-6">
                <select
                  value={pricingForm.floorType}
                  onChange={(e) =>
                    setPricingForm({
                      ...pricingForm,
                      floorType: e.target.value as 'vinyl' | 'wood' | 'cement',
                    })
                  }
                  className="border border-[#212120]/25 px-2 py-2 text-xs"
                >
                  <option value="vinyl">Vinyl</option>
                  <option value="wood">Kayu</option>
                  <option value="cement">Semen</option>
                </select>
                <select
                  value={pricingForm.dayType}
                  onChange={(e) =>
                    setPricingForm({
                      ...pricingForm,
                      dayType: e.target.value as 'weekday' | 'weekend',
                    })
                  }
                  className="border border-[#212120]/25 px-2 py-2 text-xs"
                >
                  <option value="weekday">Weekday</option>
                  <option value="weekend">Weekend</option>
                </select>
                <input
                  type="number"
                  min={5}
                  max={22}
                  value={pricingForm.startHour}
                  onChange={(e) =>
                    setPricingForm({ ...pricingForm, startHour: Number(e.target.value) })
                  }
                  className="border border-[#212120]/25 px-2 py-2 text-xs"
                  placeholder="Mulai"
                />
                <input
                  type="number"
                  min={6}
                  max={24}
                  value={pricingForm.endHour}
                  onChange={(e) =>
                    setPricingForm({ ...pricingForm, endHour: Number(e.target.value) })
                  }
                  className="border border-[#212120]/25 px-2 py-2 text-xs"
                  placeholder="Selesai"
                />
                <select
                  value={pricingForm.customerType}
                  onChange={(e) =>
                    setPricingForm({
                      ...pricingForm,
                      customerType: e.target.value as 'umum' | 'member',
                    })
                  }
                  className="border border-[#212120]/25 px-2 py-2 text-xs"
                >
                  <option value="umum">Umum</option>
                  <option value="member">Member</option>
                </select>
                <input
                  type="number"
                  step={5000}
                  value={pricingForm.hourlyRate}
                  onChange={(e) =>
                    setPricingForm({ ...pricingForm, hourlyRate: Number(e.target.value) })
                  }
                  className="border border-[#212120]/25 px-2 py-2 text-xs"
                  placeholder="Tarif/jam"
                />
                <button
                  type="submit"
                  className="col-span-2 bg-[#212120] py-2 text-xs font-bold text-[#E0FF4F] sm:col-span-6"
                >
                  + Tambah Aturan Tarif Dinamis
                </button>
              </form>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Master Produk & Stok Kantin (POS) */}
            <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-6">
              <h2 className="text-base font-bold text-[#212120]">
                Master Produk &amp; Stok Kantin (POS)
              </h2>
              <div className="mt-3 max-h-60 space-y-2 overflow-y-auto">
                {workspace.posItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between border border-[#212120]/15 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <div className="font-bold text-[#212120]">{item.name}</div>
                      <div className="text-xs text-[#4F4F4E]">
                        {formatRp(item.price)} / {item.unit} · Stok:{' '}
                        <strong className="text-[#212120]">{item.stock}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestockPosItem(item.id, 10)}
                      className="border border-[#212120]/25 bg-[#EFF0EC] px-2.5 py-1 text-xs font-bold text-[#212120] hover:bg-[#E0FF4F]"
                    >
                      +10 Stok
                    </button>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddPosItem} className="mt-4 grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Nama produk (mis. Grip Yonex)"
                  value={posForm.name}
                  onChange={(e) => setPosForm({ ...posForm, name: e.target.value })}
                  className="col-span-2 border border-[#212120]/25 px-3 py-2 text-sm"
                />
                <select
                  value={posForm.category}
                  onChange={(e) =>
                    setPosForm({
                      ...posForm,
                      category: e.target.value as 'shuttlecock' | 'minuman' | 'sewa' | 'servis',
                    })
                  }
                  className="border border-[#212120]/25 px-3 py-2 text-sm"
                >
                  <option value="shuttlecock">Shuttlecock</option>
                  <option value="minuman">Minuman</option>
                  <option value="sewa">Sewa Raket</option>
                  <option value="servis">Jasa Senar/Grip</option>
                </select>
                <input
                  type="text"
                  placeholder="Satuan (pcs/slop)"
                  value={posForm.unit}
                  onChange={(e) => setPosForm({ ...posForm, unit: e.target.value })}
                  className="border border-[#212120]/25 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step={1000}
                  placeholder="Harga"
                  value={posForm.price}
                  onChange={(e) => setPosForm({ ...posForm, price: Number(e.target.value) })}
                  className="border border-[#212120]/25 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  placeholder="Stok Awal"
                  value={posForm.stock}
                  onChange={(e) => setPosForm({ ...posForm, stock: Number(e.target.value) })}
                  className="border border-[#212120]/25 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="col-span-2 bg-[#212120] py-2 text-xs font-bold text-[#E0FF4F]"
                >
                  + Tambah Produk Kantin
                </button>
              </form>
            </div>

            {/* Manajemen Staf/Kasir (Hard Limit) & Riwayat Shift */}
            <div className="space-y-6 lg:col-span-6">
              <div className="border border-[#212120]/15 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#212120]">
                    Manajemen Staf &amp; Kasir
                  </h2>
                  <span className="text-xs font-bold text-[#4F4F4E]">
                    {workspace.staff.filter((s) => s.active).length} /{' '}
                    {workspace.plan.maxStaff ?? '∞'} akun
                  </span>
                </div>
                <div className="mt-3 space-y-2">
                  {workspace.staff
                    .filter((s) => s.active)
                    .map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between border border-[#212120]/15 px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <div className="font-bold text-[#212120]">
                            {s.name}{' '}
                            <span className="ml-1 bg-[#EFF0EC] px-2 py-0.5 text-xs uppercase text-[#4F4F4E]">
                              {s.role}
                            </span>
                          </div>
                          <div className="text-xs text-[#4F4F4E]">
                            {s.email} · {s.shift}
                          </div>
                        </div>
                        {s.role !== 'owner' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveStaff(s.id)}
                            className="text-xs font-semibold text-red-700 hover:underline"
                          >
                            Nonaktifkan
                          </button>
                        )}
                      </div>
                    ))}
                </div>
                <form onSubmit={handleAddStaff} className="mt-4 grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Nama Kasir"
                    value={staffForm.name}
                    onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                    className="border border-[#212120]/25 px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email Gmail Kasir"
                    value={staffForm.email}
                    onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                    className="border border-[#212120]/25 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Jadwal Shift"
                    value={staffForm.shift}
                    onChange={(e) => setStaffForm({ ...staffForm, shift: e.target.value })}
                    className="col-span-2 border border-[#212120]/25 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="col-span-2 bg-[#212120] py-2 text-xs font-bold text-[#E0FF4F]"
                  >
                    + Tambah Akun Kasir (Cek Hard Limit)
                  </button>
                </form>
              </div>

              {/* Riwayat Tutup Shift Kasir */}
              <div className="border border-[#212120]/15 bg-white p-5">
                <h2 className="text-base font-bold text-[#212120]">
                  Riwayat Tutup Shift Kasir
                </h2>
                <div className="mt-3 space-y-2">
                  {(workspace.shifts || []).length === 0 ? (
                    <p className="text-xs text-[#4F4F4E]">Belum ada rekap tutup shift.</p>
                  ) : (
                    workspace.shifts.map((sh) => (
                      <div
                        key={sh.id}
                        className="border border-[#212120]/15 bg-[#FAFAFA] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-bold text-[#212120]">
                          <span>
                            {sh.shiftLabel} · {sh.cashierName}
                          </span>
                          <span className="tabular-nums text-[#00434A]">
                            {formatRp(sh.totalRevenue)}
                          </span>
                        </div>
                        <div className="mt-1 text-[#4F4F4E]">
                          {sh.date} · Tunai {formatRp(sh.cashTotal)} · Transfer{' '}
                          {formatRp(sh.transferTotal)} · QRIS {formatRp(sh.qrisTotal)}
                        </div>
                        {sh.notes && <div className="mt-1 italic text-[#4F4F4E]">“{sh.notes}”</div>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HYBRID PAYMENTS & PAYOUTS */}
      {tab === 'payments' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Mode A: Manual + Static QRIS */}
          <div className="rounded-none border border-[#212120]/15 bg-white p-5 lg:col-span-6">
            <div className="text-xs font-semibold text-emerald-700">
              Mode A · Aktif Instan Tanpa KYC
            </div>
            <h2 className="mt-1 text-base font-bold text-[#212120]">
              Transfer Bank Manual & QRIS Statis GOR
            </h2>
            <p className="mt-1 text-xs text-[#4F4F4E]">
              Dana langsung masuk ke rekening GOR Anda dengan Rp0 potongan gateway. Kasir cukup klik Approve pada matriks.
            </p>

            <form onSubmit={handleSaveBank} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#212120]">Nama Bank</label>
                <input
                  type="text"
                  value={bankForm.bankName}
                  onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                  className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#212120]">Nomor Rekening</label>
                <input
                  type="text"
                  value={bankForm.accountNumber}
                  onChange={(e) =>
                    setBankForm({ ...bankForm, accountNumber: e.target.value })
                  }
                  className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 font-sans text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#212120]">Atas Nama</label>
                <input
                  type="text"
                  value={bankForm.accountHolder}
                  onChange={(e) =>
                    setBankForm({ ...bankForm, accountHolder: e.target.value })
                  }
                  className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-none bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F]"
              >
                Simpan Rekening GOR
              </button>
            </form>

            {/* Upload Gambar QRIS Statis Milik GOR (PRD §5 Mode A) */}
            <div className="mt-5 border-t border-[#212120]/15 pt-4">
              <div className="text-xs font-bold text-[#212120]">
                Gambar QRIS Statis GOR (Opsional)
              </div>
              <p className="mt-1 text-xs text-[#4F4F4E]">
                Unggah gambar QRIS Statis milik GOR agar pemain dapat langsung memindai saat checkout Mode A.
              </p>
              <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 border border-[#212120]/25 bg-[#EFF0EC] px-3.5 py-2 text-xs font-bold text-[#212120] hover:bg-[#E0FF4F]">
                Unggah Gambar QRIS Statis
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleStaticQrisUpload(e.target.files?.[0] || null)}
                />
              </label>
              {workspace.paymentSettings.staticQrisUrl && (
                <div className="mt-3">
                  <img
                    src={workspace.paymentSettings.staticQrisUrl}
                    alt="QRIS Statis GOR"
                    className="max-h-40 border border-[#212120]/20 bg-white p-2 object-contain"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Mode B: Dynamic QRIS Sub-Account & Payouts */}
          <div className="rounded-none border border-[#212120]/15 bg-white p-5 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-blue-700">
                  Mode B · Sub-Account Payment Gateway Berlisensi BI
                </div>
                <h2 className="mt-1 text-base font-bold text-[#212120]">
                  QRIS Dinamis Otomatis & Pencairan Dana
                </h2>
              </div>
              <span className="font-sans text-xs font-bold text-[#4F4F4E]">
                KYC: {workspace.paymentSettings.kycStatus}
              </span>
            </div>

            {workspace.paymentSettings.kycStatus !== 'verified' ? (
              <div className="mt-4 rounded-none border border-[#212120]/15 bg-[#FAFAFA] p-4">
                <p className="text-xs text-[#4F4F4E]">
                  Untuk mengaktifkan verifikasi otomatis QRIS Dinamis tanpa mencampur dana platform (sesuai regulasi PJP Bank Indonesia), ajukan aktivasi Sub-Account dengan KTP/NPWP pemilik GOR.
                </p>
                <button
                  type="button"
                  disabled={workspace.paymentSettings.kycStatus === 'pending'}
                  onClick={handleSubmitKyc}
                  className="mt-3 rounded-none bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F] disabled:opacity-50"
                >
                  {workspace.paymentSettings.kycStatus === 'pending'
                    ? 'Menunggu Verifikasi Super Admin...'
                    : 'Ajukan KYC Sub-Account QRIS'}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-none border border-emerald-200 bg-emerald-50 p-4">
                  <div className="text-xs font-semibold text-emerald-800">
                    Saldo Sub-Account ({workspace.paymentSettings.pgSubaccountId})
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-emerald-950">
                    {formatRp(workspace.paymentSettings.pgBalance)}
                  </div>
                  <div className="mt-1 text-xs text-emerald-800">
                    GOR terima bersih 100% · Biaya layanan Rp
                    {workspace.paymentSettings.convenienceFee.toLocaleString('id-ID')}{' '}
                    ditanggung pemain
                  </div>
                </div>

                <form onSubmit={handlePayout} className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="text-xs font-semibold text-[#212120]">
                      Nominal Tarik Saldo ke Rekening Terdaftar
                    </label>
                    <input
                      type="number"
                      min={50000}
                      step={50000}
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(Number(e.target.value) || 0)}
                      className="mt-1 w-full rounded-none border border-[#212120]/25 px-3 py-2 font-sans text-sm tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-none bg-[#212120] px-4 py-2.5 text-xs font-bold text-[#E0FF4F]"
                  >
                    <CreditCard className="h-4 w-4" />
                    Tarik Saldo
                  </button>
                </form>

                {workspace.payouts.length > 0 && (
                  <div className="border-t border-[#212120]/15 pt-3">
                    <div className="text-xs font-bold text-[#212120]">
                      Riwayat Pencairan Dana
                    </div>
                    <div className="mt-2 divide-y divide-slate-100 text-xs">
                      {workspace.payouts.map((po) => (
                        <div
                          key={po.id}
                          className="flex items-center justify-between py-2"
                        >
                          <div>
                            <div className="font-semibold text-[#212120]">
                              {po.bankName} {po.accountNumber}
                            </div>
                            <div className="font-display text-xs text-[#4F4F4E]">
                              {po.pgPayoutId}
                            </div>
                          </div>
                          <div className="text-right font-sans font-bold tabular-nums text-emerald-700">
                            {formatRp(po.amount)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PARTNER ADS & COURT TV SCREEN TOKENS */}
      {tab === 'ads' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-none border border-[#212120]/15 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#212120]">
                  Slot Iklan Mitra TV ({workspace.ads.length} /{' '}
                  {workspace.plan.maxAds === null ? '∞' : workspace.plan.maxAds})
                </h2>
                <span className="text-xs text-[#4F4F4E]">Monetisasi GOR</span>
              </div>

              <div className="mt-4 space-y-3">
                {workspace.ads.map((ad) => (
                  <div
                    key={ad.id}
                    className="flex items-center gap-3 rounded-none border border-[#212120]/15 p-3"
                  >
                    <img
                      src={ad.mediaUrl}
                      alt={ad.partnerName}
                      referrerPolicy="no-referrer"
                      className="h-14 w-24 shrink-0 rounded-none object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-emerald-700">
                        {ad.partnerName}
                      </div>
                      <div className="truncate text-sm font-bold text-[#212120]">
                        {ad.headline}
                      </div>
                      <div className="truncate text-xs text-[#4F4F4E]">
                        {ad.subtext}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleCreateAd}
                className="mt-4 space-y-2.5 border-t border-[#212120]/15 pt-4"
              >
                <div className="text-xs font-bold text-[#212120]">
                  Tambah Materi Iklan Mitra Baru
                </div>
                <input
                  type="text"
                  required
                  placeholder="Nama Mitra (misal: Toko Raket Jaya)"
                  value={adForm.partnerName}
                  onChange={(e) =>
                    setAdForm({ ...adForm, partnerName: e.target.value })
                  }
                  className="w-full rounded-none border border-[#212120]/25 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Headline Promo di Layar TV"
                  value={adForm.headline}
                  onChange={(e) =>
                    setAdForm({ ...adForm, headline: e.target.value })
                  }
                  className="w-full rounded-none border border-[#212120]/25 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Keterangan singkat"
                  value={adForm.subtext}
                  onChange={(e) =>
                    setAdForm({ ...adForm, subtext: e.target.value })
                  }
                  className="w-full rounded-none border border-[#212120]/25 px-3 py-2 text-xs"
                />
                <select
                  value={adForm.mediaUrl}
                  onChange={(e) =>
                    setAdForm({ ...adForm, mediaUrl: e.target.value })
                  }
                  className="w-full rounded-none border border-[#212120]/25 bg-white px-3 py-2 text-xs"
                >
                  <option value="/src/assets/images/ad_banner_shuttle_1796457434148.jpg">
                    Visual Studio Shuttlecock & Raket
                  </option>
                  <option value="/src/assets/images/ad_banner_isotonic_1796457433546.jpg">
                    Visual Minuman Isotonik & Handuk Lapangan
                  </option>
                </select>
                <button
                  type="submit"
                  className="rounded-none bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F]"
                >
                  Simpan & Tayangkan Iklan
                </button>
              </form>
            </div>
          </div>

          <div className="rounded-none border border-[#212120]/15 bg-white p-5 lg:col-span-6">
            <h2 className="text-base font-bold text-[#212120]">
              Token Perangkat Screen TV Per Lapangan
            </h2>
            <p className="mt-1 text-xs text-[#4F4F4E]">
              Akses read-only tanpa login akun untuk Android TV / STB. Token terikat pada 1 lapangan dan dapat dicabut kapan saja.
            </p>

            <div className="mt-4 divide-y divide-slate-100">
              {workspace.screens.map((scr) => {
                const court = workspace.courts.find((c) => c.id === scr.courtId);
                if (!court) return null;
                return (
                  <div
                    key={scr.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#212120]">
                        {court.name} ({court.code})
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-display text-xs text-[#4F4F4E]">
                        <KeyRound className="h-3 w-3" />
                        {scr.deviceToken}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateScreen(workspace.tenant.id, scr.id, {
                            revokeToken: true,
                          });
                          await loadAll();
                          flash(`Token TV ${court.name} diperbarui.`);
                        }}
                        className="inline-flex items-center gap-1 rounded-none border border-[#212120]/25 px-2.5 py-1.5 text-xs font-semibold text-[#212120] hover:bg-[#FAFAFA]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCourtScreen(
                            workspace.tenant.slug,
                            court.code,
                            scr.deviceToken
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-none bg-[#212120] px-3 py-1.5 text-xs font-bold text-[#E0FF4F]"
                      >
                        <MonitorPlay className="h-3.5 w-3.5" />
                        Buka TV
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: VOUCHERS, TENANT-ISOLATED CRM MINI & AUDIT LOG */}
      {tab === 'crm_vouchers' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-none border border-[#212120]/15 bg-white p-5 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#212120]">
              <Tag className="h-4 w-4" />
              Program Voucher & Promo Jam Sepi
            </h2>

            <div className="mt-3 divide-y divide-slate-100">
              {workspace.vouchers.map((v) => (
                <div key={v.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-sans font-bold text-[#212120]">{v.code}</div>
                    <div className="text-[#4F4F4E]">{v.title}</div>
                  </div>
                  <div className="font-sans font-bold text-emerald-700">
                    {v.discountType === 'percent'
                      ? `${v.discountValue}%`
                      : formatRp(v.discountValue)}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleCreateVoucher}
              className="mt-4 space-y-2.5 border-t border-[#212120]/15 pt-4"
            >
              <div className="text-xs font-bold text-[#212120]">Buat Kode Voucher Baru</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Kode (SIANG15)"
                  value={voucherForm.code}
                  onChange={(e) =>
                    setVoucherForm({ ...voucherForm, code: e.target.value.toUpperCase() })
                  }
                  className="rounded-none border border-[#212120]/25 px-3 py-2 font-sans text-xs"
                />
                <input
                  type="number"
                  required
                  value={voucherForm.discountValue}
                  onChange={(e) =>
                    setVoucherForm({
                      ...voucherForm,
                      discountValue: Number(e.target.value) || 10,
                    })
                  }
                  className="rounded-none border border-[#212120]/25 px-3 py-2 font-sans text-xs"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Judul promo (misal: Diskon Weekday Pagi)"
                value={voucherForm.title}
                onChange={(e) =>
                  setVoucherForm({ ...voucherForm, title: e.target.value })
                }
                className="w-full rounded-none border border-[#212120]/25 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={voucherForm.discountType}
                  onChange={(e) =>
                    setVoucherForm({
                      ...voucherForm,
                      discountType: e.target.value as 'percent' | 'fixed',
                    })
                  }
                  className="rounded-none border border-[#212120]/25 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="percent">Persentase (%)</option>
                  <option value="fixed">Nominal Potongan (Rp)</option>
                </select>
                <select
                  value={voucherForm.validDays}
                  onChange={(e) =>
                    setVoucherForm({
                      ...voucherForm,
                      validDays: e.target.value as 'all' | 'weekday' | 'weekend',
                    })
                  }
                  className="rounded-none border border-[#212120]/25 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="weekday">Khusus Weekday</option>
                  <option value="weekend">Khusus Weekend</option>
                  <option value="all">Semua Hari</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full rounded-none bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F]"
              >
                Aktifkan Voucher
              </button>
            </form>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {/* CRM Mini Pelanggan Loyal */}
            <div className="rounded-none border border-[#212120]/15 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#212120]">
                  <Users className="h-4 w-4" />
                  CRM Mini — Pelanggan Loyal {workspace.tenant.name}
                </h2>
                <span className="text-xs text-[#4F4F4E]">Hanya data di GOR ini</span>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#212120]/15 text-[#4F4F4E]">
                      <th className="py-2 font-semibold">Pemain</th>
                      <th className="py-2 font-semibold">Kunjungan</th>
                      <th className="py-2 text-right font-semibold">Total Transaksi</th>
                      <th className="py-2 text-right font-semibold">Main Terakhir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workspace.loyalCustomers.map((c) => (
                      <tr key={`${c.customerName}-${c.customerPhone}`}>
                        <td className="py-2.5">
                          <div className="font-bold text-[#212120]">{c.customerName}</div>
                          <div className="text-xs text-[#4F4F4E]">
                            {c.email || c.customerPhone || 'Walk-in'}
                          </div>
                        </td>
                        <td className="py-2.5 font-sans font-bold tabular-nums text-emerald-700">
                          {c.visits}x
                        </td>
                        <td className="py-2.5 text-right font-sans font-semibold tabular-nums text-[#212120]">
                          {formatRp(c.totalSpent)}
                        </td>
                        <td className="py-2.5 text-right font-display text-[#4F4F4E]">
                          {c.lastPlayed}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Audit Log */}
            <div className="rounded-none border border-[#212120]/15 bg-white p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#212120]">
                <ShieldCheck className="h-4 w-4" />
                Audit Log Operasional & Keuangan
              </h2>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {workspace.auditLogs.slice(0, 8).map((log) => (
                  <div key={log.id} className="flex items-start justify-between gap-4 py-2.5">
                    <div>
                      <span className="font-bold text-[#212120]">{log.actorName}</span>{' '}
                      <span className="text-[#4F4F4E]">— {log.detail}</span>
                    </div>
                    <span className="shrink-0 font-display text-xs text-slate-400">
                      {new Date(log.createdAt).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SUPER ADMIN PLATFORM */}
      {tab === 'super_admin' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-none border border-[#212120]/15 bg-white p-4">
              <div className="text-xs text-[#4F4F4E]">Total Tenant GOR Aktif</div>
              <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-[#212120]">
                {superOverview.stats.totalTenants}
              </div>
            </div>
            <div className="rounded-none border border-[#212120]/15 bg-white p-4">
              <div className="text-xs text-[#4F4F4E]">MRR Langganan SaaS</div>
              <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-emerald-700">
                {formatRp(superOverview.stats.mrr)}
              </div>
            </div>
            <div className="rounded-none border border-[#212120]/15 bg-white p-4">
              <div className="text-xs text-[#4F4F4E]">GMV QRIS Dinamis</div>
              <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-[#212120]">
                {formatRp(superOverview.stats.totalPgGmv)}
              </div>
            </div>
            <div className="rounded-none border border-[#212120]/15 bg-white p-4">
              <div className="text-xs text-[#4F4F4E]">Antrean Verifikasi KYC</div>
              <div className="mt-1 font-display text-2xl font-extrabold tabular-nums text-amber-700">
                {superOverview.stats.pendingKycCount}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-none border border-[#212120]/15 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                  <th className="px-4 py-3 font-semibold">Tenant GOR</th>
                  <th className="px-4 py-3 font-semibold">Paket</th>
                  <th className="px-4 py-3 font-semibold">Lapangan</th>
                  <th className="px-4 py-3 font-semibold">Status KYC QRIS</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi Verifikasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {superOverview.tenantSummaries.map((item) => (
                  <tr key={item.tenant.id}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#212120]">{item.tenant.name}</div>
                      <div className="text-[#4F4F4E]">
                        {item.tenant.city} · /{item.tenant.slug}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#212120]">
                      {item.plan.name} ({formatRp(item.plan.priceMonthly)})
                    </td>
                    <td className="px-4 py-3 font-sans tabular-nums text-[#212120]">
                      {item.courtsCount} / {item.plan.maxCourts ?? '∞'}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {item.paymentSettings.kycStatus === 'verified' ? (
                        <span className="text-emerald-700">Terverifikasi (Aktif)</span>
                      ) : item.paymentSettings.kycStatus === 'pending' ? (
                        <span className="text-amber-700">Menunggu Review</span>
                      ) : (
                        <span className="text-[#4F4F4E]">Mode Manual Saja</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.paymentSettings.kycStatus === 'pending' ? (
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleVerifyKyc(item.tenant.id, true)}
                            className="inline-flex items-center gap-1 rounded-none bg-emerald-700 px-3 py-1.5 font-bold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Setujui KYC
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerifyKyc(item.tenant.id, false)}
                            className="rounded-none border border-[#212120]/25 px-3 py-1.5 font-semibold text-[#212120]"
                          >
                            Tolak
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
};

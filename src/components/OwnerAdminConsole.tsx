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

interface OwnerAdminConsoleProps {
  selectedTenantId: string;
  onSelectTenantId: (id: string) => void;
  onOpenCourtScreen: (slug: string, courtCode: string, token: string) => void;
}

type ConsoleTab = 'courts' | 'payments' | 'ads' | 'crm_vouchers' | 'super_admin';

export const OwnerAdminConsole: React.FC<OwnerAdminConsoleProps> = ({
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

  if (!workspace || !superOverview) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {/* Header & Tenant Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Konsol Owner GOR & Super Admin
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Isolasi data ketat per tenant · Kuota lapangan & iklan dikendalikan otomatis oleh paket langganan
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-slate-400" />
          <select
            value={selectedTenantId}
            onChange={(e) => onSelectTenantId(e.target.value)}
            aria-label="Pilih Tenant GOR"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} — Paket {t.planName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="mt-5 flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/70 p-1">
        {[
          { id: 'courts', label: 'Lapangan & Langganan' },
          { id: 'payments', label: 'Pembayaran Hybrid & Payout' },
          { id: 'ads', label: 'Iklan Mitra & TV Screen' },
          { id: 'crm_vouchers', label: 'Voucher, CRM & Audit Log' },
          {
            id: 'super_admin',
            label: `Super Admin Platform (${superOverview.stats.pendingKycCount} KYC)`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as ConsoleTab)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
              tab === t.id
                ? 'bg-[#0B1915] text-[#C5F82A]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {message && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
          {message}
        </div>
      )}

      {/* Hard Limit Enforcement Upgrade Banner (PRD §6) */}
      {limitAlert && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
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
                className="whitespace-nowrap rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-bold text-[#C5F82A]"
              >
                Upgrade Growth (Rp50.000/bln)
              </button>
            )}
            <button
              type="button"
              onClick={() => handleUpgrade('pro')}
              className="whitespace-nowrap rounded-lg border border-[#0B1915] bg-white px-4 py-2 text-xs font-bold text-[#0B1915]"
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
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Daftar Lapangan ({workspace.courts.filter((c) => c.status === 'active').length} /{' '}
                  {workspace.plan.maxCourts === null ? '∞' : workspace.plan.maxCourts} aktif)
                </h2>
                <span className="text-xs text-slate-500">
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
                      <div className="text-sm font-bold text-slate-900">
                        {c.name}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          ({c.code})
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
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
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {c.status === 'active' ? 'Set Perbaikan' : 'Aktifkan'}
                    </button>
                  </div>
                ))}
              </div>

              {/* Add Court Form (triggers Hard Limit on Starter with 2 courts!) */}
              <form
                onSubmit={handleAddCourt}
                className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-4"
              >
                <div className="flex-1 min-w-[160px]">
                  <label className="text-xs font-semibold text-slate-700">
                    Nama Lapangan Baru
                  </label>
                  <input
                    type="text"
                    value={newCourtName}
                    onChange={(e) => setNewCourtName(e.target.value)}
                    placeholder={`Lapangan ${workspace.courts.length + 1}`}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Jenis Lantai
                  </label>
                  <select
                    value={newCourtFloor}
                    onChange={(e) =>
                      setNewCourtFloor(e.target.value as 'vinyl' | 'wood' | 'cement')
                    }
                    className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="vinyl">Karpet Vinyl</option>
                    <option value="wood">Lantai Kayu</option>
                    <option value="cement">Lantai Semen</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-bold text-[#C5F82A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Lapangan
                </button>
              </form>
            </div>
          </div>

          {/* Subscription Plan Self-Service Upgrade */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold text-slate-900">
                Status Langganan SaaS
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Aktif hingga <span className="font-mono">{workspace.tenant.subscriptionExpiresAt}</span>
              </p>

              <div className="mt-4 space-y-3">
                {superOverview.plans.map((plan) => {
                  const isCurrent = plan.id === workspace.plan.id;
                  return (
                    <div
                      key={plan.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-4 ${
                        isCurrent
                          ? 'border-[#0B1915] bg-[#0B1915] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-extrabold">
                          {plan.name}{' '}
                          <span className="font-mono font-semibold tabular-nums">
                            · {formatRp(plan.priceMonthly)}/bln
                          </span>
                        </div>
                        <div
                          className={`mt-0.5 text-xs ${
                            isCurrent ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          Maks. {plan.maxCourts ?? 'Unlimited'} lapangan · {plan.maxAds ?? 'Unlimited'} iklan TV
                        </div>
                      </div>
                      {isCurrent ? (
                        <span className="text-xs font-bold text-[#C5F82A]">Aktif</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleUpgrade(plan.id)}
                          className="shrink-0 rounded-lg bg-[#0B1915] px-3 py-1.5 text-xs font-bold text-[#C5F82A]"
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

      {/* TAB 2: HYBRID PAYMENTS & PAYOUTS */}
      {tab === 'payments' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Mode A: Manual + Static QRIS */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <div className="text-xs font-semibold text-emerald-700">
              Mode A · Aktif Instan Tanpa KYC
            </div>
            <h2 className="mt-1 text-base font-bold text-slate-900">
              Transfer Bank Manual & QRIS Statis GOR
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Dana langsung masuk ke rekening GOR Anda dengan Rp0 potongan gateway. Kasir cukup klik Approve pada matriks.
            </p>

            <form onSubmit={handleSaveBank} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Nama Bank</label>
                <input
                  type="text"
                  value={bankForm.bankName}
                  onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Nomor Rekening</label>
                <input
                  type="text"
                  value={bankForm.accountNumber}
                  onChange={(e) =>
                    setBankForm({ ...bankForm, accountNumber: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Atas Nama</label>
                <input
                  type="text"
                  value={bankForm.accountHolder}
                  onChange={(e) =>
                    setBankForm({ ...bankForm, accountHolder: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-bold text-[#C5F82A]"
              >
                Simpan Rekening GOR
              </button>
            </form>
          </div>

          {/* Mode B: Dynamic QRIS Sub-Account & Payouts */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-blue-700">
                  Mode B · Sub-Account Payment Gateway Berlisensi BI
                </div>
                <h2 className="mt-1 text-base font-bold text-slate-900">
                  QRIS Dinamis Otomatis & Pencairan Dana
                </h2>
              </div>
              <span className="font-mono text-xs font-bold text-slate-600">
                KYC: {workspace.paymentSettings.kycStatus}
              </span>
            </div>

            {workspace.paymentSettings.kycStatus !== 'verified' ? (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-600">
                  Untuk mengaktifkan verifikasi otomatis QRIS Dinamis tanpa mencampur dana platform (sesuai regulasi PJP Bank Indonesia), ajukan aktivasi Sub-Account dengan KTP/NPWP pemilik GOR.
                </p>
                <button
                  type="button"
                  disabled={workspace.paymentSettings.kycStatus === 'pending'}
                  onClick={handleSubmitKyc}
                  className="mt-3 rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-bold text-[#C5F82A] disabled:opacity-50"
                >
                  {workspace.paymentSettings.kycStatus === 'pending'
                    ? 'Menunggu Verifikasi Super Admin...'
                    : 'Ajukan KYC Sub-Account QRIS'}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="text-xs font-semibold text-emerald-800">
                    Saldo Sub-Account ({workspace.paymentSettings.pgSubaccountId})
                  </div>
                  <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-emerald-950">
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
                    <label className="text-xs font-semibold text-slate-700">
                      Nominal Tarik Saldo ke Rekening Terdaftar
                    </label>
                    <input
                      type="number"
                      min={50000}
                      step={50000}
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(Number(e.target.value) || 0)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1915] px-4 py-2.5 text-xs font-bold text-[#C5F82A]"
                  >
                    <CreditCard className="h-4 w-4" />
                    Tarik Saldo
                  </button>
                </form>

                {workspace.payouts.length > 0 && (
                  <div className="border-t border-slate-200 pt-3">
                    <div className="text-xs font-bold text-slate-700">
                      Riwayat Pencairan Dana
                    </div>
                    <div className="mt-2 divide-y divide-slate-100 text-xs">
                      {workspace.payouts.map((po) => (
                        <div
                          key={po.id}
                          className="flex items-center justify-between py-2"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">
                              {po.bankName} {po.accountNumber}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {po.pgPayoutId}
                            </div>
                          </div>
                          <div className="text-right font-mono font-bold tabular-nums text-emerald-700">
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
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Slot Iklan Mitra TV ({workspace.ads.length} /{' '}
                  {workspace.plan.maxAds === null ? '∞' : workspace.plan.maxAds})
                </h2>
                <span className="text-xs text-slate-500">Monetisasi GOR</span>
              </div>

              <div className="mt-4 space-y-3">
                {workspace.ads.map((ad) => (
                  <div
                    key={ad.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"
                  >
                    <img
                      src={ad.mediaUrl}
                      alt={ad.partnerName}
                      referrerPolicy="no-referrer"
                      className="h-14 w-24 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-emerald-700">
                        {ad.partnerName}
                      </div>
                      <div className="truncate text-sm font-bold text-slate-900">
                        {ad.headline}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {ad.subtext}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleCreateAd}
                className="mt-4 space-y-2.5 border-t border-slate-200 pt-4"
              >
                <div className="text-xs font-bold text-slate-900">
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Headline Promo di Layar TV"
                  value={adForm.headline}
                  onChange={(e) =>
                    setAdForm({ ...adForm, headline: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Keterangan singkat"
                  value={adForm.subtext}
                  onChange={(e) =>
                    setAdForm({ ...adForm, subtext: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <select
                  value={adForm.mediaUrl}
                  onChange={(e) =>
                    setAdForm({ ...adForm, mediaUrl: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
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
                  className="rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-bold text-[#C5F82A]"
                >
                  Simpan & Tayangkan Iklan
                </button>
              </form>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <h2 className="text-base font-bold text-slate-900">
              Token Perangkat Screen TV Per Lapangan
            </h2>
            <p className="mt-1 text-xs text-slate-500">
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
                      <div className="text-sm font-bold text-slate-900">
                        {court.name} ({court.code})
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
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
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0B1915] px-3 py-1.5 text-xs font-bold text-[#C5F82A]"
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
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Tag className="h-4 w-4" />
              Program Voucher & Promo Jam Sepi
            </h2>

            <div className="mt-3 divide-y divide-slate-100">
              {workspace.vouchers.map((v) => (
                <div key={v.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-mono font-bold text-slate-900">{v.code}</div>
                    <div className="text-slate-500">{v.title}</div>
                  </div>
                  <div className="font-mono font-bold text-emerald-700">
                    {v.discountType === 'percent'
                      ? `${v.discountValue}%`
                      : formatRp(v.discountValue)}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleCreateVoucher}
              className="mt-4 space-y-2.5 border-t border-slate-200 pt-4"
            >
              <div className="text-xs font-bold text-slate-900">Buat Kode Voucher Baru</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Kode (SIANG15)"
                  value={voucherForm.code}
                  onChange={(e) =>
                    setVoucherForm({ ...voucherForm, code: e.target.value.toUpperCase() })
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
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
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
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
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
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
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="weekday">Khusus Weekday</option>
                  <option value="weekend">Khusus Weekend</option>
                  <option value="all">Semua Hari</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#0B1915] px-4 py-2 text-xs font-bold text-[#C5F82A]"
              >
                Aktifkan Voucher
              </button>
            </form>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {/* CRM Mini Pelanggan Loyal */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Users className="h-4 w-4" />
                  CRM Mini — Pelanggan Loyal {workspace.tenant.name}
                </h2>
                <span className="text-xs text-slate-500">Hanya data di GOR ini</span>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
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
                          <div className="font-bold text-slate-900">{c.customerName}</div>
                          <div className="text-[11px] text-slate-500">
                            {c.email || c.customerPhone || 'Walk-in'}
                          </div>
                        </td>
                        <td className="py-2.5 font-mono font-bold tabular-nums text-emerald-700">
                          {c.visits}x
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatRp(c.totalSpent)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-slate-500">
                          {c.lastPlayed}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Audit Log */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <ShieldCheck className="h-4 w-4" />
                Audit Log Operasional & Keuangan
              </h2>
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {workspace.auditLogs.slice(0, 8).map((log) => (
                  <div key={log.id} className="flex items-start justify-between gap-4 py-2.5">
                    <div>
                      <span className="font-bold text-slate-900">{log.actorName}</span>{' '}
                      <span className="text-slate-600">— {log.detail}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-slate-400">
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
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Tenant GOR Aktif</div>
              <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-slate-900">
                {superOverview.stats.totalTenants}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">MRR Langganan SaaS</div>
              <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-emerald-700">
                {formatRp(superOverview.stats.mrr)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">GMV QRIS Dinamis</div>
              <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-slate-900">
                {formatRp(superOverview.stats.totalPgGmv)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Antrean Verifikasi KYC</div>
              <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-amber-700">
                {superOverview.stats.pendingKycCount}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-[#0B1915] text-white">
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
                      <div className="font-bold text-slate-900">{item.tenant.name}</div>
                      <div className="text-slate-500">
                        {item.tenant.city} · /{item.tenant.slug}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {item.plan.name} ({formatRp(item.plan.priceMonthly)})
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                      {item.courtsCount} / {item.plan.maxCourts ?? '∞'}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {item.paymentSettings.kycStatus === 'verified' ? (
                        <span className="text-emerald-700">Terverifikasi (Aktif)</span>
                      ) : item.paymentSettings.kycStatus === 'pending' ? (
                        <span className="text-amber-700">Menunggu Review</span>
                      ) : (
                        <span className="text-slate-500">Mode Manual Saja</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.paymentSettings.kycStatus === 'pending' ? (
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleVerifyKyc(item.tenant.id, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Setujui KYC
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerifyKyc(item.tenant.id, false)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700"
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
  );
};

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MonitorPlay,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Users,
} from 'lucide-react';
import { api, floorTypeLabel, formatHourRange, formatRp } from '../lib/api';
import { ConfirmDialog, type ConfirmDialogState } from './ConfirmDialog';
import type { Player, SubscriptionPlan } from '../types';

interface OwnerAdminConsoleProps {
  currentUser?: Player | null;
  selectedTenantId: string;
  onSelectTenantId: (id: string) => void;
  onOpenCourtScreen: (slug: string, courtCode: string, token: string) => void;
}

type ConsoleTab =
  | 'profile'
  | 'courts'
  | 'pos'
  | 'staff'
  | 'reports'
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
  const [saSubTab, setSaSubTab] = useState<
    'reports' | 'tenants' | 'users' | 'payments' | 'history'
  >('reports');
  const todayIsoLocal = new Date().toISOString().slice(0, 10);
  const [saReportMode, setSaReportMode] = useState<'daily' | 'monthly' | 'range'>('monthly');
  const [saReportDate, setSaReportDate] = useState(todayIsoLocal);
  const [saReportMonth, setSaReportMonth] = useState(todayIsoLocal.slice(0, 7));
  const [saReportStart, setSaReportStart] = useState(`${todayIsoLocal.slice(0, 7)}-01`);
  const [saReportEnd, setSaReportEnd] = useState(todayIsoLocal);
  const [saBillingFilter, setSaBillingFilter] = useState<
    'all' | 'overdue' | 'expiring_soon' | 'active' | 'suspended'
  >('all');
  const [saReportSearch, setSaReportSearch] = useState('');
  const [saReport, setSaReport] = useState<Awaited<
    ReturnType<typeof api.getSuperAdminReports>
  > | null>(null);
  const [saReportLoading, setSaReportLoading] = useState(false);
  const [saUserSearch, setSaUserSearch] = useState('');
  const [saRoleFilter, setSaRoleFilter] = useState<string>('all');
  const [saTenantFilter, setSaTenantFilter] = useState<string>('all');
  const [saNewUserForm, setSaNewUserForm] = useState({
    name: '',
    email: '',
    phoneWa: '',
    password: '',
    role: 'cashier' as 'player' | 'cashier' | 'owner' | 'super_admin',
    tenantId: '',
  });
  const [saAddUserOpen, setSaAddUserOpen] = useState(false);
  const [historyCourtFilter, setHistoryCourtFilter] = useState<string>('all');
  const [tenants, setTenants] = useState<Array<{ id: string; name: string; planName: string }>>([]);
  const [workspace, setWorkspace] = useState<Awaited<
    ReturnType<typeof api.getTenantWorkspace>
  > | null>(null);
  const [superOverview, setSuperOverview] = useState<Awaited<
    ReturnType<typeof api.getSuperAdminOverview>
  > | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [reportData, setReportData] = useState<Awaited<
    ReturnType<typeof api.getTenantReports>
  > | null>(null);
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
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [limitAlert, setLimitAlert] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState<string | null>(null);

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
    category: 'shuttlecock',
    unit: 'slop',
    buyPrice: 90000,
    price: 115000,
    stock: 20,
  });
  const [editingPosId, setEditingPosId] = useState<string | null>(null);
  const [customPosCategories, setCustomPosCategories] = useState<string[]>([]);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    role: 'cashier' as 'owner' | 'cashier',
    shift: 'Shift Sore (15:00–23:00)',
    password: '',
  });
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffSaving, setStaffSaving] = useState(false);
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [staffPasswordCopied, setStaffPasswordCopied] = useState(false);
  const [staffAlert, setStaffAlert] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const generateAutoPassword = () => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghjkmnpqrstuvwxyz';
    const digits = '23456789';
    const symbols = '@#$!';
    const all = upper + lower + digits;
    let pw =
      upper[Math.floor(Math.random() * upper.length)] +
      lower[Math.floor(Math.random() * lower.length)] +
      digits[Math.floor(Math.random() * digits.length)] +
      symbols[Math.floor(Math.random() * symbols.length)];
    for (let i = 0; i < 6; i++) {
      pw += all[Math.floor(Math.random() * all.length)];
    }
    setStaffForm((prev) => ({ ...prev, password: pw }));
    setShowStaffPassword(true);
    setStaffPasswordCopied(false);
  };

  const handleCopyStaffPassword = () => {
    if (!staffForm.password) return;
    navigator.clipboard?.writeText(staffForm.password).catch(() => {});
    setStaffPasswordCopied(true);
    setTimeout(() => setStaffPasswordCopied(false), 2000);
  };

  const flash = (msg: string, type: 'success' | 'error' = 'success') => {
    setMessage({ type, text: msg });
    setTimeout(() => setMessage((prev) => (prev?.text === msg ? null : prev)), 5000);
  };

  const flashError = (err: unknown, fallback = 'Terjadi kesalahan saat memproses data.') => {
    const msg = err instanceof Error && err.message ? err.message : fallback;
    flash(msg, 'error');
  };

  const isSuperAdminOrDemo = !currentUser || currentUser.role === 'super_admin';
  const isTenantLocked = currentUser?.role === 'owner' && Boolean(currentUser.tenantId);
  const effectiveTenantId = isTenantLocked ? currentUser!.tenantId! : selectedTenantId;
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoadError(null);
    const today = new Date().toISOString().slice(0, 10);
    try {
      const [pubRes, wsRes, plansRes, repRes, saRes] = await Promise.all([
        api.getPublicTenants({}),
        api.getTenantWorkspace(effectiveTenantId, today),
        api.getPlans(),
        api.getTenantReports(effectiveTenantId).catch(() => null),
        isSuperAdminOrDemo ? api.getSuperAdminOverview().catch(() => null) : Promise.resolve(null),
      ]);
      const allTenants = pubRes.tenants.map((t) => ({
        id: t.tenant.id,
        name: t.tenant.name,
        planName: t.planName,
      }));
      setTenants(
        isTenantLocked
          ? allTenants.filter((t) => t.id === effectiveTenantId)
          : allTenants
      );
      setWorkspace(wsRes);
      setPlans(plansRes.plans);
      setReportData(repRes);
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
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat dasbor pemilik.');
    }
  };

  useEffect(() => {
    if (!isSuperAdminOrDemo && tab === 'super_admin') {
      setTab('courts');
    }
  }, [isSuperAdminOrDemo, tab]);

  const loadSaReport = async () => {
    if (!isSuperAdminOrDemo) return;
    setSaReportLoading(true);
    try {
      const res = await api.getSuperAdminReports({
        mode: saReportMode,
        date: saReportDate,
        month: saReportMonth,
        startDate: saReportStart,
        endDate: saReportEnd,
      });
      setSaReport(res);
    } catch (err) {
      flashError(err, 'Gagal memuat laporan platform Super Admin.');
    } finally {
      setSaReportLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'super_admin' && isSuperAdminOrDemo) {
      loadSaReport();
    }
  }, [tab, saSubTab, saReportMode, saReportDate, saReportMonth, saReportStart, saReportEnd, isSuperAdminOrDemo]);

  const handleSaExtendTenant = (tenantId: string, tenantName: string, days = 30) => {
    askConfirm({
      title: `Perpanjang Langganan +${days} Hari`,
      message: `Perpanjang masa aktif langganan SaaS "${tenantName}" selama +${days} hari dan aktifkan tenant?`,
      confirmLabel: `Ya, Perpanjang +${days} Hari`,
      variant: 'primary',
      onConfirm: async () => {
        try {
          await api.superAdminUpdateTenant(tenantId, { extendDays: days });
          await Promise.all([loadAll(), loadSaReport()]);
          flash(`Masa aktif ${tenantName} berhasil diperpanjang +${days} hari.`);
        } catch (err) {
          flashError(err, 'Gagal memperpanjang masa aktif tenant.');
        }
      },
    });
  };

  const handleExportSaReportCsv = () => {
    if (!saReport) return;
    const header =
      'Tenant GOR,Kota,Owner,Paket,Harga/Bulan,Status Aktivasi,Masa Aktif S/D,Sisa Hari,Status KYC Sub-Account,Transaksi Periode,GMV QRIS,Biaya Layanan Sub-Account,Pendapatan SaaS Periode,Total Kontribusi';
    const rows = saReport.tenantReports.map((r) =>
      [
        `"${r.tenantName.replace(/"/g, '""')}"`,
        `"${r.city}"`,
        r.ownerEmail || '-',
        r.planName,
        r.planPriceMonthly,
        r.billingStatus.toUpperCase(),
        r.subscriptionExpiresAt,
        r.daysRemaining,
        r.kycStatus.toUpperCase(),
        r.periodTxCount,
        r.periodPgGmv,
        r.periodSubAccountFee,
        r.periodSaasRevenue,
        r.periodTotalContribution,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-platform-${saReport.filter.rangeStart}_sd_${saReport.filter.rangeEnd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Laporan platform Super Admin berhasil diunduh (CSV).');
  };

  const handleExportSaReportExcel = () => {
    if (!saReport) return;
    const html = `<!doctype html><html><head><meta charset="utf-8" /></head><body>
      <h2>Laporan Platform SmashCourt (${saReport.filter.rangeStart} s/d ${saReport.filter.rangeEnd})</h2>
      <p>Pendapatan SaaS: ${formatRp(saReport.financialSummary.saasRevenue)} | Biaya Layanan Sub-Account: ${formatRp(saReport.financialSummary.subAccountFeeRevenue)} | Total Pendapatan Platform: ${formatRp(saReport.financialSummary.totalPlatformIncome)} | GMV QRIS: ${formatRp(saReport.financialSummary.pgGmv)}</p>
      <table border="1" cellspacing="0" cellpadding="6">
        <thead><tr>
          <th>Tenant GOR</th><th>Kota</th><th>Owner</th><th>Paket</th><th>Tarif/Bulan</th><th>Status</th><th>Aktif s/d</th><th>Sisa Hari</th><th>KYC Sub-Account</th><th>GMV QRIS</th><th>Fee Sub-Account</th><th>SaaS Periode</th><th>Total Kontribusi</th>
        </tr></thead>
        <tbody>
          ${saReport.tenantReports
            .map(
              (r) => `<tr>
              <td>${r.tenantName}</td><td>${r.city}</td><td>${r.ownerEmail || '-'}</td><td>${r.planName}</td>
              <td>${r.planPriceMonthly}</td><td>${r.billingStatus.toUpperCase()}</td><td>${r.subscriptionExpiresAt}</td>
              <td>${r.daysRemaining}</td><td>${r.kycStatus.toUpperCase()}</td><td>${r.periodPgGmv}</td>
              <td>${r.periodSubAccountFee}</td><td>${r.periodSaasRevenue}</td><td>${r.periodTotalContribution}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-platform-${saReport.filter.rangeStart}_sd_${saReport.filter.rangeEnd}.xls`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Laporan platform Super Admin berhasil diunduh (Excel .xls).');
  };

  useEffect(() => {
    loadAll();
    setLimitAlert(null);
  }, [effectiveTenantId, currentUser?.id, currentUser?.role]);

  const handleToggleCourtStatus = (
    courtId: string,
    status: 'active' | 'maintenance'
  ) => {
    if (!workspace) return;
    askConfirm({
      title: status === 'active' ? 'Aktifkan Lapangan' : 'Ubah ke Mode Perbaikan',
      message:
        status === 'active'
          ? 'Lapangan ini akan kembali tampil dan dapat dipesan oleh pemain. Lanjutkan?'
          : 'Lapangan ini akan ditandai sedang perbaikan dan tidak dapat dipesan sementara. Lanjutkan?',
      confirmLabel: status === 'active' ? 'Ya, Aktifkan' : 'Ya, Set Perbaikan',
      variant: status === 'maintenance' ? 'danger' : 'primary',
      onConfirm: async () => {
        try {
          await api.updateCourt(workspace.tenant.id, courtId, { status });
          await loadAll();
          flash(
            status === 'active'
              ? 'Lapangan diaktifkan kembali.'
              : 'Status lapangan diubah ke Perbaikan.'
          );
        } catch (err) {
          flashError(err, 'Gagal mengubah status lapangan.');
        }
      },
    });
  };

  const handleAddCourt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || savingAction) return;
    const courtLabel = newCourtName.trim() || `Lapangan ${workspace.courts.length + 1}`;
    setLimitAlert(null);
    askConfirm({
      title: 'Tambah Lapangan Baru',
      message: `Tambahkan "${courtLabel}" (${floorTypeLabel(newCourtFloor)}) ke ${workspace.tenant.name}?`,
      confirmLabel: 'Ya, Tambah Lapangan',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('add_court');
        try {
          await api.addCourt(workspace.tenant.id, {
            name: courtLabel,
            floorType: newCourtFloor,
          });
          setNewCourtName('');
          await loadAll();
          flash('Lapangan baru ditambahkan lengkap dengan token perangkat TV Screen.');
        } catch (err) {
          const eObj = err as Error & { upgradeRequired?: boolean };
          if (eObj.upgradeRequired) {
            setLimitAlert(eObj.message);
          }
          flashError(err, 'Gagal menambahkan lapangan.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleUpgrade = (planId: 'starter' | 'growth' | 'pro') => {
    if (!workspace) return;
    askConfirm({
      title: `Konfirmasi Ubah Paket ke ${planId.toUpperCase()}`,
      message: `Paket langganan ${workspace.tenant.name} akan diubah ke ${planId.toUpperCase()}. Lanjutkan?`,
      confirmLabel: 'Ya, Ubah Paket',
      variant: 'primary',
      onConfirm: async () => {
        try {
          await api.upgradePlan(workspace.tenant.id, planId);
          setLimitAlert(null);
          await loadAll();
          flash(`Paket langganan berhasil diperbarui ke ${planId.toUpperCase()} secara mandiri.`);
        } catch (err) {
          flashError(err, 'Gagal memperbarui paket langganan.');
        }
      },
    });
  };

  const handleSaveBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || savingAction) return;
    askConfirm({
      title: 'Simpan Rekening Bank & QRIS',
      message: `Simpan perubahan rekening ${bankForm.bankName} (${bankForm.accountNumber} a.n. ${bankForm.accountHolder})?`,
      confirmLabel: 'Ya, Simpan Rekening',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('save_bank');
        try {
          await api.updatePaymentSettings(workspace.tenant.id, bankForm);
          await loadAll();
          flash('Rekening bank & QRIS Statis GOR berhasil disimpan.');
        } catch (err) {
          flashError(err, 'Gagal menyimpan rekening bank.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleSubmitKyc = () => {
    if (!workspace || savingAction) return;
    askConfirm({
      title: 'Ajukan Verifikasi KYC QRIS Dinamis',
      message: 'Ajukan dokumen KYC Sub-Account QRIS Dinamis (Mode B) untuk ditinjau oleh Super Admin?',
      confirmLabel: 'Ya, Ajukan KYC',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('submit_kyc');
        try {
          await api.updatePaymentSettings(workspace.tenant.id, { submitKyc: true });
          await loadAll();
          flash('Dokumen KYC Sub-Account QRIS Dinamis diajukan ke Super Admin Platform.');
        } catch (err) {
          flashError(err, 'Gagal mengajukan KYC.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handlePayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || savingAction) return;
    askConfirm({
      title: 'Konfirmasi Tarik Saldo (Payout)',
      message: `Proses pencairan saldo sebesar ${formatRp(payoutAmount)} ke rekening GOR?`,
      confirmLabel: 'Ya, Tarik Saldo',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('payout');
        try {
          await api.requestPayout(workspace.tenant.id, payoutAmount);
          await loadAll();
          flash(`Pencairan saldo ${formatRp(payoutAmount)} diproses ke rekening GOR.`);
        } catch (err) {
          flashError(err, 'Gagal menarik saldo.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleCreateAd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || savingAction) return;
    setLimitAlert(null);
    askConfirm({
      title: 'Simpan Materi Iklan TV',
      message: `Tambahkan iklan mitra "${adForm.partnerName || adForm.headline}" ke rotasi Layar TV lapangan?`,
      confirmLabel: 'Ya, Simpan Iklan',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('create_ad');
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
          }
          flashError(err, 'Gagal menambahkan materi iklan.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleCreateVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || savingAction) return;
    setLimitAlert(null);
    askConfirm({
      title: 'Buat Voucher Diskon Baru',
      message: `Aktifkan kode voucher "${voucherForm.code.toUpperCase()}" (${voucherForm.title})?`,
      confirmLabel: 'Ya, Buat Voucher',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('create_voucher');
        try {
          await api.createVoucher(workspace.tenant.id, voucherForm);
          setVoucherForm({ ...voucherForm, code: '', title: '' });
          await loadAll();
          flash('Voucher diskon baru aktif untuk akun pemain.');
        } catch (err) {
          const eObj = err as Error & { upgradeRequired?: boolean };
          if (eObj.upgradeRequired) {
            setLimitAlert(eObj.message);
          }
          flashError(err, 'Gagal membuat voucher.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleVerifyKyc = (tenantId: string, approve: boolean) => {
    askConfirm({
      title: approve ? 'Setujui Verifikasi KYC' : 'Tolak Verifikasi KYC',
      message: approve
        ? 'Sub-Account QRIS Dinamis untuk GOR ini akan langsung diaktifkan. Lanjutkan?'
        : 'Pengajuan KYC akan ditolak dan GOR diminta mengunggah ulang dokumen. Lanjutkan?',
      confirmLabel: approve ? 'Ya, Setujui KYC' : 'Ya, Tolak KYC',
      variant: approve ? 'primary' : 'danger',
      onConfirm: async () => {
        try {
          await api.verifyTenantKyc(tenantId, approve);
          await loadAll();
          flash(
            approve
              ? 'KYC Sub-Account QRIS Dinamis disetujui.'
              : 'Pengajuan KYC ditolak.'
          );
        } catch (err) {
          flashError(err, 'Gagal memproses verifikasi KYC.');
        }
      },
    });
  };

  const handleSaTenantUpdate = (
    tenantId: string,
    payload: {
      isActive?: boolean;
      subscriptionPlanId?: 'starter' | 'growth' | 'pro';
      subscriptionExpiresAt?: string;
    },
    successMsg: string
  ) => {
    const isSuspend = payload.isActive === false;
    askConfirm({
      title: isSuspend ? 'Konfirmasi Suspend Tenant GOR' : 'Konfirmasi Pembaruan Tenant GOR',
      message: isSuspend
        ? 'Tenant GOR ini akan dinonaktifkan sementara dan tidak tampil di direktori publik. Lanjutkan?'
        : `Terapkan perubahan status/paket untuk tenant ini? (${successMsg})`,
      confirmLabel: isSuspend ? 'Ya, Suspend' : 'Ya, Simpan Perubahan',
      variant: isSuspend ? 'danger' : 'primary',
      onConfirm: async () => {
        try {
          await api.superAdminUpdateTenant(tenantId, payload);
          await loadAll();
          flash(successMsg);
        } catch (err) {
          flashError(err, 'Gagal memperbarui data tenant.');
        }
      },
    });
  };

  const handleSaUserRoleChange = (
    userId: string,
    role: 'player' | 'cashier' | 'owner' | 'super_admin',
    tenantId?: string | null
  ) => {
    askConfirm({
      title: 'Konfirmasi Ubah Peran & Tenant',
      message: `Ubah hak akses user ini menjadi ${role.toUpperCase()}?`,
      confirmLabel: 'Ya, Ubah Peran',
      variant: 'primary',
      onConfirm: async () => {
        try {
          await api.superAdminUpdateUserRole(userId, { role, tenantId });
          await loadAll();
          flash(`Role user berhasil diperbarui menjadi ${role.toUpperCase()}.`);
        } catch (err) {
          flashError(err, 'Gagal mengubah peran user.');
        }
      },
    });
  };

  const handleSaCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAction) return;
    askConfirm({
      title: 'Tambah User Baru (Super Admin)',
      message: `Buat akun baru "${saNewUserForm.name}" (${saNewUserForm.email}) dengan peran ${saNewUserForm.role.toUpperCase()}?`,
      confirmLabel: 'Ya, Tambah User',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('sa_create_user');
        try {
          await api.superAdminCreateUser({
            ...saNewUserForm,
            tenantId:
              saNewUserForm.role === 'owner' || saNewUserForm.role === 'cashier'
                ? saNewUserForm.tenantId || superOverview?.tenantSummaries[0]?.tenant.id || null
                : null,
          });
          setSaNewUserForm({
            name: '',
            email: '',
            phoneWa: '',
            password: '',
            role: 'cashier',
            tenantId: '',
          });
          setSaAddUserOpen(false);
          await loadAll();
          flash('User baru berhasil ditambahkan oleh Super Admin.');
        } catch (err) {
          flashError(err, 'Gagal menambahkan user baru.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleSaDeleteUser = (userId: string, userName: string) => {
    askConfirm({
      title: 'Hapus Akun User',
      message: `Yakin ingin menghapus permanen user "${userName}" dari platform?`,
      confirmLabel: 'Ya, Hapus User',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.superAdminDeleteUser(userId);
          await loadAll();
          flash(`User ${userName} berhasil dihapus.`);
        } catch (err) {
          flashError(err, 'Gagal menghapus user.');
        }
      },
    });
  };

  const handleSaPayoutStatus = (
    payoutId: string,
    status: 'processing' | 'completed'
  ) => {
    askConfirm({
      title: 'Konfirmasi Status Payout',
      message: `Ubah status pencairan dana (payout) ini menjadi ${status.toUpperCase()}?`,
      confirmLabel: 'Ya, Perbarui Status',
      variant: 'primary',
      onConfirm: async () => {
        try {
          await api.superAdminUpdatePayoutStatus(payoutId, status);
          await loadAll();
          flash(`Status payout diperbarui menjadi ${status.toUpperCase()}.`);
        } catch (err) {
          flashError(err, 'Gagal memperbarui status payout.');
        }
      },
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || savingAction) return;
    askConfirm({
      title: 'Simpan Profil & Koordinat GPS',
      message: `Simpan perubahan profil GOR "${profileForm.name}" (${profileForm.city}) dan koordinat GPS?`,
      confirmLabel: 'Ya, Simpan Profil',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('save_profile');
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
          flashError(err, 'Gagal menyimpan profil GOR.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleDetectGorGps = () => {
    if (!navigator.geolocation) {
      flash('Browser tidak mendukung GPS.', 'error');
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
      () => flash('Izin GPS ditolak. Masukkan latitude/longitude secara manual.', 'error')
    );
  };

  const handleAddPricingRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || savingAction) return;
    askConfirm({
      title: 'Tambah Aturan Tarif Dinamis',
      message: `Tambahkan tarif ${formatRp(pricingForm.hourlyRate)}/jam untuk ${floorTypeLabel(
        pricingForm.floorType
      )} (${pricingForm.dayType} ${pricingForm.startHour}:00–${pricingForm.endHour}:00)?`,
      confirmLabel: 'Ya, Tambah Tarif',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('add_pricing');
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
          flashError(err, 'Gagal menambahkan aturan tarif.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleDeletePricingRule = (ruleId: string) => {
    if (!workspace) return;
    askConfirm({
      title: 'Hapus Aturan Tarif',
      message: 'Aturan tarif dinamis ini akan dihapus permanen. Yakin ingin melanjutkan?',
      confirmLabel: 'Ya, Hapus Tarif',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.deletePricingRule(workspace.tenant.id, ruleId);
          await loadAll();
          flash('Aturan tarif dihapus.');
        } catch (err) {
          flashError(err, 'Gagal menghapus aturan tarif.');
        }
      },
    });
  };

  const handleAddPosItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || savingAction) return;
    if (editingPosId) {
      askConfirm({
        title: 'Simpan Perubahan Produk',
        message: `Simpan perubahan data produk "${posForm.name}" (Harga Beli ${formatRp(
          posForm.buyPrice
        )} · Harga Jual ${formatRp(posForm.price)} · Stok ${posForm.stock})?`,
        confirmLabel: 'Ya, Simpan',
        variant: 'primary',
        onConfirm: async () => {
          setSavingAction('save_pos');
          try {
            await api.updatePosItem(workspace.tenant.id, editingPosId, {
              name: posForm.name,
              category: posForm.category,
              unit: posForm.unit,
              buyPrice: Number(posForm.buyPrice) || 0,
              price: Number(posForm.price),
              stock: Number(posForm.stock),
            });
            setEditingPosId(null);
            setPosForm({
              name: '',
              category: 'shuttlecock',
              unit: 'slop',
              buyPrice: 90000,
              price: 115000,
              stock: 20,
            });
            await loadAll();
            flash('Produk kantin berhasil diperbarui.');
          } catch (err) {
            flashError(err, 'Gagal memperbarui produk kantin.');
          } finally {
            setSavingAction(null);
          }
        },
      });
      return;
    }
    askConfirm({
      title: 'Tambah Produk Kantin Baru',
      message: `Tambahkan produk "${posForm.name}" (Beli ${formatRp(
        posForm.buyPrice
      )} · Jual ${formatRp(posForm.price)} · Stok ${posForm.stock} ${posForm.unit}) ke master POS?`,
      confirmLabel: 'Ya, Tambah Produk',
      variant: 'primary',
      onConfirm: async () => {
        setSavingAction('save_pos');
        try {
          await api.addPosItem(workspace.tenant.id, {
            ...posForm,
            buyPrice: Number(posForm.buyPrice) || 0,
            price: Number(posForm.price),
            stock: Number(posForm.stock),
          });
          setPosForm((prev) => ({ ...prev, name: '' }));
          await loadAll();
          flash('Produk kantin baru ditambahkan ke master POS.');
        } catch (err) {
          flashError(err, 'Gagal menambahkan produk kantin.');
        } finally {
          setSavingAction(null);
        }
      },
    });
  };

  const handleRestockPosItem = (itemId: string, addStock: number) => {
    if (!workspace) return;
    askConfirm({
      title: 'Konfirmasi Barang Masuk (Restock)',
      message: `Tambahkan +${addStock} stok masuk ke produk ini dan catat ke Kartu Stok POS?`,
      confirmLabel: `Ya, Tambah +${addStock}`,
      variant: 'primary',
      onConfirm: async () => {
        try {
          await api.updatePosItem(workspace.tenant.id, itemId, { addStock });
          await loadAll();
          flash(`Stok kantin ditambah +${addStock} & tercatat di kartu stok.`);
        } catch (err) {
          flashError(err, 'Gagal menambah stok produk.');
        }
      },
    });
  };

  const handleDeletePosItem = (itemId: string) => {
    if (!workspace) return;
    askConfirm({
      title: 'Hapus Produk Kantin',
      message: 'Produk ini akan dihapus dari daftar POS Kantin. Yakin ingin menghapus?',
      confirmLabel: 'Ya, Hapus Produk',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.deletePosItem(workspace.tenant.id, itemId);
          await loadAll();
          flash('Produk kantin berhasil dihapus.');
        } catch (err) {
          flashError(err, 'Gagal menghapus produk kantin.');
        }
      },
    });
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || staffSaving) return;
    setLimitAlert(null);
    setStaffAlert(null);

    const trimmedPassword = staffForm.password.trim();
    if (trimmedPassword && trimmedPassword.length < 6) {
      setStaffAlert({
        type: 'error',
        message: 'Password minimal 6 karakter (atau kosongkan jika tidak ingin mengatur password).',
      });
      return;
    }

    if (editingStaffId) {
      askConfirm({
        title: 'Simpan Perubahan Staf',
        message: `Perbarui data staf "${staffForm.name}" (${staffForm.email} · ${staffForm.shift})${
          trimmedPassword ? ' beserta password barunya' : ''
        }?`,
        confirmLabel: 'Ya, Simpan',
        variant: 'primary',
        onConfirm: async () => {
          setStaffSaving(true);
          setStaffAlert(null);
          try {
            await api.updateStaffMember(workspace.tenant.id, editingStaffId, {
              name: staffForm.name,
              email: staffForm.email,
              role: staffForm.role,
              shift: staffForm.shift,
              ...(trimmedPassword ? { password: trimmedPassword } : {}),
            });
            setEditingStaffId(null);
            setStaffForm({
              name: '',
              email: '',
              role: 'cashier',
              shift: 'Shift Sore (15:00–23:00)',
              password: '',
            });
            setShowStaffPassword(false);
            await loadAll();
            const msg = trimmedPassword
              ? 'Data staf/kasir dan password baru berhasil disimpan.'
              : 'Data staf/kasir berhasil diperbarui.';
            setStaffAlert({ type: 'success', message: msg });
            flash(msg);
          } catch (err) {
            const errMsg = (err as Error).message || 'Gagal memperbarui data staf.';
            setStaffAlert({ type: 'error', message: errMsg });
            flash(errMsg, 'error');
          } finally {
            setStaffSaving(false);
          }
        },
      });
      return;
    }

    askConfirm({
      title: 'Tambah Akun Staf / Kasir',
      message: `Tambahkan akun ${staffForm.role.toUpperCase()} "${staffForm.name}" (${staffForm.email})${
        trimmedPassword ? ' dengan password login manual' : ''
      }?`,
      confirmLabel: 'Ya, Tambah Staf',
      variant: 'primary',
      onConfirm: async () => {
        setStaffSaving(true);
        setStaffAlert(null);
        try {
          await api.addStaffMember(workspace.tenant.id, {
            name: staffForm.name,
            email: staffForm.email,
            role: staffForm.role,
            shift: staffForm.shift,
            ...(trimmedPassword ? { password: trimmedPassword } : {}),
          });
          setStaffForm((prev) => ({ ...prev, name: '', email: '', password: '' }));
          setShowStaffPassword(false);
          await loadAll();
          const msg = trimmedPassword
            ? 'Akun staf/kasir beserta password berhasil ditambahkan.'
            : 'Akun staf/kasir berhasil ditambahkan.';
          setStaffAlert({ type: 'success', message: msg });
          flash(msg);
        } catch (err) {
          const eObj = err as Error & { upgradeRequired?: boolean };
          const errMsg = eObj.message || 'Gagal menambahkan akun staf.';
          if (eObj.upgradeRequired) {
            setLimitAlert(errMsg);
          }
          setStaffAlert({ type: 'error', message: errMsg });
          flash(errMsg, 'error');
        } finally {
          setStaffSaving(false);
        }
      },
    });
  };

  const handleRemoveStaff = (staffId: string) => {
    if (!workspace) return;
    askConfirm({
      title: 'Nonaktifkan Akun Staf',
      message: 'Staf ini tidak akan bisa mengakses Kasir Lapangan lagi. Lanjutkan?',
      confirmLabel: 'Ya, Nonaktifkan',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await api.removeStaffMember(workspace.tenant.id, staffId);
          await loadAll();
          flash('Akun staf dinonaktifkan.');
        } catch (err) {
          flashError(err, 'Gagal menonaktifkan akun staf.');
        }
      },
    });
  };

  const handleExportReportCsv = () => {
    if (!reportData || !workspace) return;
    const header = 'Tanggal,Jumlah Sesi,Pendapatan Lapangan,Omzet POS Kantin,Modal HPP POS,Laba Kotor POS,Total Pendapatan';
    const rows = reportData.dailyBreakdown.map(
      (r) =>
        `${r.date},${r.bookingCount},${r.courtRevenue},${r.posRevenue},${r.posCost},${r.posProfit},${r.totalRevenue}`
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-${workspace.tenant.slug}-${reportData.period.today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportReportExcel = () => {
    if (!reportData || !workspace) return;
    const esc = (v: string | number) =>
      String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const dailyRows = reportData.dailyBreakdown
      .map(
        (r) =>
          `<tr><td>${esc(r.date)}</td><td>${r.bookingCount}</td><td>${r.courtRevenue}</td><td>${r.posRevenue}</td><td>${r.posCost}</td><td>${r.posProfit}</td><td><b>${r.totalRevenue}</b></td></tr>`
      )
      .join('');
    const stockRows = reportData.stockMovements
      .map(
        (m) =>
          `<tr><td>${esc(m.createdAt.slice(0, 16).replace('T', ' '))}</td><td>${m.type === 'in' ? 'MASUK' : 'KELUAR'}</td><td>${esc(m.itemName)}</td><td>${m.qty}</td><td>${m.buyPrice}</td><td>${m.sellPrice}</td><td>${esc(m.note)}</td></tr>`
      )
      .join('');

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8" /></head>
      <body>
        <h2>Laporan Keuangan &amp; POS Kantin — ${esc(workspace.tenant.name)}</h2>
        <p>Dicetak: ${esc(reportData.period.today)}</p>
        <h3>1. Ringkasan Pendapatan</h3>
        <table border="1" cellspacing="0" cellpadding="6">
          <tr style="background:#212120;color:#E0FF4F;font-weight:bold;">
            <th>Periode</th><th>Sesi</th><th>Sewa Lapangan</th><th>Omzet POS</th><th>Modal (HPP)</th><th>Laba POS</th><th>Total Pendapatan</th>
          </tr>
          <tr><td>Hari Ini (${esc(reportData.period.today)})</td><td>${reportData.summary.today.bookingCount}</td><td>${reportData.summary.today.courtRevenue}</td><td>${reportData.summary.today.posRevenue}</td><td>${reportData.summary.today.posCost}</td><td>${reportData.summary.today.posProfit}</td><td><b>${reportData.summary.today.totalRevenue}</b></td></tr>
          <tr><td>Minggu Ini (7 Hari)</td><td>${reportData.summary.week.bookingCount}</td><td>${reportData.summary.week.courtRevenue}</td><td>${reportData.summary.week.posRevenue}</td><td>${reportData.summary.week.posCost}</td><td>${reportData.summary.week.posProfit}</td><td><b>${reportData.summary.week.totalRevenue}</b></td></tr>
          <tr><td>Bulan Ini (${esc(reportData.period.monthPrefix)})</td><td>${reportData.summary.month.bookingCount}</td><td>${reportData.summary.month.courtRevenue}</td><td>${reportData.summary.month.posRevenue}</td><td>${reportData.summary.month.posCost}</td><td>${reportData.summary.month.posProfit}</td><td><b>${reportData.summary.month.totalRevenue}</b></td></tr>
          <tr><td>Total Keseluruhan</td><td>${reportData.summary.allTime.bookingCount}</td><td>${reportData.summary.allTime.courtRevenue}</td><td>${reportData.summary.allTime.posRevenue}</td><td>${reportData.summary.allTime.posCost}</td><td>${reportData.summary.allTime.posProfit}</td><td><b>${reportData.summary.allTime.totalRevenue}</b></td></tr>
        </table>
        <br/>
        <h3>2. Rincian Pendapatan Harian</h3>
        <table border="1" cellspacing="0" cellpadding="6">
          <tr style="background:#212120;color:#ffffff;font-weight:bold;">
            <th>Tanggal</th><th>Sesi</th><th>Sewa Lapangan</th><th>Omzet POS</th><th>Modal (HPP)</th><th>Laba POS</th><th>Total Pendapatan</th>
          </tr>
          ${dailyRows}
        </table>
        <br/>
        <h3>3. Kartu Stok POS (Keluar &amp; Masuk Barang)</h3>
        <table border="1" cellspacing="0" cellpadding="6">
          <tr style="background:#212120;color:#ffffff;font-weight:bold;">
            <th>Waktu</th><th>Tipe</th><th>Produk</th><th>Qty</th><th>Harga Beli</th><th>Harga Jual</th><th>Catatan</th>
          </tr>
          ${stockRows}
        </table>
      </body>
      </html>
    `;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-${workspace.tenant.slug}-${reportData.period.today}.xls`;
    a.click();
    URL.revokeObjectURL(url);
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

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="border-2 border-red-300 bg-red-50 p-6 text-red-900">
          <div className="font-display text-sm font-bold uppercase">Gagal Memuat Dasbor Pemilik</div>
          <p className="mt-2 text-sm">{loadError}</p>
          <button
            type="button"
            onClick={loadAll}
            className="mt-4 bg-[#212120] px-4 py-2 text-xs font-bold text-[#E0FF4F]"
          >
            Coba Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="h-80 animate-pulse rounded-none border border-[#212120]/15 bg-white" />
      </div>
    );
  }

  const navMenu: Array<{
    id: ConsoleTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: 'courts', label: 'Lapangan & Tarif', icon: Building2 },
    { id: 'pos', label: 'Kantin (POS)', icon: ShoppingBag },
    { id: 'staff', label: 'Staf & Shift', icon: Users },
    { id: 'reports', label: 'Laporan & Keuangan', icon: BarChart3 },
    { id: 'payments', label: 'Pembayaran & Payout', icon: CreditCard },
    { id: 'ads', label: 'Iklan Mitra & TV', icon: MonitorPlay },
    { id: 'crm_vouchers', label: 'Voucher, CRM & Log', icon: Tag },
    { id: 'profile', label: 'Profil & Langganan', icon: KeyRound },
    ...(isSuperAdminOrDemo && superOverview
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
            <div
              role="alert"
              className={`mt-4 flex items-center justify-between gap-3 border-l-4 px-4 py-3 text-sm font-semibold shadow-xs ${
                message.type === 'success'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                  : 'border-red-600 bg-red-50 text-red-950'
              }`}
            >
              <div className="flex items-center gap-2">
                {message.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" />
                )}
                <span>{message.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setMessage(null)}
                className="text-xs font-bold opacity-70 hover:opacity-100"
              >
                Tutup
              </button>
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

      {/* TAB 1: LAPANGAN, MATRIKS TARIF & RIWAYAT PENGGUNAAN LAPANGAN */}
      {tab === 'courts' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Daftar Lapangan & Tambah Lapangan */}
            <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#212120]">
                  Daftar Lapangan ({workspace.courts.filter((c) => c.status === 'active').length} /{' '}
                  {workspace.plan.maxCourts === null ? '∞' : workspace.plan.maxCourts} aktif)
                </h2>
                <span className="text-xs font-semibold text-[#4F4F4E]">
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
                        {floorTypeLabel(c.floorType)} ·{' '}
                        <span
                          className={
                            c.status === 'active'
                              ? 'font-semibold text-emerald-700'
                              : 'font-semibold text-amber-700'
                          }
                        >
                          {c.status === 'active' ? 'Aktif' : 'Perbaikan'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleCourtStatus(
                            c.id,
                            c.status === 'active' ? 'maintenance' : 'active'
                          )
                        }
                        className="border border-[#212120]/25 px-3 py-1.5 text-xs font-semibold text-[#212120] hover:bg-[#FAFAFA]"
                      >
                        {c.status === 'active' ? 'Perbaikan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const scr = workspace.screens.find((s) => s.courtId === c.id);
                          if (scr) {
                            onOpenCourtScreen(workspace.tenant.slug, c.code, scr.deviceToken);
                          }
                        }}
                        className="inline-flex items-center gap-1 border border-[#212120]/25 px-2.5 py-1.5 text-xs font-semibold text-[#212120] hover:bg-[#FAFAFA]"
                      >
                        <MonitorPlay className="h-3.5 w-3.5" />
                        TV
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add Court Form (Triggers Hard Limit if over quota) */}
              <form
                onSubmit={handleAddCourt}
                className="mt-5 grid grid-cols-1 gap-2 border-t border-[#212120]/15 pt-4 sm:grid-cols-12"
              >
                <input
                  type="text"
                  placeholder="Nama lapangan baru (mis. Lapangan 5)"
                  value={newCourtName}
                  onChange={(e) => setNewCourtName(e.target.value)}
                  className="border border-[#212120]/25 px-3 py-2 text-sm focus:border-[#212120] focus:outline-none sm:col-span-6"
                />
                <select
                  value={newCourtFloor}
                  onChange={(e) =>
                    setNewCourtFloor(e.target.value as 'vinyl' | 'wood' | 'cement')
                  }
                  className="border border-[#212120]/25 bg-white px-3 py-2 text-sm sm:col-span-3"
                >
                  <option value="vinyl">Vinyl</option>
                  <option value="wood">Kayu</option>
                  <option value="cement">Semen</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 bg-[#212120] px-3 py-2 text-xs font-bold text-[#E0FF4F] sm:col-span-3"
                >
                  <Plus className="h-4 w-4" />
                  Tambah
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

              <div className="mt-3 max-h-60 overflow-y-auto border border-[#212120]/15">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#212120] font-bold text-white">
                    <tr>
                      <th className="px-3 py-2.5">Lantai</th>
                      <th className="px-3 py-2.5">Hari</th>
                      <th className="px-3 py-2.5">Jam</th>
                      <th className="px-3 py-2.5">Tipe</th>
                      <th className="px-3 py-2.5">Tarif/Jam</th>
                      <th className="px-3 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#212120]/10">
                    {workspace.pricingRules.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2.5 font-semibold">{floorTypeLabel(r.floorType)}</td>
                        <td className="px-3 py-2.5 capitalize">{r.dayType}</td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {String(r.startHour).padStart(2, '0')}:00–
                          {String(r.endHour).padStart(2, '0')}:00
                        </td>
                        <td className="px-3 py-2.5 capitalize">{r.customerType}</td>
                        <td className="px-3 py-2.5 font-bold tabular-nums">
                          {formatRp(r.hourlyRate)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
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

          {/* Riwayat Penggunaan Lapangan */}
          <div className="border border-[#212120]/15 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#212120]/15 bg-[#EFF0EC] px-5 py-3.5">
              <div>
                <h2 className="text-base font-bold text-[#212120]">
                  Riwayat Penggunaan Lapangan
                </h2>
                <p className="text-xs text-[#4F4F4E]">
                  Catatan seluruh sesi bermain (Reguler, Member Rutin, &amp; Mabar) beserta nota kantin.
                </p>
              </div>
              <select
                value={historyCourtFilter}
                onChange={(e) => setHistoryCourtFilter(e.target.value)}
                className="border border-[#212120]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#212120]"
              >
                <option value="all">Semua Lapangan</option>
                {workspace.courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#212120] text-white">
                  <tr>
                    <th className="px-4 py-2.5">Tanggal &amp; Jam</th>
                    <th className="px-4 py-2.5">Lapangan</th>
                    <th className="px-4 py-2.5">Penyewa</th>
                    <th className="px-4 py-2.5">Skema</th>
                    <th className="px-4 py-2.5 text-right">Sewa + Kantin</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(workspace.courtUsageHistory || [])
                    .filter((h) => historyCourtFilter === 'all' || h.courtId === historyCourtFilter)
                    .length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#4F4F4E]">
                        Belum ada riwayat penggunaan lapangan di GOR ini.
                      </td>
                    </tr>
                  ) : (
                    (workspace.courtUsageHistory || [])
                      .filter(
                        (h) => historyCourtFilter === 'all' || h.courtId === historyCourtFilter
                      )
                      .map((h) => (
                        <tr key={h.id}>
                          <td className="px-4 py-3 tabular-nums font-semibold text-[#212120]">
                            {h.date} · {formatHourRange(h.startHour, h.endHour)}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#212120]">{h.courtName}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#212120]">{h.customerName}</div>
                            <div className="text-[#4F4F4E]">{h.customerPhone}</div>
                          </td>
                          <td className="px-4 py-3 uppercase text-[#4F4F4E]">{h.bookingType}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <div className="font-bold text-[#212120]">{formatRp(h.totalAmount)}</div>
                            {h.posAmount > 0 && (
                              <div className="text-[11px] text-[#00434A]">
                                termasuk kantin {formatRp(h.posAmount)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`px-2 py-0.5 font-bold uppercase ${
                                h.status === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : h.status === 'cancelled'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {h.status}
                            </span>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: MANAJEMEN KANTIN (POS) — FULL TABLE + FORM */}
      {tab === 'pos' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="border border-[#212120]/15 bg-white lg:col-span-8">
            <div className="flex items-center justify-between border-b border-[#212120]/15 bg-[#EFF0EC] px-5 py-3.5">
              <div>
                <h2 className="text-base font-bold text-[#212120]">
                  Daftar Produk &amp; Stok Kantin ({workspace.posItems.length} item)
                </h2>
                <p className="text-xs text-[#4F4F4E]">
                  Semua item di sini langsung muncul di POS Kantin Kasir untuk digabung ke nota lapangan (Open Bill).
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#212120] text-white">
                  <tr>
                    <th className="px-4 py-2.5">Nama Produk</th>
                    <th className="px-4 py-2.5">Kategori</th>
                    <th className="px-4 py-2.5 text-right">Harga Beli</th>
                    <th className="px-4 py-2.5 text-right">Harga Jual</th>
                    <th className="px-4 py-2.5 text-right">Laba/Unit</th>
                    <th className="px-4 py-2.5 text-right">Stok</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workspace.posItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[#4F4F4E]">
                        Belum ada produk kantin. Tambahkan produk pertama di form sebelah kanan.
                      </td>
                    </tr>
                  ) : (
                    workspace.posItems.map((item) => {
                      const buy = item.buyPrice ?? 0;
                      const margin = item.price - buy;
                      return (
                        <tr key={item.id}>
                          <td className="px-4 py-3 font-bold text-[#212120]">
                            {item.name}{' '}
                            <span className="font-normal text-[#4F4F4E]">/ {item.unit}</span>
                          </td>
                          <td className="px-4 py-3 uppercase text-[#4F4F4E]">{item.category}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-[#4F4F4E]">
                            {formatRp(buy)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums text-[#212120]">
                            {formatRp(item.price)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-700">
                            +{formatRp(margin)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold tabular-nums text-[#212120]">
                            <span className={item.stock <= 10 ? 'text-red-700' : ''}>
                              {item.stock}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPosId(item.id);
                                  setPosForm({
                                    name: item.name,
                                    category: item.category || 'shuttlecock',
                                    unit: item.unit,
                                    buyPrice: item.buyPrice ?? 0,
                                    price: item.price,
                                    stock: item.stock,
                                  });
                                }}
                                className="border border-[#212120]/25 bg-white px-2.5 py-1 font-bold text-[#212120] hover:bg-[#EFF0EC]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRestockPosItem(item.id, 10)}
                                className="border border-[#212120]/25 bg-[#EFF0EC] px-2.5 py-1 font-bold text-[#212120] hover:bg-[#E0FF4F]"
                              >
                                +10 Stok
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePosItem(item.id)}
                                className="border border-red-300 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                              >
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#212120]">
                {editingPosId ? 'Edit Produk Kantin' : 'Tambah Produk Kantin'}
              </h2>
              {editingPosId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPosId(null);
                    setPosForm({
                      name: '',
                      category: 'shuttlecock',
                      unit: 'slop',
                      buyPrice: 90000,
                      price: 115000,
                      stock: 20,
                    });
                  }}
                  className="text-xs font-semibold text-red-700 hover:underline"
                >
                  Batal Edit
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-[#4F4F4E]">
              Tambahkan shuttlecock, minuman dingin, sewa raket, atau jasa pasang senar/grip.
            </p>
            <form onSubmit={handleAddPosItem} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="text-xs font-bold text-[#212120]">Nama Produk</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Shuttlecock Pro (1 Slop)"
                  value={posForm.name}
                  onChange={(e) => setPosForm({ ...posForm, name: e.target.value })}
                  className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#212120]">Kategori</label>
                    <button
                      type="button"
                      onClick={() => setAddingCategory((v) => !v)}
                      className="text-[11px] font-bold text-[#00434A] hover:underline"
                    >
                      {addingCategory ? 'Tutup' : '+ Kategori'}
                    </button>
                  </div>
                  <select
                    value={posForm.category}
                    onChange={(e) =>
                      setPosForm({
                        ...posForm,
                        category: e.target.value,
                      })
                    }
                    className="mt-1 w-full border border-[#212120]/25 bg-white px-3 py-2 capitalize"
                  >
                    {Array.from(
                      new Set([
                        'shuttlecock',
                        'minuman',
                        'sewa',
                        'servis',
                        ...workspace.posItems.map((i) => i.category),
                        ...customPosCategories,
                      ])
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">Satuan</label>
                  <input
                    type="text"
                    placeholder="slop / botol / pcs"
                    value={posForm.unit}
                    onChange={(e) => setPosForm({ ...posForm, unit: e.target.value })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                  />
                </div>
              </div>
              {addingCategory && (
                <div className="flex gap-1.5 border border-[#212120]/20 bg-[#EFF0EC] p-2">
                  <input
                    type="text"
                    placeholder="Kategori baru (mis. Snack, Aksesoris)"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    className="flex-1 border border-[#212120]/25 bg-white px-2.5 py-1.5 text-xs focus:border-[#212120] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newCategoryName
                        .trim()
                        .toLowerCase()
                        .replace(/\s+/g, '_')
                        .slice(0, 32);
                      if (!clean) return;
                      if (!customPosCategories.includes(clean)) {
                        setCustomPosCategories((prev) => [...prev, clean]);
                      }
                      setPosForm((prev) => ({ ...prev, category: clean }));
                      setNewCategoryName('');
                      setAddingCategory(false);
                      flash(`Kategori "${clean.replace(/_/g, ' ')}" ditambahkan.`);
                    }}
                    className="bg-[#212120] px-3 py-1.5 text-xs font-bold text-[#E0FF4F]"
                  >
                    Tambah
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-[#212120]">Harga Beli / Modal (Rp)</label>
                  <input
                    type="number"
                    step={500}
                    value={posForm.buyPrice}
                    onChange={(e) => setPosForm({ ...posForm, buyPrice: Number(e.target.value) })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">Harga Jual (Rp)</label>
                  <input
                    type="number"
                    step={500}
                    value={posForm.price}
                    onChange={(e) => setPosForm({ ...posForm, price: Number(e.target.value) })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-[#212120]">Stok Awal</label>
                <input
                  type="number"
                  value={posForm.stock}
                  onChange={(e) => setPosForm({ ...posForm, stock: Number(e.target.value) })}
                  className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                />
              </div>
              <button
                type="submit"
                className="w-full bg-[#212120] py-2.5 text-xs font-bold uppercase tracking-wider text-[#E0FF4F]"
              >
                {editingPosId ? 'Simpan Perubahan Produk' : '+ Simpan Produk Kantin'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 1C: MANAJEMEN STAF, KASIR & RIWAYAT SHIFT */}
      {tab === 'staff' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="border border-[#212120]/15 bg-white lg:col-span-8">
              <div className="flex items-center justify-between border-b border-[#212120]/15 bg-[#EFF0EC] px-5 py-3.5">
                <div>
                  <h2 className="text-base font-bold text-[#212120]">
                    Daftar Staf &amp; Kasir GOR
                  </h2>
                  <p className="text-xs text-[#4F4F4E]">
                    Kasir yang didaftarkan di sini otomatis mendapat akses Kasir Lapangan saat login dengan Gmail-nya.
                  </p>
                </div>
                <span className="bg-[#212120] px-2.5 py-1 text-xs font-bold text-[#E0FF4F]">
                  {workspace.staff.filter((s) => s.active).length} / {workspace.plan.maxStaff ?? '∞'} akun
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#212120] text-white">
                    <tr>
                      <th className="px-4 py-2.5">Nama &amp; Email Gmail</th>
                      <th className="px-4 py-2.5">Peran</th>
                      <th className="px-4 py-2.5">Jadwal Shift</th>
                      <th className="px-4 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workspace.staff
                      .filter((s) => s.active)
                      .map((s) => (
                        <tr key={s.id}>
                          <td className="px-4 py-3">
                            <div className="font-bold text-[#212120]">{s.name}</div>
                            <div className="text-[#4F4F4E]">{s.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="bg-[#EFF0EC] px-2 py-0.5 font-bold uppercase text-[#212120]">
                              {s.role}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#4F4F4E]">{s.shift}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStaffId(s.id);
                                  setStaffAlert(null);
                                  setShowStaffPassword(false);
                                  setStaffForm({
                                    name: s.name,
                                    email: s.email,
                                    role: s.role,
                                    shift: s.shift,
                                    password: '',
                                  });
                                }}
                                className="border border-[#212120]/25 bg-white px-2.5 py-1 font-bold text-[#212120] hover:bg-[#EFF0EC]"
                              >
                                Edit
                              </button>
                              {s.role !== 'owner' ? (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStaff(s.id)}
                                  className="font-semibold text-red-700 hover:underline"
                                >
                                  Nonaktifkan
                                </button>
                              ) : (
                                <span className="text-[#4F4F4E]">Owner Utama</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#212120]">
                  {editingStaffId ? 'Edit Data Staf / Kasir' : 'Tambah Akun Kasir'}
                </h2>
                {editingStaffId && (
                  <button
                    type="button"
                    disabled={staffSaving}
                    onClick={() => {
                      setEditingStaffId(null);
                      setStaffAlert(null);
                      setShowStaffPassword(false);
                      setStaffForm({
                        name: '',
                        email: '',
                        role: 'cashier',
                        shift: 'Shift Sore (15:00–23:00)',
                        password: '',
                      });
                    }}
                    className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              {staffAlert && (
                <div
                  role="alert"
                  className={`mt-3 flex items-start gap-2 border-l-4 px-3 py-2.5 text-xs font-semibold ${
                    staffAlert.type === 'success'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                      : 'border-red-600 bg-red-50 text-red-900'
                  }`}
                >
                  {staffAlert.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  )}
                  <span className="flex-1">{staffAlert.message}</span>
                </div>
              )}

              <form onSubmit={handleAddStaff} className="mt-4 space-y-3 text-sm">
                <div>
                  <label className="text-xs font-bold text-[#212120]">Nama Kasir</label>
                  <input
                    type="text"
                    required
                    disabled={staffSaving}
                    placeholder="Contoh: Budi Kasir"
                    value={staffForm.name}
                    onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2 disabled:bg-[#EFF0EC]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">Email Google (Gmail)</label>
                  <input
                    type="email"
                    required
                    disabled={staffSaving}
                    placeholder="kasir.gor@gmail.com"
                    value={staffForm.email}
                    onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2 disabled:bg-[#EFF0EC]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">Hak Akses (Peran)</label>
                  <select
                    disabled={staffSaving}
                    value={staffForm.role}
                    onChange={(e) =>
                      setStaffForm({
                        ...staffForm,
                        role: e.target.value as 'owner' | 'cashier',
                      })
                    }
                    className="mt-1 w-full border border-[#212120]/25 bg-white px-3 py-2 text-sm disabled:bg-[#EFF0EC]"
                  >
                    <option value="cashier">Kasir Lapangan (Matriks, POS &amp; Shift)</option>
                    <option value="owner">Admin / Co-Owner GOR (Akses Penuh Dasbor)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">Jadwal Shift</label>
                  <input
                    type="text"
                    disabled={staffSaving}
                    value={staffForm.shift}
                    onChange={(e) => setStaffForm({ ...staffForm, shift: e.target.value })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2 disabled:bg-[#EFF0EC]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#212120]">
                      Password Login {editingStaffId ? '(Opsional)' : '(Manual / Auto)'}
                    </label>
                    <button
                      type="button"
                      disabled={staffSaving}
                      onClick={generateAutoPassword}
                      className="inline-flex items-center gap-1 border border-[#212120]/25 bg-[#EFF0EC] px-2 py-0.5 text-[11px] font-bold text-[#212120] hover:bg-[#E0FF4F] disabled:opacity-50"
                    >
                      <KeyRound className="h-3 w-3" />
                      Auto Generate
                    </button>
                  </div>
                  <div className="relative mt-1 flex items-center">
                    <input
                      type={showStaffPassword ? 'text' : 'password'}
                      disabled={staffSaving}
                      placeholder={
                        editingStaffId
                          ? 'Kosongkan jika tidak mengubah password'
                          : 'Minimal 6 karakter atau klik Auto Generate'
                      }
                      value={staffForm.password}
                      onChange={(e) => {
                        setStaffForm({ ...staffForm, password: e.target.value });
                        setStaffPasswordCopied(false);
                      }}
                      className="w-full border border-[#212120]/25 px-3 py-2 pr-16 font-mono text-sm disabled:bg-[#EFF0EC]"
                    />
                    <div className="absolute right-1.5 flex items-center gap-1">
                      {staffForm.password && (
                        <button
                          type="button"
                          onClick={handleCopyStaffPassword}
                          title="Salin password"
                          className="p-1 text-[#4F4F4E] hover:text-[#212120]"
                        >
                          {staffPasswordCopied ? (
                            <Check className="h-4 w-4 text-emerald-700" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowStaffPassword((v) => !v)}
                        title={showStaffPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="p-1 text-[#4F4F4E] hover:text-[#212120]"
                      >
                        {showStaffPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-[#4F4F4E]">
                    {editingStaffId
                      ? 'Isi atau klik Auto Generate jika ingin mereset password login manual staf ini.'
                      : 'Staf dapat login dengan Gmail atau menggunakan Email + Password ini.'}
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={staffSaving}
                  className="flex w-full items-center justify-center gap-2 bg-[#212120] py-2.5 text-xs font-bold uppercase tracking-wider text-[#E0FF4F] transition-opacity hover:bg-[#00434A] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {staffSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {editingStaffId ? 'Menyimpan Perubahan...' : 'Menambahkan Staf...'}
                    </>
                  ) : editingStaffId ? (
                    'Simpan Perubahan Staf'
                  ) : (
                    '+ Tambah Kasir (Cek Hard Limit)'
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Riwayat Tutup Shift Kasir */}
          <div className="border border-[#212120]/15 bg-white">
            <div className="border-b border-[#212120]/15 bg-[#EFF0EC] px-5 py-3.5 text-base font-bold text-[#212120]">
              Riwayat Tutup Shift Kasir
            </div>
            <div className="divide-y divide-slate-100 p-4 text-xs">
              {(workspace.shifts || []).length === 0 ? (
                <p className="py-4 text-center text-[#4F4F4E]">
                  Belum ada rekap tutup shift kasir.
                </p>
              ) : (
                workspace.shifts.map((sh) => (
                  <div key={sh.id} className="py-3">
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
      )}

      {/* TAB 1D: PROFIL GOR, KOORDINAT GPS & STATUS LANGGANAN SAAS */}
      {tab === 'profile' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#212120]">
                Profil &amp; Koordinat GPS GOR
              </h2>
              <button
                type="button"
                onClick={handleDetectGorGps}
                className="border border-[#212120]/25 bg-[#EFF0EC] px-3 py-1.5 text-xs font-bold text-[#212120] hover:bg-[#E0FF4F]"
              >
                Ambil GPS Browser
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="text-xs font-bold text-[#212120]">Nama GOR</label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#212120]">Kota</label>
                  <input
                    type="text"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">WhatsApp Admin</label>
                  <input
                    type="tel"
                    value={profileForm.whatsappNumber}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, whatsappNumber: e.target.value })
                    }
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-[#212120]">Alamat Lengkap</label>
                <input
                  type="text"
                  value={profileForm.address}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#212120]">Jam Buka (WIB)</label>
                  <input
                    type="number"
                    min={5}
                    max={12}
                    value={profileForm.openHour}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, openHour: Number(e.target.value) })
                    }
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">Jam Tutup (WIB)</label>
                  <input
                    type="number"
                    min={18}
                    max={24}
                    value={profileForm.closeHour}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, closeHour: Number(e.target.value) })
                    }
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#212120]">Latitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={profileForm.latitude}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, latitude: Number(e.target.value) })
                    }
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2 font-sans tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#212120]">Longitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={profileForm.longitude}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, longitude: Number(e.target.value) })
                    }
                    className="mt-1 w-full border border-[#212120]/25 px-3 py-2 font-sans tabular-nums"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="bg-[#212120] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#E0FF4F]"
              >
                Simpan Profil &amp; GPS
              </button>
            </form>
          </div>

          <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-5">
            <h2 className="text-base font-bold text-[#212120]">Status Langganan SaaS</h2>
            <p className="mt-1 text-xs text-[#4F4F4E]">
              Aktif hingga <strong className="text-[#212120]">{workspace.tenant.subscriptionExpiresAt}</strong>
            </p>
            <div className="mt-4 space-y-3">
              {plans.map((plan) => {
                const isCurrent = plan.id === workspace.plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`flex items-center justify-between gap-3 border p-4 ${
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
                        className="shrink-0 bg-[#212120] px-3 py-1.5 text-xs font-bold text-[#E0FF4F]"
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
      )}

      {/* TAB 1E: LAPORAN & KEUANGAN KOMPLIT (HARIAN, MINGGUAN, BULANAN + KARTU STOK POS) */}
      {tab === 'reports' && reportData && (
        <div className="mt-6 space-y-6">
          {/* Period Revenue KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: `Hari Ini (${reportData.period.today})`, data: reportData.summary.today, accent: 'border-l-[#212120]' },
              { title: 'Minggu Ini (7 Hari)', data: reportData.summary.week, accent: 'border-l-[#00434A]' },
              { title: `Bulan Ini (${reportData.period.monthPrefix})`, data: reportData.summary.month, accent: 'border-l-emerald-600' },
              { title: 'Total Keseluruhan', data: reportData.summary.allTime, accent: 'border-l-amber-500' },
            ].map((card) => (
              <div
                key={card.title}
                className={`border border-[#212120]/15 border-l-4 ${card.accent} bg-white p-4 shadow-xs`}
              >
                <div className="text-xs font-bold uppercase tracking-wider text-[#4F4F4E]">
                  {card.title}
                </div>
                <div className="mt-1.5 font-sans text-2xl font-extrabold tabular-nums text-[#212120]">
                  {formatRp(card.data.totalRevenue)}
                </div>
                <div className="mt-2 space-y-0.5 border-t border-[#212120]/10 pt-2 text-xs text-[#4F4F4E]">
                  <div className="flex justify-between">
                    <span>Sewa ({card.data.bookingCount} sesi)</span>
                    <strong className="tabular-nums text-[#212120]">
                      {formatRp(card.data.courtRevenue)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Omzet POS Kantin</span>
                    <strong className="tabular-nums text-[#212120]">
                      {formatRp(card.data.posRevenue)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Laba Kotor POS</span>
                    <strong className="tabular-nums text-emerald-700">
                      +{formatRp(card.data.posProfit)}
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Daily Breakdown Table + Export CSV */}
          <div className="border border-[#212120]/15 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#212120]/15 bg-[#EFF0EC] px-5 py-3.5">
              <div>
                <h2 className="text-base font-bold text-[#212120]">
                  Rincian Pendapatan Harian (Lapangan + Kantin POS)
                </h2>
                <p className="text-xs text-[#4F4F4E]">
                  Memisahkan omzet sewa lapangan, omzet penjualan kantin, HPP/modal, dan laba kotor POS per tanggal.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportReportExcel}
                  className="inline-flex items-center gap-1.5 bg-emerald-700 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-emerald-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Excel (.xls)
                </button>
                <button
                  type="button"
                  onClick={handleExportReportCsv}
                  className="inline-flex items-center gap-1.5 bg-[#212120] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#E0FF4F] hover:bg-[#00434A]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#212120] text-white">
                  <tr>
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5 text-right">Sesi</th>
                    <th className="px-4 py-2.5 text-right">Sewa Lapangan</th>
                    <th className="px-4 py-2.5 text-right">Omzet POS</th>
                    <th className="px-4 py-2.5 text-right">Modal (HPP)</th>
                    <th className="px-4 py-2.5 text-right">Laba POS</th>
                    <th className="px-4 py-2.5 text-right">Total Pendapatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportData.dailyBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-[#4F4F4E]">
                        Belum ada data transaksi.
                      </td>
                    </tr>
                  ) : (
                    reportData.dailyBreakdown.map((row) => (
                      <tr key={row.date}>
                        <td className="px-4 py-2.5 font-bold tabular-nums text-[#212120]">
                          {row.date}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{row.bookingCount}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatRp(row.courtRevenue)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatRp(row.posRevenue)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#4F4F4E]">
                          {formatRp(row.posCost)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-700">
                          +{formatRp(row.posProfit)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-extrabold tabular-nums text-[#212120]">
                          {formatRp(row.totalRevenue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment Methods & POS Stock Movement Summary */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="border border-[#212120]/15 bg-white p-5 lg:col-span-5">
              <h2 className="text-base font-bold text-[#212120]">
                Rekap Metode Pembayaran &amp; Ringkasan POS
              </h2>
              <div className="mt-3 space-y-2 text-xs">
                {reportData.paymentBreakdown.map((pm) => (
                  <div
                    key={pm.method}
                    className="flex items-center justify-between border border-[#212120]/15 px-3.5 py-2.5"
                  >
                    <span className="font-bold uppercase text-[#212120]">
                      {pm.method.replace('_', ' ')} ({pm.count}x)
                    </span>
                    <span className="font-bold tabular-nums text-[#00434A]">
                      {formatRp(pm.amount)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#212120]/15 pt-4 text-xs">
                <div className="border border-[#212120]/15 bg-[#EFF0EC] p-3">
                  <div className="text-[#4F4F4E]">Total Barang Masuk</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums text-emerald-700">
                    +{reportData.posSummary.totalStockIn} unit
                  </div>
                </div>
                <div className="border border-[#212120]/15 bg-[#EFF0EC] p-3">
                  <div className="text-[#4F4F4E]">Total Barang Keluar</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums text-[#BC2D3B]">
                    -{reportData.posSummary.totalStockOut} unit
                  </div>
                </div>
              </div>

              {reportData.posSummary.lowStockItems.length > 0 && (
                <div className="mt-4 border-l-4 border-amber-500 bg-amber-50 p-3 text-xs text-amber-950">
                  <div className="font-bold">Peringatan Stok Menipis (≤ 10):</div>
                  <div className="mt-1">
                    {reportData.posSummary.lowStockItems
                      .map((i) => `${i.name} (${i.stock} ${i.unit})`)
                      .join(', ')}
                  </div>
                </div>
              )}
            </div>

            {/* Kartu Stok — Riwayat Keluar-Masuk Barang POS */}
            <div className="border border-[#212120]/15 bg-white lg:col-span-7">
              <div className="border-b border-[#212120]/15 bg-[#EFF0EC] px-5 py-3.5">
                <h2 className="text-base font-bold text-[#212120]">
                  Kartu Stok POS — Keluar &amp; Masuk Barang
                </h2>
              </div>
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#212120] text-white">
                    <tr>
                      <th className="px-3.5 py-2.5">Tipe</th>
                      <th className="px-3.5 py-2.5">Produk &amp; Catatan</th>
                      <th className="px-3.5 py-2.5 text-right">Qty</th>
                      <th className="px-3.5 py-2.5 text-right">Nilai</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportData.stockMovements.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-[#4F4F4E]">
                          Belum ada mutasi stok barang.
                        </td>
                      </tr>
                    ) : (
                      reportData.stockMovements.map((sm) => (
                        <tr key={sm.id}>
                          <td className="px-3.5 py-2.5">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                sm.type === 'in'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {sm.type === 'in' ? 'MASUK' : 'KELUAR'}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-bold text-[#212120]">{sm.itemName}</div>
                            <div className="text-[#4F4F4E]">
                              {sm.note} · {new Date(sm.createdAt).toLocaleString('id-ID')}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-bold tabular-nums">
                            {sm.type === 'in' ? `+${sm.qty}` : `-${sm.qty}`}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-bold tabular-nums text-[#212120]">
                            {formatRp(sm.qty * (sm.type === 'in' ? sm.buyPrice : sm.sellPrice))}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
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

            {/* QRIS Statis Preview & Upload (Mode A — Terintegrasi Simulasi) */}
            <div className="mt-5 border-t border-[#212120]/15 pt-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-[#212120]">
                  QRIS Statis GOR (Tampil di Checkout Pemain)
                </div>
                <span className="bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                  Aktif · Terintegrasi
                </span>
              </div>
              <div className="mt-3 flex flex-col items-center border-2 border-[#212120] bg-[#FAFAFA] p-4 text-center">
                <div className="font-display text-[10px] font-black uppercase tracking-widest text-[#212120]">
                  QRIS STATIS · {workspace.tenant.name}
                </div>
                {workspace.paymentSettings.staticQrisUrl ? (
                  <img
                    src={workspace.paymentSettings.staticQrisUrl}
                    alt="QRIS Statis GOR"
                    className="mt-2 max-h-40 border border-[#212120]/20 bg-white p-2 object-contain"
                  />
                ) : (
                  <div className="mt-2 border border-[#212120]/20 bg-white p-3">
                    <QrCode className="h-28 w-28 text-[#212120]" />
                  </div>
                )}
                <div className="mt-2 text-[11px] font-semibold text-[#4F4F4E]">
                  NMID: ID102539{workspace.tenant.id.slice(-4).toUpperCase()} · Bebas Biaya Admin
                </div>
              </div>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 border border-[#212120]/25 bg-[#EFF0EC] px-3.5 py-2 text-xs font-bold text-[#212120] hover:bg-[#E0FF4F]">
                Ganti / Unggah Gambar QRIS Statis Sendiri
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleStaticQrisUpload(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          {/* Mode B: Dynamic QRIS Sub-Account & Payouts (Mayar.id Integrated Simulation) */}
          <div className="rounded-none border border-[#212120]/15 bg-white p-5 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-blue-700">
                  Mode B · Mayar.id QRIS Dinamis Otomatis
                </div>
                <h2 className="mt-1 text-base font-bold text-[#212120]">
                  QRIS Dinamis Otomatis &amp; Pencairan Dana
                </h2>
              </div>
              <span className="bg-[#212120] px-2.5 py-1 text-[10px] font-bold uppercase text-[#E0FF4F]">
                Mayar.id · Simulasi Aktif
              </span>
            </div>

            {/* Integrated Mode B Dynamic QRIS Visual Preview */}
            <div className="mt-4 flex flex-col items-center border-2 border-[#212120] bg-[#FAFAFA] p-4 text-center">
              <div className="flex w-full items-center justify-between text-[10px] font-bold uppercase">
                <span className="bg-[#212120] px-2 py-0.5 text-[#E0FF4F]">MAYAR.ID QRIS DINAMIS</span>
                <span className="text-emerald-700">Webhook Auto-Lunas Aktif</span>
              </div>
              <div className="mt-3 border border-[#212120]/20 bg-white p-3">
                <QrCode className="h-28 w-28 text-[#212120]" />
              </div>
              <div className="mt-2 text-sm font-extrabold tabular-nums text-[#212120]">
                Contoh Nominal Otomatis: Rp97.500
              </div>
              <div className="mt-0.5 text-[11px] text-[#4F4F4E]">
                Sub-Account: {workspace.paymentSettings.pgSubaccountId || `MYR-SUB-${workspace.tenant.slug.toUpperCase()}`} · GOR Terima Bersih 100%
              </div>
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

      {/* TAB 5: SUPER ADMIN PLATFORM (Full Multi-Tenant, User/RBAC, Payment/Payout, Activation History) */}
      {tab === 'super_admin' && superOverview && (
        <div className="mt-6 space-y-6">
          {/* 4 Platform KPI Cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="border border-[#212120]/15 border-l-4 border-l-[#212120] bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-[#4F4F4E]">Tenant GOR Aktif</div>
              <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-[#212120]">
                {superOverview.stats.activeTenants} / {superOverview.stats.totalTenants}
              </div>
              <div className="mt-0.5 text-xs text-[#4F4F4E]">
                {superOverview.stats.totalUsers} User ({superOverview.stats.totalPlayers} Pemain)
              </div>
            </div>
            <div className="border border-[#212120]/15 border-l-4 border-l-emerald-600 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-[#4F4F4E]">MRR Langganan SaaS</div>
              <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-emerald-700">
                {formatRp(superOverview.stats.mrr)}
              </div>
              <div className="mt-0.5 text-xs text-[#4F4F4E]">
                Fee Layanan: {formatRp(superOverview.stats.totalPlatformFee)}
              </div>
            </div>
            <div className="border border-[#212120]/15 border-l-4 border-l-[#00434A] bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-[#4F4F4E]">GMV QRIS Dinamis</div>
              <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-[#212120]">
                {formatRp(superOverview.stats.totalPgGmv)}
              </div>
              <div className="mt-0.5 text-xs text-[#4F4F4E]">
                Total Payout: {formatRp(superOverview.stats.totalPayouts)}
              </div>
            </div>
            <div className="border border-[#212120]/15 border-l-4 border-l-amber-500 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-[#4F4F4E]">Antrean Verifikasi KYC</div>
              <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-amber-700">
                {superOverview.stats.pendingKycCount} Tenant
              </div>
              <div className="mt-0.5 text-xs text-[#4F4F4E]">
                Sub-Account QRIS Dinamis
              </div>
            </div>
          </div>

          {/* Super Admin Sub-Navigation */}
          <div className="flex flex-wrap gap-2 border-b border-[#212120]/15 pb-3">
            {[
              { id: 'reports', label: 'Laporan Platform & Langganan' },
              { id: 'tenants', label: `Kelola Tenant GOR (${superOverview.tenantSummaries.length})` },
              { id: 'users', label: `User & Pemain RBAC (${superOverview.users.length})` },
              { id: 'payments', label: `Pembayaran & Payout (${superOverview.payments.length})` },
              { id: 'history', label: `Riwayat Aktivasi & Log (${superOverview.activationHistory.length})` },
            ].map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() =>
                  setSaSubTab(
                    sub.id as 'reports' | 'tenants' | 'users' | 'payments' | 'history'
                  )
                }
                className={`px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                  saSubTab === sub.id
                    ? 'bg-[#212120] text-[#E0FF4F]'
                    : 'border border-[#212120]/20 bg-white text-[#212120] hover:bg-[#EFF0EC]'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {/* SUB-TAB 0: LAPORAN PLATFORM, PENDAPATAN SAAS, FEE SUB-ACCOUNT & STATUS LANGGANAN */}
          {saSubTab === 'reports' && (
            <div className="space-y-6">
              {/* Filter Bar: Harian / Bulanan / Range Periode + Export */}
              <div className="border border-[#212120]/15 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#4F4F4E]">
                      Filter Periode:
                    </span>
                    {(
                      [
                        { id: 'daily', label: 'Harian' },
                        { id: 'monthly', label: 'Bulanan' },
                        { id: 'range', label: 'Range Periode' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSaReportMode(m.id)}
                        className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider ${
                          saReportMode === m.id
                            ? 'bg-[#212120] text-[#E0FF4F]'
                            : 'border border-[#212120]/25 bg-white text-[#212120] hover:bg-[#EFF0EC]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {saReportMode === 'daily' && (
                      <input
                        type="date"
                        value={saReportDate}
                        onChange={(e) => setSaReportDate(e.target.value)}
                        className="border border-[#212120]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#212120]"
                      />
                    )}
                    {saReportMode === 'monthly' && (
                      <input
                        type="month"
                        value={saReportMonth}
                        onChange={(e) => setSaReportMonth(e.target.value)}
                        className="border border-[#212120]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#212120]"
                      />
                    )}
                    {saReportMode === 'range' && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <input
                          type="date"
                          value={saReportStart}
                          onChange={(e) => setSaReportStart(e.target.value)}
                          className="border border-[#212120]/25 bg-white px-2.5 py-1.5 font-bold text-[#212120]"
                        />
                        <span className="font-bold text-[#4F4F4E]">s/d</span>
                        <input
                          type="date"
                          value={saReportEnd}
                          onChange={(e) => setSaReportEnd(e.target.value)}
                          className="border border-[#212120]/25 bg-white px-2.5 py-1.5 font-bold text-[#212120]"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={loadSaReport}
                      disabled={saReportLoading}
                      className="inline-flex items-center gap-1.5 border border-[#212120]/25 bg-[#EFF0EC] px-3 py-1.5 text-xs font-bold text-[#212120] hover:bg-[#E0FF4F] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${saReportLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={handleExportSaReportCsv}
                      disabled={!saReport}
                      className="inline-flex items-center gap-1.5 border border-[#212120]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#212120] hover:bg-[#EFF0EC] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={handleExportSaReportExcel}
                      disabled={!saReport}
                      className="inline-flex items-center gap-1.5 bg-[#212120] px-3 py-1.5 text-xs font-bold text-[#E0FF4F] hover:bg-[#00434A] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Excel (.xls)
                    </button>
                  </div>
                </div>

                {saReport && (
                  <p className="mt-2.5 text-xs text-[#4F4F4E]">
                    Menampilkan periode{' '}
                    <strong className="text-[#212120]">
                      {saReport.filter.rangeStart} s/d {saReport.filter.rangeEnd}
                    </strong>{' '}
                    ({saReport.filter.daysInPeriod} hari · {saReport.financialSummary.transactionCount}{' '}
                    transaksi terverifikasi).
                  </p>
                )}
              </div>

              {saReport && (
                <>
                  {/* 4 Financial KPI Cards for Selected Period */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="border border-[#212120]/15 border-l-4 border-l-emerald-600 bg-white p-4">
                      <div className="text-xs font-medium text-[#4F4F4E]">
                        Pendapatan Langganan SaaS
                      </div>
                      <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-emerald-700">
                        {formatRp(saReport.financialSummary.saasRevenue)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#4F4F4E]">
                        MRR Aktif: {formatRp(saReport.financialSummary.mrr)}/bulan
                      </div>
                    </div>
                    <div className="border border-[#212120]/15 border-l-4 border-l-[#00434A] bg-white p-4">
                      <div className="text-xs font-medium text-[#4F4F4E]">
                        Biaya Layanan Sub-Account
                      </div>
                      <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-[#00434A]">
                        {formatRp(saReport.financialSummary.subAccountFeeRevenue)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#4F4F4E]">
                        {saReport.tenantCounts.verifiedSubAccount} Sub-Account aktif ·{' '}
                        {saReport.tenantCounts.pendingKyc} pending KYC
                      </div>
                    </div>
                    <div className="border border-[#212120]/15 border-l-4 border-l-[#212120] bg-white p-4">
                      <div className="text-xs font-medium text-[#4F4F4E]">
                        Total Pendapatan Platform
                      </div>
                      <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-[#212120]">
                        {formatRp(saReport.financialSummary.totalPlatformIncome)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#4F4F4E]">
                        SaaS + Biaya Layanan Sub-Account
                      </div>
                    </div>
                    <div className="border border-[#212120]/15 border-l-4 border-l-amber-500 bg-white p-4">
                      <div className="text-xs font-medium text-[#4F4F4E]">
                        GMV QRIS Dinamis &amp; Payout
                      </div>
                      <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-[#212120]">
                        {formatRp(saReport.financialSummary.pgGmv)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#4F4F4E]">
                        Payout dicairkan: {formatRp(saReport.financialSummary.payoutTotal)}
                      </div>
                    </div>
                  </div>

                  {/* 5 Clickable Tenant Activation & Overdue Status Cards */}
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                    {(
                      [
                        {
                          id: 'all',
                          label: 'Total Tenant / GOR',
                          count: saReport.tenantCounts.total,
                          accent: 'border-l-[#212120] text-[#212120]',
                        },
                        {
                          id: 'active',
                          label: 'Aktif Normal',
                          count: saReport.tenantCounts.active,
                          accent: 'border-l-emerald-600 text-emerald-700',
                        },
                        {
                          id: 'expiring_soon',
                          label: 'Akan Berakhir (≤7h)',
                          count: saReport.tenantCounts.expiringSoon,
                          accent: 'border-l-amber-500 text-amber-700',
                        },
                        {
                          id: 'overdue',
                          label: 'Lewat Pembayaran',
                          count: saReport.tenantCounts.overdue,
                          accent: 'border-l-red-600 text-red-700',
                        },
                        {
                          id: 'suspended',
                          label: 'Disuspend',
                          count: saReport.tenantCounts.suspended,
                          accent: 'border-l-slate-500 text-slate-600',
                        },
                      ] as const
                    ).map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setSaBillingFilter(card.id)}
                        className={`border border-[#212120]/15 border-l-4 p-3.5 text-left transition-colors ${
                          card.accent
                        } ${
                          saBillingFilter === card.id
                            ? 'bg-[#E0FF4F]/35 ring-1 ring-[#212120]'
                            : 'bg-white hover:bg-[#FAFAFA]'
                        }`}
                      >
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#4F4F4E]">
                          {card.label}
                        </div>
                        <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums">
                          {card.count}
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Tabel Monitoring Status Aktivasi, Masa Langganan, Overdue & Kontribusi per Tenant */}
                  <div className="border border-[#212120]/15 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#212120]/15 bg-[#EFF0EC] px-5 py-3.5">
                      <div>
                        <h3 className="text-sm font-bold text-[#212120]">
                          Monitoring Tenant, Masa Aktif Langganan &amp; Pendapatan per GOR
                        </h3>
                        <p className="text-xs text-[#4F4F4E]">
                          Diurutkan otomatis dari tenant yang lewat pembayaran / segera berakhir.
                        </p>
                      </div>
                      <input
                        type="text"
                        value={saReportSearch}
                        onChange={(e) => setSaReportSearch(e.target.value)}
                        placeholder="Cari nama GOR, kota, atau owner..."
                        className="w-full border border-[#212120]/25 bg-white px-3 py-1.5 text-xs sm:w-64"
                      />
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                            <th className="px-4 py-3 font-semibold">Tenant GOR &amp; Owner</th>
                            <th className="px-4 py-3 font-semibold">Paket SaaS</th>
                            <th className="px-4 py-3 font-semibold">Status &amp; Masa Aktif</th>
                            <th className="px-4 py-3 font-semibold">Sub-Account</th>
                            <th className="px-4 py-3 text-right font-semibold">SaaS + Fee Periode</th>
                            <th className="px-4 py-3 text-right font-semibold">Aksi Cepat</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {saReport.tenantReports
                            .filter((r) => {
                              if (saBillingFilter !== 'all' && r.billingStatus !== saBillingFilter) {
                                return false;
                              }
                              const q = saReportSearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                r.tenantName.toLowerCase().includes(q) ||
                                r.city.toLowerCase().includes(q) ||
                                (r.ownerEmail || '').toLowerCase().includes(q)
                              );
                            })
                            .map((r) => (
                              <tr key={r.tenantId}>
                                <td className="px-4 py-3">
                                  <div className="font-bold text-[#212120]">{r.tenantName}</div>
                                  <div className="text-[#4F4F4E]">
                                    {r.city} · {r.courtsCount} lap · {r.ownerEmail || 'Tanpa owner'}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="font-bold text-[#212120]">{r.planName}</div>
                                  <div className="font-sans tabular-nums text-[#4F4F4E]">
                                    {formatRp(r.planPriceMonthly)}/bln
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase ${
                                      r.billingStatus === 'overdue'
                                        ? 'bg-red-100 text-red-800'
                                        : r.billingStatus === 'expiring_soon'
                                        ? 'bg-amber-100 text-amber-800'
                                        : r.billingStatus === 'suspended'
                                        ? 'bg-slate-200 text-slate-700'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                  >
                                    {r.billingStatus === 'overdue'
                                      ? `Lewat ${Math.abs(r.daysRemaining)} hari`
                                      : r.billingStatus === 'expiring_soon'
                                      ? `Berakhir ${r.daysRemaining} hari lagi`
                                      : r.billingStatus === 'suspended'
                                      ? 'Disuspend'
                                      : `Aktif (${r.daysRemaining} hari)`}
                                  </span>
                                  <div className="mt-1 font-mono text-[11px] text-[#4F4F4E]">
                                    s/d {r.subscriptionExpiresAt}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="font-semibold">
                                    {r.kycStatus === 'verified' ? (
                                      <span className="text-emerald-700">Verified</span>
                                    ) : r.kycStatus === 'pending' ? (
                                      <span className="text-amber-700">Pending KYC</span>
                                    ) : (
                                      <span className="text-[#4F4F4E]">Manual</span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-[#4F4F4E]">
                                    GMV: {formatRp(r.periodPgGmv)}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right font-sans tabular-nums">
                                  <div className="font-extrabold text-[#212120]">
                                    {formatRp(r.periodTotalContribution)}
                                  </div>
                                  <div className="text-[11px] text-[#4F4F4E]">
                                    SaaS {formatRp(r.periodSaasRevenue)} · Fee{' '}
                                    {formatRp(r.periodSubAccountFee)}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="inline-flex flex-wrap justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSaExtendTenant(r.tenantId, r.tenantName, 30)
                                      }
                                      className="bg-[#212120] px-2.5 py-1 text-[11px] font-bold text-[#E0FF4F] hover:bg-[#00434A]"
                                    >
                                      +30 Hari
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSaTenantUpdate(
                                          r.tenantId,
                                          { isActive: !r.isActive },
                                          r.isActive
                                            ? `${r.tenantName} disuspend.`
                                            : `${r.tenantName} diaktifkan kembali.`
                                        )
                                      }
                                      className={`px-2.5 py-1 text-[11px] font-bold ${
                                        r.isActive
                                          ? 'border border-red-300 text-red-700 hover:bg-red-50'
                                          : 'bg-emerald-700 text-white'
                                      }`}
                                    >
                                      {r.isActive ? 'Suspend' : 'Aktifkan'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Tabel Rekap Harian Transaksi & Biaya Layanan Sub-Account */}
                  <div className="border border-[#212120]/15 bg-white">
                    <div className="border-b border-[#212120]/15 bg-[#EFF0EC] px-5 py-3 text-sm font-bold text-[#212120]">
                      Rincian Harian Transaksi &amp; Biaya Layanan Sub-Account ({saReport.filter.rangeStart} s/d {saReport.filter.rangeEnd})
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                            <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                            <th className="px-4 py-2.5 text-right font-semibold">Transaksi</th>
                            <th className="px-4 py-2.5 text-right font-semibold">GMV QRIS</th>
                            <th className="px-4 py-2.5 text-right font-semibold">Biaya Layanan Sub-Account</th>
                            <th className="px-4 py-2.5 text-right font-semibold">Estimasi SaaS/Hari</th>
                            <th className="px-4 py-2.5 text-right font-semibold">Payout Dicairkan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {saReport.dailyBreakdown.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-6 text-center text-[#4F4F4E]">
                                Belum ada transaksi pembayaran pada periode yang dipilih.
                              </td>
                            </tr>
                          ) : (
                            saReport.dailyBreakdown.map((d) => (
                              <tr key={d.date}>
                                <td className="px-4 py-2.5 font-mono font-bold text-[#212120]">
                                  {d.date}
                                </td>
                                <td className="px-4 py-2.5 text-right font-sans tabular-nums">
                                  {d.txCount}
                                </td>
                                <td className="px-4 py-2.5 text-right font-sans tabular-nums">
                                  {formatRp(d.pgGmv)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-sans font-bold tabular-nums text-[#00434A]">
                                  {formatRp(d.subAccountFee)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-sans tabular-nums text-emerald-700">
                                  {formatRp(d.estimatedSaasDaily)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-sans tabular-nums text-[#4F4F4E]">
                                  {formatRp(d.payoutAmount)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* SUB-TAB A: KELOLA TENANT GOR & VERIFIKASI KYC */}
          {saSubTab === 'tenants' && (
            <div className="overflow-x-auto border border-[#212120]/15 bg-white">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                    <th className="px-4 py-3 font-semibold">Tenant GOR &amp; Owner</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Paket Langganan</th>
                    <th className="px-4 py-3 font-semibold">Lapangan / Staf</th>
                    <th className="px-4 py-3 font-semibold">KYC QRIS</th>
                    <th className="px-4 py-3 text-right font-semibold">Aksi Admin</th>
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
                        <div className="mt-0.5 text-[#00434A]">
                          Owner: {item.ownerEmail || 'Belum ditautkan'} · Aktif s/d{' '}
                          {item.tenant.subscriptionExpiresAt}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-1 text-xs font-bold ${
                            item.tenant.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {item.tenant.isActive ? 'Aktif' : 'Disuspend'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={item.tenant.subscriptionPlanId}
                          onChange={(e) =>
                            handleSaTenantUpdate(
                              item.tenant.id,
                              {
                                subscriptionPlanId: e.target.value as
                                  | 'starter'
                                  | 'growth'
                                  | 'pro',
                              },
                              `Paket ${item.tenant.name} diubah ke ${e.target.value.toUpperCase()}.`
                            )
                          }
                          className="border border-[#212120]/25 bg-white px-2.5 py-1.5 text-xs font-bold text-[#212120]"
                        >
                          <option value="starter">Starter (Rp25rb)</option>
                          <option value="growth">Growth (Rp50rb)</option>
                          <option value="pro">Pro (Rp120rb)</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 font-sans tabular-nums text-[#212120]">
                        {item.courtsCount}/{item.plan.maxCourts ?? '∞'} lap · {item.staffCount}{' '}
                        staf
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {item.paymentSettings.kycStatus === 'verified' ? (
                          <span className="text-emerald-700">Terverifikasi</span>
                        ) : item.paymentSettings.kycStatus === 'pending' ? (
                          <span className="text-amber-700">Menunggu Review</span>
                        ) : (
                          <span className="text-[#4F4F4E]">Manual Saja</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleSaTenantUpdate(
                                item.tenant.id,
                                { isActive: !item.tenant.isActive },
                                item.tenant.isActive
                                  ? `${item.tenant.name} disuspend.`
                                  : `${item.tenant.name} diaktifkan kembali.`
                              )
                            }
                            className={`px-2.5 py-1.5 font-bold ${
                              item.tenant.isActive
                                ? 'border border-red-300 text-red-700 hover:bg-red-50'
                                : 'bg-emerald-700 text-white'
                            }`}
                          >
                            {item.tenant.isActive ? 'Suspend' : 'Aktifkan'}
                          </button>
                          {item.paymentSettings.kycStatus === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleVerifyKyc(item.tenant.id, true)}
                                className="inline-flex items-center gap-1 bg-emerald-700 px-2.5 py-1.5 font-bold text-white"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                ACC KYC
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVerifyKyc(item.tenant.id, false)}
                                className="border border-[#212120]/25 px-2.5 py-1.5 font-semibold text-[#212120]"
                              >
                                Tolak
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* SUB-TAB B: MANAGEMENT USER SEMUA LEVEL (FILTER BY TENANT + ROLE + CRUD) */}
          {saSubTab === 'users' && (() => {
            const tenantFilteredUsers = superOverview.users.filter((u) => {
              if (saTenantFilter === 'all') return true;
              if (saTenantFilter === 'global') {
                return !u.tenantId && (u.bookedTenantIds || []).length === 0;
              }
              return (
                u.tenantId === saTenantFilter ||
                (u.bookedTenantIds || []).includes(saTenantFilter)
              );
            });

            const displayedUsers = tenantFilteredUsers.filter((u) => {
              if (saRoleFilter !== 'all' && u.role !== saRoleFilter) return false;
              if (!saUserSearch.trim()) return true;
              const q = saUserSearch.toLowerCase();
              return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.phoneWa || '').toLowerCase().includes(q)
              );
            });

            return (
              <div className="space-y-4">
                {/* Filter Bar: Search + Filter Tenant GOR + Filter Level + Add User Button */}
                <div className="space-y-3 border border-[#212120]/15 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={saUserSearch}
                        onChange={(e) => setSaUserSearch(e.target.value)}
                        placeholder="Cari nama, email, atau no. WhatsApp..."
                        className="w-full max-w-xs border border-[#212120]/25 px-3 py-2 text-sm focus:border-[#212120] focus:outline-none"
                      />
                      <select
                        value={saTenantFilter}
                        onChange={(e) => setSaTenantFilter(e.target.value)}
                        aria-label="Filter Berdasarkan Tenant GOR"
                        className="border border-[#212120]/25 bg-white px-3 py-2 text-xs font-bold text-[#212120]"
                      >
                        <option value="all">Semua Tenant GOR ({superOverview.users.length} user)</option>
                        <option value="global">Global / Tanpa Tenant</option>
                        {superOverview.tenantSummaries.map((t) => (
                          <option key={t.tenant.id} value={t.tenant.id}>
                            Tenant: {t.tenant.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSaAddUserOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 bg-[#212120] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#E0FF4F] hover:bg-[#00434A]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {saAddUserOpen ? 'Tutup Form' : 'Tambah User Baru'}
                    </button>
                  </div>

                  {/* Role Level Filter Pills with Dynamic Counts */}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[#212120]/10 pt-3">
                    {[
                      { id: 'all', label: 'Semua Level', count: tenantFilteredUsers.length },
                      {
                        id: 'super_admin',
                        label: 'Super Admin',
                        count: tenantFilteredUsers.filter((u) => u.role === 'super_admin').length,
                      },
                      {
                        id: 'owner',
                        label: 'Owner GOR',
                        count: tenantFilteredUsers.filter((u) => u.role === 'owner').length,
                      },
                      {
                        id: 'cashier',
                        label: 'Kasir',
                        count: tenantFilteredUsers.filter((u) => u.role === 'cashier').length,
                      },
                      {
                        id: 'player',
                        label: 'Pemain',
                        count: tenantFilteredUsers.filter((u) => u.role === 'player').length,
                      },
                    ].map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSaRoleFilter(r.id)}
                        className={`px-3 py-1.5 text-xs font-bold ${
                          saRoleFilter === r.id
                            ? 'bg-[#212120] text-[#E0FF4F]'
                            : 'bg-[#EFF0EC] text-[#212120] hover:bg-[#E3E4DF]'
                        }`}
                      >
                        {r.label} ({r.count})
                      </button>
                    ))}
                  </div>
                </div>

                {/* Collapsible Form Tambah User Baru (All Levels) */}
                {saAddUserOpen && (
                  <form
                    onSubmit={handleSaCreateUser}
                    className="grid grid-cols-1 gap-3 border-2 border-[#212120] bg-white p-5 text-sm sm:grid-cols-6"
                  >
                    <div className="sm:col-span-6 font-display text-xs font-black uppercase tracking-wider text-[#212120]">
                      Tambah User Baru (Semua Level RBAC)
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="Nama Lengkap"
                      value={saNewUserForm.name}
                      onChange={(e) =>
                        setSaNewUserForm({ ...saNewUserForm, name: e.target.value })
                      }
                      className="border border-[#212120]/25 px-3 py-2 sm:col-span-2"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email (Gmail / Email Aktif)"
                      value={saNewUserForm.email}
                      onChange={(e) =>
                        setSaNewUserForm({ ...saNewUserForm, email: e.target.value })
                      }
                      className="border border-[#212120]/25 px-3 py-2 sm:col-span-2"
                    />
                    <input
                      type="tel"
                      placeholder="No. WhatsApp (Opsional)"
                      value={saNewUserForm.phoneWa}
                      onChange={(e) =>
                        setSaNewUserForm({ ...saNewUserForm, phoneWa: e.target.value })
                      }
                      className="border border-[#212120]/25 px-3 py-2 sm:col-span-2"
                    />
                    <input
                      type="password"
                      placeholder="Password Awal (min 6, opsional)"
                      value={saNewUserForm.password}
                      onChange={(e) =>
                        setSaNewUserForm({ ...saNewUserForm, password: e.target.value })
                      }
                      className="border border-[#212120]/25 px-3 py-2 sm:col-span-2"
                    />
                    <select
                      value={saNewUserForm.role}
                      onChange={(e) =>
                        setSaNewUserForm({
                          ...saNewUserForm,
                          role: e.target.value as 'player' | 'cashier' | 'owner' | 'super_admin',
                        })
                      }
                      className="border border-[#212120]/25 bg-white px-3 py-2 text-xs font-bold sm:col-span-2"
                    >
                      <option value="player">Pemain (Player)</option>
                      <option value="cashier">Kasir Lapangan</option>
                      <option value="owner">Owner GOR</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                    {saNewUserForm.role === 'owner' || saNewUserForm.role === 'cashier' ? (
                      <select
                        value={
                          saNewUserForm.tenantId ||
                          superOverview.tenantSummaries[0]?.tenant.id ||
                          ''
                        }
                        onChange={(e) =>
                          setSaNewUserForm({ ...saNewUserForm, tenantId: e.target.value })
                        }
                        className="border border-[#212120]/25 bg-white px-3 py-2 text-xs font-semibold sm:col-span-2"
                      >
                        {superOverview.tenantSummaries.map((t) => (
                          <option key={t.tenant.id} value={t.tenant.id}>
                            {t.tenant.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="flex items-center border border-[#212120]/15 bg-[#FAFAFA] px-3 py-2 text-xs text-[#4F4F4E] sm:col-span-2">
                        Akses Global Lintas GOR
                      </div>
                    )}
                    <div className="flex justify-end gap-2 sm:col-span-6">
                      <button
                        type="button"
                        onClick={() => setSaAddUserOpen(false)}
                        className="border border-[#212120]/25 px-4 py-2 text-xs font-bold text-[#212120]"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="bg-[#212120] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#E0FF4F]"
                      >
                        Simpan User Baru
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto border border-[#212120]/15 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                        <th className="px-4 py-3 font-semibold">Nama &amp; Email</th>
                        <th className="px-4 py-3 font-semibold">WhatsApp</th>
                        <th className="px-4 py-3 font-semibold">Booking</th>
                        <th className="px-4 py-3 font-semibold">Level / Peran</th>
                        <th className="px-4 py-3 font-semibold">Tenant GOR</th>
                        <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-[#4F4F4E]">
                            Tidak ada user yang cocok dengan filter tenant/level yang dipilih.
                          </td>
                        </tr>
                      ) : (
                        displayedUsers.map((u) => (
                          <tr key={u.id}>
                            <td className="px-4 py-3">
                              <div className="font-bold text-[#212120]">{u.name}</div>
                              <div className="text-[#4F4F4E]">{u.email}</div>
                            </td>
                            <td className="px-4 py-3 tabular-nums text-[#212120]">
                              {u.phoneWa || '—'}
                            </td>
                            <td className="px-4 py-3 font-bold tabular-nums text-[#212120]">
                              {u.bookingsCount}x
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={u.role}
                                onChange={(e) =>
                                  handleSaUserRoleChange(
                                    u.id,
                                    e.target.value as
                                      | 'player'
                                      | 'cashier'
                                      | 'owner'
                                      | 'super_admin',
                                    u.tenantId || superOverview.tenantSummaries[0]?.tenant.id
                                  )
                                }
                                className="border border-[#212120]/25 bg-white px-2.5 py-1.5 text-xs font-bold text-[#212120]"
                              >
                                <option value="player">Pemain (Player)</option>
                                <option value="cashier">Kasir Lapangan</option>
                                <option value="owner">Owner GOR</option>
                                <option value="super_admin">Super Admin</option>
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              {u.role === 'owner' || u.role === 'cashier' ? (
                                <select
                                  value={u.tenantId || ''}
                                  onChange={(e) =>
                                    handleSaUserRoleChange(u.id, u.role, e.target.value)
                                  }
                                  className="border border-[#212120]/25 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#212120]"
                                >
                                  {superOverview.tenantSummaries.map((t) => (
                                    <option key={t.tenant.id} value={t.tenant.id}>
                                      {t.tenant.name}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[#4F4F4E]">
                                  {(u.bookedTenantIds || []).length > 0
                                    ? `Main di ${u.bookedTenantIds.length} GOR`
                                    : 'Global Lintas GOR'}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {currentUser?.id === u.id ? (
                                <span className="text-[#4F4F4E]">Akun Anda</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSaDeleteUser(u.id, u.name)}
                                  className="border border-red-300 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                                >
                                  Hapus
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* SUB-TAB C: MANAJEMEN PEMBAYARAN & PAYOUT PLATFORM */}
          {saSubTab === 'payments' && (
            <div className="space-y-6">
              {/* Tenant Payouts */}
              <div className="border border-[#212120]/15 bg-white">
                <div className="border-b border-[#212120]/15 bg-[#EFF0EC] px-4 py-3 text-sm font-bold text-[#212120]">
                  Pencairan Dana (Payout) Sub-Account Tenant
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                        <th className="px-4 py-2.5">Tenant GOR</th>
                        <th className="px-4 py-2.5">Rekening Tujuan</th>
                        <th className="px-4 py-2.5">Nominal</th>
                        <th className="px-4 py-2.5">Ref PG</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {superOverview.payouts.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-[#4F4F4E]">
                            Belum ada pengajuan pencairan dana.
                          </td>
                        </tr>
                      ) : (
                        superOverview.payouts.map((po) => (
                          <tr key={po.id}>
                            <td className="px-4 py-3 font-bold text-[#212120]">
                              {po.tenantName}
                            </td>
                            <td className="px-4 py-3 text-[#4F4F4E]">
                              {po.bankName} {po.accountNumber} a.n. {po.accountHolder}
                            </td>
                            <td className="px-4 py-3 font-bold tabular-nums text-[#212120]">
                              {formatRp(po.amount)}
                            </td>
                            <td className="px-4 py-3 font-mono text-[#4F4F4E]">
                              {po.pgPayoutId}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 font-bold uppercase ${
                                  po.status === 'completed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {po.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaPayoutStatus(
                                    po.id,
                                    po.status === 'completed' ? 'processing' : 'completed'
                                  )
                                }
                                className="border border-[#212120]/25 px-2.5 py-1 font-bold text-[#212120] hover:bg-[#E0FF4F]"
                              >
                                {po.status === 'completed'
                                  ? 'Tandai Proses'
                                  : 'Tandai Selesai'}
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Platform Payment Transactions */}
              <div className="border border-[#212120]/15 bg-white">
                <div className="border-b border-[#212120]/15 bg-[#EFF0EC] px-4 py-3 text-sm font-bold text-[#212120]">
                  Monitoring Transaksi Pembayaran Lintas GOR
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#212120]/15 bg-[#212120] text-white">
                        <th className="px-4 py-2.5">Tenant GOR</th>
                        <th className="px-4 py-2.5">Pelanggan</th>
                        <th className="px-4 py-2.5">Metode</th>
                        <th className="px-4 py-2.5">Nominal</th>
                        <th className="px-4 py-2.5">Fee Platform</th>
                        <th className="px-4 py-2.5">Verifikator</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {superOverview.payments.map((pay) => (
                        <tr key={pay.id}>
                          <td className="px-4 py-3 font-bold text-[#212120]">
                            {pay.tenantName}
                          </td>
                          <td className="px-4 py-3 text-[#212120]">{pay.customerName}</td>
                          <td className="px-4 py-3 uppercase text-[#4F4F4E]">
                            {pay.method.replace('_', ' ')}
                          </td>
                          <td className="px-4 py-3 font-bold tabular-nums text-[#212120]">
                            {formatRp(pay.amount)}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-emerald-700">
                            {formatRp(pay.convenienceFee)}
                          </td>
                          <td className="px-4 py-3 text-[#4F4F4E]">
                            {pay.verifiedBy || pay.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB D: RIWAYAT AKTIVASI TENANT & AUDIT LOG PLATFORM */}
          {saSubTab === 'history' && (
            <div className="border border-[#212120]/15 bg-white">
              <div className="border-b border-[#212120]/15 bg-[#EFF0EC] px-4 py-3 text-sm font-bold text-[#212120]">
                Riwayat Aktivasi Tenant &amp; Log Administrasi Platform
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {superOverview.activationHistory.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-start justify-between gap-4 px-4 py-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="bg-[#212120] px-2 py-0.5 text-[10px] font-bold uppercase text-[#E0FF4F]">
                          {log.action}
                        </span>
                        <span className="font-bold text-[#212120]">{log.tenantName}</span>
                        <span className="text-[#4F4F4E]">oleh {log.actorName}</span>
                      </div>
                      <p className="mt-1 text-[#212120]">{log.detail}</p>
                    </div>
                    <span className="shrink-0 tabular-nums text-[#4F4F4E]">
                      {new Date(log.createdAt).toLocaleString('id-ID')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
        </div>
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

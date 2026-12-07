import crypto from 'crypto';
import { Pool } from 'pg';
import type {
  AuditLog,
  Booking,
  CashierShift,
  Court,
  CourtScreenConfig,
  FloorType,
  OpenBillItem,
  PaymentRecord,
  Player,
  PosItem,
  PricingRule,
  RecurringSchedule,
  StaffMember,
  StockMovement,
  SubscriptionPlan,
  Tenant,
  TenantAd,
  TenantPaymentSettings,
  TenantPayout,
  TenantVoucher,
} from '../types.ts';

export interface AppDataState {
  plans: SubscriptionPlan[];
  tenants: Tenant[];
  players: Player[];
  courts: Court[];
  pricingRules: PricingRule[];
  recurringSchedules: RecurringSchedule[];
  bookings: Booking[];
  vouchers: TenantVoucher[];
  voucherRedemptions: Array<{
    id: string;
    voucherId: string;
    playerId: string;
    bookingId: string;
    usedAt: string;
  }>;
  posItems: PosItem[];
  stockMovements: StockMovement[];
  courtScreens: CourtScreenConfig[];
  tenantAds: TenantAd[];
  paymentSettings: TenantPaymentSettings[];
  payments: PaymentRecord[];
  payouts: TenantPayout[];
  staff: StaffMember[];
  shifts: CashierShift[];
  auditLogs: AuditLog[];
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createSeedState(): AppDataState {
  const today = getTodayIsoDate();
  const nowHour = Math.min(Math.max(new Date().getHours(), 9), 20);

  const plans: SubscriptionPlan[] = [
    {
      id: 'starter',
      name: 'Starter',
      tagline: '1–2 Lapangan · GOR komunitas & skala kecil',
      maxCourts: 2,
      maxAds: 3,
      maxStaff: 1,
      hasPos: false,
      hasVouchers: false,
      hasPg: false,
      hasCrm: false,
      priceMonthly: 25000,
    },
    {
      id: 'growth',
      name: 'Growth',
      tagline: '3–5 Lapangan · Mayoritas GOR bulu tangkis komersial',
      maxCourts: 5,
      maxAds: 10,
      maxStaff: 3,
      hasPos: true,
      hasVouchers: true,
      hasPg: true,
      hasCrm: false,
      priceMonthly: 50000,
    },
    {
      id: 'pro',
      name: 'Pro',
      tagline: 'Di atas 5 Lapangan · Sport center & multi-kasir',
      maxCourts: null,
      maxAds: null,
      maxStaff: null,
      hasPos: true,
      hasVouchers: true,
      hasPg: true,
      hasCrm: true,
      priceMonthly: 120000,
    },
  ];

  const tenants: Tenant[] = [
    {
      id: 't-senayan',
      name: 'GOR Smash Arena Senayan',
      slug: 'gor-smash-senayan',
      address: 'Jl. Asia Afrika No. 48, Gelora, Tanah Abang',
      city: 'Jakarta Selatan',
      latitude: -6.2246,
      longitude: 106.8012,
      openHour: 7,
      closeHour: 23,
      whatsappNumber: '628119001122',
      coverImage: '/src/assets/images/hero_badminton_arena_1796457431590.jpg',
      subscriptionPlanId: 'pro',
      subscriptionExpiresAt: '2027-01-05',
      loyaltyTargetVisits: 5,
      loyaltyRewardAmount: 15000,
      isActive: true,
    },
    {
      id: 't-garuda',
      name: 'GOR Badminton Garuda Jaya',
      slug: 'gor-garuda-jaya',
      address: 'Jl. Supratman No. 82, Cibeunying Kaler',
      city: 'Bandung',
      latitude: -6.9025,
      longitude: 107.6288,
      openHour: 7,
      closeHour: 22,
      whatsappNumber: '628122334455',
      coverImage: '/src/assets/images/court_vinyl_pro_1796457432602.jpg',
      subscriptionPlanId: 'growth',
      subscriptionExpiresAt: '2027-01-12',
      loyaltyTargetVisits: 5,
      loyaltyRewardAmount: 12000,
      isActive: true,
    },
    {
      id: 't-nusantara',
      name: 'GOR Tangkis Nusantara',
      slug: 'gor-tangkis-nusantara',
      address: 'Jl. Dharmawangsa No. 19, Gubeng',
      city: 'Surabaya',
      latitude: -7.2695,
      longitude: 112.7582,
      openHour: 8,
      closeHour: 22,
      whatsappNumber: '628133445566',
      coverImage: '/src/assets/images/court_wood_classic_1796457432770.jpg',
      subscriptionPlanId: 'starter',
      subscriptionExpiresAt: '2027-01-01',
      loyaltyTargetVisits: 6,
      loyaltyRewardAmount: 10000,
      isActive: true,
    },
  ];

  const players: Player[] = [
    {
      id: 'p-budi',
      googleId: 'google-uid-budi',
      email: 'budi.santoso@gmail.com',
      name: 'Budi Santoso',
      phoneWa: '081234567890',
      avatarUrl: '',
      role: 'player',
      tenantId: null,
      createdAt: '2026-10-01T08:00:00Z',
    },
    {
      id: 'p-sari',
      googleId: 'google-uid-sari',
      email: 'sari.wijaya@gmail.com',
      name: 'Sari Wijaya',
      phoneWa: '081398765432',
      avatarUrl: '',
      role: 'player',
      tenantId: null,
      createdAt: '2026-10-15T09:30:00Z',
    },
    {
      id: 'p-owner-senayan',
      googleId: 'google-uid-owner-senayan',
      email: 'hendra.owner@gmail.com',
      name: 'Hendra Wijaya (Owner)',
      phoneWa: '08119001122',
      avatarUrl: '',
      role: 'owner',
      tenantId: 't-senayan',
      createdAt: '2026-09-01T07:00:00Z',
    },
    {
      id: 'p-kasir-senayan',
      googleId: 'google-uid-kasir-senayan',
      email: 'rina.kasir@gmail.com',
      name: 'Rina Kasir',
      phoneWa: '08118877665',
      avatarUrl: '',
      role: 'cashier',
      tenantId: 't-senayan',
      createdAt: '2026-09-10T07:00:00Z',
    },
    {
      id: 'p-superadmin',
      googleId: 'google-uid-superadmin',
      email: 'admin.platform@smashcourt.id',
      name: 'Super Admin Platform',
      phoneWa: '08110000999',
      avatarUrl: '',
      role: 'super_admin',
      tenantId: null,
      createdAt: '2026-08-01T07:00:00Z',
    },
  ];

  const courts: Court[] = [
    // GOR Smash Arena Senayan (Pro - 6 courts)
    { id: 'c-s1', tenantId: 't-senayan', name: 'Lapangan 1', code: 'L1', floorType: 'vinyl', status: 'active' },
    { id: 'c-s2', tenantId: 't-senayan', name: 'Lapangan 2', code: 'L2', floorType: 'vinyl', status: 'active' },
    { id: 'c-s3', tenantId: 't-senayan', name: 'Lapangan 3', code: 'L3', floorType: 'vinyl', status: 'active' },
    { id: 'c-s4', tenantId: 't-senayan', name: 'Lapangan 4', code: 'L4', floorType: 'vinyl', status: 'active' },
    { id: 'c-s5', tenantId: 't-senayan', name: 'Lapangan 5', code: 'L5', floorType: 'wood', status: 'active' },
    { id: 'c-s6', tenantId: 't-senayan', name: 'Lapangan 6', code: 'L6', floorType: 'wood', status: 'maintenance' },
    // GOR Garuda Jaya (Growth - 4 courts)
    { id: 'c-g1', tenantId: 't-garuda', name: 'Lapangan 1', code: 'L1', floorType: 'vinyl', status: 'active' },
    { id: 'c-g2', tenantId: 't-garuda', name: 'Lapangan 2', code: 'L2', floorType: 'vinyl', status: 'active' },
    { id: 'c-g3', tenantId: 't-garuda', name: 'Lapangan 3', code: 'L3', floorType: 'vinyl', status: 'active' },
    { id: 'c-g4', tenantId: 't-garuda', name: 'Lapangan 4', code: 'L4', floorType: 'cement', status: 'active' },
    // GOR Tangkis Nusantara (Starter - 2 courts -> hits hard limit at 2)
    { id: 'c-n1', tenantId: 't-nusantara', name: 'Lapangan 1', code: 'L1', floorType: 'wood', status: 'active' },
    { id: 'c-n2', tenantId: 't-nusantara', name: 'Lapangan 2', code: 'L2', floorType: 'wood', status: 'active' },
  ];

  const pricingRules: PricingRule[] = [
    // Senayan Vinyl
    { id: 'pr-1', tenantId: 't-senayan', floorType: 'vinyl', dayType: 'weekday', startHour: 7, endHour: 17, customerType: 'umum', hourlyRate: 65000 },
    { id: 'pr-2', tenantId: 't-senayan', floorType: 'vinyl', dayType: 'weekday', startHour: 17, endHour: 23, customerType: 'umum', hourlyRate: 95000 },
    { id: 'pr-3', tenantId: 't-senayan', floorType: 'vinyl', dayType: 'weekend', startHour: 7, endHour: 23, customerType: 'umum', hourlyRate: 105000 },
    { id: 'pr-4', tenantId: 't-senayan', floorType: 'vinyl', dayType: 'weekday', startHour: 7, endHour: 23, customerType: 'member', hourlyRate: 75000 },
    { id: 'pr-5', tenantId: 't-senayan', floorType: 'vinyl', dayType: 'weekend', startHour: 7, endHour: 23, customerType: 'member', hourlyRate: 85000 },
    // Senayan Wood
    { id: 'pr-6', tenantId: 't-senayan', floorType: 'wood', dayType: 'weekday', startHour: 7, endHour: 17, customerType: 'umum', hourlyRate: 55000 },
    { id: 'pr-7', tenantId: 't-senayan', floorType: 'wood', dayType: 'weekday', startHour: 17, endHour: 23, customerType: 'umum', hourlyRate: 80000 },
    { id: 'pr-8', tenantId: 't-senayan', floorType: 'wood', dayType: 'weekend', startHour: 7, endHour: 23, customerType: 'umum', hourlyRate: 85000 },
    { id: 'pr-9', tenantId: 't-senayan', floorType: 'wood', dayType: 'weekday', startHour: 7, endHour: 23, customerType: 'member', hourlyRate: 65000 },
    // Garuda Jaya
    { id: 'pr-10', tenantId: 't-garuda', floorType: 'vinyl', dayType: 'weekday', startHour: 7, endHour: 17, customerType: 'umum', hourlyRate: 50000 },
    { id: 'pr-11', tenantId: 't-garuda', floorType: 'vinyl', dayType: 'weekday', startHour: 17, endHour: 22, customerType: 'umum', hourlyRate: 75000 },
    { id: 'pr-12', tenantId: 't-garuda', floorType: 'vinyl', dayType: 'weekend', startHour: 7, endHour: 22, customerType: 'umum', hourlyRate: 80000 },
    { id: 'pr-13', tenantId: 't-garuda', floorType: 'cement', dayType: 'weekday', startHour: 7, endHour: 22, customerType: 'umum', hourlyRate: 35000 },
    { id: 'pr-14', tenantId: 't-garuda', floorType: 'cement', dayType: 'weekend', startHour: 7, endHour: 22, customerType: 'umum', hourlyRate: 45000 },
    // Nusantara
    { id: 'pr-15', tenantId: 't-nusantara', floorType: 'wood', dayType: 'weekday', startHour: 8, endHour: 17, customerType: 'umum', hourlyRate: 40000 },
    { id: 'pr-16', tenantId: 't-nusantara', floorType: 'wood', dayType: 'weekday', startHour: 17, endHour: 22, customerType: 'umum', hourlyRate: 60000 },
    { id: 'pr-17', tenantId: 't-nusantara', floorType: 'wood', dayType: 'weekend', startHour: 8, endHour: 22, customerType: 'umum', hourlyRate: 65000 },
  ];

  const recurringSchedules: RecurringSchedule[] = [
    {
      id: 'rec-1',
      tenantId: 't-senayan',
      courtId: 'c-s2',
      playerId: 'p-budi',
      customerName: 'PB Semangat (Grup Pak Budi)',
      customerPhone: '081234567890',
      dayOfWeek: new Date().getDay(),
      startHour: 19,
      endHour: 21,
      validUntil: '2027-01-31',
    },
  ];

  const bookings: Booking[] = [
    {
      id: 'bk-live-1',
      tenantId: 't-senayan',
      courtId: 'c-s1',
      playerId: 'p-budi',
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: today,
      startHour: nowHour,
      endHour: Math.min(nowHour + 2, 23),
      customerName: 'Budi Santoso',
      customerPhone: '081234567890',
      baseAmount: 160000,
      posAmount: 133000,
      convenienceFee: 0,
      totalAmount: 293000,
      paidAmount: 293000,
      status: 'paid',
      paymentMethod: 'pg_qris',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [
        {
          id: 'ob-1',
          bookingId: 'bk-live-1',
          itemId: 'pos-s1',
          itemName: 'Shuttlecock Gajahmada Pro (1 Slop)',
          category: 'shuttlecock',
          qty: 1,
          unitPrice: 115000,
          subtotal: 115000,
        },
        {
          id: 'ob-2',
          bookingId: 'bk-live-1',
          itemId: 'pos-s3',
          itemName: 'Air Mineral 600ml',
          category: 'minuman',
          qty: 3,
          unitPrice: 6000,
          subtotal: 18000,
        },
      ],
      createdAt: new Date(Date.now() - 3600_000).toISOString(),
    },
    {
      id: 'bk-member-1',
      tenantId: 't-senayan',
      courtId: 'c-s2',
      playerId: 'p-budi',
      recurringId: 'rec-1',
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'member',
      date: today,
      startHour: 19,
      endHour: 21,
      customerName: 'PB Semangat (Grup Pak Budi)',
      customerPhone: '081234567890',
      baseAmount: 150000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 150000,
      paidAmount: 150000,
      status: 'paid',
      paymentMethod: 'manual_transfer',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date(Date.now() - 86400_000).toISOString(),
    },
    {
      id: 'bk-wait-1',
      tenantId: 't-senayan',
      courtId: 'c-s3',
      playerId: 'p-sari',
      recurringId: null,
      voucherId: 'v-pagi20',
      voucherCode: 'PAGI20',
      discountAmount: 26000,
      bookingType: 'regular',
      date: today,
      startHour: 10,
      endHour: 12,
      customerName: 'Sari Wijaya',
      customerPhone: '081398765432',
      baseAmount: 130000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 104000,
      paidAmount: 50000,
      status: 'waiting_confirmation',
      paymentMethod: 'manual_transfer',
      proofUrl: null,
      holdExpiresAt: new Date(Date.now() + 180 * 60_000).toISOString(),
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date(Date.now() - 600_000).toISOString(),
    },
    {
      id: 'bk-wait-2',
      tenantId: 't-senayan',
      courtId: 'c-s5',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: today,
      startHour: 15,
      endHour: 17,
      customerName: 'Hendra Gunawan',
      customerPhone: '081288776655',
      baseAmount: 110000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 110000,
      paidAmount: 0,
      status: 'waiting_confirmation',
      paymentMethod: 'static_qris',
      proofUrl: '/src/assets/images/court_vinyl_pro_1796457432602.jpg',
      holdExpiresAt: new Date(Date.now() + 180 * 60_000).toISOString(),
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date(Date.now() - 420_000).toISOString(),
    },
    {
      id: 'bk-wait-3',
      tenantId: 't-senayan',
      courtId: 'c-s2',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: today,
      startHour: 13,
      endHour: 15,
      customerName: 'PB Garuda Muda',
      customerPhone: '081199223344',
      baseAmount: 130000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 130000,
      paidAmount: 65000,
      status: 'waiting_confirmation',
      paymentMethod: 'manual_transfer',
      proofUrl: null,
      holdExpiresAt: new Date(Date.now() + 180 * 60_000).toISOString(),
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date(Date.now() - 180_000).toISOString(),
    },
    {
      id: 'bk-wait-4',
      tenantId: 't-garuda',
      courtId: 'c-g2',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: today,
      startHour: 14,
      endHour: 16,
      customerName: 'Rizky Pratama',
      customerPhone: '081355443322',
      baseAmount: 110000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 110000,
      paidAmount: 0,
      status: 'waiting_confirmation',
      paymentMethod: 'manual_transfer',
      proofUrl: null,
      holdExpiresAt: new Date(Date.now() + 180 * 60_000).toISOString(),
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date(Date.now() - 300_000).toISOString(),
    },
    {
      id: 'bk-wait-5',
      tenantId: 't-nusantara',
      courtId: 'c-n1',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: today,
      startHour: 16,
      endHour: 18,
      customerName: 'Dinda Ayu',
      customerPhone: '081766554433',
      baseAmount: 90000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 90000,
      paidAmount: 0,
      status: 'waiting_confirmation',
      paymentMethod: 'static_qris',
      proofUrl: null,
      holdExpiresAt: new Date(Date.now() + 180 * 60_000).toISOString(),
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date(Date.now() - 240_000).toISOString(),
    },
    {
      id: 'bk-mabar-1',
      tenantId: 't-senayan',
      courtId: 'c-s4',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'mabar',
      date: today,
      startHour: 18,
      endHour: 20,
      customerName: 'Mabar Senayan Fun Double',
      customerPhone: '081299887766',
      baseAmount: 190000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 190000,
      paidAmount: 140000,
      status: 'dp',
      paymentMethod: 'cash',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: 8,
      mabarFeePerPerson: 35000,
      mabarParticipants: [
        { id: 'mp-1', name: 'Dimas Pratama', phone: '085611223344', paid: true },
        { id: 'mp-2', name: 'Raka Putra', phone: '085722334455', paid: true },
        { id: 'mp-3', name: 'Nadya Kusuma', phone: '081277665544', paid: true },
        { id: 'mp-4', name: 'Bagas Adi', phone: '081344556677', paid: true },
        { id: 'mp-5', name: 'Tania Putri', phone: '081899001122', paid: false },
      ],
      openBillItems: [],
      createdAt: new Date(Date.now() - 7200_000).toISOString(),
    },
    // Historical paid visits for Budi at t-senayan (so Budi is at 4/5 visits -> almost Stamp Reward!)
    {
      id: 'bk-hist-1',
      tenantId: 't-senayan',
      courtId: 'c-s1',
      playerId: 'p-budi',
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: '2026-11-28',
      startHour: 19,
      endHour: 21,
      customerName: 'Budi Santoso',
      customerPhone: '081234567890',
      baseAmount: 190000,
      posAmount: 20000,
      convenienceFee: 2500,
      totalAmount: 212500,
      paidAmount: 212500,
      status: 'paid',
      paymentMethod: 'pg_qris',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [
        {
          id: 'ob-h1',
          bookingId: 'bk-hist-1',
          itemId: 'pos-s4',
          itemName: 'Minuman Isotonik 500ml',
          category: 'minuman',
          qty: 2,
          unitPrice: 10000,
          subtotal: 20000,
        },
      ],
      createdAt: '2026-11-28T11:00:00Z',
    },
    {
      id: 'bk-hist-2',
      tenantId: 't-senayan',
      courtId: 'c-s3',
      playerId: 'p-budi',
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: '2026-11-22',
      startHour: 16,
      endHour: 18,
      customerName: 'Budi Santoso',
      customerPhone: '081234567890',
      baseAmount: 160000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 160000,
      paidAmount: 160000,
      status: 'paid',
      paymentMethod: 'cash',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: '2026-11-22T09:00:00Z',
    },
    {
      id: 'bk-hist-3',
      tenantId: 't-senayan',
      courtId: 'c-s2',
      playerId: 'p-budi',
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: '2026-11-15',
      startHour: 18,
      endHour: 20,
      customerName: 'Budi Santoso',
      customerPhone: '081234567890',
      baseAmount: 190000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 190000,
      paidAmount: 190000,
      status: 'paid',
      paymentMethod: 'manual_transfer',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: '2026-11-15T09:00:00Z',
    },
    // Garuda Jaya booking today
    {
      id: 'bk-garuda-1',
      tenantId: 't-garuda',
      courtId: 'c-g1',
      playerId: 'p-sari',
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: today,
      startHour: nowHour,
      endHour: Math.min(nowHour + 1, 22),
      customerName: 'Sari Wijaya',
      customerPhone: '081398765432',
      baseAmount: 75000,
      posAmount: 0,
      convenienceFee: 2500,
      totalAmount: 77500,
      paidAmount: 77500,
      status: 'paid',
      paymentMethod: 'pg_qris',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date(Date.now() - 1800_000).toISOString(),
    },
  ];

  const vouchers: TenantVoucher[] = [
    {
      id: 'v-pagi20',
      tenantId: 't-senayan',
      code: 'PAGI20',
      title: 'Promo Jam Sepi Pagi–Siang 20%',
      discountType: 'percent',
      discountValue: 20,
      minHours: 1,
      validDays: 'weekday',
      validStartHour: 7,
      validEndHour: 15,
      maxUsagePerPlayer: 3,
      expiresAt: '2027-03-31',
      isActive: true,
    },
    {
      id: 'v-smash15',
      tenantId: 't-senayan',
      code: 'SMASH15',
      title: 'Potongan Rp15.000 Main Minimal 2 Jam',
      discountType: 'fixed',
      discountValue: 15000,
      minHours: 2,
      validDays: 'all',
      validStartHour: 7,
      validEndHour: 23,
      maxUsagePerPlayer: 2,
      expiresAt: '2027-02-28',
      isActive: true,
    },
    {
      id: 'v-garuda10',
      tenantId: 't-garuda',
      code: 'GARUDA10',
      title: 'Diskon 10% Semua Jam Garuda Jaya',
      discountType: 'percent',
      discountValue: 10,
      minHours: 1,
      validDays: 'all',
      validStartHour: 7,
      validEndHour: 22,
      maxUsagePerPlayer: 2,
      expiresAt: '2027-03-31',
      isActive: true,
    },
  ];

  const posItems: PosItem[] = [
    { id: 'pos-s1', tenantId: 't-senayan', name: 'Shuttlecock Gajahmada Pro (1 Slop)', category: 'shuttlecock', unit: 'slop', buyPrice: 92000, price: 115000, stock: 28 },
    { id: 'pos-s2', tenantId: 't-senayan', name: 'Shuttlecock Satuan (Bulu Angsa)', category: 'shuttlecock', unit: 'pcs', buyPrice: 8500, price: 12000, stock: 64 },
    { id: 'pos-s3', tenantId: 't-senayan', name: 'Air Mineral 600ml', category: 'minuman', unit: 'botol', buyPrice: 3200, price: 6000, stock: 120 },
    { id: 'pos-s4', tenantId: 't-senayan', name: 'Minuman Isotonik 500ml', category: 'minuman', unit: 'botol', buyPrice: 6500, price: 10000, stock: 75 },
    { id: 'pos-s5', tenantId: 't-senayan', name: 'Sewa Raket Carbon Pro', category: 'sewa', unit: 'sesi', buyPrice: 5000, price: 25000, stock: 10 },
    { id: 'pos-s6', tenantId: 't-senayan', name: 'Pasang Grip Handuk + Jasa', category: 'servis', unit: 'pcs', buyPrice: 9000, price: 18000, stock: 40 },
    { id: 'pos-s7', tenantId: 't-senayan', name: 'Pasang Senar BG66 Ultimax', category: 'servis', unit: 'raket', buyPrice: 65000, price: 95000, stock: 15 },
    { id: 'pos-g1', tenantId: 't-garuda', name: 'Shuttlecock JP Gold (1 Slop)', category: 'shuttlecock', unit: 'slop', buyPrice: 85000, price: 105000, stock: 20 },
    { id: 'pos-g2', tenantId: 't-garuda', name: 'Air Mineral 600ml', category: 'minuman', unit: 'botol', buyPrice: 3000, price: 5000, stock: 80 },
    { id: 'pos-g3', tenantId: 't-garuda', name: 'Sewa Raket Standar', category: 'sewa', unit: 'sesi', buyPrice: 3000, price: 20000, stock: 8 },
  ];

  const stockMovements: StockMovement[] = [
    {
      id: 'sm-1',
      tenantId: 't-senayan',
      itemId: 'pos-s1',
      itemName: 'Shuttlecock Gajahmada Pro (1 Slop)',
      type: 'in',
      qty: 30,
      buyPrice: 92000,
      sellPrice: 115000,
      note: 'Pembelian stok awal gudang',
      actorName: 'Hendra Wijaya',
      createdAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
    },
    {
      id: 'sm-2',
      tenantId: 't-senayan',
      itemId: 'pos-s1',
      itemName: 'Shuttlecock Gajahmada Pro (1 Slop)',
      type: 'out',
      qty: 2,
      buyPrice: 92000,
      sellPrice: 115000,
      note: 'Terjual via Open Bill - Budi Santoso',
      actorName: 'Rina Kusuma',
      createdAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
    },
    {
      id: 'sm-3',
      tenantId: 't-senayan',
      itemId: 'pos-s4',
      itemName: 'Minuman Isotonik 500ml',
      type: 'out',
      qty: 4,
      buyPrice: 6500,
      sellPrice: 10000,
      note: 'Terjual via Open Bill - Budi Santoso',
      actorName: 'Rina Kusuma',
      createdAt: new Date(Date.now() - 3600_000 * 2).toISOString(),
    },
  ];

  const courtScreens: CourtScreenConfig[] = courts.map((court) => ({
    id: `scr-${court.id}`,
    tenantId: court.tenantId,
    courtId: court.id,
    deviceToken: `tv-${court.tenantId.replace('t-', '')}-${court.code.toLowerCase()}-98f2a`,
    adIntervalSec: 25,
    adDurationSec: 10,
    soundEnabled: true,
  }));

  const tenantAds: TenantAd[] = [
    {
      id: 'ad-1',
      tenantId: 't-senayan',
      partnerName: 'AeroFeather Pro Shop',
      headline: 'Diskon 20% Senar & Raket Carbon Series',
      subtext: 'Kunjungi pro shop di lobi utama GOR Smash Arena Senayan — gratis pasang grip.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/ad_banner_shuttle_1796457434148.jpg',
      targetCourtIds: [],
      startDate: '2026-11-01',
      endDate: '2027-02-28',
      isActive: true,
    },
    {
      id: 'ad-2',
      tenantId: 't-senayan',
      partnerName: 'HydraVolt Isotonic',
      headline: 'Segarkan Stamina di Setiap Set Penentuan',
      subtext: 'Tersedia dingin di Kantin Lapangan — beli 2 botol gratis handuk mikrofiber.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/ad_banner_isotonic_1796457433546.jpg',
      targetCourtIds: [],
      startDate: '2026-11-01',
      endDate: '2027-03-31',
      isActive: true,
    },
    {
      id: 'ad-3',
      tenantId: 't-garuda',
      partnerName: 'Toko Sport Cibeunying',
      headline: 'Servis Tarik Senar Digital 15 Menit Jadi',
      subtext: 'Diskon khusus member GOR Garuda Jaya setiap hari kerja.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/ad_banner_shuttle_1796457434148.jpg',
      targetCourtIds: [],
      startDate: '2026-11-01',
      endDate: '2027-03-31',
      isActive: true,
    },
  ];

  const paymentSettings: TenantPaymentSettings[] = [
    {
      tenantId: 't-senayan',
      manualEnabled: true,
      bankAccounts: [
        { bankName: 'BCA', accountNumber: '5270889911', accountHolder: 'PT Smash Arena Senayan' },
        { bankName: 'Mandiri', accountNumber: '1220009988776', accountHolder: 'PT Smash Arena Senayan' },
      ],
      staticQrisEnabled: true,
      pgEnabled: true,
      pgSubaccountId: 'xen_sub_senayan_8821',
      kycStatus: 'verified',
      convenienceFee: 2500,
      pgBalance: 4850000,
    },
    {
      tenantId: 't-garuda',
      manualEnabled: true,
      bankAccounts: [
        { bankName: 'BRI', accountNumber: '00890100223344', accountHolder: 'H. Dedi Kurniawan' },
      ],
      staticQrisEnabled: true,
      pgEnabled: true,
      pgSubaccountId: 'xen_sub_garuda_3319',
      kycStatus: 'verified',
      convenienceFee: 2500,
      pgBalance: 1620000,
    },
    {
      tenantId: 't-nusantara',
      manualEnabled: true,
      bankAccounts: [
        { bankName: 'BCA', accountNumber: '4640112233', accountHolder: 'GOR Tangkis Nusantara' },
      ],
      staticQrisEnabled: true,
      pgEnabled: false,
      pgSubaccountId: null,
      kycStatus: 'not_submitted',
      convenienceFee: 2500,
      pgBalance: 0,
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'pay-1',
      tenantId: 't-senayan',
      bookingId: 'bk-live-1',
      method: 'pg_qris',
      amount: 293000,
      convenienceFee: 2500,
      status: 'verified',
      proofUrl: null,
      pgRefId: 'QRIS-20261205-001',
      verifiedBy: 'Webhook PG Otomatis',
      paidAt: new Date(Date.now() - 3500_000).toISOString(),
    },
    {
      id: 'pay-2',
      tenantId: 't-senayan',
      bookingId: 'bk-wait-1',
      method: 'manual_transfer',
      amount: 50000,
      convenienceFee: 0,
      status: 'pending',
      proofUrl: null,
      pgRefId: null,
      verifiedBy: null,
      paidAt: new Date(Date.now() - 500_000).toISOString(),
    },
  ];

  const payouts: TenantPayout[] = [
    {
      id: 'po-1',
      tenantId: 't-senayan',
      bankName: 'BCA',
      accountNumber: '5270889911',
      accountHolder: 'PT Smash Arena Senayan',
      amount: 3200000,
      payoutFee: 5000,
      status: 'completed',
      pgPayoutId: 'DISB-20261201-991',
      createdAt: '2026-12-01T10:15:00Z',
    },
  ];

  const staff: StaffMember[] = [
    { id: 'st-1', tenantId: 't-senayan', name: 'Hendra Wijaya', email: 'hendra.owner@gmail.com', role: 'owner', shift: 'Full Access', active: true },
    { id: 'st-2', tenantId: 't-senayan', name: 'Rina Kasir', email: 'rina.kasir@gmail.com', role: 'cashier', shift: 'Pagi (07:00–15:00)', active: true },
    { id: 'st-3', tenantId: 't-senayan', name: 'Fajar Pratama', email: 'fajar.kasir@gmail.com', role: 'cashier', shift: 'Malam (15:00–23:00)', active: true },
    { id: 'st-4', tenantId: 't-garuda', name: 'Dedi Kurniawan', email: 'dedi.garuda@gmail.com', role: 'owner', shift: 'Full Access', active: true },
    { id: 'st-5', tenantId: 't-nusantara', name: 'Agus Santoso', email: 'agus.nusantara@gmail.com', role: 'owner', shift: 'Full Access', active: true },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'al-1',
      tenantId: 't-senayan',
      actorName: 'Rina Kasir',
      actorRole: 'cashier',
      action: 'POS_OPEN_BILL',
      detail: 'Menambahkan 1 slop Shuttlecock & 3 Air Mineral ke nota Lapangan 1 (Budi Santoso)',
      createdAt: new Date(Date.now() - 3200_000).toISOString(),
    },
    {
      id: 'al-2',
      tenantId: 't-senayan',
      actorName: 'Hendra Wijaya',
      actorRole: 'owner',
      action: 'PAYOUT_SETTLED',
      detail: 'Pencairan saldo sub-akun QRIS Rp3.200.000 ke BCA 5270889911 selesai',
      createdAt: '2026-12-01T10:20:00Z',
    },
  ];

  const shifts: CashierShift[] = [
    {
      id: 'sh-1',
      tenantId: 't-senayan',
      cashierName: 'Rina Kusuma',
      shiftLabel: 'Shift Malam (15:00–23:00)',
      date: '2026-12-04',
      cashTotal: 420000,
      transferTotal: 380000,
      qrisTotal: 750000,
      totalRevenue: 1550000,
      bookingCount: 11,
      notes: 'Kas fisik cocok, 2 slop shuttlecock terjual di kantin.',
      closedAt: '2026-12-04T16:10:00Z',
    },
  ];

  const seedState: AppDataState = {
    plans,
    tenants,
    players,
    courts,
    pricingRules,
    recurringSchedules,
    bookings,
    vouchers,
    voucherRedemptions: [],
    posItems,
    stockMovements,
    courtScreens,
    tenantAds,
    paymentSettings,
    payments,
    payouts,
    staff,
    shifts,
    auditLogs,
  };

  ensureRegionalSimulationTenants(seedState);
  return seedState;
}

/**
 * Ensures 3 simulation GOR tenants exist for each Jakarta region:
 * Jakarta Timur, Jakarta Barat, Jakarta Utara, and Jakarta Pusat (12 GORs total).
 * Idempotent: only inserts tenants/courts/rules/screens/settings that do not yet exist.
 */
function ensureRegionalSimulationTenants(state: AppDataState): boolean {
  const specs: Array<{
    id: string;
    name: string;
    slug: string;
    city: string;
    address: string;
    latitude: number;
    longitude: number;
    openHour: number;
    closeHour: number;
    whatsappNumber: string;
    coverImage: string;
    planId: 'starter' | 'growth' | 'pro';
    courts: Array<{ code: string; name: string; floorType: FloorType }>;
    baseWeekdayRate: number;
    primeWeekdayRate: number;
    weekendRate: number;
    bankName: string;
    accountNumber: string;
  }> = [
    // === JAKARTA TIMUR (3 GOR) ===
    {
      id: 't-jaktim-1',
      name: 'GOR Smash Rawamangun',
      slug: 'gor-smash-rawamangun',
      city: 'Jakarta Timur',
      address: 'Jl. Pemuda No. 72, Rawamangun, Pulo Gadung',
      latitude: -6.1931,
      longitude: 106.8895,
      openHour: 7,
      closeHour: 23,
      whatsappNumber: '6281211001101',
      coverImage: '/src/assets/images/hero_badminton_arena_1796457431590.jpg',
      planId: 'pro',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl' },
        { code: 'L4', name: 'Lapangan 4', floorType: 'wood' },
      ],
      baseWeekdayRate: 60000,
      primeWeekdayRate: 85000,
      weekendRate: 95000,
      bankName: 'BCA',
      accountNumber: '1101223344',
    },
    {
      id: 't-jaktim-2',
      name: 'GOR Cipayung Badminton Hall',
      slug: 'gor-cipayung-hall',
      city: 'Jakarta Timur',
      address: 'Jl. Raya Cipayung No. 18, Cipayung',
      latitude: -6.3198,
      longitude: 106.9016,
      openHour: 7,
      closeHour: 22,
      whatsappNumber: '6281211001102',
      coverImage: '/src/assets/images/court_vinyl_pro_1796457432602.jpg',
      planId: 'growth',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'cement' },
      ],
      baseWeekdayRate: 50000,
      primeWeekdayRate: 75000,
      weekendRate: 80000,
      bankName: 'Mandiri',
      accountNumber: '1102334455',
    },
    {
      id: 't-jaktim-3',
      name: 'GOR Duren Sawit Arena',
      slug: 'gor-duren-sawit-arena',
      city: 'Jakarta Timur',
      address: 'Jl. Kolonel Sugiono No. 45, Duren Sawit',
      latitude: -6.2297,
      longitude: 106.9125,
      openHour: 8,
      closeHour: 23,
      whatsappNumber: '6281211001103',
      coverImage: '/src/assets/images/court_wood_classic_1796457432770.jpg',
      planId: 'growth',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'wood' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'wood' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl' },
      ],
      baseWeekdayRate: 55000,
      primeWeekdayRate: 80000,
      weekendRate: 85000,
      bankName: 'BNI',
      accountNumber: '1103445566',
    },

    // === JAKARTA BARAT (3 GOR) ===
    {
      id: 't-jakbar-1',
      name: 'GOR Kebon Jeruk Pro Court',
      slug: 'gor-kebon-jeruk-pro',
      city: 'Jakarta Barat',
      address: 'Jl. Panjang Arteri Kelapa Dua No. 31, Kebon Jeruk',
      latitude: -6.1972,
      longitude: 106.7689,
      openHour: 7,
      closeHour: 23,
      whatsappNumber: '6281212001201',
      coverImage: '/src/assets/images/court_vinyl_pro_1796457432602.jpg',
      planId: 'pro',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl' },
        { code: 'L4', name: 'Lapangan 4', floorType: 'vinyl' },
      ],
      baseWeekdayRate: 65000,
      primeWeekdayRate: 90000,
      weekendRate: 100000,
      bankName: 'BCA',
      accountNumber: '1201223344',
    },
    {
      id: 't-jakbar-2',
      name: 'GOR Puri Indah Shuttle Hall',
      slug: 'gor-puri-indah-shuttle',
      city: 'Jakarta Barat',
      address: 'Jl. Puri Kembangan No. 88, Kembangan',
      latitude: -6.1865,
      longitude: 106.7378,
      openHour: 7,
      closeHour: 23,
      whatsappNumber: '6281212001202',
      coverImage: '/src/assets/images/hero_badminton_arena_1796457431590.jpg',
      planId: 'growth',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'wood' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'wood' },
      ],
      baseWeekdayRate: 60000,
      primeWeekdayRate: 85000,
      weekendRate: 95000,
      bankName: 'BRI',
      accountNumber: '1202334455',
    },
    {
      id: 't-jakbar-3',
      name: 'GOR Grogol Sport Center',
      slug: 'gor-grogol-sport',
      city: 'Jakarta Barat',
      address: 'Jl. Dr. Susilo Raya No. 14, Grogol Petamburan',
      latitude: -6.1667,
      longitude: 106.7897,
      openHour: 8,
      closeHour: 22,
      whatsappNumber: '6281212001203',
      coverImage: '/src/assets/images/court_wood_classic_1796457432770.jpg',
      planId: 'growth',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'wood' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'wood' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'cement' },
      ],
      baseWeekdayRate: 55000,
      primeWeekdayRate: 78000,
      weekendRate: 85000,
      bankName: 'Mandiri',
      accountNumber: '1203445566',
    },

    // === JAKARTA UTARA (3 GOR) ===
    {
      id: 't-jakut-1',
      name: 'GOR Kelapa Gading Smash Club',
      slug: 'gor-kelapa-gading-smash',
      city: 'Jakarta Utara',
      address: 'Jl. Boulevard Raya Blok QA3 No. 12, Kelapa Gading',
      latitude: -6.1574,
      longitude: 106.9062,
      openHour: 7,
      closeHour: 23,
      whatsappNumber: '6281213001301',
      coverImage: '/src/assets/images/hero_badminton_arena_1796457431590.jpg',
      planId: 'pro',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl' },
        { code: 'L4', name: 'Lapangan 4', floorType: 'wood' },
      ],
      baseWeekdayRate: 70000,
      primeWeekdayRate: 95000,
      weekendRate: 105000,
      bankName: 'BCA',
      accountNumber: '1301223344',
    },
    {
      id: 't-jakut-2',
      name: 'GOR Sunter Badminton Arena',
      slug: 'gor-sunter-arena',
      city: 'Jakarta Utara',
      address: 'Jl. Danau Sunter Utara No. 55, Tanjung Priok',
      latitude: -6.1408,
      longitude: 106.8673,
      openHour: 7,
      closeHour: 23,
      whatsappNumber: '6281213001302',
      coverImage: '/src/assets/images/court_vinyl_pro_1796457432602.jpg',
      planId: 'growth',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'wood' },
      ],
      baseWeekdayRate: 60000,
      primeWeekdayRate: 85000,
      weekendRate: 95000,
      bankName: 'Mandiri',
      accountNumber: '1302334455',
    },
    {
      id: 't-jakut-3',
      name: 'GOR Pluit Coastal Court',
      slug: 'gor-pluit-coastal',
      city: 'Jakarta Utara',
      address: 'Jl. Pluit Karang Utara No. 27, Penjaringan',
      latitude: -6.1189,
      longitude: 106.7845,
      openHour: 8,
      closeHour: 22,
      whatsappNumber: '6281213001303',
      coverImage: '/src/assets/images/court_wood_classic_1796457432770.jpg',
      planId: 'growth',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'wood' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'cement' },
      ],
      baseWeekdayRate: 58000,
      primeWeekdayRate: 82000,
      weekendRate: 90000,
      bankName: 'BNI',
      accountNumber: '1303445566',
    },

    // === JAKARTA PUSAT (3 GOR) ===
    {
      id: 't-jakpus-1',
      name: 'GOR Menteng Premier Court',
      slug: 'gor-menteng-premier',
      city: 'Jakarta Pusat',
      address: 'Jl. Cikini Raya No. 64, Menteng',
      latitude: -6.1912,
      longitude: 106.8396,
      openHour: 7,
      closeHour: 23,
      whatsappNumber: '6281214001401',
      coverImage: '/src/assets/images/hero_badminton_arena_1796457431590.jpg',
      planId: 'pro',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl' },
        { code: 'L4', name: 'Lapangan 4', floorType: 'wood' },
      ],
      baseWeekdayRate: 70000,
      primeWeekdayRate: 98000,
      weekendRate: 110000,
      bankName: 'BCA',
      accountNumber: '1401223344',
    },
    {
      id: 't-jakpus-2',
      name: 'GOR Kemayoran Indoor Arena',
      slug: 'gor-kemayoran-indoor',
      city: 'Jakarta Pusat',
      address: 'Jl. Benyamin Sueb No. 21, Kemayoran',
      latitude: -6.1591,
      longitude: 106.8548,
      openHour: 7,
      closeHour: 23,
      whatsappNumber: '6281214001402',
      coverImage: '/src/assets/images/court_vinyl_pro_1796457432602.jpg',
      planId: 'growth',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'wood' },
      ],
      baseWeekdayRate: 62000,
      primeWeekdayRate: 88000,
      weekendRate: 95000,
      bankName: 'Mandiri',
      accountNumber: '1402334455',
    },
    {
      id: 't-jakpus-3',
      name: 'GOR Cempaka Putih Badminton',
      slug: 'gor-cempaka-putih-badminton',
      city: 'Jakarta Pusat',
      address: 'Jl. Letjen Suprapto No. 39, Cempaka Putih',
      latitude: -6.1735,
      longitude: 106.8712,
      openHour: 7,
      closeHour: 22,
      whatsappNumber: '6281214001403',
      coverImage: '/src/assets/images/court_wood_classic_1796457432770.jpg',
      planId: 'growth',
      courts: [
        { code: 'L1', name: 'Lapangan 1', floorType: 'wood' },
        { code: 'L2', name: 'Lapangan 2', floorType: 'wood' },
        { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl' },
      ],
      baseWeekdayRate: 58000,
      primeWeekdayRate: 82000,
      weekendRate: 90000,
      bankName: 'BRI',
      accountNumber: '1403445566',
    },
  ];

  let changed = false;

  for (const spec of specs) {
    const exists = state.tenants.some((t) => t.id === spec.id || t.slug === spec.slug);
    if (exists) continue;

    changed = true;
    state.tenants.push({
      id: spec.id,
      name: spec.name,
      slug: spec.slug,
      address: spec.address,
      city: spec.city,
      latitude: spec.latitude,
      longitude: spec.longitude,
      openHour: spec.openHour,
      closeHour: spec.closeHour,
      whatsappNumber: spec.whatsappNumber,
      coverImage: spec.coverImage,
      subscriptionPlanId: spec.planId,
      subscriptionExpiresAt: '2027-06-30',
      loyaltyTargetVisits: 5,
      loyaltyRewardAmount: 15000,
      isActive: true,
    });

    const floorTypes = new Set<FloorType>();
    spec.courts.forEach((c, idx) => {
      floorTypes.add(c.floorType);
      const courtId = `c-${spec.id}-${idx + 1}`;
      state.courts.push({
        id: courtId,
        tenantId: spec.id,
        name: c.name,
        code: c.code,
        floorType: c.floorType,
        status: 'active',
      });
      state.courtScreens.push({
        id: `scr-${spec.id}-${idx + 1}`,
        tenantId: spec.id,
        courtId,
        deviceToken: `tv-${spec.slug}-${c.code.toLowerCase()}`,
        adIntervalSec: 25,
        adDurationSec: 10,
        soundEnabled: true,
      });
    });

    let prIdx = 1;
    for (const floorType of floorTypes) {
      const floorOffset = floorType === 'vinyl' ? 0 : floorType === 'wood' ? -5000 : -10000;
      state.pricingRules.push(
        {
          id: `pr-${spec.id}-${prIdx++}`,
          tenantId: spec.id,
          floorType,
          dayType: 'weekday',
          startHour: spec.openHour,
          endHour: 17,
          customerType: 'umum',
          hourlyRate: Math.max(35000, spec.baseWeekdayRate + floorOffset),
        },
        {
          id: `pr-${spec.id}-${prIdx++}`,
          tenantId: spec.id,
          floorType,
          dayType: 'weekday',
          startHour: 17,
          endHour: spec.closeHour,
          customerType: 'umum',
          hourlyRate: Math.max(45000, spec.primeWeekdayRate + floorOffset),
        },
        {
          id: `pr-${spec.id}-${prIdx++}`,
          tenantId: spec.id,
          floorType,
          dayType: 'weekend',
          startHour: spec.openHour,
          endHour: spec.closeHour,
          customerType: 'umum',
          hourlyRate: Math.max(50000, spec.weekendRate + floorOffset),
        },
        {
          id: `pr-${spec.id}-${prIdx++}`,
          tenantId: spec.id,
          floorType,
          dayType: 'weekday',
          startHour: spec.openHour,
          endHour: spec.closeHour,
          customerType: 'member',
          hourlyRate: Math.max(40000, spec.baseWeekdayRate + floorOffset),
        }
      );
    }

    state.paymentSettings.push({
      tenantId: spec.id,
      manualEnabled: true,
      bankAccounts: [
        {
          bankName: spec.bankName,
          accountNumber: spec.accountNumber,
          accountHolder: spec.name,
        },
      ],
      staticQrisEnabled: true,
      staticQrisUrl: null,
      pgEnabled: true,
      pgSubaccountId: `pg-sub-${spec.id}`,
      kycStatus: 'verified',
      convenienceFee: 2500,
      pgBalance: 0,
    });

    state.posItems.push(
      {
        id: `pos-${spec.id}-1`,
        tenantId: spec.id,
        name: 'Air Mineral 600ml',
        category: 'Minuman',
        unit: 'botol',
        buyPrice: 3000,
        price: 6000,
        stock: 40,
      },
      {
        id: `pos-${spec.id}-2`,
        tenantId: spec.id,
        name: 'Minuman Isotonik',
        category: 'Minuman',
        unit: 'botol',
        buyPrice: 6000,
        price: 10000,
        stock: 25,
      },
      {
        id: `pos-${spec.id}-3`,
        tenantId: spec.id,
        name: 'Shuttlecock 1 Slop',
        category: 'Perlengkapan',
        unit: 'slop',
        buyPrice: 105000,
        price: 130000,
        stock: 12,
      }
    );
  }

  return changed;
}

/**
 * Neon PostgreSQL + resilient state engine.
 * - When process.env.DATABASE_URL is configured (Neon PostgreSQL), initializes relational PRD tables
 *   and persists every mutation directly to Neon PostgreSQL with parameterized queries.
 * - When DATABASE_URL is not yet configured in Secrets, runs seamlessly on an in-memory store
 *   with the exact same schema and business rules.
 */
class NeonDatabaseEngine {
  private pool: Pool | null = null;
  private state: AppDataState = createSeedState();
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private relationalSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private relationalSyncInFlight = false;
  private relationalSyncPending = false;
  public storageMode: 'neon_postgres' | 'memory_fallback' = 'memory_fallback';

  constructor() {
    const dbUrl = process.env.DATABASE_URL?.trim();
    if (dbUrl && dbUrl.startsWith('postgres')) {
      this.pool = new Pool({
        connectionString: dbUrl,
        ssl: { rejectUnauthorized: false },
        max: process.env.VERCEL ? 3 : 10,
        connectionTimeoutMillis: 8000,
        idleTimeoutMillis: 15000,
        statement_timeout: 8000,
        idle_in_transaction_session_timeout: 8000,
      });
      this.pool.on('error', (err) => {
        console.error('[Neon PG Pool Error]', err.message);
      });
    }
  }

  public async ensureReady(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.initializeInternal();
    await this.initPromise;
  }

  private async initializeInternal(): Promise<void> {
    if (!this.pool) {
      this.storageMode = 'memory_fallback';
      this.initialized = true;
      return;
    }

    try {
      // Fast path: read existing JSONB snapshot directly (zero DDL / ACCESS EXCLUSIVE lock on cold start)
      let existingRows: Array<{ state_json: unknown }> | null = null;
      try {
        const fast = await this.pool.query(
          'SELECT state_json FROM app_state_store WHERE key = $1',
          ['primary']
        );
        existingRows = fast.rows;
      } catch (fastErr: unknown) {
        const pgCode = (fastErr as { code?: string })?.code;
        if (pgCode !== '42P01') {
          throw fastErr;
        }
      }

      if (existingRows === null) {
        // One-time bootstrap: create PRD v1.1 relational schema + snapshot sync table on fresh DB
        await this.pool.query(`
        CREATE TABLE IF NOT EXISTS subscription_plans (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          tagline TEXT NOT NULL,
          max_courts INTEGER,
          max_ads INTEGER,
          max_staff INTEGER,
          has_pos BOOLEAN NOT NULL DEFAULT false,
          has_vouchers BOOLEAN NOT NULL DEFAULT false,
          has_pg BOOLEAN NOT NULL DEFAULT false,
          has_crm BOOLEAN NOT NULL DEFAULT false,
          price_monthly INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tenants (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT UNIQUE NOT NULL,
          address TEXT NOT NULL,
          city TEXT NOT NULL,
          latitude DOUBLE PRECISION NOT NULL,
          longitude DOUBLE PRECISION NOT NULL,
          open_hour INTEGER NOT NULL DEFAULT 7,
          close_hour INTEGER NOT NULL DEFAULT 23,
          whatsapp_number TEXT NOT NULL,
          cover_image TEXT NOT NULL,
          subscription_plan_id TEXT REFERENCES subscription_plans(id),
          subscription_expires_at TEXT NOT NULL,
          loyalty_target_visits INTEGER NOT NULL DEFAULT 5,
          loyalty_reward_amount INTEGER NOT NULL DEFAULT 15000,
          is_active BOOLEAN NOT NULL DEFAULT true
        );

        CREATE TABLE IF NOT EXISTS players (
          id TEXT PRIMARY KEY,
          google_id TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          phone_wa TEXT NOT NULL DEFAULT '',
          avatar_url TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL DEFAULT 'player',
          tenant_id TEXT,
          password_hash TEXT,
          created_at TEXT NOT NULL
        );

        ALTER TABLE players ADD COLUMN IF NOT EXISTS password_hash TEXT;

        CREATE TABLE IF NOT EXISTS courts (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          name TEXT NOT NULL,
          code TEXT NOT NULL,
          floor_type TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active'
        );

        CREATE TABLE IF NOT EXISTS bookings (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          court_id TEXT NOT NULL REFERENCES courts(id),
          player_id TEXT,
          booking_type TEXT NOT NULL,
          booking_date TEXT NOT NULL,
          start_hour INTEGER NOT NULL,
          end_hour INTEGER NOT NULL,
          customer_name TEXT NOT NULL,
          customer_phone TEXT NOT NULL,
          total_amount INTEGER NOT NULL,
          paid_amount INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL,
          payload_json JSONB NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS pricing_rules (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          floor_type TEXT NOT NULL,
          day_type TEXT NOT NULL,
          start_hour INTEGER NOT NULL,
          end_hour INTEGER NOT NULL,
          customer_type TEXT NOT NULL,
          hourly_rate INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS recurring_schedules (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          court_id TEXT NOT NULL REFERENCES courts(id),
          player_id TEXT,
          customer_name TEXT NOT NULL,
          customer_phone TEXT NOT NULL,
          day_of_week INTEGER NOT NULL,
          start_hour INTEGER NOT NULL,
          end_hour INTEGER NOT NULL,
          valid_until TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tenant_vouchers (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          code TEXT NOT NULL,
          title TEXT NOT NULL,
          discount_type TEXT NOT NULL,
          discount_value INTEGER NOT NULL,
          min_hours INTEGER NOT NULL DEFAULT 1,
          valid_days TEXT NOT NULL DEFAULT 'all',
          valid_start_hour INTEGER NOT NULL DEFAULT 0,
          valid_end_hour INTEGER NOT NULL DEFAULT 24,
          max_usage_per_player INTEGER NOT NULL DEFAULT 1,
          expires_at TEXT NOT NULL,
          is_active BOOLEAN NOT NULL DEFAULT true
        );

        CREATE TABLE IF NOT EXISTS voucher_redemptions (
          id TEXT PRIMARY KEY,
          voucher_id TEXT NOT NULL,
          player_id TEXT NOT NULL,
          booking_id TEXT NOT NULL,
          used_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS pos_items (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          unit TEXT NOT NULL,
          buy_price INTEGER NOT NULL DEFAULT 0,
          price INTEGER NOT NULL,
          stock INTEGER NOT NULL DEFAULT 0
        );

        ALTER TABLE pos_items ADD COLUMN IF NOT EXISTS buy_price INTEGER NOT NULL DEFAULT 0;

        CREATE TABLE IF NOT EXISTS stock_movements (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          item_id TEXT NOT NULL,
          item_name TEXT NOT NULL,
          movement_type TEXT NOT NULL,
          qty INTEGER NOT NULL,
          buy_price INTEGER NOT NULL DEFAULT 0,
          sell_price INTEGER NOT NULL DEFAULT 0,
          note TEXT NOT NULL DEFAULT '',
          actor_name TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS open_bills (
          id TEXT PRIMARY KEY,
          booking_id TEXT NOT NULL REFERENCES bookings(id),
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          item_id TEXT NOT NULL,
          item_name TEXT NOT NULL,
          qty INTEGER NOT NULL,
          unit_price INTEGER NOT NULL,
          subtotal INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS court_screens (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          court_id TEXT NOT NULL REFERENCES courts(id),
          device_token TEXT UNIQUE NOT NULL,
          ad_interval_sec INTEGER NOT NULL DEFAULT 25,
          ad_duration_sec INTEGER NOT NULL DEFAULT 10,
          sound_enabled BOOLEAN NOT NULL DEFAULT true
        );

        CREATE TABLE IF NOT EXISTS tenant_ads (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          partner_name TEXT NOT NULL,
          headline TEXT NOT NULL,
          subtext TEXT NOT NULL DEFAULT '',
          media_type TEXT NOT NULL DEFAULT 'image',
          media_url TEXT NOT NULL,
          target_court_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          is_active BOOLEAN NOT NULL DEFAULT true
        );

        CREATE TABLE IF NOT EXISTS tenant_payment_settings (
          tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
          manual_enabled BOOLEAN NOT NULL DEFAULT true,
          bank_accounts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          static_qris_enabled BOOLEAN NOT NULL DEFAULT true,
          static_qris_url TEXT,
          pg_enabled BOOLEAN NOT NULL DEFAULT false,
          pg_subaccount_id TEXT,
          kyc_status TEXT NOT NULL DEFAULT 'not_submitted',
          convenience_fee INTEGER NOT NULL DEFAULT 2500,
          pg_balance INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS payments (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          booking_id TEXT NOT NULL,
          method TEXT NOT NULL,
          amount INTEGER NOT NULL,
          convenience_fee INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL,
          proof_url TEXT,
          pg_ref_id TEXT,
          verified_by TEXT,
          paid_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tenant_payouts (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          bank_name TEXT NOT NULL,
          account_number TEXT NOT NULL,
          account_holder TEXT NOT NULL,
          amount INTEGER NOT NULL,
          payout_fee INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL,
          pg_payout_id TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS staff_members (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          role TEXT NOT NULL,
          shift TEXT NOT NULL,
          active BOOLEAN NOT NULL DEFAULT true
        );

        CREATE TABLE IF NOT EXISTS cashier_shifts (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          cashier_name TEXT NOT NULL,
          shift_label TEXT NOT NULL,
          shift_date TEXT NOT NULL,
          cash_total INTEGER NOT NULL DEFAULT 0,
          transfer_total INTEGER NOT NULL DEFAULT 0,
          qris_total INTEGER NOT NULL DEFAULT 0,
          total_revenue INTEGER NOT NULL DEFAULT 0,
          booking_count INTEGER NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT '',
          closed_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          actor_name TEXT NOT NULL,
          actor_role TEXT NOT NULL,
          action TEXT NOT NULL,
          detail TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_state_store (
          key TEXT PRIMARY KEY,
          state_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        -- PRD §7 Performance & Multi-Tenant Isolation Indexes
        CREATE INDEX IF NOT EXISTS idx_players_phone_wa ON players(phone_wa);
        CREATE INDEX IF NOT EXISTS idx_courts_tenant ON courts(tenant_id);
        CREATE INDEX IF NOT EXISTS idx_bookings_tenant_date ON bookings(tenant_id, booking_date);
        CREATE INDEX IF NOT EXISTS idx_bookings_player ON bookings(player_id);
        CREATE INDEX IF NOT EXISTS idx_pricing_rules_tenant ON pricing_rules(tenant_id);
        CREATE INDEX IF NOT EXISTS idx_vouchers_tenant ON tenant_vouchers(tenant_id);
        CREATE INDEX IF NOT EXISTS idx_pos_items_tenant ON pos_items(tenant_id);
        CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant ON stock_movements(tenant_id);
        CREATE INDEX IF NOT EXISTS idx_open_bills_booking ON open_bills(booking_id);
        CREATE INDEX IF NOT EXISTS idx_payments_tenant ON payments(tenant_id);
        CREATE INDEX IF NOT EXISTS idx_payouts_tenant ON tenant_payouts(tenant_id);
        CREATE INDEX IF NOT EXISTS idx_staff_tenant_email ON staff_members(tenant_id, email);
        CREATE INDEX IF NOT EXISTS idx_shifts_tenant_date ON cashier_shifts(tenant_id, shift_date);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant ON audit_logs(tenant_id);
      `);
        const afterInit = await this.pool.query(
          'SELECT state_json FROM app_state_store WHERE key = $1',
          ['primary']
        );
        existingRows = afterInit.rows;
      }

      if (existingRows.length > 0 && existingRows[0].state_json) {
        const loaded = existingRows[0].state_json as AppDataState;
        this.state = {
          ...createSeedState(),
          ...loaded,
          shifts: Array.isArray(loaded.shifts) ? loaded.shifts : [],
          stockMovements: Array.isArray(loaded.stockMovements) ? loaded.stockMovements : [],
        };
        if (ensureRegionalSimulationTenants(this.state)) {
          await this.persistSnapshotToNeon();
          this.scheduleRelationalSync();
        }
      } else {
        this.state = createSeedState();
        await this.persistSnapshotToNeon();
        this.scheduleRelationalSync();
      }

      this.storageMode = 'neon_postgres';
      this.initialized = true;
    } catch (err) {
      console.error('[Neon PG Init Fallback]', err instanceof Error ? err.message : err);
      this.storageMode = 'memory_fallback';
      this.initialized = true;
    }
  }

  public getState(): AppDataState {
    return this.state;
  }

  public async commit(): Promise<void> {
    if (this.storageMode === 'neon_postgres' && this.pool) {
      // Fast, durable 1-query JSONB snapshot commit (~200ms) so booking & login never stall
      await this.persistSnapshotToNeon();
      // Sync normalized relational tables asynchronously in the background
      this.scheduleRelationalSync();
    }
  }

  private async persistSnapshotToNeon(): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO app_state_store (key, state_json, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = NOW()`,
      ['primary', JSON.stringify(this.state)]
    );
  }

  private scheduleRelationalSync(): void {
    // Never run deferred background SQL transactions on Vercel Serverless —
    // Vercel freezes the lambda after HTTP response, leaving dangling 'idle in transaction' locks on Neon.
    if (process.env.VERCEL || this.storageMode !== 'neon_postgres' || !this.pool) return;
    if (this.relationalSyncTimer) {
      clearTimeout(this.relationalSyncTimer);
    }
    this.relationalSyncTimer = setTimeout(() => {
      this.relationalSyncTimer = null;
      void this.runRelationalSyncQueue();
    }, 600);
  }

  private async runRelationalSyncQueue(): Promise<void> {
    if (this.relationalSyncInFlight) {
      this.relationalSyncPending = true;
      return;
    }
    this.relationalSyncInFlight = true;
    try {
      do {
        this.relationalSyncPending = false;
        await this.persistRelationalTablesToNeon();
      } while (this.relationalSyncPending);
    } finally {
      this.relationalSyncInFlight = false;
    }
  }

  private async persistRelationalTablesToNeon(): Promise<void> {
    if (!this.pool) return;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // Keep ALL normalized PRD relational tables synced for direct SQL queries on Neon
      for (const plan of this.state.plans) {
        await client.query(
          `INSERT INTO subscription_plans (id, name, tagline, max_courts, max_ads, max_staff, has_pos, has_vouchers, has_pg, has_crm, price_monthly)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, price_monthly = EXCLUDED.price_monthly`,
          [
            plan.id,
            plan.name,
            plan.tagline,
            plan.maxCourts,
            plan.maxAds,
            plan.maxStaff,
            plan.hasPos,
            plan.hasVouchers,
            plan.hasPg,
            plan.hasCrm,
            plan.priceMonthly,
          ]
        );
      }

      for (const t of this.state.tenants) {
        await client.query(
          `INSERT INTO tenants (id, name, slug, address, city, latitude, longitude, open_hour, close_hour, whatsapp_number, cover_image, subscription_plan_id, subscription_expires_at, loyalty_target_visits, loyalty_reward_amount, is_active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             address = EXCLUDED.address,
             city = EXCLUDED.city,
             latitude = EXCLUDED.latitude,
             longitude = EXCLUDED.longitude,
             open_hour = EXCLUDED.open_hour,
             close_hour = EXCLUDED.close_hour,
             whatsapp_number = EXCLUDED.whatsapp_number,
             subscription_plan_id = EXCLUDED.subscription_plan_id,
             subscription_expires_at = EXCLUDED.subscription_expires_at,
             loyalty_target_visits = EXCLUDED.loyalty_target_visits,
             loyalty_reward_amount = EXCLUDED.loyalty_reward_amount,
             is_active = EXCLUDED.is_active`,
          [
            t.id,
            t.name,
            t.slug,
            t.address,
            t.city,
            t.latitude,
            t.longitude,
            t.openHour,
            t.closeHour,
            t.whatsappNumber,
            t.coverImage,
            t.subscriptionPlanId,
            t.subscriptionExpiresAt,
            t.loyaltyTargetVisits,
            t.loyaltyRewardAmount,
            t.isActive,
          ]
        );
      }

      for (const p of this.state.players) {
        await client.query(
          `INSERT INTO players (id, google_id, email, name, phone_wa, avatar_url, role, tenant_id, password_hash, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             phone_wa = EXCLUDED.phone_wa,
             avatar_url = EXCLUDED.avatar_url,
             role = EXCLUDED.role,
             tenant_id = EXCLUDED.tenant_id,
             password_hash = COALESCE(EXCLUDED.password_hash, players.password_hash)`,
          [p.id, p.googleId, p.email, p.name, p.phoneWa, p.avatarUrl, p.role, p.tenantId, p.passwordHash ?? null, p.createdAt]
        );
      }

      for (const c of this.state.courts) {
        await client.query(
          `INSERT INTO courts (id, tenant_id, name, code, floor_type, status)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, floor_type = EXCLUDED.floor_type, status = EXCLUDED.status`,
          [c.id, c.tenantId, c.name, c.code, c.floorType, c.status]
        );
      }

      for (const b of this.state.bookings) {
        await client.query(
          `INSERT INTO bookings (id, tenant_id, court_id, player_id, booking_type, booking_date, start_hour, end_hour, customer_name, customer_phone, total_amount, paid_amount, status, payload_json, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15)
           ON CONFLICT (id) DO UPDATE SET
             court_id = EXCLUDED.court_id,
             player_id = EXCLUDED.player_id,
             booking_date = EXCLUDED.booking_date,
             start_hour = EXCLUDED.start_hour,
             end_hour = EXCLUDED.end_hour,
             paid_amount = EXCLUDED.paid_amount,
             total_amount = EXCLUDED.total_amount,
             status = EXCLUDED.status,
             payload_json = EXCLUDED.payload_json`,
          [
            b.id,
            b.tenantId,
            b.courtId,
            b.playerId,
            b.bookingType,
            b.date,
            b.startHour,
            b.endHour,
            b.customerName,
            b.customerPhone,
            b.totalAmount,
            b.paidAmount,
            b.status,
            JSON.stringify(b),
            b.createdAt,
          ]
        );

        for (const ob of b.openBillItems || []) {
          await client.query(
            `INSERT INTO open_bills (id, booking_id, tenant_id, item_id, item_name, qty, unit_price, subtotal)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             ON CONFLICT (id) DO UPDATE SET qty = EXCLUDED.qty, subtotal = EXCLUDED.subtotal`,
            [ob.id, b.id, b.tenantId, ob.itemId, ob.itemName, ob.qty, ob.unitPrice, ob.subtotal]
          );
        }
      }

      for (const r of this.state.pricingRules) {
        await client.query(
          `INSERT INTO pricing_rules (id, tenant_id, floor_type, day_type, start_hour, end_hour, customer_type, hourly_rate)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (id) DO UPDATE SET hourly_rate = EXCLUDED.hourly_rate`,
          [r.id, r.tenantId, r.floorType, r.dayType, r.startHour, r.endHour, r.customerType, r.hourlyRate]
        );
      }

      for (const rs of this.state.recurringSchedules) {
        await client.query(
          `INSERT INTO recurring_schedules (id, tenant_id, court_id, player_id, customer_name, customer_phone, day_of_week, start_hour, end_hour, valid_until)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (id) DO UPDATE SET valid_until = EXCLUDED.valid_until`,
          [rs.id, rs.tenantId, rs.courtId, rs.playerId, rs.customerName, rs.customerPhone, rs.dayOfWeek, rs.startHour, rs.endHour, rs.validUntil]
        );
      }

      for (const v of this.state.vouchers) {
        await client.query(
          `INSERT INTO tenant_vouchers (id, tenant_id, code, title, discount_type, discount_value, min_hours, valid_days, valid_start_hour, valid_end_hour, max_usage_per_player, expires_at, is_active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (id) DO UPDATE SET is_active = EXCLUDED.is_active`,
          [v.id, v.tenantId, v.code, v.title, v.discountType, v.discountValue, v.minHours, v.validDays, v.validStartHour, v.validEndHour, v.maxUsagePerPlayer, v.expiresAt, v.isActive]
        );
      }

      for (const vr of this.state.voucherRedemptions) {
        await client.query(
          `INSERT INTO voucher_redemptions (id, voucher_id, player_id, booking_id, used_at)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (id) DO NOTHING`,
          [vr.id, vr.voucherId, vr.playerId, vr.bookingId, vr.usedAt]
        );
      }

      for (const item of this.state.posItems) {
        await client.query(
          `INSERT INTO pos_items (id, tenant_id, name, category, unit, buy_price, price, stock)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (id) DO UPDATE SET buy_price = EXCLUDED.buy_price, price = EXCLUDED.price, stock = EXCLUDED.stock`,
          [item.id, item.tenantId, item.name, item.category, item.unit, item.buyPrice ?? 0, item.price, item.stock]
        );
      }

      for (const sm of this.state.stockMovements || []) {
        await client.query(
          `INSERT INTO stock_movements (id, tenant_id, item_id, item_name, movement_type, qty, buy_price, sell_price, note, actor_name, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (id) DO NOTHING`,
          [sm.id, sm.tenantId, sm.itemId, sm.itemName, sm.type, sm.qty, sm.buyPrice, sm.sellPrice, sm.note, sm.actorName, sm.createdAt]
        );
      }

      for (const scr of this.state.courtScreens) {
        await client.query(
          `INSERT INTO court_screens (id, tenant_id, court_id, device_token, ad_interval_sec, ad_duration_sec, sound_enabled)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (id) DO UPDATE SET
             device_token = EXCLUDED.device_token,
             ad_interval_sec = EXCLUDED.ad_interval_sec,
             ad_duration_sec = EXCLUDED.ad_duration_sec,
             sound_enabled = EXCLUDED.sound_enabled`,
          [scr.id, scr.tenantId, scr.courtId, scr.deviceToken, scr.adIntervalSec, scr.adDurationSec, scr.soundEnabled]
        );
      }

      for (const ad of this.state.tenantAds) {
        await client.query(
          `INSERT INTO tenant_ads (id, tenant_id, partner_name, headline, subtext, media_type, media_url, target_court_ids, start_date, end_date, is_active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)
           ON CONFLICT (id) DO UPDATE SET is_active = EXCLUDED.is_active`,
          [ad.id, ad.tenantId, ad.partnerName, ad.headline, ad.subtext, ad.mediaType, ad.mediaUrl, JSON.stringify(ad.targetCourtIds), ad.startDate, ad.endDate, ad.isActive]
        );
      }

      for (const ps of this.state.paymentSettings) {
        await client.query(
          `INSERT INTO tenant_payment_settings (tenant_id, manual_enabled, bank_accounts_json, static_qris_enabled, static_qris_url, pg_enabled, pg_subaccount_id, kyc_status, convenience_fee, pg_balance)
           VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (tenant_id) DO UPDATE SET
             manual_enabled = EXCLUDED.manual_enabled,
             bank_accounts_json = EXCLUDED.bank_accounts_json,
             static_qris_enabled = EXCLUDED.static_qris_enabled,
             static_qris_url = EXCLUDED.static_qris_url,
             pg_enabled = EXCLUDED.pg_enabled,
             pg_subaccount_id = EXCLUDED.pg_subaccount_id,
             kyc_status = EXCLUDED.kyc_status,
             pg_balance = EXCLUDED.pg_balance`,
          [ps.tenantId, ps.manualEnabled, JSON.stringify(ps.bankAccounts), ps.staticQrisEnabled, ps.staticQrisUrl ?? null, ps.pgEnabled, ps.pgSubaccountId, ps.kycStatus, ps.convenienceFee, ps.pgBalance]
        );
      }

      for (const pay of this.state.payments) {
        await client.query(
          `INSERT INTO payments (id, tenant_id, booking_id, method, amount, convenience_fee, status, proof_url, pg_ref_id, verified_by, paid_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, verified_by = EXCLUDED.verified_by`,
          [pay.id, pay.tenantId, pay.bookingId, pay.method, pay.amount, pay.convenienceFee, pay.status, pay.proofUrl, pay.pgRefId, pay.verifiedBy, pay.paidAt]
        );
      }

      for (const po of this.state.payouts) {
        await client.query(
          `INSERT INTO tenant_payouts (id, tenant_id, bank_name, account_number, account_holder, amount, payout_fee, status, pg_payout_id, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status`,
          [po.id, po.tenantId, po.bankName, po.accountNumber, po.accountHolder, po.amount, po.payoutFee, po.status, po.pgPayoutId, po.createdAt]
        );
      }

      for (const s of this.state.staff) {
        await client.query(
          `INSERT INTO staff_members (id, tenant_id, name, email, role, shift, active)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, shift = EXCLUDED.shift, active = EXCLUDED.active`,
          [s.id, s.tenantId, s.name, s.email, s.role, s.shift, s.active]
        );
      }

      for (const sh of this.state.shifts || []) {
        await client.query(
          `INSERT INTO cashier_shifts (id, tenant_id, cashier_name, shift_label, shift_date, cash_total, transfer_total, qris_total, total_revenue, booking_count, notes, closed_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT (id) DO NOTHING`,
          [sh.id, sh.tenantId, sh.cashierName, sh.shiftLabel, sh.date, sh.cashTotal, sh.transferTotal, sh.qrisTotal, sh.totalRevenue, sh.bookingCount, sh.notes, sh.closedAt]
        );
      }

      for (const al of this.state.auditLogs) {
        await client.query(
          `INSERT INTO audit_logs (id, tenant_id, actor_name, actor_role, action, detail, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (id) DO NOTHING`,
          [al.id, al.tenantId, al.actorName, al.actorRole, al.action, al.detail, al.createdAt]
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Neon PG Commit Error]', err instanceof Error ? err.message : err);
    } finally {
      client.release();
    }
  }
}

export const dbEngine = new NeonDatabaseEngine();

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function isWeekendDate(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.getDay();
  return day === 0 || day === 6;
}

export function calculateDynamicPricing(params: {
  rules: PricingRule[];
  floorType: FloorType;
  date: string;
  startHour: number;
  endHour: number;
  customerType: 'umum' | 'member';
}): { baseAmount: number; breakdown: Array<{ hour: number; label: string; rate: number; tier: string }> } {
  const dayType = isWeekendDate(params.date) ? 'weekend' : 'weekday';
  const breakdown: Array<{ hour: number; label: string; rate: number; tier: string }> = [];
  let baseAmount = 0;

  for (let h = params.startHour; h < params.endHour; h++) {
    const exactRule = params.rules.find(
      (r) =>
        r.floorType === params.floorType &&
        r.dayType === dayType &&
        r.customerType === params.customerType &&
        h >= r.startHour &&
        h < r.endHour
    );

    const fallbackRule =
      exactRule ||
      params.rules.find(
        (r) =>
          r.floorType === params.floorType &&
          r.dayType === dayType &&
          r.customerType === 'umum' &&
          h >= r.startHour &&
          h < r.endHour
      ) ||
      params.rules.find((r) => r.floorType === params.floorType) ||
      params.rules[0];

    const rate = fallbackRule ? fallbackRule.hourlyRate : 60000;
    const tier =
      params.customerType === 'member'
        ? 'Member'
        : dayType === 'weekend'
        ? 'Weekend'
        : h >= 17
        ? 'Prime Time'
        : 'Reguler Pagi/Siang';

    breakdown.push({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00–${String(h + 1).padStart(2, '0')}:00`,
      rate,
      tier,
    });
    baseAmount += rate;
  }

  return { baseAmount, breakdown };
}

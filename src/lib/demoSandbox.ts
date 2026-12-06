import type {
  Booking,
  BookingStatus,
  BookingType,
  CashierShift,
  Court,
  CourtScreenConfig,
  FloorType,
  PaymentMethod,
  PosItem,
  PriceBreakdownItem,
  PriceQuote,
  PricingRule,
  StaffMember,
  StockMovement,
  SubscriptionPlan,
  Tenant,
  TenantAd,
  TenantPaymentSettings,
  TenantPayout,
  TenantVoucher,
} from '../types';

export const DEMO_TENANT_ID = 'demo-tenant';
export const DEMO_TENANT_SLUG = 'demo-gor-nusantara';
export const DEMO_TV_DEFAULT = {
  slug: DEMO_TENANT_SLUG,
  courtCode: 'L1',
  token: 'demo-tv-token-l1',
};

export function isDemoTvTarget(slug: string, token?: string): boolean {
  return slug === DEMO_TENANT_SLUG || Boolean(token && token.startsWith('demo-tv-'));
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function shiftDateIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function isWeekendDate(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, (m || 1) - 1, d || 1).getDay();
  return day === 0 || day === 6;
}

function demoId(prefix: string): string {
  return `${prefix}-demo-${Math.random().toString(36).slice(2, 8)}`;
}

const DEMO_PLANS: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'Cocok untuk GOR 1–4 lapangan yang mulai digitalisasi jadwal.',
    maxCourts: 4,
    maxAds: 2,
    maxStaff: 2,
    hasPos: false,
    hasVouchers: false,
    hasPg: false,
    hasCrm: false,
    priceMonthly: 25000,
  },
  {
    id: 'growth',
    name: 'Growth',
    tagline: 'POS kantin open bill, voucher jam sepi, dan pembayaran Hybrid.',
    maxCourts: 10,
    maxAds: 6,
    maxStaff: 6,
    hasPos: true,
    hasVouchers: true,
    hasPg: true,
    hasCrm: true,
    priceMonthly: 75000,
  },
  {
    id: 'pro',
    name: 'Pro Arena',
    tagline: 'Tanpa batas lapangan, iklan TV mitra, dan analitik multi-shift.',
    maxCourts: null,
    maxAds: null,
    maxStaff: null,
    hasPos: true,
    hasVouchers: true,
    hasPg: true,
    hasCrm: true,
    priceMonthly: 150000,
  },
];

interface DemoState {
  tenant: Tenant;
  courts: Court[];
  pricingRules: PricingRule[];
  bookings: Booking[];
  posItems: PosItem[];
  stockMovements: StockMovement[];
  vouchers: TenantVoucher[];
  ads: TenantAd[];
  screens: CourtScreenConfig[];
  paymentSettings: TenantPaymentSettings;
  payouts: TenantPayout[];
  staff: StaffMember[];
  shifts: CashierShift[];
  auditLogs: Array<{
    id: string;
    actorName: string;
    actorRole: string;
    action: string;
    detail: string;
    createdAt: string;
  }>;
}

function createInitialDemoState(): DemoState {
  const today = getTodayIso();
  const yesterday = shiftDateIso(today, -1);
  const twoDaysAgo = shiftDateIso(today, -2);
  const nextMonth = shiftDateIso(today, 30);
  const nowHour = Math.min(Math.max(new Date().getHours(), 9), 20);

  const tenant: Tenant = {
    id: DEMO_TENANT_ID,
    name: 'GOR Demo SmashCourt Nusantara',
    slug: DEMO_TENANT_SLUG,
    address: 'Jl. Simulasi Bulu Tangkis No. 88, Area Demo',
    city: 'Jakarta Selatan (Demo)',
    latitude: -6.225,
    longitude: 106.8,
    openHour: 7,
    closeHour: 23,
    whatsappNumber: '6281200008888',
    coverImage: '/src/assets/images/hero_badminton_arena_1796457431590.jpg',
    subscriptionPlanId: 'pro',
    subscriptionExpiresAt: `${nextMonth}T23:59:59.000Z`,
    loyaltyTargetVisits: 10,
    loyaltyRewardAmount: 50000,
    isActive: true,
  };

  const courts: Court[] = [
    {
      id: 'demo-c1',
      tenantId: DEMO_TENANT_ID,
      name: 'Lapangan 1 (Vinyl Pro)',
      code: 'L1',
      floorType: 'vinyl',
      status: 'active',
    },
    {
      id: 'demo-c2',
      tenantId: DEMO_TENANT_ID,
      name: 'Lapangan 2 (Vinyl Pro)',
      code: 'L2',
      floorType: 'vinyl',
      status: 'active',
    },
    {
      id: 'demo-c3',
      tenantId: DEMO_TENANT_ID,
      name: 'Lapangan 3 (Parket Kayu)',
      code: 'L3',
      floorType: 'wood',
      status: 'active',
    },
  ];

  const pricingRules: PricingRule[] = [
    {
      id: 'demo-pr1',
      tenantId: DEMO_TENANT_ID,
      floorType: 'vinyl',
      dayType: 'weekday',
      startHour: 7,
      endHour: 17,
      customerType: 'umum',
      hourlyRate: 55000,
    },
    {
      id: 'demo-pr2',
      tenantId: DEMO_TENANT_ID,
      floorType: 'vinyl',
      dayType: 'weekday',
      startHour: 17,
      endHour: 23,
      customerType: 'umum',
      hourlyRate: 85000,
    },
    {
      id: 'demo-pr3',
      tenantId: DEMO_TENANT_ID,
      floorType: 'vinyl',
      dayType: 'weekend',
      startHour: 7,
      endHour: 23,
      customerType: 'umum',
      hourlyRate: 90000,
    },
    {
      id: 'demo-pr4',
      tenantId: DEMO_TENANT_ID,
      floorType: 'vinyl',
      dayType: 'weekday',
      startHour: 7,
      endHour: 23,
      customerType: 'member',
      hourlyRate: 65000,
    },
    {
      id: 'demo-pr5',
      tenantId: DEMO_TENANT_ID,
      floorType: 'wood',
      dayType: 'weekday',
      startHour: 7,
      endHour: 23,
      customerType: 'umum',
      hourlyRate: 60000,
    },
    {
      id: 'demo-pr6',
      tenantId: DEMO_TENANT_ID,
      floorType: 'wood',
      dayType: 'weekend',
      startHour: 7,
      endHour: 23,
      customerType: 'umum',
      hourlyRate: 70000,
    },
  ];

  const posItems: PosItem[] = [
    {
      id: 'demo-pos1',
      tenantId: DEMO_TENANT_ID,
      name: 'Air Mineral 600ml',
      category: 'Minuman',
      unit: 'botol',
      buyPrice: 3000,
      price: 6000,
      stock: 48,
    },
    {
      id: 'demo-pos2',
      tenantId: DEMO_TENANT_ID,
      name: 'Minuman Isotonik Dingin',
      category: 'Minuman',
      unit: 'botol',
      buyPrice: 6000,
      price: 10000,
      stock: 30,
    },
    {
      id: 'demo-pos3',
      tenantId: DEMO_TENANT_ID,
      name: 'Shuttlecock Pro (1 Slop)',
      category: 'Perlengkapan',
      unit: 'slop',
      buyPrice: 105000,
      price: 130000,
      stock: 14,
    },
    {
      id: 'demo-pos4',
      tenantId: DEMO_TENANT_ID,
      name: 'Overgrip Raket Anti-Slip',
      category: 'Perlengkapan',
      unit: 'pcs',
      buyPrice: 12000,
      price: 25000,
      stock: 9,
    },
  ];

  const bookings: Booking[] = [
    {
      id: 'demo-bk1',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c1',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: today,
      startHour: nowHour,
      endHour: Math.min(nowHour + 2, 23),
      customerName: 'Budi Santoso (Demo)',
      customerPhone: '0812-0000-1111',
      baseAmount: 170000,
      posAmount: 20000,
      convenienceFee: 0,
      totalAmount: 190000,
      paidAmount: 190000,
      status: 'paid',
      paymentMethod: 'pg_qris',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [
        {
          id: 'demo-ob1',
          bookingId: 'demo-bk1',
          itemId: 'demo-pos2',
          itemName: 'Minuman Isotonik Dingin',
          category: 'Minuman',
          qty: 2,
          unitPrice: 10000,
          subtotal: 20000,
        },
      ],
      createdAt: `${today}T08:15:00.000Z`,
    },
    {
      id: 'demo-bk2',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c1',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'member',
      date: today,
      startHour: Math.min(nowHour + 2, 21),
      endHour: Math.min(nowHour + 4, 23),
      customerName: 'PB Simulasi Jaya (Demo)',
      customerPhone: '0812-0000-2222',
      baseAmount: 130000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 130000,
      paidAmount: 50000,
      status: 'dp',
      paymentMethod: 'cash',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: `${today}T09:00:00.000Z`,
    },
    {
      id: 'demo-bk3',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c2',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'mabar',
      date: today,
      startHour: 19,
      endHour: 21,
      customerName: 'Sesi Mabar Demo Malam',
      customerPhone: '0812-0000-3333',
      baseAmount: 170000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 170000,
      paidAmount: 105000,
      status: 'dp',
      paymentMethod: 'cash',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: 8,
      mabarFeePerPerson: 35000,
      mabarParticipants: [
        { id: 'demo-mp1', name: 'Raka Pratama (Demo)', phone: '0812-0000-3301', paid: true },
        { id: 'demo-mp2', name: 'Sinta Wijaya (Demo)', phone: '0812-0000-3302', paid: true },
        { id: 'demo-mp3', name: 'Dimas Putra (Demo)', phone: '0812-0000-3303', paid: true },
        { id: 'demo-mp4', name: 'Nadia Putri (Demo)', phone: '0812-0000-3304', paid: false },
      ],
      openBillItems: [],
      createdAt: `${today}T10:30:00.000Z`,
    },
    {
      id: 'demo-bk4',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c3',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: today,
      startHour: 16,
      endHour: 18,
      customerName: 'Dewi Lestari (Demo)',
      customerPhone: '0812-0000-4444',
      baseAmount: 120000,
      posAmount: 0,
      convenienceFee: 0,
      totalAmount: 120000,
      paidAmount: 0,
      status: 'waiting_confirmation',
      paymentMethod: 'manual_transfer',
      proofUrl: '/src/assets/images/court_vinyl_pro_1796457432602.jpg',
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: `${today}T11:20:00.000Z`,
    },
    {
      id: 'demo-bk5',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c2',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'regular',
      date: yesterday,
      startHour: 18,
      endHour: 20,
      customerName: 'Budi Santoso (Demo)',
      customerPhone: '0812-0000-1111',
      baseAmount: 170000,
      posAmount: 130000,
      convenienceFee: 0,
      totalAmount: 300000,
      paidAmount: 300000,
      status: 'paid',
      paymentMethod: 'cash',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [
        {
          id: 'demo-ob2',
          bookingId: 'demo-bk5',
          itemId: 'demo-pos3',
          itemName: 'Shuttlecock Pro (1 Slop)',
          category: 'Perlengkapan',
          qty: 1,
          unitPrice: 130000,
          subtotal: 130000,
        },
      ],
      createdAt: `${yesterday}T17:40:00.000Z`,
    },
    {
      id: 'demo-bk6',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c1',
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: 0,
      bookingType: 'member',
      date: twoDaysAgo,
      startHour: 19,
      endHour: 21,
      customerName: 'PB Simulasi Jaya (Demo)',
      customerPhone: '0812-0000-2222',
      baseAmount: 130000,
      posAmount: 12000,
      convenienceFee: 0,
      totalAmount: 142000,
      paidAmount: 142000,
      status: 'paid',
      paymentMethod: 'pg_qris',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [
        {
          id: 'demo-ob3',
          bookingId: 'demo-bk6',
          itemId: 'demo-pos1',
          itemName: 'Air Mineral 600ml',
          category: 'Minuman',
          qty: 2,
          unitPrice: 6000,
          subtotal: 12000,
        },
      ],
      createdAt: `${twoDaysAgo}T18:50:00.000Z`,
    },
  ];

  const stockMovements: StockMovement[] = [
    {
      id: 'demo-sm1',
      tenantId: DEMO_TENANT_ID,
      itemId: 'demo-pos2',
      itemName: 'Minuman Isotonik Dingin',
      type: 'out',
      qty: 2,
      buyPrice: 6000,
      sellPrice: 10000,
      note: 'Open bill demo Budi Santoso',
      actorName: 'Kasir Demo',
      createdAt: `${today}T08:30:00.000Z`,
    },
    {
      id: 'demo-sm2',
      tenantId: DEMO_TENANT_ID,
      itemId: 'demo-pos3',
      itemName: 'Shuttlecock Pro (1 Slop)',
      type: 'in',
      qty: 15,
      buyPrice: 105000,
      sellPrice: 130000,
      note: 'Restok awal simulasi',
      actorName: 'Owner Demo',
      createdAt: `${yesterday}T09:00:00.000Z`,
    },
  ];

  const vouchers: TenantVoucher[] = [
    {
      id: 'demo-v1',
      tenantId: DEMO_TENANT_ID,
      code: 'DEMOPAGI20',
      title: 'Diskon Jam Sepi Pagi 20% (Demo)',
      discountType: 'percent',
      discountValue: 20,
      minHours: 2,
      validDays: 'weekday',
      validStartHour: 7,
      validEndHour: 15,
      maxUsagePerPlayer: 5,
      expiresAt: `${nextMonth}T23:59:59.000Z`,
      isActive: true,
    },
    {
      id: 'demo-v2',
      tenantId: DEMO_TENANT_ID,
      code: 'DEMOHEMAT15K',
      title: 'Potongan Rp15.000 Semua Jam (Demo)',
      discountType: 'fixed',
      discountValue: 15000,
      minHours: 2,
      validDays: 'all',
      validStartHour: 7,
      validEndHour: 23,
      maxUsagePerPlayer: 3,
      expiresAt: `${nextMonth}T23:59:59.000Z`,
      isActive: true,
    },
  ];

  const ads: TenantAd[] = [
    {
      id: 'demo-ad1',
      tenantId: DEMO_TENANT_ID,
      partnerName: 'HydroSmash Isotonik (Demo)',
      headline: 'Segarkan Energi di Setiap Set Pertandingan!',
      subtext: 'Tersedia dingin di kantin GOR Demo — Beli 2 Gratis 1 selama jam simulasi.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/ad_banner_isotonic_1796457433546.jpg',
      targetCourtIds: [],
      startDate: yesterday,
      endDate: nextMonth,
      isActive: true,
    },
    {
      id: 'demo-ad2',
      tenantId: DEMO_TENANT_ID,
      partnerName: 'AeroFeather Pro Shuttlecock (Demo)',
      headline: 'Stabilitas Terbang Presisi Kelas Turnamen',
      subtext: 'Dapatkan harga khusus member di meja kasir GOR Demo SmashCourt.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/ad_banner_shuttle_1796457434148.jpg',
      targetCourtIds: [],
      startDate: yesterday,
      endDate: nextMonth,
      isActive: true,
    },
  ];

  const screens: CourtScreenConfig[] = [
    {
      id: 'demo-scr1',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c1',
      deviceToken: 'demo-tv-token-l1',
      adIntervalSec: 300,
      adDurationSec: 15,
      soundEnabled: true,
    },
    {
      id: 'demo-scr2',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c2',
      deviceToken: 'demo-tv-token-l2',
      adIntervalSec: 300,
      adDurationSec: 15,
      soundEnabled: true,
    },
    {
      id: 'demo-scr3',
      tenantId: DEMO_TENANT_ID,
      courtId: 'demo-c3',
      deviceToken: 'demo-tv-token-l3',
      adIntervalSec: 300,
      adDurationSec: 15,
      soundEnabled: true,
    },
  ];

  const paymentSettings: TenantPaymentSettings = {
    tenantId: DEMO_TENANT_ID,
    manualEnabled: true,
    bankAccounts: [
      {
        bankName: 'BCA (Simulasi)',
        accountNumber: '0001234567',
        accountHolder: 'GOR Demo SmashCourt Nusantara',
      },
    ],
    staticQrisEnabled: true,
    staticQrisUrl: null,
    pgEnabled: true,
    pgSubaccountId: 'demo-pg-subaccount',
    kycStatus: 'verified',
    convenienceFee: 2500,
    pgBalance: 1250000,
  };

  const payouts: TenantPayout[] = [
    {
      id: 'demo-po1',
      tenantId: DEMO_TENANT_ID,
      bankName: 'BCA (Simulasi)',
      accountNumber: '0001234567',
      accountHolder: 'GOR Demo SmashCourt Nusantara',
      amount: 750000,
      payoutFee: 2500,
      status: 'completed',
      pgPayoutId: 'PO-DEMO-001',
      createdAt: `${yesterday}T14:00:00.000Z`,
    },
  ];

  const staff: StaffMember[] = [
    {
      id: 'demo-st1',
      tenantId: DEMO_TENANT_ID,
      name: 'Andi Pratama (Demo)',
      email: 'owner.demo@smashcourt.test',
      role: 'owner',
      shift: 'Penuh Waktu',
      active: true,
    },
    {
      id: 'demo-st2',
      tenantId: DEMO_TENANT_ID,
      name: 'Siti Aminah (Demo)',
      email: 'kasir.demo@smashcourt.test',
      role: 'cashier',
      shift: 'Shift Sore (15:00–23:00)',
      active: true,
    },
  ];

  const shifts: CashierShift[] = [
    {
      id: 'demo-sh1',
      tenantId: DEMO_TENANT_ID,
      cashierName: 'Siti Aminah (Demo)',
      shiftLabel: 'Shift Sore / Malam (15:00–23:00)',
      date: yesterday,
      cashTotal: 300000,
      transferTotal: 0,
      qrisTotal: 142000,
      totalRevenue: 442000,
      bookingCount: 2,
      notes: 'Tutup kasir simulasi berjalan lancar.',
      closedAt: `${yesterday}T23:05:00.000Z`,
    },
  ];

  const auditLogs = [
    {
      id: 'demo-log1',
      actorName: 'Siti Aminah (Demo)',
      actorRole: 'cashier',
      action: 'BOOKING_CREATED',
      detail: 'Input booking simulasi Lapangan 1 (Budi Santoso)',
      createdAt: `${today}T08:15:00.000Z`,
    },
    {
      id: 'demo-log2',
      actorName: 'Andi Pratama (Demo)',
      actorRole: 'owner',
      action: 'VOUCHER_ACTIVE',
      detail: 'Mengaktifkan voucher demo DEMOPAGI20',
      createdAt: `${yesterday}T10:00:00.000Z`,
    },
  ];

  return {
    tenant,
    courts,
    pricingRules,
    bookings,
    posItems,
    stockMovements,
    vouchers,
    ads,
    screens,
    paymentSettings,
    payouts,
    staff,
    shifts,
    auditLogs,
  };
}

let state: DemoState = createInitialDemoState();

function logDemo(actorName: string, actorRole: string, action: string, detail: string) {
  state.auditLogs.unshift({
    id: demoId('log'),
    actorName,
    actorRole,
    action,
    detail,
    createdAt: new Date().toISOString(),
  });
}

function calcDemoQuote(payload: {
  courtId: string;
  date: string;
  startHour: number;
  endHour: number;
  customerType?: 'umum' | 'member';
  voucherCode?: string;
  paymentMethod?: string;
}): PriceQuote {
  const court = state.courts.find((c) => c.id === payload.courtId) ?? state.courts[0];
  const dayType: 'weekday' | 'weekend' = isWeekendDate(payload.date) ? 'weekend' : 'weekday';
  const customerType = payload.customerType ?? 'umum';
  const breakdown: PriceBreakdownItem[] = [];
  let baseAmount = 0;

  for (let h = payload.startHour; h < payload.endHour; h++) {
    const matched =
      state.pricingRules.find(
        (r) =>
          r.floorType === court.floorType &&
          r.dayType === dayType &&
          r.customerType === customerType &&
          h >= r.startHour &&
          h < r.endHour
      ) ??
      state.pricingRules.find(
        (r) =>
          r.floorType === court.floorType &&
          r.dayType === dayType &&
          h >= r.startHour &&
          h < r.endHour
      ) ??
      state.pricingRules.find((r) => r.floorType === court.floorType);

    const rate = matched?.hourlyRate ?? 65000;
    baseAmount += rate;
    breakdown.push({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00–${String(h + 1).padStart(2, '0')}:00`,
      rate,
      tier: `${dayType === 'weekend' ? 'Weekend' : 'Weekday'} · ${customerType}`,
    });
  }

  let voucherDiscount = 0;
  let voucherMessage: string | undefined;
  if (payload.voucherCode) {
    const v = state.vouchers.find(
      (item) => item.isActive && item.code.toUpperCase() === payload.voucherCode!.trim().toUpperCase()
    );
    if (v) {
      voucherDiscount =
        v.discountType === 'percent'
          ? Math.round((baseAmount * v.discountValue) / 100)
          : Math.min(baseAmount, v.discountValue);
      voucherMessage = `Voucher ${v.code} aktif (-Rp${voucherDiscount.toLocaleString('id-ID')})`;
    }
  }

  const convenienceFee =
    payload.paymentMethod && payload.paymentMethod.startsWith('pg_')
      ? state.paymentSettings.convenienceFee
      : 0;
  const finalAmount = Math.max(0, baseAmount - voucherDiscount) + convenienceFee;

  return {
    baseAmount,
    breakdown,
    voucherDiscount,
    loyaltyDiscount: 0,
    totalDiscount: voucherDiscount,
    convenienceFee,
    finalAmount,
    loyaltyProgress: {
      completedVisits: 3,
      targetVisits: state.tenant.loyaltyTargetVisits,
      eligibleForReward: false,
      rewardAmount: state.tenant.loyaltyRewardAmount,
    },
    voucherMessage,
  };
}

function getActivePlan(): SubscriptionPlan {
  return (
    DEMO_PLANS.find((p) => p.id === state.tenant.subscriptionPlanId) ?? DEMO_PLANS[2]
  );
}

export const demoApi = {
  getDemoTenants: async () => {
    const plan = getActivePlan();
    return [{ id: state.tenant.id, name: state.tenant.name, planName: plan.name }];
  },

  getPlans: async () => ({ plans: DEMO_PLANS }),

  getDemoScreens: async () =>
    state.courts
      .filter((c) => c.status === 'active')
      .map((c) => {
        const scr = state.screens.find((s) => s.courtId === c.id);
        return {
          label: `${state.tenant.name} — ${c.name}`,
          slug: state.tenant.slug,
          courtCode: c.code,
          token: scr?.deviceToken ?? `demo-tv-token-${c.code.toLowerCase()}`,
        };
      }),

  getPriceQuote: async (payload: {
    tenantId: string;
    courtId: string;
    date: string;
    startHour: number;
    endHour: number;
    customerType?: 'umum' | 'member';
    voucherCode?: string;
    paymentMethod?: string;
  }) => calcDemoQuote(payload),

  getTenantWorkspace: async (_tenantId: string, date: string) => {
    const plan = getActivePlan();
    const dayBookings = state.bookings.filter((b) => b.date === date);
    const courtMap = new Map(state.courts.map((c) => [c.id, c.name]));

    const courtUsageHistory = [...state.bookings]
      .filter((b) => b.status !== 'cancelled')
      .sort((a, b) => (a.date === b.date ? b.startHour - a.startHour : b.date.localeCompare(a.date)))
      .map((b) => ({
        id: b.id,
        courtId: b.courtId,
        courtName: courtMap.get(b.courtId) || 'Lapangan Demo',
        date: b.date,
        startHour: b.startHour,
        endHour: b.endHour,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        bookingType: b.bookingType,
        baseAmount: b.baseAmount,
        posAmount: b.posAmount,
        totalAmount: b.totalAmount,
        paidAmount: b.paidAmount,
        status: b.status,
      }));

    const pendingConfirmations = state.bookings.filter(
      (b) => b.status === 'waiting_confirmation'
    );

    const customerAgg = new Map<
      string,
      {
        customerName: string;
        customerPhone: string;
        email: string | null;
        visits: number;
        totalSpent: number;
        lastPlayed: string;
      }
    >();
    for (const b of state.bookings) {
      if (b.status === 'cancelled') continue;
      const key = b.customerPhone || b.customerName;
      const prev = customerAgg.get(key);
      if (prev) {
        prev.visits += 1;
        prev.totalSpent += b.paidAmount;
        if (b.date > prev.lastPlayed) prev.lastPlayed = b.date;
      } else {
        customerAgg.set(key, {
          customerName: b.customerName,
          customerPhone: b.customerPhone,
          email: null,
          visits: 1,
          totalSpent: b.paidAmount,
          lastPlayed: b.date,
        });
      }
    }

    const todayRevenue = dayBookings
      .filter((b) => b.status !== 'cancelled')
      .reduce((sum, b) => sum + b.paidAmount, 0);

    return {
      tenant: { ...state.tenant },
      plan,
      date,
      courts: state.courts.map((c) => ({ ...c })),
      bookings: dayBookings.map((b) => ({
        ...b,
        openBillItems: [...b.openBillItems],
        mabarParticipants: [...b.mabarParticipants],
      })),
      courtUsageHistory,
      pendingConfirmations,
      posItems: state.posItems.map((i) => ({ ...i })),
      stockMovements: [...state.stockMovements],
      pricingRules: state.pricingRules.map((r) => ({ ...r })),
      vouchers: state.vouchers.map((v) => ({ ...v })),
      ads: state.ads.map((a) => ({ ...a })),
      screens: state.screens.map((s) => ({ ...s })),
      paymentSettings: {
        ...state.paymentSettings,
        bankAccounts: state.paymentSettings.bankAccounts.map((ba) => ({ ...ba })),
      },
      payouts: state.payouts.map((p) => ({ ...p })),
      staff: state.staff.map((s) => ({ ...s })),
      shifts: state.shifts.map((s) => ({ ...s })),
      auditLogs: [...state.auditLogs],
      loyalCustomers: Array.from(customerAgg.values()).sort((a, b) => b.visits - a.visits),
      metrics: {
        todayRevenue,
        todayBookingCount: dayBookings.filter((b) => b.status !== 'cancelled').length,
        activeCourtsCount: state.courts.filter((c) => c.status === 'active').length,
        waitingCount: pendingConfirmations.length,
      },
    };
  },

  createCashierBooking: async (
    _tenantId: string,
    payload: {
      courtId: string;
      date: string;
      startHour: number;
      endHour: number;
      bookingType: string;
      customerName: string;
      customerPhone: string;
      status: string;
      paidAmount?: number;
      paymentMethod?: string;
      mabarQuota?: number;
      mabarFeePerPerson?: number;
      recurringWeeks?: number;
    }
  ) => {
    const conflict = state.bookings.find(
      (b) =>
        b.courtId === payload.courtId &&
        b.date === payload.date &&
        b.status !== 'cancelled' &&
        payload.startHour < b.endHour &&
        payload.endHour > b.startHour
    );
    if (conflict) {
      throw new Error('Slot waktu ini sudah terisi pada jadwal demo.');
    }

    const quote = calcDemoQuote({
      courtId: payload.courtId,
      date: payload.date,
      startHour: payload.startHour,
      endHour: payload.endHour,
      customerType: payload.bookingType === 'member' ? 'member' : 'umum',
      paymentMethod: payload.paymentMethod,
    });

    const paidAmount =
      payload.status === 'paid'
        ? quote.finalAmount
        : payload.status === 'dp'
        ? Math.min(payload.paidAmount ?? 50000, quote.finalAmount)
        : 0;

    const booking: Booking = {
      id: demoId('bk'),
      tenantId: DEMO_TENANT_ID,
      courtId: payload.courtId,
      playerId: null,
      recurringId: null,
      voucherId: null,
      voucherCode: null,
      discountAmount: quote.totalDiscount,
      bookingType: (payload.bookingType as BookingType) || 'regular',
      date: payload.date,
      startHour: payload.startHour,
      endHour: payload.endHour,
      customerName: payload.customerName.trim() || 'Tamu Demo',
      customerPhone: payload.customerPhone.trim() || '0812-0000-0000',
      baseAmount: quote.baseAmount,
      posAmount: 0,
      convenienceFee: quote.convenienceFee,
      totalAmount: quote.finalAmount,
      paidAmount,
      status: (payload.status as BookingStatus) || 'paid',
      paymentMethod: (payload.paymentMethod as PaymentMethod) || 'cash',
      proofUrl: null,
      holdExpiresAt: null,
      mabarQuota: payload.bookingType === 'mabar' ? payload.mabarQuota ?? 8 : null,
      mabarFeePerPerson: payload.bookingType === 'mabar' ? payload.mabarFeePerPerson ?? 35000 : null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date().toISOString(),
    };

    state.bookings.unshift(booking);
    logDemo('Kasir Demo', 'cashier', 'BOOKING_CREATED', `Booking demo ${booking.customerName}`);
    return { booking, createdCount: 1, linkedToGmail: false };
  },

  payBooking: async (
    _tenantId: string,
    bookingId: string,
    payload: { amount?: number; method?: string; action?: string }
  ) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('Booking demo tidak ditemukan.');
    if (payload.action === 'reject') {
      booking.status = 'cancelled';
    } else if (payload.action === 'approve') {
      booking.paidAmount = booking.totalAmount;
      booking.status = 'paid';
    } else {
      const add = Math.max(0, Number(payload.amount ?? booking.totalAmount - booking.paidAmount));
      booking.paidAmount = Math.min(booking.totalAmount, booking.paidAmount + add);
      booking.status = booking.paidAmount >= booking.totalAmount ? 'paid' : 'dp';
      if (payload.method) booking.paymentMethod = payload.method as PaymentMethod;
    }
    logDemo('Kasir Demo', 'cashier', 'BOOKING_PAID', `Pembayaran demo ${booking.customerName}`);
    return { booking: { ...booking } };
  },

  addOpenBillItem: async (
    _tenantId: string,
    bookingId: string,
    payload: { itemId: string; qty: number }
  ) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    const item = state.posItems.find((i) => i.id === payload.itemId);
    if (!booking || !item) throw new Error('Item atau booking demo tidak ditemukan.');
    const qty = Math.max(1, payload.qty);
    if (item.stock < qty) throw new Error('Stok demo tidak mencukupi.');
    item.stock -= qty;

    const existing = booking.openBillItems.find((ob) => ob.itemId === item.id);
    if (existing) {
      existing.qty += qty;
      existing.subtotal = existing.qty * existing.unitPrice;
    } else {
      booking.openBillItems.push({
        id: demoId('ob'),
        bookingId: booking.id,
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        qty,
        unitPrice: item.price,
        subtotal: item.price * qty,
      });
    }
    booking.posAmount = booking.openBillItems.reduce((s, ob) => s + ob.subtotal, 0);
    booking.totalAmount = booking.baseAmount - booking.discountAmount + booking.posAmount + booking.convenienceFee;
    if (booking.paidAmount < booking.totalAmount && booking.status === 'paid') {
      booking.status = 'dp';
    }
    state.stockMovements.unshift({
      id: demoId('sm'),
      tenantId: DEMO_TENANT_ID,
      itemId: item.id,
      itemName: item.name,
      type: 'out',
      qty,
      buyPrice: item.buyPrice ?? 0,
      sellPrice: item.price,
      note: `Open bill demo ${booking.customerName}`,
      actorName: 'Kasir Demo',
      createdAt: new Date().toISOString(),
    });
    return { booking: { ...booking } };
  },

  removeOpenBillItem: async (
    _tenantId: string,
    bookingId: string,
    openBillId: string,
    qty?: number
  ) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('Booking demo tidak ditemukan.');
    const idx = booking.openBillItems.findIndex((ob) => ob.id === openBillId);
    if (idx < 0) throw new Error('Item open bill demo tidak ditemukan.');
    const target = booking.openBillItems[idx];
    const removeQty = qty ? Math.min(qty, target.qty) : target.qty;
    const item = state.posItems.find((i) => i.id === target.itemId);
    if (item) item.stock += removeQty;
    target.qty -= removeQty;
    if (target.qty <= 0) {
      booking.openBillItems.splice(idx, 1);
    } else {
      target.subtotal = target.qty * target.unitPrice;
    }
    booking.posAmount = booking.openBillItems.reduce((s, ob) => s + ob.subtotal, 0);
    booking.totalAmount = booking.baseAmount - booking.discountAmount + booking.posAmount + booking.convenienceFee;
    return { booking: { ...booking } };
  },

  posStandaloneCheckout: async (
    _tenantId: string,
    payload: {
      items: Array<{ itemId: string; qty: number }>;
      paymentMethod: string;
      customerName?: string;
    }
  ) => {
    let totalAmount = 0;
    let itemCount = 0;
    for (const line of payload.items) {
      const item = state.posItems.find((i) => i.id === line.itemId);
      if (!item) continue;
      const q = Math.max(1, line.qty);
      item.stock = Math.max(0, item.stock - q);
      totalAmount += item.price * q;
      itemCount += q;
      state.stockMovements.unshift({
        id: demoId('sm'),
        tenantId: DEMO_TENANT_ID,
        itemId: item.id,
        itemName: item.name,
        type: 'out',
        qty: q,
        buyPrice: item.buyPrice ?? 0,
        sellPrice: item.price,
        note: `POS Mandiri Demo (${payload.customerName || 'Tamu'})`,
        actorName: 'Kasir Demo',
        createdAt: new Date().toISOString(),
      });
    }
    return {
      receipt: {
        id: demoId('rcpt'),
        customerName: payload.customerName || 'Tamu Kantin (Demo)',
        paymentMethod: payload.paymentMethod,
        totalAmount,
        itemCount,
      },
    };
  },

  updateMabarParticipant: async (
    _tenantId: string,
    bookingId: string,
    payload: { participantId?: string; addName?: string; addPhone?: string }
  ) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('Sesi mabar demo tidak ditemukan.');
    if (payload.participantId) {
      const p = booking.mabarParticipants.find((m) => m.id === payload.participantId);
      if (p) p.paid = !p.paid;
    } else if (payload.addName) {
      booking.mabarParticipants.push({
        id: demoId('mp'),
        name: payload.addName.trim(),
        phone: payload.addPhone?.trim() || '0812-0000-0000',
        paid: false,
      });
    }
    return { booking: { ...booking } };
  },

  rescheduleBooking: async (
    _tenantId: string,
    bookingId: string,
    payload: { date: string; courtId: string; startHour: number }
  ) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('Booking demo tidak ditemukan.');
    const dur = booking.endHour - booking.startHour;
    booking.date = payload.date;
    booking.courtId = payload.courtId;
    booking.startHour = payload.startHour;
    booking.endHour = payload.startHour + dur;
    return { booking: { ...booking } };
  },

  cancelBooking: async (_tenantId: string, bookingId: string, reason: string) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('Booking demo tidak ditemukan.');
    booking.status = 'cancelled';
    logDemo('Kasir Demo', 'cashier', 'BOOKING_CANCELLED', `${booking.customerName}: ${reason}`);
    return { booking: { ...booking } };
  },

  closeCashierShift: async (
    _tenantId: string,
    payload: { date: string; cashierName: string; shiftLabel: string; notes: string }
  ) => {
    const dayBookings = state.bookings.filter(
      (b) => b.date === payload.date && b.status !== 'cancelled'
    );
    const cashTotal = dayBookings
      .filter((b) => b.paymentMethod === 'cash')
      .reduce((s, b) => s + b.paidAmount, 0);
    const transferTotal = dayBookings
      .filter((b) => b.paymentMethod === 'manual_transfer')
      .reduce((s, b) => s + b.paidAmount, 0);
    const qrisTotal = dayBookings
      .filter((b) => b.paymentMethod !== 'cash' && b.paymentMethod !== 'manual_transfer')
      .reduce((s, b) => s + b.paidAmount, 0);

    const shift: CashierShift = {
      id: demoId('sh'),
      tenantId: DEMO_TENANT_ID,
      cashierName: payload.cashierName || 'Kasir Demo',
      shiftLabel: payload.shiftLabel,
      date: payload.date,
      cashTotal,
      transferTotal,
      qrisTotal,
      totalRevenue: cashTotal + transferTotal + qrisTotal,
      bookingCount: dayBookings.length,
      notes: payload.notes,
      closedAt: new Date().toISOString(),
    };
    state.shifts.unshift(shift);
    return { shift };
  },

  addCourt: async (_tenantId: string, payload: { name: string; floorType: string }) => {
    const nextNum = state.courts.length + 1;
    const court: Court = {
      id: demoId('c'),
      tenantId: DEMO_TENANT_ID,
      name: payload.name.trim(),
      code: `L${nextNum}`,
      floorType: payload.floorType as FloorType,
      status: 'active',
    };
    state.courts.push(court);
    state.screens.push({
      id: demoId('scr'),
      tenantId: DEMO_TENANT_ID,
      courtId: court.id,
      deviceToken: `demo-tv-token-l${nextNum}`,
      adIntervalSec: 300,
      adDurationSec: 15,
      soundEnabled: true,
    });
    return { court };
  },

  updateCourt: async (
    _tenantId: string,
    courtId: string,
    payload: { status?: string; floorType?: string }
  ) => {
    const court = state.courts.find((c) => c.id === courtId);
    if (!court) throw new Error('Lapangan demo tidak ditemukan.');
    if (payload.status) court.status = payload.status as Court['status'];
    if (payload.floorType) court.floorType = payload.floorType as FloorType;
    return { court: { ...court } };
  },

  upgradePlan: async (_tenantId: string, planId: string) => {
    const plan = DEMO_PLANS.find((p) => p.id === planId) ?? DEMO_PLANS[2];
    state.tenant.subscriptionPlanId = plan.id;
    return { tenant: { ...state.tenant }, plan };
  },

  createVoucher: async (
    _tenantId: string,
    payload: {
      code: string;
      title: string;
      discountType: 'percent' | 'fixed';
      discountValue: number;
      minHours: number;
      validDays: 'all' | 'weekday' | 'weekend';
      validStartHour: number;
      validEndHour: number;
      maxUsagePerPlayer: number;
    }
  ) => {
    const voucher: TenantVoucher = {
      id: demoId('v'),
      tenantId: DEMO_TENANT_ID,
      code: payload.code.toUpperCase(),
      title: payload.title,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      minHours: payload.minHours,
      validDays: payload.validDays,
      validStartHour: payload.validStartHour,
      validEndHour: payload.validEndHour,
      maxUsagePerPlayer: payload.maxUsagePerPlayer,
      expiresAt: `${shiftDateIso(getTodayIso(), 30)}T23:59:59.000Z`,
      isActive: true,
    };
    state.vouchers.unshift(voucher);
    return { voucher };
  },

  createAd: async (
    _tenantId: string,
    payload: { partnerName: string; headline: string; subtext: string; mediaUrl?: string }
  ) => {
    const ad: TenantAd = {
      id: demoId('ad'),
      tenantId: DEMO_TENANT_ID,
      partnerName: payload.partnerName,
      headline: payload.headline,
      subtext: payload.subtext,
      mediaType: 'image',
      mediaUrl: payload.mediaUrl || '/src/assets/images/ad_banner_isotonic_1796457433546.jpg',
      targetCourtIds: [],
      startDate: getTodayIso(),
      endDate: shiftDateIso(getTodayIso(), 30),
      isActive: true,
    };
    state.ads.unshift(ad);
    return { ad };
  },

  updateScreen: async (
    _tenantId: string,
    screenId: string,
    payload: {
      adIntervalSec?: number;
      adDurationSec?: number;
      soundEnabled?: boolean;
      revokeToken?: boolean;
    }
  ) => {
    const screen = state.screens.find((s) => s.id === screenId);
    if (!screen) throw new Error('Screen demo tidak ditemukan.');
    if (payload.adIntervalSec != null) screen.adIntervalSec = payload.adIntervalSec;
    if (payload.adDurationSec != null) screen.adDurationSec = payload.adDurationSec;
    if (payload.soundEnabled != null) screen.soundEnabled = payload.soundEnabled;
    if (payload.revokeToken) screen.deviceToken = `demo-tv-token-${Math.random().toString(36).slice(2, 7)}`;
    return { screen: { ...screen } };
  },

  updatePaymentSettings: async (
    _tenantId: string,
    payload: {
      manualEnabled?: boolean;
      staticQrisEnabled?: boolean;
      staticQrisUrl?: string;
      bankName?: string;
      accountNumber?: string;
      accountHolder?: string;
      submitKyc?: boolean;
    }
  ) => {
    if (payload.manualEnabled != null) state.paymentSettings.manualEnabled = payload.manualEnabled;
    if (payload.staticQrisEnabled != null) state.paymentSettings.staticQrisEnabled = payload.staticQrisEnabled;
    if (payload.staticQrisUrl !== undefined) state.paymentSettings.staticQrisUrl = payload.staticQrisUrl;
    if (payload.bankName && payload.accountNumber && payload.accountHolder) {
      state.paymentSettings.bankAccounts = [
        {
          bankName: payload.bankName,
          accountNumber: payload.accountNumber,
          accountHolder: payload.accountHolder,
        },
      ];
    }
    if (payload.submitKyc) {
      state.paymentSettings.kycStatus = 'pending';
    }
    return { paymentSettings: { ...state.paymentSettings } };
  },

  updateTenantProfile: async (
    _tenantId: string,
    payload: {
      name?: string;
      city?: string;
      address?: string;
      whatsappNumber?: string;
      openHour?: number;
      closeHour?: number;
      latitude?: number;
      longitude?: number;
    }
  ) => {
    Object.assign(state.tenant, payload);
    return { tenant: { ...state.tenant } };
  },

  addPricingRule: async (
    _tenantId: string,
    payload: {
      floorType: 'vinyl' | 'wood' | 'cement';
      dayType: 'weekday' | 'weekend';
      startHour: number;
      endHour: number;
      customerType: 'umum' | 'member';
      hourlyRate: number;
    }
  ) => {
    const pricingRule: PricingRule = {
      id: demoId('pr'),
      tenantId: DEMO_TENANT_ID,
      ...payload,
    };
    state.pricingRules.push(pricingRule);
    return { pricingRule };
  },

  deletePricingRule: async (_tenantId: string, ruleId: string) => {
    state.pricingRules = state.pricingRules.filter((r) => r.id !== ruleId);
    return { ok: true };
  },

  addPosItem: async (
    _tenantId: string,
    payload: {
      name: string;
      category: string;
      unit: string;
      buyPrice: number;
      price: number;
      stock: number;
    }
  ) => {
    const item: PosItem = {
      id: demoId('pos'),
      tenantId: DEMO_TENANT_ID,
      ...payload,
    };
    state.posItems.push(item);
    return { item };
  },

  updatePosItem: async (
    _tenantId: string,
    itemId: string,
    payload: {
      name?: string;
      category?: string;
      unit?: string;
      buyPrice?: number;
      price?: number;
      addStock?: number;
      stock?: number;
      note?: string;
    }
  ) => {
    const item = state.posItems.find((i) => i.id === itemId);
    if (!item) throw new Error('Produk POS demo tidak ditemukan.');
    if (payload.name !== undefined) item.name = payload.name;
    if (payload.category !== undefined) item.category = payload.category;
    if (payload.unit !== undefined) item.unit = payload.unit;
    if (payload.buyPrice !== undefined) item.buyPrice = payload.buyPrice;
    if (payload.price !== undefined) item.price = payload.price;
    if (payload.addStock) {
      item.stock += payload.addStock;
      state.stockMovements.unshift({
        id: demoId('sm'),
        tenantId: DEMO_TENANT_ID,
        itemId: item.id,
        itemName: item.name,
        type: 'in',
        qty: payload.addStock,
        buyPrice: item.buyPrice ?? 0,
        sellPrice: item.price,
        note: payload.note || 'Restok demo',
        actorName: 'Owner Demo',
        createdAt: new Date().toISOString(),
      });
    } else if (payload.stock !== undefined) {
      item.stock = payload.stock;
    }
    return { item: { ...item } };
  },

  deletePosItem: async (_tenantId: string, itemId: string) => {
    state.posItems = state.posItems.filter((i) => i.id !== itemId);
    return { ok: true };
  },

  addStaffMember: async (
    _tenantId: string,
    payload: {
      name: string;
      email: string;
      role: 'owner' | 'cashier';
      shift: string;
      password?: string;
    }
  ) => {
    const staff: StaffMember = {
      id: demoId('st'),
      tenantId: DEMO_TENANT_ID,
      name: payload.name,
      email: payload.email,
      role: payload.role,
      shift: payload.shift,
      active: true,
    };
    state.staff.push(staff);
    return { staff, passwordSet: Boolean(payload.password) };
  },

  updateStaffMember: async (
    _tenantId: string,
    staffId: string,
    payload: {
      name?: string;
      email?: string;
      role?: 'owner' | 'cashier';
      shift?: string;
      password?: string;
    }
  ) => {
    const staff = state.staff.find((s) => s.id === staffId);
    if (!staff) throw new Error('Staf demo tidak ditemukan.');
    if (payload.name !== undefined) staff.name = payload.name;
    if (payload.email !== undefined) staff.email = payload.email;
    if (payload.role !== undefined) staff.role = payload.role;
    if (payload.shift !== undefined) staff.shift = payload.shift;
    return { staff: { ...staff }, passwordUpdated: Boolean(payload.password) };
  },

  removeStaffMember: async (_tenantId: string, staffId: string) => {
    state.staff = state.staff.filter((s) => s.id !== staffId);
    return { ok: true };
  },

  requestPayout: async (_tenantId: string, amount: number) => {
    if (amount > state.paymentSettings.pgBalance) {
      throw new Error('Saldo escrow demo tidak mencukupi.');
    }
    state.paymentSettings.pgBalance -= amount;
    const bank = state.paymentSettings.bankAccounts[0] ?? {
      bankName: 'BCA (Simulasi)',
      accountNumber: '0001234567',
      accountHolder: state.tenant.name,
    };
    const payout: TenantPayout = {
      id: demoId('po'),
      tenantId: DEMO_TENANT_ID,
      bankName: bank.bankName,
      accountNumber: bank.accountNumber,
      accountHolder: bank.accountHolder,
      amount,
      payoutFee: 2500,
      status: 'processing',
      pgPayoutId: `PO-DEMO-${Math.floor(100 + Math.random() * 900)}`,
      createdAt: new Date().toISOString(),
    };
    state.payouts.unshift(payout);
    return { payout, remainingBalance: state.paymentSettings.pgBalance };
  },

  getTenantReports: async (_tenantId: string) => {
    const today = getTodayIso();
    const weekAgo = shiftDateIso(today, -6);
    const monthPrefix = today.slice(0, 7);
    const valid = state.bookings.filter((b) => b.status !== 'cancelled');

    const summarize = (list: Booking[]) => {
      const courtRevenue = list.reduce((s, b) => s + Math.max(0, b.paidAmount - b.posAmount), 0);
      const posRevenue = list.reduce((s, b) => s + b.posAmount, 0);
      const posCost = Math.round(posRevenue * 0.65);
      return {
        bookingCount: list.length,
        courtRevenue,
        posRevenue,
        posCost,
        posProfit: posRevenue - posCost,
        totalRevenue: courtRevenue + posRevenue,
      };
    };

    const byDate = new Map<string, Booking[]>();
    for (const b of valid) {
      const arr = byDate.get(b.date) ?? [];
      arr.push(b);
      byDate.set(b.date, arr);
    }

    const dailyBreakdown = Array.from(byDate.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([d, list]) => ({ date: d, ...summarize(list) }));

    const methodMap = new Map<string, { method: string; count: number; amount: number }>();
    for (const b of valid) {
      const m = b.paymentMethod || 'cash';
      const prev = methodMap.get(m) ?? { method: m, count: 0, amount: 0 };
      prev.count += 1;
      prev.amount += b.paidAmount;
      methodMap.set(m, prev);
    }

    const allTime = summarize(valid);
    return {
      generatedAt: new Date().toISOString(),
      period: { today, weekAgo, monthPrefix },
      summary: {
        today: summarize(valid.filter((b) => b.date === today)),
        week: summarize(valid.filter((b) => b.date >= weekAgo)),
        month: summarize(valid.filter((b) => b.date.startsWith(monthPrefix))),
        allTime,
      },
      dailyBreakdown,
      paymentBreakdown: Array.from(methodMap.values()),
      posSummary: {
        totalStockIn: state.stockMovements
          .filter((m) => m.type === 'in')
          .reduce((s, m) => s + m.qty, 0),
        totalStockOut: state.stockMovements
          .filter((m) => m.type === 'out')
          .reduce((s, m) => s + m.qty, 0),
        totalPosRevenue: allTime.posRevenue,
        totalPosCost: allTime.posCost,
        totalPosProfit: allTime.posProfit,
        lowStockItems: state.posItems
          .filter((i) => i.stock <= 10)
          .map((i) => ({ id: i.id, name: i.name, stock: i.stock, unit: i.unit })),
      },
      stockMovements: [...state.stockMovements],
    };
  },

  getCourtScreenData: async (_slug: string, courtCode: string, _token: string) => {
    const court =
      state.courts.find((c) => c.code.toLowerCase() === courtCode.toLowerCase()) ?? state.courts[0];
    const screen =
      state.screens.find((s) => s.courtId === court.id) ?? state.screens[0];
    const today = getTodayIso();
    const nowHour = new Date().getHours();
    const courtBookings = state.bookings
      .filter((b) => b.courtId === court.id && b.date === today && b.status !== 'cancelled')
      .sort((a, b) => a.startHour - b.startHour);

    const active =
      courtBookings.find((b) => nowHour >= b.startHour && nowHour < b.endHour) ??
      courtBookings[0] ??
      null;
    const next =
      courtBookings.find((b) => (active ? b.startHour >= active.endHour : b.startHour > nowHour)) ??
      null;

    return {
      tenant: { name: state.tenant.name, slug: state.tenant.slug, city: state.tenant.city },
      court: { ...court },
      screen: { ...screen },
      activeBooking: active
        ? {
            id: active.id,
            customerName: active.customerName,
            bookingType: active.bookingType,
            startHour: active.startHour,
            endHour: active.endHour,
            status: active.status,
          }
        : null,
      nextBooking: next
        ? {
            customerName: next.customerName,
            startHour: next.startHour,
            endHour: next.endHour,
          }
        : null,
      ads: state.ads.filter((a) => a.isActive).map((a) => ({ ...a })),
      serverTimeIso: new Date().toISOString(),
    };
  },
};

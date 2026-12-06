import 'dotenv/config';
import crypto from 'crypto';
import { dbEngine, getTodayIsoDate } from '../src/server/db.ts';
import type {
  Booking,
  Court,
  FloorType,
  PricingRule,
  Tenant,
  TenantPaymentSettings,
} from '../src/types.ts';

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

interface GorSeedSpec {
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
  isActive: boolean;
  ownerName: string;
  ownerEmail: string;
  kycStatus: 'not_submitted' | 'pending' | 'verified';
  pgEnabled: boolean;
  staticQrisEnabled: boolean;
  bankName: string;
  bankAccount: string;
  courts: Array<{ code: string; name: string; floorType: FloorType; status: 'active' | 'maintenance' }>;
  rates: {
    vinyl?: { weekdayReg: number; weekdayPrime: number; weekend: number; member: number };
    wood?: { weekdayReg: number; weekdayPrime: number; weekend: number; member: number };
    cement?: { weekdayReg: number; weekdayPrime: number; weekend: number; member: number };
  };
  /** Simulation occupancy pattern for today's live status */
  occupancyMode: 'open' | 'busy' | 'full_now' | 'waiting_confirm';
}

const IMG_HERO = '/src/assets/images/hero_badminton_arena_1796457431590.jpg';
const IMG_VINYL = '/src/assets/images/court_vinyl_pro_1796457432602.jpg';
const IMG_WOOD = '/src/assets/images/court_wood_classic_1796457432770.jpg';

const JABODETABEK_GORS: GorSeedSpec[] = [
  // ===================== JAKARTA SELATAN (existing: 1 + 2 baru = 3) =====================
  {
    id: 't-jks-kemang',
    name: 'GOR Kemang Shuttle Arena',
    slug: 'gor-kemang-shuttle',
    city: 'Jakarta Selatan',
    address: 'Jl. Kemang Raya No. 48, Mampang Prapatan',
    latitude: -6.2608,
    longitude: 106.8133,
    openHour: 7,
    closeHour: 23,
    whatsappNumber: '628119201101',
    coverImage: IMG_VINYL,
    planId: 'pro',
    isActive: true,
    ownerName: 'Darmawan Kemang',
    ownerEmail: 'owner.kemang@smashcourt.id',
    kycStatus: 'verified',
    pgEnabled: true,
    staticQrisEnabled: true,
    bankName: 'BCA',
    bankAccount: '5410992811',
    courts: [
      { code: 'L1', name: 'Lapangan 1 (BWF)', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2 (BWF)', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'wood', status: 'active' },
      { code: 'L5', name: 'Lapangan 5', floorType: 'wood', status: 'maintenance' },
    ],
    rates: {
      vinyl: { weekdayReg: 75000, weekdayPrime: 110000, weekend: 115000, member: 85000 },
      wood: { weekdayReg: 60000, weekdayPrime: 90000, weekend: 95000, member: 70000 },
    },
    occupancyMode: 'busy',
  },
  {
    id: 't-jks-cilandak',
    name: 'GOR Cilandak Badminton Hall',
    slug: 'gor-cilandak-hall',
    city: 'Jakarta Selatan',
    address: 'Jl. TB Simatupang Kav. 14, Cilandak Barat',
    latitude: -6.2921,
    longitude: 106.7985,
    openHour: 7,
    closeHour: 22,
    whatsappNumber: '628119201102',
    coverImage: IMG_HERO,
    planId: 'growth',
    isActive: true,
    ownerName: 'Rizal Cilandak',
    ownerEmail: 'owner.cilandak@smashcourt.id',
    kycStatus: 'not_submitted',
    pgEnabled: false,
    staticQrisEnabled: true,
    bankName: 'Mandiri',
    bankAccount: '127008819201',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'vinyl', status: 'active' },
    ],
    rates: {
      vinyl: { weekdayReg: 55000, weekdayPrime: 85000, weekend: 90000, member: 65000 },
    },
    occupancyMode: 'waiting_confirm',
  },

  // ===================== BOGOR (3 baru = 3) =====================
  {
    id: 't-bgr-pajajaran',
    name: 'GOR Pajajaran Badminton Center',
    slug: 'gor-pajajaran-bogor',
    city: 'Bogor',
    address: 'Jl. Raya Pajajaran No. 72, Bogor Tengah',
    latitude: -6.5971,
    longitude: 106.806,
    openHour: 7,
    closeHour: 23,
    whatsappNumber: '628128102201',
    coverImage: IMG_HERO,
    planId: 'pro',
    isActive: true,
    ownerName: 'Asep Pajajaran',
    ownerEmail: 'owner.pajajaran@smashcourt.id',
    kycStatus: 'verified',
    pgEnabled: true,
    staticQrisEnabled: true,
    bankName: 'BCA',
    bankAccount: '0951223344',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'wood', status: 'active' },
      { code: 'L5', name: 'Lapangan 5', floorType: 'wood', status: 'active' },
    ],
    rates: {
      vinyl: { weekdayReg: 50000, weekdayPrime: 80000, weekend: 85000, member: 60000 },
      wood: { weekdayReg: 40000, weekdayPrime: 65000, weekend: 70000, member: 50000 },
    },
    occupancyMode: 'busy',
  },
  {
    id: 't-bgr-sentul',
    name: 'GOR Sentul Smash Park',
    slug: 'gor-sentul-smash',
    city: 'Bogor',
    address: 'Jl. MH Thamrin No. 11, Sentul City, Babakan Madang',
    latitude: -6.5656,
    longitude: 106.8548,
    openHour: 7,
    closeHour: 22,
    whatsappNumber: '628128102202',
    coverImage: IMG_VINYL,
    planId: 'growth',
    isActive: true,
    ownerName: 'Nadia Sentul',
    ownerEmail: 'owner.sentul@smashcourt.id',
    kycStatus: 'pending',
    pgEnabled: false,
    staticQrisEnabled: true,
    bankName: 'BNI',
    bankAccount: '0887761122',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'vinyl', status: 'active' },
    ],
    rates: {
      vinyl: { weekdayReg: 60000, weekdayPrime: 90000, weekend: 95000, member: 70000 },
    },
    occupancyMode: 'open',
  },
  {
    id: 't-bgr-cibinong',
    name: 'GOR Cibinong Tangkis Arena',
    slug: 'gor-cibinong-tangkis',
    city: 'Bogor',
    address: 'Jl. Tegar Beriman No. 25, Cibinong',
    latitude: -6.4816,
    longitude: 106.8342,
    openHour: 8,
    closeHour: 22,
    whatsappNumber: '628128102203',
    coverImage: IMG_WOOD,
    planId: 'starter',
    isActive: true,
    ownerName: 'Ujang Cibinong',
    ownerEmail: 'owner.cibinong@smashcourt.id',
    kycStatus: 'not_submitted',
    pgEnabled: false,
    staticQrisEnabled: false,
    bankName: 'BRI',
    bankAccount: '038201009911',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'wood', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'cement', status: 'active' },
    ],
    rates: {
      wood: { weekdayReg: 40000, weekdayPrime: 55000, weekend: 60000, member: 45000 },
      cement: { weekdayReg: 35000, weekdayPrime: 45000, weekend: 50000, member: 38000 },
    },
    occupancyMode: 'full_now',
  },

  // ===================== DEPOK (3 baru = 3) =====================
  {
    id: 't-dpk-margonda',
    name: 'GOR Margonda Pro Badminton',
    slug: 'gor-margonda-pro',
    city: 'Depok',
    address: 'Jl. Margonda Raya No. 312, Beji',
    latitude: -6.3728,
    longitude: 106.8324,
    openHour: 7,
    closeHour: 23,
    whatsappNumber: '628138203301',
    coverImage: IMG_VINYL,
    planId: 'pro',
    isActive: true,
    ownerName: 'Fajar Margonda',
    ownerEmail: 'owner.margonda@smashcourt.id',
    kycStatus: 'verified',
    pgEnabled: true,
    staticQrisEnabled: true,
    bankName: 'BCA',
    bankAccount: '7150445566',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'vinyl', status: 'active' },
      { code: 'L5', name: 'Lapangan 5', floorType: 'vinyl', status: 'active' },
      { code: 'L6', name: 'Lapangan 6', floorType: 'vinyl', status: 'active' },
    ],
    rates: {
      vinyl: { weekdayReg: 60000, weekdayPrime: 90000, weekend: 95000, member: 70000 },
    },
    occupancyMode: 'busy',
  },
  {
    id: 't-dpk-cinere',
    name: 'GOR Cinere Shuttle Club',
    slug: 'gor-cinere-shuttle',
    city: 'Depok',
    address: 'Jl. Cinere Raya No. 88, Cinere',
    latitude: -6.3389,
    longitude: 106.7832,
    openHour: 7,
    closeHour: 22,
    whatsappNumber: '628138203302',
    coverImage: IMG_WOOD,
    planId: 'growth',
    isActive: true,
    ownerName: 'Rina Cinere',
    ownerEmail: 'owner.cinere@smashcourt.id',
    kycStatus: 'not_submitted',
    pgEnabled: false,
    staticQrisEnabled: true,
    bankName: 'Mandiri',
    bankAccount: '157002219988',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'wood', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'wood', status: 'active' },
    ],
    rates: {
      vinyl: { weekdayReg: 55000, weekdayPrime: 80000, weekend: 85000, member: 65000 },
      wood: { weekdayReg: 45000, weekdayPrime: 68000, weekend: 75000, member: 55000 },
    },
    occupancyMode: 'open',
  },
  {
    id: 't-dpk-sawangan',
    name: 'GOR Sawangan Jaya Hall',
    slug: 'gor-sawangan-jaya',
    city: 'Depok',
    address: 'Jl. Raya Muchtar No. 41, Sawangan',
    latitude: -6.4024,
    longitude: 106.7641,
    openHour: 8,
    closeHour: 22,
    whatsappNumber: '628138203303',
    coverImage: IMG_WOOD,
    planId: 'starter',
    isActive: true,
    ownerName: 'Hendra Sawangan',
    ownerEmail: 'owner.sawangan@smashcourt.id',
    kycStatus: 'not_submitted',
    pgEnabled: false,
    staticQrisEnabled: false,
    bankName: 'BRI',
    bankAccount: '051401007722',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'wood', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'cement', status: 'active' },
    ],
    rates: {
      wood: { weekdayReg: 40000, weekdayPrime: 55000, weekend: 60000, member: 45000 },
      cement: { weekdayReg: 35000, weekdayPrime: 48000, weekend: 50000, member: 40000 },
    },
    occupancyMode: 'full_now',
  },

  // ===================== TANGERANG (3 baru = 3) =====================
  {
    id: 't-tng-bsd',
    name: 'GOR BSD Smash Stadium',
    slug: 'gor-bsd-smash',
    city: 'Tangerang',
    address: 'Jl. Pahlawan Seribu Kav. 9, BSD City',
    latitude: -6.3016,
    longitude: 106.6524,
    openHour: 7,
    closeHour: 23,
    whatsappNumber: '628158304401',
    coverImage: IMG_HERO,
    planId: 'pro',
    isActive: true,
    ownerName: 'Kevin BSD',
    ownerEmail: 'owner.bsd@smashcourt.id',
    kycStatus: 'verified',
    pgEnabled: true,
    staticQrisEnabled: true,
    bankName: 'BCA',
    bankAccount: '4970881234',
    courts: [
      { code: 'L1', name: 'Lapangan 1 (VIP)', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2 (VIP)', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'vinyl', status: 'active' },
      { code: 'L5', name: 'Lapangan 5', floorType: 'vinyl', status: 'active' },
      { code: 'L6', name: 'Lapangan 6', floorType: 'vinyl', status: 'maintenance' },
    ],
    rates: {
      vinyl: { weekdayReg: 75000, weekdayPrime: 115000, weekend: 120000, member: 90000 },
    },
    occupancyMode: 'busy',
  },
  {
    id: 't-tng-serpong',
    name: 'GOR Gading Serpong Badminton',
    slug: 'gor-gading-serpong',
    city: 'Tangerang',
    address: 'Jl. Boulevard Raya Gading Serpong Blok M5',
    latitude: -6.2422,
    longitude: 106.6285,
    openHour: 7,
    closeHour: 23,
    whatsappNumber: '628158304402',
    coverImage: IMG_VINYL,
    planId: 'growth',
    isActive: true,
    ownerName: 'Tania Serpong',
    ownerEmail: 'owner.serpong@smashcourt.id',
    kycStatus: 'verified',
    pgEnabled: true,
    staticQrisEnabled: true,
    bankName: 'BCA',
    bankAccount: '8830441199',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'wood', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'wood', status: 'active' },
    ],
    rates: {
      vinyl: { weekdayReg: 65000, weekdayPrime: 95000, weekend: 100000, member: 75000 },
      wood: { weekdayReg: 55000, weekdayPrime: 80000, weekend: 85000, member: 65000 },
    },
    occupancyMode: 'waiting_confirm',
  },
  {
    id: 't-tng-karawaci',
    name: 'GOR Karawaci Sport Hall',
    slug: 'gor-karawaci-hall',
    city: 'Tangerang',
    address: 'Jl. Imam Bonjol No. 65, Karawaci',
    latitude: -6.2088,
    longitude: 106.6164,
    openHour: 7,
    closeHour: 22,
    whatsappNumber: '628158304403',
    coverImage: IMG_WOOD,
    planId: 'growth',
    isActive: true,
    ownerName: 'Dedi Karawaci',
    ownerEmail: 'owner.karawaci@smashcourt.id',
    kycStatus: 'pending',
    pgEnabled: false,
    staticQrisEnabled: true,
    bankName: 'BNI',
    bankAccount: '0445599201',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'wood', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'wood', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'cement', status: 'active' },
    ],
    rates: {
      wood: { weekdayReg: 50000, weekdayPrime: 70000, weekend: 75000, member: 58000 },
      cement: { weekdayReg: 40000, weekdayPrime: 55000, weekend: 60000, member: 45000 },
    },
    occupancyMode: 'open',
  },

  // ===================== BEKASI (existing: 1 GOR Perjuangan + 2 baru = 3) =====================
  {
    id: 't-bks-summarecon',
    name: 'GOR Summarecon Bekasi Arena',
    slug: 'gor-summarecon-bekasi',
    city: 'Bekasi',
    address: 'Jl. Bulevar Ahmad Yani Blok M, Bekasi Utara',
    latitude: -6.2245,
    longitude: 107.0012,
    openHour: 7,
    closeHour: 23,
    whatsappNumber: '628178405501',
    coverImage: IMG_HERO,
    planId: 'pro',
    isActive: true,
    ownerName: 'Yudi Summarecon',
    ownerEmail: 'owner.summarecon@smashcourt.id',
    kycStatus: 'verified',
    pgEnabled: true,
    staticQrisEnabled: true,
    bankName: 'BCA',
    bankAccount: '6670221188',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'vinyl', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'vinyl', status: 'active' },
      { code: 'L5', name: 'Lapangan 5', floorType: 'vinyl', status: 'active' },
    ],
    rates: {
      vinyl: { weekdayReg: 65000, weekdayPrime: 100000, weekend: 105000, member: 80000 },
    },
    occupancyMode: 'busy',
  },
  {
    id: 't-bks-grandwisata',
    name: 'GOR Grand Wisata Badminton',
    slug: 'gor-grand-wisata',
    city: 'Bekasi',
    address: 'Jl. Celebration Boulevard Kav. 22, Tambun Selatan',
    latitude: -6.2798,
    longitude: 107.0467,
    openHour: 7,
    closeHour: 22,
    whatsappNumber: '628178405502',
    coverImage: IMG_VINYL,
    planId: 'growth',
    isActive: true,
    ownerName: 'Siti Grand Wisata',
    ownerEmail: 'owner.grandwisata@smashcourt.id',
    kycStatus: 'not_submitted',
    pgEnabled: false,
    staticQrisEnabled: true,
    bankName: 'Mandiri',
    bankAccount: '156009912345',
    courts: [
      { code: 'L1', name: 'Lapangan 1', floorType: 'vinyl', status: 'active' },
      { code: 'L2', name: 'Lapangan 2', floorType: 'vinyl', status: 'active' },
      { code: 'L3', name: 'Lapangan 3', floorType: 'wood', status: 'active' },
      { code: 'L4', name: 'Lapangan 4', floorType: 'wood', status: 'active' },
    ],
    rates: {
      vinyl: { weekdayReg: 55000, weekdayPrime: 80000, weekend: 85000, member: 65000 },
      wood: { weekdayReg: 45000, weekdayPrime: 68000, weekend: 72000, member: 52000 },
    },
    occupancyMode: 'open',
  },
];

async function run() {
  await dbEngine.ensureReady();
  const state = dbEngine.getState();
  const today = getTodayIsoDate();
  const nowHour = Math.min(Math.max(new Date().getHours(), 9), 20);
  const defaultOwnerHash = hashPassword('owner123');

  let addedCount = 0;

  for (const spec of JABODETABEK_GORS) {
    if (state.tenants.some((t) => t.id === spec.id || t.slug === spec.slug)) {
      console.log(`SKIP (already exists): ${spec.name} [${spec.city}]`);
      continue;
    }

    // 1. Tenant
    const tenant: Tenant = {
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
      subscriptionExpiresAt: '2027-02-28',
      loyaltyTargetVisits: 5,
      loyaltyRewardAmount: 15000,
      isActive: spec.isActive,
    };
    state.tenants.push(tenant);

    // 2. Owner account & Staff
    const ownerPlayerId = `p-owner-${spec.id}`;
    if (!state.players.some((p) => p.email.toLowerCase() === spec.ownerEmail.toLowerCase())) {
      state.players.push({
        id: ownerPlayerId,
        googleId: `local-${spec.id}`,
        email: spec.ownerEmail,
        name: spec.ownerName,
        phoneWa: spec.whatsappNumber,
        avatarUrl: '',
        role: 'owner',
        tenantId: spec.id,
        passwordHash: defaultOwnerHash,
        createdAt: new Date().toISOString(),
      });
    }
    state.staff.push({
      id: `st-${spec.id}-owner`,
      tenantId: spec.id,
      name: spec.ownerName,
      email: spec.ownerEmail,
      role: 'owner',
      shift: 'Owner / Penuh Waktu',
      active: true,
    });

    // 3. Courts & Court Screens
    const createdCourts: Court[] = [];
    spec.courts.forEach((c, idx) => {
      const courtId = `c-${spec.id}-${idx + 1}`;
      const court: Court = {
        id: courtId,
        tenantId: spec.id,
        name: c.name,
        code: c.code,
        floorType: c.floorType,
        status: c.status,
      };
      state.courts.push(court);
      createdCourts.push(court);

      state.courtScreens.push({
        id: `scr-${courtId}`,
        tenantId: spec.id,
        courtId,
        deviceToken: `tv-${spec.slug}-${c.code.toLowerCase()}`,
        adIntervalSec: 120,
        adDurationSec: 15,
        soundEnabled: true,
      });
    });

    // 4. Pricing Rules
    let prIdx = 1;
    for (const ft of ['vinyl', 'wood', 'cement'] as FloorType[]) {
      const r = spec.rates[ft];
      if (!r) continue;
      const rules: PricingRule[] = [
        {
          id: `pr-${spec.id}-${prIdx++}`,
          tenantId: spec.id,
          floorType: ft,
          dayType: 'weekday',
          startHour: spec.openHour,
          endHour: 17,
          customerType: 'umum',
          hourlyRate: r.weekdayReg,
        },
        {
          id: `pr-${spec.id}-${prIdx++}`,
          tenantId: spec.id,
          floorType: ft,
          dayType: 'weekday',
          startHour: 17,
          endHour: spec.closeHour,
          customerType: 'umum',
          hourlyRate: r.weekdayPrime,
        },
        {
          id: `pr-${spec.id}-${prIdx++}`,
          tenantId: spec.id,
          floorType: ft,
          dayType: 'weekend',
          startHour: spec.openHour,
          endHour: spec.closeHour,
          customerType: 'umum',
          hourlyRate: r.weekend,
        },
        {
          id: `pr-${spec.id}-${prIdx++}`,
          tenantId: spec.id,
          floorType: ft,
          dayType: 'weekday',
          startHour: spec.openHour,
          endHour: spec.closeHour,
          customerType: 'member',
          hourlyRate: r.member,
        },
      ];
      state.pricingRules.push(...rules);
    }

    // 5. Payment Settings
    const paySettings: TenantPaymentSettings = {
      tenantId: spec.id,
      manualEnabled: true,
      bankAccounts: [
        {
          bankName: spec.bankName,
          accountNumber: spec.bankAccount,
          accountHolder: spec.name,
        },
      ],
      staticQrisEnabled: spec.staticQrisEnabled,
      staticQrisUrl: null,
      pgEnabled: spec.pgEnabled,
      pgSubaccountId: spec.pgEnabled ? `mayar-sub-${spec.slug}` : null,
      kycStatus: spec.kycStatus,
      convenienceFee: 2500,
      pgBalance: spec.pgEnabled ? 450000 : 0,
    };
    state.paymentSettings.push(paySettings);

    // 6. Basic POS Kantin items
    state.posItems.push(
      {
        id: `pos-${spec.id}-1`,
        tenantId: spec.id,
        name: 'Shuttlecock JP Gold (Slop)',
        category: 'Shuttlecock',
        unit: 'slop',
        buyPrice: 92000,
        price: 115000,
        stock: 25,
      },
      {
        id: `pos-${spec.id}-2`,
        tenantId: spec.id,
        name: 'Air Mineral 600ml',
        category: 'Minuman',
        unit: 'botol',
        buyPrice: 3000,
        price: 6000,
        stock: 60,
      },
      {
        id: `pos-${spec.id}-3`,
        tenantId: spec.id,
        name: 'Minuman Isotonik Dingin',
        category: 'Minuman',
        unit: 'botol',
        buyPrice: 6500,
        price: 10000,
        stock: 40,
      }
    );

    // 7. Live Today Bookings to simulate varied court statuses
    const activeCourts = createdCourts.filter((c) => c.status === 'active');
    const sampleRate =
      spec.rates.vinyl?.weekdayReg ??
      spec.rates.wood?.weekdayReg ??
      spec.rates.cement?.weekdayReg ??
      55000;

    const addSimBooking = (
      court: Court,
      startHour: number,
      endHour: number,
      status: Booking['status'],
      customerName: string,
      customerPhone: string,
      bookingType: Booking['bookingType'] = 'regular'
    ) => {
      const hours = Math.max(1, endHour - startHour);
      const baseAmount = sampleRate * hours;
      const paidAmount = status === 'paid' ? baseAmount : status === 'dp' ? Math.round(baseAmount / 2) : 0;
      const bId = `bk-${spec.id}-${court.code.toLowerCase()}-${startHour}`;
      state.bookings.push({
        id: bId,
        tenantId: spec.id,
        courtId: court.id,
        playerId: null,
        recurringId: null,
        voucherId: null,
        voucherCode: null,
        discountAmount: 0,
        bookingType,
        date: today,
        startHour,
        endHour,
        customerName,
        customerPhone,
        baseAmount,
        posAmount: 0,
        convenienceFee: spec.pgEnabled ? 2500 : 0,
        totalAmount: baseAmount + (spec.pgEnabled ? 2500 : 0),
        paidAmount,
        status,
        paymentMethod: spec.pgEnabled ? 'pg_qris' : 'manual_transfer',
        proofUrl: null,
        holdExpiresAt: null,
        mabarQuota: bookingType === 'mabar' ? 8 : null,
        mabarFeePerPerson: bookingType === 'mabar' ? 25000 : null,
        mabarParticipants: [],
        openBillItems: [],
        createdAt: new Date().toISOString(),
      });
    };

    if (spec.occupancyMode === 'full_now') {
      // All active courts occupied at current hour, free next hour
      activeCourts.forEach((court, idx) => {
        addSimBooking(
          court,
          nowHour,
          Math.min(nowHour + 1, spec.closeHour),
          idx % 2 === 0 ? 'paid' : 'dp',
          idx % 2 === 0 ? 'PB Mandiri Jaya' : 'Komunitas Smash Sore',
          '081299001122'
        );
      });
    } else if (spec.occupancyMode === 'busy') {
      // ~60% of active courts occupied now + prime time evening slot
      const occupyCount = Math.max(1, Math.floor(activeCourts.length * 0.6));
      activeCourts.slice(0, occupyCount).forEach((court, idx) => {
        addSimBooking(
          court,
          nowHour,
          Math.min(nowHour + 2, spec.closeHour),
          idx === 0 ? 'paid' : 'dp',
          idx === 0 ? 'Klub PB Nusantara' : 'Mabar Santai JKT',
          '081388990011',
          idx === 1 ? 'mabar' : 'regular'
        );
      });
      if (activeCourts[0] && spec.closeHour >= 21) {
        addSimBooking(activeCourts[0], 19, 21, 'paid', 'Member Rutin Malam', '081122334455', 'member');
      }
    } else if (spec.occupancyMode === 'waiting_confirm') {
      if (activeCourts[0]) {
        addSimBooking(
          activeCourts[0],
          nowHour,
          Math.min(nowHour + 2, spec.closeHour),
          'waiting_confirmation',
          'Dimas Pratama',
          '081244556677'
        );
      }
      if (activeCourts[1] && spec.closeHour >= 20) {
        addSimBooking(activeCourts[1], 18, 20, 'paid', 'PB Cilandak Solid', '081355667788');
      }
    } else {
      // 'open': mostly free now, only 1 evening slot booked
      if (activeCourts[0] && spec.closeHour >= 20) {
        addSimBooking(activeCourts[0], 18, 20, 'paid', 'Mabar Malam Minggu', '081566778899', 'mabar');
      }
    }

    addedCount++;
    console.log(`ADDED: ${spec.name} [${spec.city}] (${spec.courts.length} lap, ${spec.planId}, ${spec.occupancyMode})`);
  }

  if (addedCount > 0) {
    await dbEngine.commit();
    console.log(`COMMITTED ${addedCount} new JABODETABEK GORs to ${dbEngine.storageMode}.`);
  } else {
    console.log('No new GORs added (all already exist).');
  }

  // Summary per city
  const byCity = new Map<string, number>();
  for (const t of state.tenants) {
    byCity.set(t.city, (byCity.get(t.city) || 0) + 1);
  }
  console.log('SUMMARY_BY_CITY:', Object.fromEntries(byCity.entries()));
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

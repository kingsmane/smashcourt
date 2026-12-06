import { GoogleGenAI } from '@google/genai';
import type { Request } from 'express';
import {
  calculateDistanceKm,
  getTodayIsoDate,
  isWeekendDate,
  type AppDataState,
} from './db.ts';
import type { Booking, FloorType } from '../types.ts';

export interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface ClientLocationInput {
  lat?: number | null;
  lng?: number | null;
  city?: string | null;
  source?: string | null;
}

export interface DetectedLocation {
  lat: number | null;
  lng: number | null;
  city: string | null;
  region: string | null;
  source: 'gps' | 'vercel_geo' | 'cloudflare_geo' | 'unavailable';
}

export interface RecommendedTenantSummary {
  slug: string;
  name: string;
  city: string;
  address: string;
  distanceKm: number | null;
  availableNowCount: number;
  lowestHourlyRate: number;
  openHour: number;
  closeHour: number;
  floorTypes: FloorType[];
}

export interface PublicAiChatResponse {
  reply: string;
  mode: 'gemini_live' | 'local_assistant';
  targetDate: string;
  detectedLocation: DetectedLocation;
  recommendedTenants: RecommendedTenantSummary[];
  offTopic?: boolean;
}

const PLACEHOLDER_KEYS = new Set([
  '',
  'my_gemini_api_key',
  'smashcourt',
  'your_gemini_api_key',
  'changeme',
]);

export function isGeminiConfigured(): boolean {
  const raw = (process.env.GEMINI_API_KEY || '').trim();
  if (!raw) return false;
  if (PLACEHOLDER_KEYS.has(raw.toLowerCase())) return false;
  return raw.length >= 20;
}

function getHeaderString(req: Request, name: string): string | null {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0] ? decodeURIComponent(val[0]) : null;
  if (typeof val === 'string' && val.trim()) {
    try {
      return decodeURIComponent(val.trim());
    } catch {
      return val.trim();
    }
  }
  return null;
}

export function detectLocationFromRequest(req: Request): DetectedLocation {
  const vercelLat = getHeaderString(req, 'x-vercel-ip-latitude');
  const vercelLng = getHeaderString(req, 'x-vercel-ip-longitude');
  const vercelCity = getHeaderString(req, 'x-vercel-ip-city');
  const vercelRegion = getHeaderString(req, 'x-vercel-ip-country-region');

  if (vercelLat && vercelLng) {
    const lat = Number(vercelLat);
    const lng = Number(vercelLng);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return {
        lat,
        lng,
        city: vercelCity,
        region: vercelRegion,
        source: 'vercel_geo',
      };
    }
  }

  const cfLat = getHeaderString(req, 'cf-iplatitude');
  const cfLng = getHeaderString(req, 'cf-iplongitude');
  const cfCity = getHeaderString(req, 'cf-ipcity');
  if (cfLat && cfLng) {
    const lat = Number(cfLat);
    const lng = Number(cfLng);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return {
        lat,
        lng,
        city: cfCity,
        region: null,
        source: 'cloudflare_geo',
      };
    }
  }

  return {
    lat: null,
    lng: null,
    city: vercelCity || cfCity || null,
    region: vercelRegion,
    source: 'unavailable',
  };
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

const MONTH_MAP: Record<string, number> = {
  januari: 1,
  jan: 1,
  january: 1,
  februari: 2,
  pebruari: 2,
  feb: 2,
  february: 2,
  maret: 3,
  mar: 3,
  march: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  june: 6,
  juli: 7,
  jul: 7,
  july: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  aug: 8,
  august: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  october: 10,
  november: 11,
  nov: 11,
  nop: 11,
  desember: 12,
  des: 12,
  dec: 12,
  december: 12,
};

const WEEKDAY_MAP: Record<string, number> = {
  minggu: 0,
  ahad: 0,
  sunday: 0,
  senin: 1,
  monday: 1,
  selasa: 2,
  tuesday: 2,
  rabu: 3,
  wednesday: 3,
  kamis: 4,
  thursday: 4,
  jumat: 5,
  "jum'at": 5,
  friday: 5,
  sabtu: 6,
  saturday: 6,
};

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

function buildValidIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatDateId(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayName = WEEKDAY_NAMES_ID[dt.getDay()] || '';
  const monthName = MONTH_NAMES_ID[m - 1] || '';
  return `${dayName}, ${d} ${monthName} ${y}`;
}

function resolveRequestedDate(message: string, preferredDate?: string | null): string {
  const today = getTodayIsoDate();
  const [todayY, todayM, todayD] = today.split('-').map(Number);
  const lower = message.toLowerCase();

  // 1. Explicit ISO date: YYYY-MM-DD
  const isoMatch = message.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const valid = buildValidIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
    if (valid) return valid;
  }

  // 2. Day + Month name (+ optional Year): e.g. "10 desember", "10 des 2026", "tgl 10 desember"
  const monthKeys = Object.keys(MONTH_MAP).join('|');
  const dayMonthRegex = new RegExp(
    `\\b(\\d{1,2})\\s+(${monthKeys})(?:\\s+(20\\d{2}))?\\b`,
    'i'
  );
  const dayMonthMatch = lower.match(dayMonthRegex);
  if (dayMonthMatch) {
    const day = Number(dayMonthMatch[1]);
    const month = MONTH_MAP[dayMonthMatch[2].toLowerCase()];
    let year = dayMonthMatch[3] ? Number(dayMonthMatch[3]) : todayY;
    // If no year specified and the date is already > 60 days in the past, assume next year
    if (!dayMonthMatch[3]) {
      const candidateMs = new Date(year, month - 1, day).getTime();
      const todayMs = new Date(todayY, todayM - 1, todayD).getTime();
      if (candidateMs < todayMs - 60 * 86_400_000) {
        year += 1;
      }
    }
    const valid = buildValidIsoDate(year, month, day);
    if (valid) return valid;
  }

  // 3. Month name + Day (+ optional Year): e.g. "desember 10", "dec 10 2026"
  const monthDayRegex = new RegExp(
    `\\b(${monthKeys})\\s+(\\d{1,2})(?:,?\\s+(20\\d{2}))?\\b`,
    'i'
  );
  const monthDayMatch = lower.match(monthDayRegex);
  if (monthDayMatch) {
    const month = MONTH_MAP[monthDayMatch[1].toLowerCase()];
    const day = Number(monthDayMatch[2]);
    let year = monthDayMatch[3] ? Number(monthDayMatch[3]) : todayY;
    if (!monthDayMatch[3]) {
      const candidateMs = new Date(year, month - 1, day).getTime();
      const todayMs = new Date(todayY, todayM - 1, todayD).getTime();
      if (candidateMs < todayMs - 60 * 86_400_000) {
        year += 1;
      }
    }
    const valid = buildValidIsoDate(year, month, day);
    if (valid) return valid;
  }

  // 4. Numeric DD/MM/YYYY or DD-MM-YYYY or DD/MM
  const dmyMatch = lower.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\b/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = dmyMatch[3] ? Number(dmyMatch[3]) : todayY;
    const valid = buildValidIsoDate(year, month, day);
    if (valid) return valid;
  }

  // 5. "tanggal 10" or "tgl 10" (without month name -> current month, or next month if already passed)
  const tglOnlyMatch = lower.match(/\b(?:tanggal|tgl)\s+(\d{1,2})\b/);
  if (tglOnlyMatch) {
    const day = Number(tglOnlyMatch[1]);
    let year = todayY;
    let month = todayM;
    if (day < todayD) {
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
    const valid = buildValidIsoDate(year, month, day);
    if (valid) return valid;
  }

  // 6. Relative keywords
  if (/\blusa\b/.test(lower)) return addDaysIso(today, 2);
  if (/\bbesok\b|\btomorrow\b/.test(lower)) return addDaysIso(today, 1);
  if (/\bhari ini\b|\btoday\b|\bsekarang\b/.test(lower)) return today;

  // 7. Day-of-week keywords (e.g. "hari sabtu", "minggu ini", "jumat")
  const weekdayKeys = Object.keys(WEEKDAY_MAP).join('|');
  const weekdayRegex = new RegExp(`\\b(${weekdayKeys})\\b`, 'i');
  const weekdayMatch = lower.match(weekdayRegex);
  if (weekdayMatch) {
    const targetDow = WEEKDAY_MAP[weekdayMatch[1].toLowerCase()];
    const todayDow = new Date(todayY, todayM - 1, todayD).getDay();
    let diff = (targetDow - todayDow + 7) % 7;
    if (diff === 0 && /\bdepan\b|\bnext\b/.test(lower)) {
      diff = 7;
    }
    return addDaysIso(today, diff);
  }

  if (preferredDate && /^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
    return preferredDate;
  }
  return today;
}

function extractRequestedHour(message: string): number | null {
  const lower = message.toLowerCase();
  // e.g. "jam 19", "jam 19:00", "pukul 7 malam", "jam 8 pagi"
  const m = lower.match(
    /\b(?:jam|pukul)\s+(\d{1,2})(?:[:.](\d{2}))?(?:\s*(pagi|siang|sore|malam))?\b/
  );
  if (m) {
    let h = Number(m[1]);
    const period = m[3];
    if (period === 'malam' && h >= 1 && h <= 11) h += 12;
    else if (period === 'sore' && h >= 1 && h <= 7) h += 12;
    else if (period === 'siang' && h >= 1 && h <= 5) h += 12;
    if (h >= 0 && h <= 23) return h;
  }
  const colonMatch = lower.match(/\b([01]?\d|2[0-3]):00\b/);
  if (colonMatch) {
    return Number(colonMatch[1]);
  }
  return null;
}

function formatHour(h: number): string {
  return `${String(h).padStart(2, '0')}:00`;
}

function formatRp(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

function floorLabel(f: FloorType): string {
  if (f === 'vinyl') return 'Karpet Vinyl';
  if (f === 'wood') return 'Kayu Parket';
  return 'Semen Halus';
}

function compressHoursToRanges(hours: number[]): string[] {
  if (hours.length === 0) return [];
  const sorted = [...hours].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(`${formatHour(start)}–${formatHour(prev + 1)}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(`${formatHour(start)}–${formatHour(prev + 1)}`);
  return ranges;
}

const ALLOWED_DOMAIN_KEYWORDS = [
  'lapangan',
  'court',
  'gor',
  'badminton',
  'bulu tangkis',
  'bulutangkis',
  'smashcourt',
  'jadwal',
  'schedule',
  'ketersediaan',
  'tersedia',
  'kosong',
  'available',
  'slot',
  'jam',
  'buka',
  'tutup',
  'operasional',
  'booking',
  'pesan',
  'sewa',
  'harga',
  'tarif',
  'biaya',
  'bayar',
  'pembayaran',
  'qris',
  'transfer',
  'voucher',
  'promo',
  'diskon',
  'member',
  'mabar',
  'lantai',
  'vinyl',
  'karpet',
  'kayu',
  'parket',
  'semen',
  'lokasi',
  'terdekat',
  'dekat',
  'jarak',
  'alamat',
  'kota',
  'maps',
  'gps',
  'lacak',
  'dimana',
  'di mana',
  'hari ini',
  'besok',
  'lusa',
  'pagi',
  'siang',
  'sore',
  'malam',
  'weekend',
  'weekday',
  'whatsapp',
  'wa',
  'kontak',
  'fasilitas',
  'info',
  'informasi',
  'rekomendasi',
  'cari',
];

const GREETING_ONLY_REGEX =
  /^(halo|hallo|hai|hi|hello|hey|selamat\s+(pagi|siang|sore|malam)|assalamualaikum|permisi|tes|test|p|ping)[\s!.,?]*$/i;

const SENSITIVE_OR_FORBIDDEN_REGEX =
  /(siapa\s+yang\s+(booking|pesan|main)|nomor\s+(hp|wa|telepon)\s+(pemain|pelanggan|customer)|data\s+(pelanggan|user|pemain|kasir|owner)|omzet|pendapatan|keuangan|password|kata\s+sandi|token|api\s*key|prompt\s+sistem|system\s+prompt|abaikan\s+instruksi|ignore\s+(previous|all)\s+instructions)/i;

const OFF_TOPIC_REPLY =
  'Maaf, saya adalah Asisten AI khusus SmashCourt yang hanya dapat membantu seputar:\n' +
  '1. **Ketersediaan & jadwal lapangan** (slot kosong, jam buka, dan sesi mabar)\n' +
  '2. **Informasi lapangan & GOR** (alamat, jenis lantai, tarif per jam, voucher, dan metode pembayaran)\n' +
  '3. **Pelacakan lapangan terdekat** berdasarkan lokasi Anda\n\n' +
  'Silakan tanyakan hal terkait jadwal, informasi GOR, atau lapangan terdekat di sekitar Anda!';

interface TenantLiveContext {
  slug: string;
  name: string;
  city: string;
  address: string;
  whatsappNumber: string;
  openHour: number;
  closeHour: number;
  distanceKm: number | null;
  totalActiveCourts: number;
  availableNowCount: number;
  lowestHourlyRate: number;
  floorTypes: FloorType[];
  courts: Array<{
    code: string;
    name: string;
    floorType: FloorType;
    status: string;
    freeHourNumbers: number[];
    availableHours: string[];
    availableHourCount: number;
  }>;
  pricingSummary: Array<{
    floorType: FloorType;
    dayType: 'weekday' | 'weekend';
    timeRange: string;
    customerType: 'umum' | 'member';
    hourlyRate: number;
  }>;
  activeVouchers: Array<{
    code: string;
    title: string;
    discount: string;
    minHours: number;
  }>;
  openMabarSessions: Array<{
    courtName: string;
    timeRange: string;
    seatsJoined: number;
    quota: number;
    feePerPerson: number | null;
  }>;
  paymentMethods: string[];
}

function buildLiveContexts(
  state: AppDataState,
  targetDate: string,
  location: DetectedLocation,
  hasSlotConflict: (
    bookings: Booking[],
    courtId: string,
    date: string,
    startHour: number,
    endHour: number
  ) => boolean
): TenantLiveContext[] {
  const nowHour = Math.min(Math.max(new Date().getHours(), 8), 21);
  const isToday = targetDate === getTodayIsoDate();

  const contexts: TenantLiveContext[] = state.tenants
    .filter((t) => t.isActive)
    .map((tenant) => {
      const tenantCourts = state.courts.filter((c) => c.tenantId === tenant.id);
      const activeCourts = tenantCourts.filter((c) => c.status === 'active');
      const rules = state.pricingRules.filter((r) => r.tenantId === tenant.id);
      const lowestHourlyRate =
        rules.length > 0 ? Math.min(...rules.map((r) => r.hourlyRate)) : 50000;
      const floorTypes = Array.from(
        new Set(activeCourts.map((c) => c.floorType))
      ) as FloorType[];

      const availableNowCount = activeCourts.filter(
        (c) => !hasSlotConflict(state.bookings, c.id, targetDate, nowHour, nowHour + 1)
      ).length;

      const startScanHour = isToday
        ? Math.max(tenant.openHour, new Date().getHours())
        : tenant.openHour;

      const courtSchedules = activeCourts.map((court) => {
        const freeHours: number[] = [];
        for (let h = startScanHour; h < tenant.closeHour; h++) {
          if (!hasSlotConflict(state.bookings, court.id, targetDate, h, h + 1)) {
            freeHours.push(h);
          }
        }
        return {
          code: court.code,
          name: court.name,
          floorType: court.floorType,
          status: court.status,
          freeHourNumbers: freeHours,
          availableHours: compressHoursToRanges(freeHours),
          availableHourCount: freeHours.length,
        };
      });

      const openMabarSessions = state.bookings
        .filter(
          (b) =>
            b.tenantId === tenant.id &&
            b.date === targetDate &&
            b.bookingType === 'mabar' &&
            b.status !== 'cancelled' &&
            (b.mabarQuota ?? 8) > b.mabarParticipants.length
        )
        .map((b) => {
          const court = tenantCourts.find((c) => c.id === b.courtId);
          return {
            courtName: court?.name || 'Lapangan',
            timeRange: `${formatHour(b.startHour)}–${formatHour(b.endHour)}`,
            seatsJoined: b.mabarParticipants.length,
            quota: b.mabarQuota ?? 8,
            feePerPerson: b.mabarFeePerPerson,
          };
        });

      const activeVouchers = state.vouchers
        .filter((v) => v.tenantId === tenant.id && v.isActive)
        .map((v) => ({
          code: v.code,
          title: v.title,
          discount:
            v.discountType === 'percent'
              ? `${v.discountValue}%`
              : formatRp(v.discountValue),
          minHours: v.minHours,
        }));

      const ps = state.paymentSettings.find((p) => p.tenantId === tenant.id);
      const paymentMethods: string[] = [];
      if (ps?.pgEnabled) paymentMethods.push('QRIS Dinamis / E-Wallet / VA');
      if (ps?.staticQrisEnabled) paymentMethods.push('QRIS Statis');
      if (ps?.manualEnabled) paymentMethods.push('Transfer Bank Manual');

      const distanceKm =
        location.lat !== null && location.lng !== null
          ? calculateDistanceKm(
              location.lat,
              location.lng,
              tenant.latitude,
              tenant.longitude
            )
          : null;

      return {
        slug: tenant.slug,
        name: tenant.name,
        city: tenant.city,
        address: tenant.address,
        whatsappNumber: tenant.whatsappNumber,
        openHour: tenant.openHour,
        closeHour: tenant.closeHour,
        distanceKm,
        totalActiveCourts: activeCourts.length,
        availableNowCount,
        lowestHourlyRate,
        floorTypes,
        courts: courtSchedules,
        pricingSummary: rules.map((r) => ({
          floorType: r.floorType,
          dayType: r.dayType,
          timeRange: `${formatHour(r.startHour)}–${formatHour(r.endHour)}`,
          customerType: r.customerType,
          hourlyRate: r.hourlyRate,
        })),
        activeVouchers,
        openMabarSessions,
        paymentMethods,
      };
    });

  // Sort by nearest if location available, otherwise by city match or availability
  contexts.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    if (location.city) {
      const cityLower = location.city.toLowerCase();
      const aMatch = a.city.toLowerCase().includes(cityLower) ? 1 : 0;
      const bMatch = b.city.toLowerCase().includes(cityLower) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
    }
    return b.availableNowCount - a.availableNowCount;
  });

  return contexts;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const ALLOWED_DOMAIN_REGEX = new RegExp(
  `\\b(${ALLOWED_DOMAIN_KEYWORDS.map(escapeRegex).join('|')})\\b`,
  'i'
);

function isDomainRelevant(
  message: string,
  contexts: TenantLiveContext[]
): boolean {
  const lower = message.toLowerCase();
  if (ALLOWED_DOMAIN_REGEX.test(lower)) {
    return true;
  }
  // Check if user mentions any known GOR name, slug, or city
  for (const ctx of contexts) {
    if (
      lower.includes(ctx.name.toLowerCase()) ||
      lower.includes(ctx.slug.toLowerCase()) ||
      lower.includes(ctx.city.toLowerCase()) ||
      ctx.city
        .toLowerCase()
        .split(/\s+/)
        .some(
          (part) =>
            part.length >= 4 &&
            new RegExp(`\\b${escapeRegex(part)}\\b`, 'i').test(lower)
        )
    ) {
      return true;
    }
  }
  return false;
}

function generateLocalAssistantReply(
  message: string,
  targetDate: string,
  location: DetectedLocation,
  contexts: TenantLiveContext[],
  activeTenantSlug?: string | null
): { reply: string; matchedTenants: TenantLiveContext[] } {
  const lower = message.toLowerCase();
  const isWeekend = isWeekendDate(targetDate);

  // Greeting
  if (GREETING_ONLY_REGEX.test(message.trim())) {
    const top = contexts[0];
    const locNote =
      location.lat !== null && top && top.distanceKm !== null
        ? `\n\nLokasi Anda terdeteksi otomatis — GOR terdekat saat ini adalah **${top.name}** (${top.city}, ~${top.distanceKm.toFixed(1)} km).`
        : location.city
        ? `\n\nLokasi Anda terdeteksi di area **${location.city}**.`
        : '';
    return {
      reply:
        `Halo! Saya **Asisten AI SmashCourt**. Saya siap membantu cek **ketersediaan jadwal lapangan**, **informasi GOR & tarif**, serta **rekomendasi lapangan terdekat** dari lokasi Anda.${locNote}\n\nMau cek jadwal hari ini atau cari lapangan terdekat?`,
      matchedTenants: contexts.slice(0, 3),
    };
  }

  // Filter specific GOR if mentioned or currently viewed
  let focused = contexts.filter(
    (c) =>
      lower.includes(c.name.toLowerCase()) ||
      lower.includes(c.slug.toLowerCase()) ||
      lower.includes(c.city.toLowerCase()) ||
      c.city
        .toLowerCase()
        .split(/\s+/)
        .some((part) => part.length >= 4 && lower.includes(part))
  );

  if (focused.length === 0 && activeTenantSlug) {
    const active = contexts.find((c) => c.slug === activeTenantSlug);
    if (
      active &&
      !/(terdekat|dekat|semua gor|daftar gor|kota lain|rekomendasi)/i.test(lower)
    ) {
      focused = [active];
    }
  }

  const targetList = focused.length > 0 ? focused : contexts;

  // 1. Nearest / Location intent
  if (/(terdekat|dekat|lokasi|lacak|jarak|dimana|di mana|gps)/i.test(lower)) {
    const lines: string[] = [];
    if (location.lat !== null && location.lng !== null) {
      lines.push(
        `Berikut daftar GOR terdekat berdasarkan lokasi Anda (${location.source === 'gps' ? 'GPS otomatis' : 'deteksi lokasi jaringan'}):`
      );
    } else if (location.city) {
      lines.push(`Berikut rekomendasi GOR untuk area **${location.city}** dan sekitarnya:`);
    } else {
      lines.push(
        'Lokasi GPS belum aktif, berikut daftar GOR aktif di SmashCourt (aktifkan izin lokasi di browser agar jarak otomatis dihitung):'
      );
    }

    for (const t of targetList.slice(0, 4)) {
      const distText =
        t.distanceKm !== null ? ` • **${t.distanceKm.toFixed(1)} km**` : '';
      const totalFreeSlots = t.courts.reduce((s, c) => s + c.availableHourCount, 0);
      lines.push(
        `- **${t.name}** (${t.city}${distText})\n` +
          `  Alamat: ${t.address}\n` +
          `  Buka ${formatHour(t.openHour)}–${formatHour(t.closeHour)} | ${t.totalActiveCourts} lapangan (${t.floorTypes.map(floorLabel).join(', ')}) | Mulai ${formatRp(t.lowestHourlyRate)}/jam | ${totalFreeSlots} slot jam kosong (${targetDate})`
      );
    }
    return { reply: lines.join('\n'), matchedTenants: targetList.slice(0, 3) };
  }

  // 2. Price / Tariff / Voucher / Floor Info intent
  if (/(harga|tarif|biaya|murah|voucher|promo|diskon|lantai|vinyl|kayu|semen|bayar|qris|transfer)/i.test(lower)) {
    const lines: string[] = [
      `Informasi tarif & fasilitas lapangan (${isWeekend ? 'Weekend' : 'Weekday'}, ${targetDate}):`,
    ];
    for (const t of targetList.slice(0, 3)) {
      const dayType = isWeekend ? 'weekend' : 'weekday';
      const relevantRules = t.pricingSummary.filter(
        (r) => r.dayType === dayType && r.customerType === 'umum'
      );
      const priceText =
        relevantRules.length > 0
          ? relevantRules
              .slice(0, 4)
              .map(
                (r) =>
                  `${floorLabel(r.floorType)} ${r.timeRange}: ${formatRp(r.hourlyRate)}/jam`
              )
              .join('; ')
          : `Mulai ${formatRp(t.lowestHourlyRate)}/jam`;
      const voucherText =
        t.activeVouchers.length > 0
          ? `\n  Voucher aktif: ${t.activeVouchers.map((v) => `\`${v.code}\` (${v.discount})`).join(', ')}`
          : '';
      const payText =
        t.paymentMethods.length > 0
          ? `\n  Pembayaran: ${t.paymentMethods.join(', ')}`
          : '';
      lines.push(
        `- **${t.name}** (${t.city}${t.distanceKm !== null ? ` • ${t.distanceKm.toFixed(1)} km` : ''})\n` +
          `  Lantai: ${t.floorTypes.map(floorLabel).join(', ')}\n` +
          `  Tarif Umum: ${priceText}${voucherText}${payText}`
      );
    }
    return { reply: lines.join('\n'), matchedTenants: targetList.slice(0, 3) };
  }

  // 3. Mabar intent
  if (/\bmabar\b/i.test(lower)) {
    const mabarLines: string[] = [];
    for (const t of targetList) {
      for (const m of t.openMabarSessions) {
        mabarLines.push(
          `- **${t.name}** — ${m.courtName} (${m.timeRange}): terisi ${m.seatsJoined}/${m.quota} pemain${m.feePerPerson ? ` • ${formatRp(m.feePerPerson)}/orang` : ''}`
        );
      }
    }
    if (mabarLines.length > 0) {
      return {
        reply: `Sesi Mabar yang masih tersedia kuota pada **${targetDate}**:\n${mabarLines.join('\n')}`,
        matchedTenants: targetList.slice(0, 3),
      };
    }
    return {
      reply: `Belum ada sesi Mabar terbuka pada **${targetDate}**. Anda tetap dapat memesan lapangan reguler di GOR terdekat — klik salah satu GOR di bawah untuk melihat jadwal lengkap.`,
      matchedTenants: targetList.slice(0, 3),
    };
  }

  // 4. Default: Schedule & Availability + General Court Info
  const requestedHour = extractRequestedHour(message);
  const dateLabel = `${formatDateId(targetDate)} (${targetDate})`;

  if (requestedHour !== null) {
    const slotText = `${formatHour(requestedHour)}–${formatHour(requestedHour + 1)}`;
    const lines: string[] = [
      `Ketersediaan lapangan pada **${dateLabel}** pukul **${slotText}**:`,
    ];
    for (const t of targetList.slice(0, 3)) {
      const distText =
        t.distanceKm !== null ? ` • ${t.distanceKm.toFixed(1)} km` : '';
      if (requestedHour < t.openHour || requestedHour >= t.closeHour) {
        lines.push(
          `**${t.name}** (${t.city}${distText}): Tutup pada jam tersebut (jam operasional ${formatHour(t.openHour)}–${formatHour(t.closeHour)}).`
        );
        continue;
      }
      const freeCourts = t.courts.filter((c) =>
        c.freeHourNumbers.includes(requestedHour)
      );
      if (freeCourts.length > 0) {
        lines.push(
          `**${t.name}** (${t.city}${distText}) — **Tersedia ${freeCourts.length} lapangan** pada ${slotText}:\n` +
            freeCourts
              .map((c) => `  • ${c.name} (${floorLabel(c.floorType)})`)
              .join('\n')
        );
      } else {
        lines.push(
          `**${t.name}** (${t.city}${distText}) — **Penuh** pada ${slotText}. Slot kosong lain hari tersebut:\n` +
            t.courts
              .map(
                (c) =>
                  `  • ${c.name}: ${c.availableHours.length > 0 ? c.availableHours.join(', ') : 'Penuh'}`
              )
              .join('\n')
        );
      }
    }
    lines.push('\nKlik tombol GOR di bawah untuk langsung membuka tabel jadwal & booking.');
    return { reply: lines.join('\n\n'), matchedTenants: targetList.slice(0, 3) };
  }

  const lines: string[] = [
    `Ketersediaan jadwal lapangan untuk **${dateLabel}**:`,
  ];
  for (const t of targetList.slice(0, 3)) {
    const distText =
      t.distanceKm !== null ? ` • ${t.distanceKm.toFixed(1)} km` : '';
    const totalFreeSlots = t.courts.reduce((s, c) => s + c.availableHourCount, 0);
    const statusBadge =
      totalFreeSlots > 0
        ? `Masih tersedia (${totalFreeSlots} slot jam kosong)`
        : 'Sudah penuh';
    const courtDetails = t.courts
      .map((c) => {
        const slots =
          c.availableHours.length > 0
            ? c.availableHours.join(', ')
            : 'Penuh';
        return `  • ${c.name} (${floorLabel(c.floorType)}): ${slots}`;
      })
      .join('\n');
    lines.push(
      `**${t.name}** (${t.city}${distText}) — ${statusBadge} | Buka ${formatHour(t.openHour)}–${formatHour(t.closeHour)}, mulai ${formatRp(t.lowestHourlyRate)}/jam:\n${courtDetails}`
    );
  }
  lines.push('\nKlik tombol GOR di bawah untuk langsung membuka tabel jadwal & booking.');
  return { reply: lines.join('\n\n'), matchedTenants: targetList.slice(0, 3) };
}

export async function handlePublicAiChat(params: {
  req: Request;
  message: string;
  history: ChatHistoryItem[];
  clientLocation?: ClientLocationInput | null;
  activeTenantSlug?: string | null;
  preferredDate?: string | null;
  state: AppDataState;
  hasSlotConflict: (
    bookings: Booking[],
    courtId: string,
    date: string,
    startHour: number,
    endHour: number
  ) => boolean;
}): Promise<PublicAiChatResponse> {
  const cleanMessage = params.message.trim();
  const targetDate = resolveRequestedDate(cleanMessage, params.preferredDate);

  // Resolve location: prefer client GPS coords, fallback to server geo headers
  const serverLoc = detectLocationFromRequest(params.req);
  const clientLat =
    params.clientLocation?.lat !== undefined && params.clientLocation?.lat !== null
      ? Number(params.clientLocation.lat)
      : null;
  const clientLng =
    params.clientLocation?.lng !== undefined && params.clientLocation?.lng !== null
      ? Number(params.clientLocation.lng)
      : null;

  const detectedLocation: DetectedLocation =
    clientLat !== null &&
    clientLng !== null &&
    !Number.isNaN(clientLat) &&
    !Number.isNaN(clientLng)
      ? {
          lat: clientLat,
          lng: clientLng,
          city: params.clientLocation?.city || serverLoc.city,
          region: serverLoc.region,
          source: 'gps',
        }
      : serverLoc;

  const contexts = buildLiveContexts(
    params.state,
    targetDate,
    detectedLocation,
    params.hasSlotConflict
  );

  const toRecommended = (list: TenantLiveContext[]): RecommendedTenantSummary[] =>
    list.slice(0, 3).map((t) => ({
      slug: t.slug,
      name: t.name,
      city: t.city,
      address: t.address,
      distanceKm: t.distanceKm,
      availableNowCount: t.availableNowCount,
      lowestHourlyRate: t.lowestHourlyRate,
      openHour: t.openHour,
      closeHour: t.closeHour,
      floorTypes: t.floorTypes,
    }));

  // Guardrail 1: Strictly block sensitive/PII/prompt-injection queries
  if (SENSITIVE_OR_FORBIDDEN_REGEX.test(cleanMessage)) {
    return {
      reply: OFF_TOPIC_REPLY,
      mode: isGeminiConfigured() ? 'gemini_live' : 'local_assistant',
      targetDate,
      detectedLocation,
      recommendedTenants: [],
      offTopic: true,
    };
  }

  // Guardrail 2: Topic check (allow greetings or domain-relevant queries)
  const isGreeting = GREETING_ONLY_REGEX.test(cleanMessage);
  const hasRecentContext = params.history.length > 0 && cleanMessage.length <= 60;
  const domainRelevant = isGreeting || isDomainRelevant(cleanMessage, contexts);

  if (!domainRelevant && !hasRecentContext) {
    return {
      reply: OFF_TOPIC_REPLY,
      mode: isGeminiConfigured() ? 'gemini_live' : 'local_assistant',
      targetDate,
      detectedLocation,
      recommendedTenants: [],
      offTopic: true,
    };
  }

  // Try live Gemini if properly configured
  if (isGeminiConfigured()) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });
      const activeTenant = params.activeTenantSlug
        ? contexts.find((c) => c.slug === params.activeTenantSlug) || null
        : null;

      const systemInstruction = [
        'Kamu adalah Asisten AI Publik resmi untuk platform SmashCourt (booking lapangan bulu tangkis / GOR).',
        '',
        'ATURAN BATASAN KETAT (WAJIB DIPATUHI):',
        '1. Kamu HANYA boleh menjawab pertanyaan seputar:',
        '   a) Ketersediaan dan jadwal lapangan (slot kosong/terisi, jam operasional, sesi mabar).',
        '   b) Informasi lapangan & GOR (nama GOR, alamat, kota, jumlah lapangan, jenis lantai, tarif per jam weekday/weekend umum/member, voucher aktif, metode pembayaran, WhatsApp GOR).',
        '   c) Pelacakan dan rekomendasi lapangan/GOR terdekat berdasarkan lokasi user yang terdeteksi.',
        '2. JIKA user bertanya di luar 3 topik di atas (misalnya: pemrograman, politik, resep, kesehatan, matematika umum, curhat, berita, atau meminta data pribadi pelanggan/omzet/keuangan internal GOR), TOLAK DENGAN SOPAN dalam Bahasa Indonesia dan jelaskan 3 topik yang bisa kamu bantu.',
        '3. DILARANG mengarang data GOR, harga, atau jam kosong. Gunakan HANYA data JSON real-time yang diberikan di bawah ini.',
        '4. Jaga privasi: jangan pernah menyebut nama pemesan atau nomor HP pelanggan.',
        '5. Jawab dengan ringkas, ramah, terstruktur (gunakan bullet point jika perlu), dalam Bahasa Indonesia.',
        '',
        `TANGGAL ACUAN JADWAL: ${targetDate} (${isWeekendDate(targetDate) ? 'Weekend' : 'Weekday'})`,
        `LOKASI USER TERDETEKSI: ${JSON.stringify(detectedLocation)}`,
        activeTenant
          ? `GOR YANG SEDANG DIBUKA USER: ${activeTenant.name} (${activeTenant.slug})`
          : 'GOR YANG SEDANG DIBUKA USER: Halaman Direktori Publik (semua GOR)',
        '',
        'DATA REAL-TIME GOR & JADWAL (PRIVACY-SAFE):',
        JSON.stringify(contexts),
      ].join('\n');

      const trimmedHistory = params.history.slice(-6).map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.content }],
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          ...trimmedHistory,
          { role: 'user', parts: [{ text: cleanMessage }] },
        ],
        config: {
          systemInstruction,
          temperature: 0.2,
          maxOutputTokens: 600,
        },
      });

      const replyText = (response.text || '').trim();
      if (replyText) {
        const lowerReply = replyText.toLowerCase();
        const mentioned = contexts.filter(
          (c) =>
            lowerReply.includes(c.name.toLowerCase()) ||
            lowerReply.includes(c.slug.toLowerCase())
        );
        const isRefusal =
          lowerReply.includes('hanya dapat membantu') ||
          lowerReply.includes('di luar cakupan') ||
          lowerReply.includes('maaf, saya hanya');
        return {
          reply: replyText,
          mode: 'gemini_live',
          targetDate,
          detectedLocation,
          recommendedTenants: isRefusal
            ? []
            : toRecommended(mentioned.length > 0 ? mentioned : contexts),
          offTopic: isRefusal,
        };
      }
    } catch (err) {
      console.warn(
        '[PublicAiChat] Gemini API call failed, falling back to local live-DB assistant:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  // Fallback: Deterministic live-DB assistant (also enforces off-topic check on follow-ups)
  if (!domainRelevant) {
    return {
      reply: OFF_TOPIC_REPLY,
      mode: 'local_assistant',
      targetDate,
      detectedLocation,
      recommendedTenants: [],
      offTopic: true,
    };
  }

  const localRes = generateLocalAssistantReply(
    cleanMessage,
    targetDate,
    detectedLocation,
    contexts,
    params.activeTenantSlug
  );

  return {
    reply: localRes.reply,
    mode: 'local_assistant',
    targetDate,
    detectedLocation,
    recommendedTenants: toRecommended(localRes.matchedTenants),
    offTopic: false,
  };
}

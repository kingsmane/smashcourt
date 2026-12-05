import type {
  Booking,
  CashierShift,
  Court,
  CourtScreenConfig,
  Player,
  PosItem,
  PriceQuote,
  PricingRule,
  PublicTenantCard,
  StaffMember,
  SubscriptionPlan,
  Tenant,
  TenantAd,
  TenantPaymentSettings,
  TenantPayout,
  TenantVoucher,
  UserRole,
} from '../types';

// Keep auth token strictly in JS memory (never localStorage/sessionStorage)
let inMemoryToken: string | null = null;
let activeStaffRole: UserRole | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setActiveStaffRole(role: UserRole | null) {
  activeStaffRole = role;
}

export function getActiveStaffRole(): UserRole | null {
  return activeStaffRole;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  if (activeStaffRole) {
    headers['X-Staff-Role'] = activeStaffRole;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Permintaan gagal (${res.status})`) as Error & {
      status?: number;
      upgradeRequired?: boolean;
    };
    err.status = res.status;
    err.upgradeRequired = Boolean(data.upgradeRequired);
    throw err;
  }
  return data as T;
}

export const api = {
  getPublicConfig: () =>
    apiFetch<{
      googleClientId: string;
      pgMode: 'mayar_live' | 'xendit_live' | 'mayar_simulation';
      storageMode: 'neon_postgres' | 'memory_fallback';
    }>('/api/config/public'),

  googleLogin: (payload: {
    idToken?: string;
    email?: string;
    name?: string;
    phoneWa?: string;
    roleOverride?: UserRole;
    tenantId?: string;
  }) =>
    apiFetch<{ token: string; user: Player }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProfile: (payload: { name?: string; phoneWa?: string }) =>
    apiFetch<{ user: Player }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getPlans: () => apiFetch<{ plans: SubscriptionPlan[] }>('/api/public/plans'),

  getPublicTenants: (params: {
    lat?: number | null;
    lng?: number | null;
    city?: string;
    q?: string;
    floor?: string;
    availableOnly?: boolean;
    sortBy?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.lat != null && params.lng != null) {
      qs.set('lat', String(params.lat));
      qs.set('lng', String(params.lng));
    }
    if (params.city && params.city !== 'all') qs.set('city', params.city);
    if (params.q) qs.set('q', params.q);
    if (params.floor && params.floor !== 'all') qs.set('floor', params.floor);
    if (params.availableOnly) qs.set('availableOnly', 'true');
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    return apiFetch<{ tenants: PublicTenantCard[]; cities: string[] }>(
      `/api/public/tenants?${qs.toString()}`
    );
  },

  getPublicSchedule: (slug: string, date: string) =>
    apiFetch<{
      tenant: Tenant;
      date: string;
      courts: Court[];
      pricingRules: Array<{
        id: string;
        floorType: string;
        dayType: string;
        startHour: number;
        endHour: number;
        customerType: string;
        hourlyRate: number;
      }>;
      vouchers: TenantVoucher[];
      paymentSettings: {
        manualEnabled: boolean;
        bankAccounts: Array<{
          bankName: string;
          accountNumber: string;
          accountHolder: string;
        }>;
        staticQrisEnabled: boolean;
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
    }>(`/api/public/tenants/${encodeURIComponent(slug)}/schedule?date=${encodeURIComponent(date)}`),

  getPriceQuote: (payload: {
    tenantId: string;
    courtId: string;
    date: string;
    startHour: number;
    endHour: number;
    customerType?: 'umum' | 'member';
    voucherCode?: string;
    paymentMethod?: string;
  }) =>
    apiFetch<PriceQuote>('/api/public/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createOnlineBooking: (payload: {
    tenantId: string;
    courtId: string;
    date: string;
    startHour: number;
    endHour: number;
    phoneWa: string;
    voucherCode?: string;
    paymentMethod: string;
  }) =>
    apiFetch<{
      booking: Booking;
      pgQris?: {
        provider: 'mayar.id' | 'xendit';
        mode: 'live' | 'simulation';
        referenceId: string;
        qrString: string;
        paymentUrl: string;
        expiresAt: string;
        amount: number;
      } | null;
    }>('/api/bookings/online', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  simulateMayarWebhook: (bookingId: string, referenceId: string, amount: number) =>
    apiFetch<{ ok: boolean; provider: string; bookingId: string; status: string }>(
      '/api/webhooks/pg/mayar',
      {
        method: 'POST',
        body: JSON.stringify({
          simulation: true,
          event: 'payment.received',
          data: {
            id: referenceId,
            status: 'SUCCESS',
            amount,
            extraData: { bookingId },
          },
        }),
      }
    ),

  joinMabar: (bookingId: string, paidNow: boolean) =>
    apiFetch<{ booking: Booking }>(`/api/bookings/${bookingId}/mabar-join`, {
      method: 'POST',
      body: JSON.stringify({ paidNow }),
    }),

  uploadProof: (bookingId: string, proofUrl: string) =>
    apiFetch<{ booking: Booking }>(`/api/bookings/${bookingId}/proof`, {
      method: 'POST',
      body: JSON.stringify({ proofUrl }),
    }),

  getPlayerDashboard: () =>
    apiFetch<{
      player: Player;
      bookings: Array<
        Booking & {
          tenantName: string;
          tenantSlug: string;
          tenantWhatsapp: string;
          courtName: string;
          bankAccounts: Array<{
            bankName: string;
            accountNumber: string;
            accountHolder: string;
          }>;
        }
      >;
      loyaltyByTenant: Array<{
        tenantId: string;
        tenantName: string;
        tenantSlug: string;
        paidVisits: number;
        targetVisits: number;
        rewardAmount: number;
        remainingForReward: number;
        readyToClaim: boolean;
      }>;
      walletVouchers: Array<
        TenantVoucher & {
          tenantName: string;
          tenantSlug: string;
          usedByMe: number;
          remainingQuota: number;
        }
      >;
    }>('/api/player/dashboard'),

  getTenantWorkspace: (tenantId: string, date: string) =>
    apiFetch<{
      tenant: Tenant;
      plan: SubscriptionPlan;
      date: string;
      courts: Court[];
      bookings: Booking[];
      pendingConfirmations: Booking[];
      posItems: Array<{
        id: string;
        name: string;
        category: string;
        unit: string;
        price: number;
        stock: number;
      }>;
      pricingRules: Array<{
        id: string;
        floorType: string;
        dayType: string;
        startHour: number;
        endHour: number;
        customerType: string;
        hourlyRate: number;
      }>;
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
      loyalCustomers: Array<{
        customerName: string;
        customerPhone: string;
        email: string | null;
        visits: number;
        totalSpent: number;
        lastPlayed: string;
      }>;
      metrics: {
        todayRevenue: number;
        todayBookingCount: number;
        activeCourtsCount: number;
        waitingCount: number;
      };
    }>(`/api/tenants/${tenantId}/workspace?date=${encodeURIComponent(date)}`),

  createCashierBooking: (
    tenantId: string,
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
  ) =>
    apiFetch<{ booking: Booking; createdCount: number; linkedToGmail: boolean }>(
      `/api/tenants/${tenantId}/bookings`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  payBooking: (
    tenantId: string,
    bookingId: string,
    payload: { amount?: number; method?: string; action?: string }
  ) =>
    apiFetch<{ booking: Booking }>(
      `/api/tenants/${tenantId}/bookings/${bookingId}/pay`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  addOpenBillItem: (
    tenantId: string,
    bookingId: string,
    payload: { itemId: string; qty: number }
  ) =>
    apiFetch<{ booking: Booking }>(
      `/api/tenants/${tenantId}/bookings/${bookingId}/open-bill`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateMabarParticipant: (
    tenantId: string,
    bookingId: string,
    payload: { participantId?: string; addName?: string; addPhone?: string }
  ) =>
    apiFetch<{ booking: Booking }>(
      `/api/tenants/${tenantId}/bookings/${bookingId}/mabar-participant`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  addCourt: (tenantId: string, payload: { name: string; floorType: string }) =>
    apiFetch<{ court: Court }>(`/api/tenants/${tenantId}/courts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCourt: (
    tenantId: string,
    courtId: string,
    payload: { status?: string; floorType?: string }
  ) =>
    apiFetch<{ court: Court }>(`/api/tenants/${tenantId}/courts/${courtId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  upgradePlan: (tenantId: string, planId: string) =>
    apiFetch<{ tenant: Tenant; plan: SubscriptionPlan }>(
      `/api/tenants/${tenantId}/upgrade`,
      { method: 'POST', body: JSON.stringify({ planId }) }
    ),

  createVoucher: (
    tenantId: string,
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
  ) =>
    apiFetch<{ voucher: TenantVoucher }>(`/api/tenants/${tenantId}/vouchers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createAd: (
    tenantId: string,
    payload: {
      partnerName: string;
      headline: string;
      subtext: string;
      mediaUrl?: string;
    }
  ) =>
    apiFetch<{ ad: TenantAd }>(`/api/tenants/${tenantId}/ads`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateScreen: (
    tenantId: string,
    screenId: string,
    payload: {
      adIntervalSec?: number;
      adDurationSec?: number;
      soundEnabled?: boolean;
      revokeToken?: boolean;
    }
  ) =>
    apiFetch<{ screen: CourtScreenConfig }>(
      `/api/tenants/${tenantId}/screens/${screenId}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  updatePaymentSettings: (
    tenantId: string,
    payload: {
      manualEnabled?: boolean;
      staticQrisEnabled?: boolean;
      staticQrisUrl?: string;
      bankName?: string;
      accountNumber?: string;
      accountHolder?: string;
      submitKyc?: boolean;
    }
  ) =>
    apiFetch<{ paymentSettings: TenantPaymentSettings }>(
      `/api/tenants/${tenantId}/payment-settings`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  updateTenantProfile: (
    tenantId: string,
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
  ) =>
    apiFetch<{ tenant: Tenant }>(`/api/tenants/${tenantId}/profile`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  addPricingRule: (
    tenantId: string,
    payload: {
      floorType: 'vinyl' | 'wood' | 'cement';
      dayType: 'weekday' | 'weekend';
      startHour: number;
      endHour: number;
      customerType: 'umum' | 'member';
      hourlyRate: number;
    }
  ) =>
    apiFetch<{ pricingRule: PricingRule }>(`/api/tenants/${tenantId}/pricing-rules`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deletePricingRule: (tenantId: string, ruleId: string) =>
    apiFetch<{ ok: boolean }>(`/api/tenants/${tenantId}/pricing-rules/${ruleId}`, {
      method: 'DELETE',
    }),

  addPosItem: (
    tenantId: string,
    payload: {
      name: string;
      category: 'shuttlecock' | 'minuman' | 'sewa' | 'servis';
      unit: string;
      price: number;
      stock: number;
    }
  ) =>
    apiFetch<{ item: PosItem }>(`/api/tenants/${tenantId}/pos-items`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePosItem: (
    tenantId: string,
    itemId: string,
    payload: { price?: number; addStock?: number; stock?: number }
  ) =>
    apiFetch<{ item: PosItem }>(`/api/tenants/${tenantId}/pos-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  addStaffMember: (
    tenantId: string,
    payload: { name: string; email: string; role: 'owner' | 'cashier'; shift: string }
  ) =>
    apiFetch<{ staff: StaffMember }>(`/api/tenants/${tenantId}/staff`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeStaffMember: (tenantId: string, staffId: string) =>
    apiFetch<{ ok: boolean }>(`/api/tenants/${tenantId}/staff/${staffId}`, {
      method: 'DELETE',
    }),

  closeCashierShift: (
    tenantId: string,
    payload: { date: string; cashierName: string; shiftLabel: string; notes: string }
  ) =>
    apiFetch<{ shift: CashierShift }>(`/api/tenants/${tenantId}/shifts/close`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rescheduleBooking: (
    tenantId: string,
    bookingId: string,
    payload: { date: string; courtId: string; startHour: number }
  ) =>
    apiFetch<{ booking: Booking }>(
      `/api/tenants/${tenantId}/bookings/${bookingId}/reschedule`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  cancelBooking: (tenantId: string, bookingId: string, reason: string) =>
    apiFetch<{ booking: Booking }>(
      `/api/tenants/${tenantId}/bookings/${bookingId}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),

  requestPayout: (tenantId: string, amount: number) =>
    apiFetch<{ payout: TenantPayout; remainingBalance: number }>(
      `/api/tenants/${tenantId}/payouts`,
      { method: 'POST', body: JSON.stringify({ amount }) }
    ),

  registerTenant: (payload: {
    name: string;
    ownerEmail: string;
    city: string;
    address: string;
    whatsappNumber: string;
    planId: string;
  }) =>
    apiFetch<{ tenant: Tenant; ownerEmail?: string }>('/api/tenants/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCourtScreenData: (slug: string, courtCode: string, token: string) =>
    apiFetch<{
      tenant: { name: string; slug: string; city: string };
      court: Court;
      screen: CourtScreenConfig;
      activeBooking: {
        id: string;
        customerName: string;
        bookingType: string;
        startHour: number;
        endHour: number;
        status: string;
      } | null;
      nextBooking: {
        customerName: string;
        startHour: number;
        endHour: number;
      } | null;
      ads: TenantAd[];
      serverTimeIso: string;
    }>(
      `/api/screen/${encodeURIComponent(slug)}/${encodeURIComponent(courtCode)}?token=${encodeURIComponent(token)}`
    ),

  getSuperAdminOverview: () =>
    apiFetch<{
      tenantSummaries: Array<{
        tenant: Tenant;
        plan: SubscriptionPlan;
        courtsCount: number;
        bookingsCount: number;
        paymentSettings: TenantPaymentSettings;
      }>;
      plans: SubscriptionPlan[];
      stats: {
        totalTenants: number;
        totalPlayers: number;
        mrr: number;
        totalPgGmv: number;
        pendingKycCount: number;
      };
    }>('/api/super-admin/overview'),

  verifyTenantKyc: (tenantId: string, approve: boolean) =>
    apiFetch<{ paymentSettings: TenantPaymentSettings }>(
      `/api/super-admin/tenants/${tenantId}/verify-kyc`,
      { method: 'POST', body: JSON.stringify({ approve }) }
    ),
};

export function formatRp(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

export function formatHourRange(start: number, end: number): string {
  return `${String(start).padStart(2, '0')}:00–${String(end).padStart(2, '0')}:00`;
}

export function floorTypeLabel(floor: string): string {
  if (floor === 'vinyl') return 'Karpet Vinyl';
  if (floor === 'wood') return 'Lantai Kayu';
  return 'Lantai Semen';
}

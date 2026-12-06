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
  StockMovement,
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

  const res = await fetch(url, { credentials: 'include', ...options, headers });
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
      aiMode?: 'gemini_live' | 'local_assistant';
    }>('/api/config/public'),

  getMe: () => apiFetch<{ user: Player; token?: string }>('/api/auth/me'),

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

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

  emailLogin: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: Player }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  emailRegister: (payload: {
    name: string;
    email: string;
    password: string;
    phoneWa?: string;
  }) =>
    apiFetch<{ token: string; user: Player }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProfile: (payload: { name?: string; phoneWa?: string }) =>
    apiFetch<{ user: Player }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getPlans: () => apiFetch<{ plans: SubscriptionPlan[] }>('/api/public/plans'),

  getPublicLocation: () =>
    apiFetch<{
      location: {
        lat: number | null;
        lng: number | null;
        city: string | null;
        region: string | null;
        source: 'gps' | 'vercel_geo' | 'cloudflare_geo' | 'unavailable';
      };
    }>('/api/public/location'),

  sendPublicAiChat: (payload: {
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    location?: {
      lat?: number | null;
      lng?: number | null;
      city?: string | null;
      source?: string | null;
    } | null;
    activeTenantSlug?: string | null;
    date?: string | null;
  }) =>
    apiFetch<{
      reply: string;
      mode: 'gemini_live' | 'local_assistant';
      targetDate: string;
      detectedLocation: {
        lat: number | null;
        lng: number | null;
        city: string | null;
        region: string | null;
        source: 'gps' | 'vercel_geo' | 'cloudflare_geo' | 'unavailable';
      };
      recommendedTenants: Array<{
        slug: string;
        name: string;
        city: string;
        address: string;
        distanceKm: number | null;
        availableNowCount: number;
        lowestHourlyRate: number;
        openHour: number;
        closeHour: number;
        floorTypes: string[];
      }>;
      offTopic?: boolean;
    }>('/api/public/ai-chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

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
      courtUsageHistory: Array<{
        id: string;
        courtId: string;
        courtName: string;
        date: string;
        startHour: number;
        endHour: number;
        customerName: string;
        customerPhone: string;
        bookingType: string;
        baseAmount: number;
        posAmount: number;
        totalAmount: number;
        paidAmount: number;
        status: string;
      }>;
      pendingConfirmations: Booking[];
      posItems: Array<{
        id: string;
        name: string;
        category: string;
        unit: string;
        buyPrice?: number;
        price: number;
        stock: number;
      }>;
      stockMovements: StockMovement[];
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

  removeOpenBillItem: (
    tenantId: string,
    bookingId: string,
    openBillId: string,
    qty?: number
  ) =>
    apiFetch<{ booking: Booking }>(
      `/api/tenants/${tenantId}/bookings/${bookingId}/open-bill/${openBillId}${
        qty ? `?qty=${qty}` : ''
      }`,
      { method: 'DELETE' }
    ),

  posStandaloneCheckout: (
    tenantId: string,
    payload: {
      items: Array<{ itemId: string; qty: number }>;
      paymentMethod: string;
      customerName?: string;
    }
  ) =>
    apiFetch<{
      receipt: {
        id: string;
        customerName: string;
        paymentMethod: string;
        totalAmount: number;
        itemCount: number;
      };
    }>(`/api/tenants/${tenantId}/pos-checkout`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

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
      category: string;
      unit: string;
      buyPrice: number;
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
  ) =>
    apiFetch<{ item: PosItem }>(`/api/tenants/${tenantId}/pos-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getTenantReports: (tenantId: string) =>
    apiFetch<{
      generatedAt: string;
      period: { today: string; weekAgo: string; monthPrefix: string };
      summary: {
        today: {
          bookingCount: number;
          courtRevenue: number;
          posRevenue: number;
          posCost: number;
          posProfit: number;
          totalRevenue: number;
        };
        week: {
          bookingCount: number;
          courtRevenue: number;
          posRevenue: number;
          posCost: number;
          posProfit: number;
          totalRevenue: number;
        };
        month: {
          bookingCount: number;
          courtRevenue: number;
          posRevenue: number;
          posCost: number;
          posProfit: number;
          totalRevenue: number;
        };
        allTime: {
          bookingCount: number;
          courtRevenue: number;
          posRevenue: number;
          posCost: number;
          posProfit: number;
          totalRevenue: number;
        };
      };
      dailyBreakdown: Array<{
        date: string;
        bookingCount: number;
        courtRevenue: number;
        posRevenue: number;
        posCost: number;
        posProfit: number;
        totalRevenue: number;
      }>;
      paymentBreakdown: Array<{ method: string; count: number; amount: number }>;
      posSummary: {
        totalStockIn: number;
        totalStockOut: number;
        totalPosRevenue: number;
        totalPosCost: number;
        totalPosProfit: number;
        lowStockItems: Array<{ id: string; name: string; stock: number; unit: string }>;
      };
      stockMovements: StockMovement[];
    }>(`/api/tenants/${tenantId}/reports`),

  deletePosItem: (tenantId: string, itemId: string) =>
    apiFetch<{ ok: boolean }>(`/api/tenants/${tenantId}/pos-items/${itemId}`, {
      method: 'DELETE',
    }),

  addStaffMember: (
    tenantId: string,
    payload: {
      name: string;
      email: string;
      role: 'owner' | 'cashier';
      shift: string;
      password?: string;
    }
  ) =>
    apiFetch<{ staff: StaffMember; passwordSet?: boolean }>(`/api/tenants/${tenantId}/staff`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateStaffMember: (
    tenantId: string,
    staffId: string,
    payload: {
      name?: string;
      email?: string;
      role?: 'owner' | 'cashier';
      shift?: string;
      password?: string;
    }
  ) =>
    apiFetch<{ staff: StaffMember; passwordUpdated?: boolean }>(
      `/api/tenants/${tenantId}/staff/${staffId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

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
    apiFetch<{ tenant: Tenant; ownerEmail?: string; user?: Player; token?: string }>(
      '/api/tenants/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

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
        staffCount: number;
        ownerEmail: string | null;
        paymentSettings: TenantPaymentSettings;
      }>;
      plans: SubscriptionPlan[];
      users: Array<
        Player & {
          tenantName: string | null;
          bookingsCount: number;
          bookedTenantIds: string[];
        }
      >;
      payments: Array<{
        id: string;
        tenantId: string;
        tenantName: string;
        bookingId: string;
        customerName: string;
        method: string;
        amount: number;
        convenienceFee: number;
        status: string;
        pgRefId: string | null;
        verifiedBy: string | null;
        paidAt: string;
      }>;
      payouts: Array<TenantPayout & { tenantName: string }>;
      activationHistory: Array<{
        id: string;
        tenantId: string;
        tenantName: string;
        actorName: string;
        actorRole: string;
        action: string;
        detail: string;
        createdAt: string;
      }>;
      stats: {
        totalTenants: number;
        activeTenants: number;
        totalUsers: number;
        totalPlayers: number;
        mrr: number;
        totalPgGmv: number;
        totalPlatformFee: number;
        totalPayouts: number;
        pendingKycCount: number;
      };
    }>('/api/super-admin/overview'),

  verifyTenantKyc: (tenantId: string, approve: boolean) =>
    apiFetch<{ paymentSettings: TenantPaymentSettings }>(
      `/api/super-admin/tenants/${tenantId}/verify-kyc`,
      { method: 'POST', body: JSON.stringify({ approve }) }
    ),

  superAdminUpdateTenant: (
    tenantId: string,
    payload: {
      isActive?: boolean;
      subscriptionPlanId?: 'starter' | 'growth' | 'pro';
      subscriptionExpiresAt?: string;
      extendDays?: number;
    }
  ) =>
    apiFetch<{ tenant: Tenant }>(`/api/super-admin/tenants/${tenantId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getSuperAdminReports: (params: {
    mode: 'daily' | 'monthly' | 'range';
    date?: string;
    month?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const qs = new URLSearchParams({ mode: params.mode });
    if (params.date) qs.set('date', params.date);
    if (params.month) qs.set('month', params.month);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    return apiFetch<{
      generatedAt: string;
      filter: {
        mode: 'daily' | 'monthly' | 'range';
        rangeStart: string;
        rangeEnd: string;
        daysInPeriod: number;
      };
      financialSummary: {
        mrr: number;
        saasRevenue: number;
        subAccountFeeRevenue: number;
        totalPlatformIncome: number;
        pgGmv: number;
        payoutTotal: number;
        transactionCount: number;
      };
      tenantCounts: {
        total: number;
        active: number;
        expiringSoon: number;
        overdue: number;
        suspended: number;
        verifiedSubAccount: number;
        pendingKyc: number;
      };
      dailyBreakdown: Array<{
        date: string;
        txCount: number;
        pgGmv: number;
        subAccountFee: number;
        payoutAmount: number;
        estimatedSaasDaily: number;
      }>;
      tenantReports: Array<{
        tenantId: string;
        tenantName: string;
        slug: string;
        city: string;
        ownerEmail: string | null;
        planId: 'starter' | 'growth' | 'pro';
        planName: string;
        planPriceMonthly: number;
        isActive: boolean;
        subscriptionExpiresAt: string;
        daysRemaining: number;
        billingStatus: 'active' | 'expiring_soon' | 'overdue' | 'suspended';
        kycStatus: 'not_submitted' | 'pending' | 'verified';
        pgSubaccountId: string | null;
        pgBalance: number;
        courtsCount: number;
        periodTxCount: number;
        periodPgGmv: number;
        periodSubAccountFee: number;
        periodSaasRevenue: number;
        periodTotalContribution: number;
      }>;
    }>(`/api/super-admin/reports?${qs.toString()}`);
  },

  superAdminCreateUser: (payload: {
    name: string;
    email: string;
    phoneWa?: string;
    password?: string;
    role: UserRole;
    tenantId?: string | null;
  }) =>
    apiFetch<{ user: Player }>('/api/super-admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  superAdminDeleteUser: (userId: string) =>
    apiFetch<{ ok: boolean }>(`/api/super-admin/users/${userId}`, {
      method: 'DELETE',
    }),

  superAdminUpdateUserRole: (
    userId: string,
    payload: { role: UserRole; tenantId?: string | null }
  ) =>
    apiFetch<{ user: Player }>(`/api/super-admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  superAdminUpdatePayoutStatus: (
    payoutId: string,
    status: 'processing' | 'completed'
  ) =>
    apiFetch<{ payout: TenantPayout }>(`/api/super-admin/payouts/${payoutId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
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

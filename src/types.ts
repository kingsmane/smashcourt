export type FloorType = 'vinyl' | 'wood' | 'cement';
export type CourtStatus = 'active' | 'maintenance';
export type BookingType = 'regular' | 'member' | 'mabar';
export type BookingStatus =
  | 'pending_payment'
  | 'waiting_confirmation'
  | 'dp'
  | 'paid'
  | 'cancelled';
export type PaymentMethod =
  | 'cash'
  | 'manual_transfer'
  | 'static_qris'
  | 'pg_qris'
  | 'pg_ewallet'
  | 'pg_va'
  | 'edc';
export type UserRole = 'player' | 'cashier' | 'owner' | 'super_admin';

export interface SubscriptionPlan {
  id: 'starter' | 'growth' | 'pro';
  name: string;
  tagline: string;
  maxCourts: number | null;
  maxAds: number | null;
  maxStaff: number | null;
  hasPos: boolean;
  hasVouchers: boolean;
  hasPg: boolean;
  hasCrm: boolean;
  priceMonthly: number;
}

export interface BankAccount {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface TenantPaymentSettings {
  tenantId: string;
  manualEnabled: boolean;
  bankAccounts: BankAccount[];
  staticQrisEnabled: boolean;
  staticQrisUrl?: string | null;
  pgEnabled: boolean;
  pgSubaccountId: string | null;
  kycStatus: 'not_submitted' | 'pending' | 'verified';
  convenienceFee: number;
  pgBalance: number;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  openHour: number;
  closeHour: number;
  whatsappNumber: string;
  coverImage: string;
  subscriptionPlanId: 'starter' | 'growth' | 'pro';
  subscriptionExpiresAt: string;
  loyaltyTargetVisits: number;
  loyaltyRewardAmount: number;
  isActive: boolean;
}

export interface Player {
  id: string;
  googleId: string;
  email: string;
  name: string;
  phoneWa: string;
  avatarUrl: string;
  role: UserRole;
  tenantId: string | null;
  passwordHash?: string | null;
  createdAt: string;
}

export interface Court {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  floorType: FloorType;
  status: CourtStatus;
}

export interface PricingRule {
  id: string;
  tenantId: string;
  floorType: FloorType;
  dayType: 'weekday' | 'weekend';
  startHour: number;
  endHour: number;
  customerType: 'umum' | 'member';
  hourlyRate: number;
}

export interface RecurringSchedule {
  id: string;
  tenantId: string;
  courtId: string;
  playerId: string | null;
  customerName: string;
  customerPhone: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  startHour: number;
  endHour: number;
  validUntil: string;
}

export interface MabarParticipant {
  id: string;
  name: string;
  phone: string;
  paid: boolean;
}

export interface OpenBillItem {
  id: string;
  bookingId: string;
  itemId: string;
  itemName: string;
  category: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
}

export interface Booking {
  id: string;
  tenantId: string;
  courtId: string;
  playerId: string | null;
  recurringId: string | null;
  voucherId: string | null;
  voucherCode: string | null;
  discountAmount: number;
  bookingType: BookingType;
  date: string; // YYYY-MM-DD
  startHour: number;
  endHour: number;
  customerName: string;
  customerPhone: string;
  baseAmount: number;
  posAmount: number;
  convenienceFee: number;
  totalAmount: number;
  paidAmount: number;
  status: BookingStatus;
  paymentMethod: PaymentMethod | null;
  proofUrl: string | null;
  holdExpiresAt: string | null;
  mabarQuota: number | null;
  mabarFeePerPerson: number | null;
  mabarParticipants: MabarParticipant[];
  openBillItems: OpenBillItem[];
  createdAt: string;
}

export interface TenantVoucher {
  id: string;
  tenantId: string;
  code: string;
  title: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minHours: number;
  validDays: 'all' | 'weekday' | 'weekend';
  validStartHour: number;
  validEndHour: number;
  maxUsagePerPlayer: number;
  expiresAt: string;
  isActive: boolean;
}

export interface PosItem {
  id: string;
  tenantId: string;
  name: string;
  category: string;
  unit: string;
  buyPrice?: number; // Harga Beli / Modal (HPP)
  price: number; // Harga Jual
  stock: number;
}

export interface StockMovement {
  id: string;
  tenantId: string;
  itemId: string;
  itemName: string;
  type: 'in' | 'out';
  qty: number;
  buyPrice: number;
  sellPrice: number;
  note: string;
  actorName: string;
  createdAt: string;
}

export interface CourtScreenConfig {
  id: string;
  tenantId: string;
  courtId: string;
  deviceToken: string;
  adIntervalSec: number;
  adDurationSec: number;
  soundEnabled: boolean;
}

export interface TenantAd {
  id: string;
  tenantId: string;
  partnerName: string;
  headline: string;
  subtext: string;
  mediaType: 'image';
  mediaUrl: string;
  targetCourtIds: string[]; // empty = all courts
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface PaymentRecord {
  id: string;
  tenantId: string;
  bookingId: string;
  method: PaymentMethod;
  amount: number;
  convenienceFee: number;
  status: 'pending' | 'verified' | 'rejected';
  proofUrl: string | null;
  pgRefId: string | null;
  verifiedBy: string | null;
  paidAt: string;
}

export interface TenantPayout {
  id: string;
  tenantId: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  amount: number;
  payoutFee: number;
  status: 'processing' | 'completed';
  pgPayoutId: string;
  createdAt: string;
}

export interface StaffMember {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: 'owner' | 'cashier';
  shift: string;
  active: boolean;
}

export interface CashierShift {
  id: string;
  tenantId: string;
  cashierName: string;
  shiftLabel: string;
  date: string;
  cashTotal: number;
  transferTotal: number;
  qrisTotal: number;
  totalRevenue: number;
  bookingCount: number;
  notes: string;
  closedAt: string;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  detail: string;
  createdAt: string;
}

export interface PublicTenantCard {
  tenant: Tenant;
  planName: string;
  totalCourts: number;
  availableNowCount: number;
  nextAvailableHour: number | null;
  lowestHourlyRate: number;
  floorTypes: FloorType[];
  distanceKm: number | null;
}

export interface PriceBreakdownItem {
  hour: number;
  label: string;
  rate: number;
  tier: string;
}

export interface PriceQuote {
  baseAmount: number;
  breakdown: PriceBreakdownItem[];
  voucherDiscount: number;
  loyaltyDiscount: number;
  totalDiscount: number;
  convenienceFee: number;
  finalAmount: number;
  loyaltyProgress: {
    completedVisits: number;
    targetVisits: number;
    eligibleForReward: boolean;
    rewardAmount: number;
  };
  voucherMessage?: string;
}

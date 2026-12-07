import crypto from 'crypto';
import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  calculateDistanceKm,
  calculateDynamicPricing,
  dbEngine,
  generateId,
  getTodayIsoDate,
  isWeekendDate,
} from './src/server/db.ts';
import {
  detectLocationFromRequest,
  handlePublicAiChat,
  isGeminiConfigured,
  type ChatHistoryItem,
} from './src/server/publicAiChat.ts';
import {
  getEmailMode,
  notifySuperAdminNewRegistration,
  sendSuperAdminTestEmail,
} from './src/server/emailNotifier.ts';
import type {
  Booking,
  BookingStatus,
  BookingType,
  FloorType,
  PaymentMethod,
  Player,
  PublicTenantCard,
  UserRole,
} from './src/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto
    .createHash('sha256')
    .update(`smashcourt:${process.env.GOOGLE_CLIENT_ID || 'local-dev-secret'}`)
    .digest('hex');

interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
  tenantId: string | null;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function signToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getCookieValue(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function extractRequestToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return getCookieValue(req, 'sc_session');
}

function isHttpsRequest(req: Request): boolean {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `sc_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400${secure}`
  );
}

function clearSessionCookie(req: Request, res: Response) {
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `sc_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const rawToken = extractRequestToken(req);
  if (rawToken) {
    const payload = verifyToken(rawToken);
    if (payload) req.session = payload;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const rawToken = extractRequestToken(req);
  if (!rawToken) {
    res.status(401).json({ error: 'Silakan masuk dengan akun Google terlebih dahulu.' });
    return;
  }
  const payload = verifyToken(rawToken);
  if (!payload) {
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan masuk kembali.' });
    return;
  }
  req.session = payload;
  next();
}

const REQUIRE_STRICT_RBAC = process.env.REQUIRE_STRICT_RBAC === 'true';
const PG_WEBHOOK_SECRET = process.env.PG_WEBHOOK_SECRET || 'dev-pg-webhook-secret';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const XENDIT_SECRET_KEY = process.env.XENDIT_SECRET_KEY || '';
const MAYAR_API_KEY = process.env.MAYAR_API_KEY || '';
const MAYAR_BASE_URL = (process.env.MAYAR_BASE_URL || 'https://api.mayar.id/hl/v1').replace(/\/+$/, '');
const SUPER_ADMIN_EMAILS = new Set(
  (process.env.SUPER_ADMIN_EMAILS || 'admin.platform@smashcourt.id')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

function requireRoles(roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.session || !roles.includes(req.session.role)) {
      res.status(403).json({ error: 'Akses ditolak untuk peran Anda.' });
      return;
    }
    next();
  };
}

/**
 * PRD §2 Multi-Tenant RBAC Guard:
 * - Production (`REQUIRE_STRICT_RBAC=true`): strictly requires signed Bearer token,
 *   role match, and tenantId isolation for owner/cashier roles.
 * - Demo/Local mode: respects Bearer token if present; otherwise reads `X-Staff-Role`
 *   header (defaulting to 'owner' for owner/cashier routes or 'super_admin' for super-admin)
 *   while still actively rejecting unauthorized roles (e.g. Kasir accessing Owner bank/payout).
 */
function requireTenantRole(allowedRoles: UserRole[], defaultDemoRole: UserRole = 'owner') {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    optionalAuth(req, res, () => {
      let effectiveRole: UserRole | null = req.session?.role ?? null;
      const effectiveTenantId = req.session?.tenantId ?? null;

      if (!effectiveRole) {
        if (REQUIRE_STRICT_RBAC) {
          res.status(401).json({
            error: 'Autentikasi diperlukan untuk mengakses endpoint operasional ini.',
          });
          return;
        }
        const headerRole = String(req.headers['x-staff-role'] || '').trim() as UserRole;
        if (
          headerRole === 'player' ||
          headerRole === 'cashier' ||
          headerRole === 'owner' ||
          headerRole === 'super_admin'
        ) {
          effectiveRole = headerRole;
        } else {
          effectiveRole = defaultDemoRole;
        }
      }

      if (!allowedRoles.includes(effectiveRole)) {
        res.status(403).json({
          error: `Akses ditolak: peran "${effectiveRole}" tidak diizinkan untuk aksi ini (wajib: ${allowedRoles.join(' / ')}).`,
        });
        return;
      }

      // Strict tenant_id isolation when authenticated as owner or cashier
      const paramTenantId = req.params.tenantId;
      if (
        REQUIRE_STRICT_RBAC &&
        paramTenantId &&
        (effectiveRole === 'owner' || effectiveRole === 'cashier') &&
        effectiveTenantId &&
        effectiveTenantId !== paramTenantId
      ) {
        res.status(403).json({
          error: 'Isolasi multi-tenant: Anda tidak memiliki akses ke GOR lain.',
        });
        return;
      }

      next();
    });
  };
}

function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/images/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return url.length <= 2_500_000;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function sanitizeUser(u: Player): Player {
  const { passwordHash: _omit, ...safe } = u;
  return safe;
}

function isPgPaymentMethod(method: unknown): boolean {
  return method === 'pg_qris' || method === 'pg_ewallet' || method === 'pg_va';
}

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '').slice(0, 18);
}

function hasSlotConflict(
  bookings: Booking[],
  courtId: string,
  date: string,
  startHour: number,
  endHour: number,
  ignoreBookingId?: string
): boolean {
  const nowMs = Date.now();
  return bookings.some((b) => {
    if (b.id === ignoreBookingId) return false;
    if (b.courtId !== courtId || b.date !== date) return false;
    if (b.status === 'cancelled') return false;
    if (
      b.status === 'pending_payment' &&
      b.holdExpiresAt &&
      new Date(b.holdExpiresAt).getTime() < nowMs
    ) {
      return false;
    }
    return startHour < b.endHour && endHour > b.startHour;
  });
}

function addAudit(
  tenantId: string,
  actorName: string,
  actorRole: UserRole,
  action: string,
  detail: string
) {
  const state = dbEngine.getState();
  state.auditLogs.unshift({
    id: generateId('al'),
    tenantId,
    actorName,
    actorRole,
    action,
    detail,
    createdAt: new Date().toISOString(),
  });
  if (state.auditLogs.length > 120) {
    state.auditLogs.length = 120;
  }
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Ensure DB ready before any API route
  app.use('/api', async (_req, _res, next) => {
    await dbEngine.ensureReady();
    next();
  });

  // =========================================================================
  // 1. AUTHENTICATION (Google OAuth / Gmail + Role Access)
  // =========================================================================

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      storageMode: dbEngine.storageMode,
      googleOAuthLive: Boolean(GOOGLE_CLIENT_ID),
      pgLive: Boolean(MAYAR_API_KEY || XENDIT_SECRET_KEY),
      pgProvider: MAYAR_API_KEY ? 'mayar_live' : XENDIT_SECRET_KEY ? 'xendit_live' : 'mayar_simulation',
      aiMode: isGeminiConfigured() ? 'gemini_live' : 'local_assistant',
      emailNotificationMode: getEmailMode(),
      strictRbac: REQUIRE_STRICT_RBAC,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/config/public', (_req: Request, res: Response) => {
    res.json({
      googleClientId: GOOGLE_CLIENT_ID,
      pgMode: MAYAR_API_KEY ? 'mayar_live' : XENDIT_SECRET_KEY ? 'xendit_live' : 'mayar_simulation',
      storageMode: dbEngine.storageMode,
      aiMode: isGeminiConfigured() ? 'gemini_live' : 'local_assistant',
    });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const sess = req.session!;
    const cleanEmail = sess.email.toLowerCase();

    let user =
      state.players.find((p) => p.id === sess.userId) ||
      state.players.find((p) => p.email.toLowerCase() === cleanEmail);

    // Re-resolve authoritative RBAC role so changes in SUPER_ADMIN_EMAILS or staff take effect immediately
    const activeStaffRecord = state.staff.find(
      (s) => s.active && s.email.toLowerCase() === cleanEmail
    );
    const resolvedRole: UserRole = SUPER_ADMIN_EMAILS.has(cleanEmail)
      ? 'super_admin'
      : activeStaffRecord
      ? activeStaffRecord.role
      : user?.role ?? sess.role;
    const resolvedTenantId: string | null =
      resolvedRole === 'super_admin' || resolvedRole === 'player'
        ? null
        : activeStaffRecord?.tenantId ?? user?.tenantId ?? sess.tenantId ?? null;

    // Auto-rehydrate user if signed session cookie is valid (e.g. after memory_fallback restart)
    if (!user) {
      user = {
        id: sess.userId,
        googleId: `restored-${sess.userId}`,
        email: cleanEmail,
        name: cleanEmail.split('@')[0],
        phoneWa: '',
        avatarUrl: '',
        role: resolvedRole,
        tenantId: resolvedTenantId,
        createdAt: new Date().toISOString(),
      };
      state.players.push(user);
      await dbEngine.commit();
    } else if (user.role !== resolvedRole || user.tenantId !== resolvedTenantId) {
      user.role = resolvedRole;
      user.tenantId = resolvedTenantId;
      await dbEngine.commit();
    }

    const freshToken = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    });
    setSessionCookie(req, res, freshToken);
    res.json({ user: sanitizeUser(user), token: freshToken });
  });

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    const { idToken, email, name, phoneWa, roleOverride, tenantId } = req.body ?? {};

    let verifiedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    let verifiedName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
    let verifiedGoogleId = `google-${crypto.randomUUID().slice(0, 12)}`;
    let verifiedAvatar = '';

    // Production Google ID Token Verification (PRD §3.6)
    if (GOOGLE_CLIENT_ID && (!idToken || typeof idToken !== 'string' || idToken.trim().length <= 20)) {
      res.status(401).json({ error: 'Autentikasi wajib menggunakan tombol Login Google resmi.' });
      return;
    }

    if (typeof idToken === 'string' && idToken.trim().length > 20) {
      try {
        const gRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken.trim())}`
        );
        if (!gRes.ok) {
          res.status(401).json({ error: 'Google ID Token tidak valid atau kedaluwarsa.' });
          return;
        }
        const gData = (await gRes.json()) as {
          email?: string;
          email_verified?: string;
          name?: string;
          sub?: string;
          picture?: string;
          aud?: string;
        };
        if (GOOGLE_CLIENT_ID && gData.aud !== GOOGLE_CLIENT_ID) {
          res.status(401).json({ error: 'Google Client ID tidak cocok.' });
          return;
        }
        if (!gData.email || gData.email_verified !== 'true') {
          res.status(401).json({ error: 'Email akun Google belum terverifikasi.' });
          return;
        }
        verifiedEmail = gData.email.toLowerCase();
        verifiedName = (gData.name || verifiedEmail.split('@')[0]).slice(0, 80);
        verifiedGoogleId = gData.sub || verifiedGoogleId;
        verifiedAvatar = gData.picture || '';
      } catch {
        res.status(502).json({ error: 'Gagal memverifikasi token ke Google OAuth.' });
        return;
      }
    }

    if (!verifiedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(verifiedEmail)) {
      res.status(400).json({ error: 'Alamat email Google (Gmail) tidak valid.' });
      return;
    }

    const cleanEmail = verifiedEmail;
    const cleanName = verifiedName || cleanEmail.split('@')[0];
    const cleanPhone = typeof phoneWa === 'string' ? normalizePhone(phoneWa) : '';

    const state = dbEngine.getState();
    let user = state.players.find((p) => p.email.toLowerCase() === cleanEmail);

    // Resolve authoritative RBAC role across all 4 tiers (Super Admin -> Tenant Staff -> Player)
    const activeStaffRecord = state.staff.find(
      (s) => s.active && s.email.toLowerCase() === cleanEmail
    );
    const resolvedRole: UserRole = SUPER_ADMIN_EMAILS.has(cleanEmail)
      ? 'super_admin'
      : activeStaffRecord
      ? activeStaffRecord.role
      : user?.role && user.role !== 'player'
      ? user.role
      : !REQUIRE_STRICT_RBAC &&
        !GOOGLE_CLIENT_ID &&
        (roleOverride === 'owner' ||
          roleOverride === 'cashier' ||
          roleOverride === 'super_admin')
      ? roleOverride
      : 'player';

    const resolvedTenantId: string | null =
      resolvedRole === 'super_admin' || resolvedRole === 'player'
        ? null
        : activeStaffRecord?.tenantId ??
          user?.tenantId ??
          (typeof tenantId === 'string' ? tenantId : 't-senayan');

    const isNewGoogleUser = !user;
    if (!user) {
      user = {
        id: generateId('p'),
        googleId: verifiedGoogleId,
        email: cleanEmail,
        name: cleanName,
        phoneWa: cleanPhone,
        avatarUrl: verifiedAvatar,
        role: resolvedRole,
        tenantId: resolvedTenantId,
        createdAt: new Date().toISOString(),
      };
      state.players.push(user);
    } else {
      user.role = resolvedRole;
      user.tenantId = resolvedTenantId;
      if (verifiedAvatar && !user.avatarUrl) user.avatarUrl = verifiedAvatar;
      if (cleanPhone && !user.phoneWa) {
        user.phoneWa = cleanPhone;
      }
    }

    // PRD 3.6: Auto-link historical walk-in bookings matching registered WhatsApp
    if (user.phoneWa) {
      const normalized = normalizePhone(user.phoneWa);
      for (const b of state.bookings) {
        if (!b.playerId && normalizePhone(b.customerPhone) === normalized) {
          b.playerId = user.id;
        }
      }
    }

    await dbEngine.commit();
    if (isNewGoogleUser) {
      await notifySuperAdminNewRegistration({
        registrationType: 'user_google',
        name: user.name,
        email: user.email,
        phoneWa: user.phoneWa || null,
        role: user.role,
        registeredAtIso: user.createdAt,
      });
    }
    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    });
    setSessionCookie(req, res, token);
    res.json({ token, user: sanitizeUser(user) });
  });

  // Manual Register with Email & Password (supports all RBAC roles automatically)
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const { name, email, password, phoneWa } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
    const rawPassword = typeof password === 'string' ? password : '';
    const cleanPhone = typeof phoneWa === 'string' ? normalizePhone(phoneWa) : '';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Alamat email tidak valid.' });
      return;
    }
    if (rawPassword.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const state = dbEngine.getState();
    let user = state.players.find((p) => p.email.toLowerCase() === cleanEmail);

    // Security Audit Fix: prevent public password registration from hijacking an existing Google/password account or Super Admin
    if (SUPER_ADMIN_EMAILS.has(cleanEmail)) {
      res.status(403).json({
        error: 'Email administrator hanya dapat masuk melalui Google Sign-In terverifikasi.',
      });
      return;
    }
    if (user && !user.googleId.startsWith('pending-')) {
      res.status(409).json({
        error: 'Email ini sudah terdaftar. Silakan masuk menggunakan Google atau password Anda.',
      });
      return;
    }

    const activeStaffRecord = state.staff.find(
      (s) => s.active && s.email.toLowerCase() === cleanEmail
    );
    const resolvedRole: UserRole = activeStaffRecord
      ? activeStaffRecord.role
      : user?.role && user.role !== 'player'
      ? user.role
      : 'player';
    const resolvedTenantId: string | null =
      resolvedRole === 'player'
        ? null
        : activeStaffRecord?.tenantId ?? user?.tenantId ?? null;

    const passwordHash = hashPassword(rawPassword);

    if (user) {
      user.name = cleanName || user.name;
      user.passwordHash = passwordHash;
      user.role = resolvedRole;
      user.tenantId = resolvedTenantId;
      if (cleanPhone) user.phoneWa = cleanPhone;
    } else {
      user = {
        id: generateId('p'),
        googleId: `local-${crypto.randomUUID().slice(0, 12)}`,
        email: cleanEmail,
        name: cleanName,
        phoneWa: cleanPhone,
        avatarUrl: '',
        role: resolvedRole,
        tenantId: resolvedTenantId,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      state.players.push(user);
    }

    // Auto-link historical walk-in bookings matching registered WhatsApp
    if (user.phoneWa) {
      const normalized = normalizePhone(user.phoneWa);
      for (const b of state.bookings) {
        if (!b.playerId && normalizePhone(b.customerPhone) === normalized) {
          b.playerId = user.id;
        }
      }
    }

    await dbEngine.commit();
    await notifySuperAdminNewRegistration({
      registrationType: 'user_email',
      name: user.name,
      email: user.email,
      phoneWa: user.phoneWa || null,
      role: user.role,
      registeredAtIso: user.createdAt,
    });
    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    });
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: sanitizeUser(user) });
  });

  // Manual Login with Email & Password
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    if (!cleanEmail || !rawPassword) {
      res.status(400).json({ error: 'Email dan password wajib diisi.' });
      return;
    }

    const state = dbEngine.getState();
    const user = state.players.find((p) => p.email.toLowerCase() === cleanEmail);
    if (!user) {
      const staffWithoutAccount = state.staff.find(
        (s) => s.active && s.email.toLowerCase() === cleanEmail
      );
      if (staffWithoutAccount) {
        res.status(401).json({
          error:
            'Akun staf ini belum memiliki password di database. Minta Owner GOR mengatur password di menu Staf & Shift, atau masuk dengan Google.',
        });
        return;
      }
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }
    if (!user.passwordHash) {
      res.status(401).json({
        error:
          'Akun ini belum memiliki password (terdaftar lewat Google/Staff). Masuk dengan Google atau klik tab Daftar untuk membuat password.',
      });
      return;
    }
    if (!verifyPassword(rawPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    // Refresh authoritative RBAC role
    const activeStaffRecord = state.staff.find(
      (s) => s.active && s.email.toLowerCase() === cleanEmail
    );
    const prevRole = user.role;
    const prevTenantId = user.tenantId;
    user.role = SUPER_ADMIN_EMAILS.has(cleanEmail)
      ? 'super_admin'
      : activeStaffRecord
      ? activeStaffRecord.role
      : user.role;
    user.tenantId =
      user.role === 'super_admin' || user.role === 'player'
        ? null
        : activeStaffRecord?.tenantId ?? user.tenantId;

    if (user.role !== prevRole || user.tenantId !== prevTenantId) {
      await dbEngine.commit();
    }
    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    });
    setSessionCookie(req, res, token);
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const user = state.players.find((p) => p.id === req.session!.userId);
    if (!user) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    const { name, phoneWa } = req.body ?? {};
    if (typeof name === 'string' && name.trim().length > 0) {
      user.name = name.trim().slice(0, 80);
    }
    if (typeof phoneWa === 'string') {
      const normalized = normalizePhone(phoneWa);
      if (normalized.length < 9) {
        res.status(400).json({ error: 'Nomor WhatsApp minimal 9 digit.' });
        return;
      }
      user.phoneWa = normalized;
      // Auto-link any walk-in bookings with same WhatsApp number
      for (const b of state.bookings) {
        if (!b.playerId && normalizePhone(b.customerPhone) === normalized) {
          b.playerId = user.id;
        }
      }
    }
    await dbEngine.commit();
    res.json({ user });
  });

  // =========================================================================
  // 2. PUBLIC LANDING PAGE (Geolocation, Live Status, Zero-Friction Public Link)
  // =========================================================================

  app.get('/api/public/plans', (_req: Request, res: Response) => {
    res.json({ plans: dbEngine.getState().plans });
  });

  // Automatic server-side geolocation fallback (Vercel/Cloudflare headers)
  app.get('/api/public/location', (req: Request, res: Response) => {
    const location = detectLocationFromRequest(req);
    res.json({ location });
  });

  // Public AI Chat Assistant (strictly scoped to court availability/schedule, court info, and nearest-court tracking)
  const aiRateLimitMap = new Map<string, { count: number; resetAt: number }>();
  app.post('/api/public/ai-chat', async (req: Request, res: Response) => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'unknown';
    const now = Date.now();
    const bucket = aiRateLimitMap.get(ip);
    if (bucket && bucket.resetAt > now) {
      if (bucket.count >= 30) {
        res
          .status(429)
          .json({ error: 'Terlalu banyak permintaan chat. Silakan coba lagi dalam 1 menit.' });
        return;
      }
      bucket.count += 1;
    } else {
      aiRateLimitMap.set(ip, { count: 1, resetAt: now + 60_000 });
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }
    if (message.length > 600) {
      res.status(400).json({ error: 'Pesan terlalu panjang (maksimal 600 karakter).' });
      return;
    }

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history: ChatHistoryItem[] = rawHistory
      .filter(
        (h: unknown): h is ChatHistoryItem =>
          Boolean(h) &&
          typeof h === 'object' &&
          ((h as ChatHistoryItem).role === 'user' ||
            (h as ChatHistoryItem).role === 'assistant') &&
          typeof (h as ChatHistoryItem).content === 'string'
      )
      .slice(-8)
      .map((h: ChatHistoryItem) => ({
        role: h.role,
        content: h.content.slice(0, 600),
      }));

    const clientLocation =
      req.body?.location && typeof req.body.location === 'object'
        ? {
            lat:
              req.body.location.lat !== undefined && req.body.location.lat !== null
                ? Number(req.body.location.lat)
                : null,
            lng:
              req.body.location.lng !== undefined && req.body.location.lng !== null
                ? Number(req.body.location.lng)
                : null,
            city:
              typeof req.body.location.city === 'string'
                ? req.body.location.city
                : null,
            source:
              typeof req.body.location.source === 'string'
                ? req.body.location.source
                : null,
          }
        : null;

    const activeTenantSlug =
      typeof req.body?.activeTenantSlug === 'string'
        ? req.body.activeTenantSlug
        : null;
    const preferredDate =
      typeof req.body?.date === 'string' ? req.body.date : null;

    try {
      const result = await handlePublicAiChat({
        req,
        message,
        history,
        clientLocation,
        activeTenantSlug,
        preferredDate,
        state: dbEngine.getState(),
        hasSlotConflict,
      });
      res.json(result);
    } catch (err) {
      console.error('[POST /api/public/ai-chat] Error:', err);
      res.status(500).json({
        error: 'Asisten AI sedang sibuk. Silakan coba beberapa saat lagi.',
      });
    }
  });

  app.get('/api/public/tenants', (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const lat = req.query.lat ? Number(req.query.lat) : null;
    const lng = req.query.lng ? Number(req.query.lng) : null;
    const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const floor = typeof req.query.floor === 'string' ? req.query.floor : 'all';
    const availableOnly = req.query.availableOnly === 'true';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'nearest';

    const today = getTodayIsoDate();
    const currentHour = Math.min(Math.max(new Date().getHours(), 8), 21);

    let cards: PublicTenantCard[] = state.tenants
      .filter((t) => t.isActive)
      .map((tenant) => {
        const tenantCourts = state.courts.filter(
          (c) => c.tenantId === tenant.id && c.status === 'active'
        );
        const tenantRules = state.pricingRules.filter((r) => r.tenantId === tenant.id);
        const lowestHourlyRate =
          tenantRules.length > 0
            ? Math.min(...tenantRules.map((r) => r.hourlyRate))
            : 50000;
        const floorTypes = Array.from(
          new Set(tenantCourts.map((c) => c.floorType))
        ) as FloorType[];

        const availableNowCount = tenantCourts.filter(
          (c) =>
            !hasSlotConflict(
              state.bookings,
              c.id,
              today,
              currentHour,
              currentHour + 1
            )
        ).length;

        let nextAvailableHour: number | null = null;
        if (availableNowCount === 0) {
          for (let h = currentHour + 1; h < tenant.closeHour; h++) {
            const anyFree = tenantCourts.some(
              (c) => !hasSlotConflict(state.bookings, c.id, today, h, h + 1)
            );
            if (anyFree) {
              nextAvailableHour = h;
              break;
            }
          }
        }

        const distanceKm =
          lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng)
            ? calculateDistanceKm(lat, lng, tenant.latitude, tenant.longitude)
            : null;

        const plan = state.plans.find((p) => p.id === tenant.subscriptionPlanId);

        return {
          tenant,
          planName: plan?.name ?? 'Starter',
          totalCourts: tenantCourts.length,
          availableNowCount,
          nextAvailableHour,
          lowestHourlyRate,
          floorTypes,
          distanceKm,
        };
      });

    if (city && city !== 'all') {
      cards = cards.filter((c) => c.tenant.city.toLowerCase() === city);
    }
    if (q) {
      cards = cards.filter(
        (c) =>
          c.tenant.name.toLowerCase().includes(q) ||
          c.tenant.city.toLowerCase().includes(q) ||
          c.tenant.address.toLowerCase().includes(q)
      );
    }
    if (floor && floor !== 'all') {
      cards = cards.filter((c) => c.floorTypes.includes(floor as FloorType));
    }
    if (availableOnly) {
      cards = cards.filter((c) => c.availableNowCount > 0);
    }

    if (sortBy === 'lowest_price') {
      cards.sort((a, b) => a.lowestHourlyRate - b.lowestHourlyRate);
    } else if (sortBy === 'most_available') {
      cards.sort((a, b) => b.availableNowCount - a.availableNowCount);
    } else {
      cards.sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        return b.availableNowCount - a.availableNowCount;
      });
    }

    const cities = Array.from(new Set(state.tenants.map((t) => t.city))).sort((a, b) =>
      a.localeCompare(b, 'id', { sensitivity: 'base' })
    );
    res.json({ tenants: cards, cities });
  });

  // Zero-Friction Public GOR Schedule (Privacy-safe: never leaks customer name or WA)
  app.get('/api/public/tenants/:slug/schedule', (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.slug === req.params.slug);
    if (!tenant) {
      res.status(404).json({ error: 'GOR tidak ditemukan.' });
      return;
    }
    const date =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : getTodayIsoDate();

    const courts = state.courts.filter((c) => c.tenantId === tenant.id);
    const rules = state.pricingRules.filter((r) => r.tenantId === tenant.id);
    const vouchers = state.vouchers.filter(
      (v) => v.tenantId === tenant.id && v.isActive
    );
    const paymentSettings = state.paymentSettings.find(
      (ps) => ps.tenantId === tenant.id
    );

    const occupiedSlots = state.bookings
      .filter(
        (b) =>
          b.tenantId === tenant.id &&
          b.date === date &&
          b.status !== 'cancelled' &&
          !(
            b.status === 'pending_payment' &&
            b.holdExpiresAt &&
            new Date(b.holdExpiresAt).getTime() < Date.now()
          )
      )
      .map((b) => ({
        id: b.id,
        courtId: b.courtId,
        startHour: b.startHour,
        endHour: b.endHour,
        bookingType: b.bookingType,
        status: b.status,
        // Privacy strict: only show "Terisi" or Mabar seat availability, never customer PII
        publicLabel:
          b.bookingType === 'mabar'
            ? `Sesi Mabar (${b.mabarParticipants.length}/${b.mabarQuota ?? 8})`
            : 'Terisi',
        mabarQuota: b.mabarQuota,
        mabarJoined: b.mabarParticipants.length,
        mabarFeePerPerson: b.mabarFeePerPerson,
      }));

    res.json({
      tenant,
      date,
      courts,
      pricingRules: rules,
      vouchers,
      paymentSettings: paymentSettings
        ? {
            manualEnabled: paymentSettings.manualEnabled,
            bankAccounts: paymentSettings.bankAccounts,
            staticQrisEnabled: paymentSettings.staticQrisEnabled,
            staticQrisUrl: paymentSettings.staticQrisUrl ?? null,
            pgEnabled: paymentSettings.pgEnabled,
            convenienceFee: paymentSettings.convenienceFee,
          }
        : null,
      occupiedSlots,
    });
  });

  // Dynamic Price Quote + Voucher & Stamp Loyalty Preview
  app.post('/api/public/quote', optionalAuth, (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const {
      tenantId,
      courtId,
      date,
      startHour,
      endHour,
      customerType,
      voucherCode,
      paymentMethod,
    } = req.body ?? {};

    const tenant = state.tenants.find((t) => t.id === tenantId);
    const court = state.courts.find((c) => c.id === courtId && c.tenantId === tenantId);
    if (!tenant || !court) {
      res.status(404).json({ error: 'Lapangan tidak ditemukan.' });
      return;
    }

    const sHour = Number(startHour);
    const eHour = Number(endHour);
    if (
      !Number.isInteger(sHour) ||
      !Number.isInteger(eHour) ||
      eHour <= sHour ||
      sHour < tenant.openHour ||
      eHour > tenant.closeHour
    ) {
      res.status(400).json({ error: 'Rentang jam sewa tidak valid.' });
      return;
    }

    const dateStr =
      typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : getTodayIsoDate();

    const rules = state.pricingRules.filter((r) => r.tenantId === tenant.id);
    const { baseAmount, breakdown } = calculateDynamicPricing({
      rules,
      floorType: court.floorType,
      date: dateStr,
      startHour: sHour,
      endHour: eHour,
      customerType: customerType === 'member' ? 'member' : 'umum',
    });

    // Stamp loyalty evaluation for authenticated player
    let completedVisits = 0;
    if (req.session?.userId) {
      completedVisits = state.bookings.filter(
        (b) =>
          b.tenantId === tenant.id &&
          b.playerId === req.session!.userId &&
          b.status === 'paid'
      ).length;
    }
    const eligibleForReward =
      completedVisits > 0 &&
      completedVisits % tenant.loyaltyTargetVisits === 0;
    const loyaltyDiscount = eligibleForReward ? tenant.loyaltyRewardAmount : 0;

    // Voucher validation
    let voucherDiscount = 0;
    let voucherMessage: string | undefined;
    if (typeof voucherCode === 'string' && voucherCode.trim().length > 0) {
      const code = voucherCode.trim().toUpperCase();
      const voucher = state.vouchers.find(
        (v) => v.tenantId === tenant.id && v.code.toUpperCase() === code && v.isActive
      );
      if (!voucher) {
        voucherMessage = `Kode voucher "${code}" tidak ditemukan atau tidak aktif.`;
      } else {
        const hours = eHour - sHour;
        const isWknd = isWeekendDate(dateStr);
        const dayOk =
          voucher.validDays === 'all' ||
          (voucher.validDays === 'weekday' && !isWknd) ||
          (voucher.validDays === 'weekend' && isWknd);
        const hourOk =
          sHour >= voucher.validStartHour && eHour <= voucher.validEndHour;
        const usedCount = req.session?.userId
          ? state.voucherRedemptions.filter(
              (r) =>
                r.voucherId === voucher.id && r.playerId === req.session!.userId
            ).length
          : 0;

        if (hours < voucher.minHours) {
          voucherMessage = `Voucher ${code} memerlukan minimal ${voucher.minHours} jam bermain.`;
        } else if (!dayOk) {
          voucherMessage = `Voucher ${code} hanya berlaku pada hari ${voucher.validDays === 'weekday' ? 'Senin–Jumat' : 'Sabtu–Minggu'}.`;
        } else if (!hourOk) {
          voucherMessage = `Voucher ${code} berlaku untuk jam ${String(voucher.validStartHour).padStart(2, '0')}:00–${String(voucher.validEndHour).padStart(2, '0')}:00.`;
        } else if (usedCount >= voucher.maxUsagePerPlayer) {
          voucherMessage = `Batas pemakaian voucher ${code} untuk akun Google Anda sudah tercapai.`;
        } else {
          voucherDiscount =
            voucher.discountType === 'percent'
              ? Math.round((baseAmount * voucher.discountValue) / 100)
              : Math.min(voucher.discountValue, baseAmount);
          voucherMessage = `Voucher ${code} diterapkan (-Rp${voucherDiscount.toLocaleString('id-ID')}).`;
        }
      }
    }

    const totalDiscount = Math.min(baseAmount, voucherDiscount + loyaltyDiscount);
    const ps = state.paymentSettings.find((p) => p.tenantId === tenant.id);
    const convenienceFee = isPgPaymentMethod(paymentMethod)
      ? (ps?.convenienceFee ?? 2500)
      : 0;
    const finalAmount = Math.max(0, baseAmount - totalDiscount) + convenienceFee;

    res.json({
      baseAmount,
      breakdown,
      voucherDiscount,
      loyaltyDiscount,
      totalDiscount,
      convenienceFee,
      finalAmount,
      loyaltyProgress: {
        completedVisits,
        targetVisits: tenant.loyaltyTargetVisits,
        eligibleForReward,
        rewardAmount: tenant.loyaltyRewardAmount,
      },
      voucherMessage,
    });
  });

  // =========================================================================
  // 3. PLAYER BOOKING, MABAR JOIN, PROOF UPLOAD, HISTORY & VOUCHER WALLET
  // =========================================================================

  app.post('/api/bookings/online', requireAuth, async (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const player = state.players.find((p) => p.id === req.session!.userId);
    if (!player) {
      res.status(401).json({ error: 'Akun pemain tidak valid.' });
      return;
    }

    const {
      tenantId,
      courtId,
      date,
      startHour,
      endHour,
      phoneWa,
      voucherCode,
      paymentMethod,
    } = req.body ?? {};

    const tenant = state.tenants.find((t) => t.id === tenantId);
    const court = state.courts.find(
      (c) => c.id === courtId && c.tenantId === tenantId && c.status === 'active'
    );
    if (!tenant || !court) {
      res.status(404).json({ error: 'Lapangan tidak tersedia.' });
      return;
    }

    const cleanWa = normalizePhone(
      typeof phoneWa === 'string' && phoneWa.trim() ? phoneWa : player.phoneWa
    );
    if (cleanWa.length < 9) {
      res.status(400).json({ error: 'Masukkan nomor WhatsApp aktif Anda terlebih dahulu.' });
      return;
    }
    if (!player.phoneWa) {
      player.phoneWa = cleanWa;
    }

    const dateStr =
      typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : getTodayIsoDate();
    const sHour = Number(startHour);
    const eHour = Number(endHour);
    if (
      !Number.isInteger(sHour) ||
      !Number.isInteger(eHour) ||
      eHour <= sHour ||
      sHour < tenant.openHour ||
      eHour > tenant.closeHour
    ) {
      res.status(400).json({ error: 'Jam booking tidak valid.' });
      return;
    }

    if (hasSlotConflict(state.bookings, court.id, dateStr, sHour, eHour)) {
      res.status(409).json({ error: 'Slot jam tersebut baru saja terisi. Pilih jam lain.' });
      return;
    }

    const rules = state.pricingRules.filter((r) => r.tenantId === tenant.id);
    const { baseAmount } = calculateDynamicPricing({
      rules,
      floorType: court.floorType,
      date: dateStr,
      startHour: sHour,
      endHour: eHour,
      customerType: 'umum',
    });

    const completedVisits = state.bookings.filter(
      (b) =>
        b.tenantId === tenant.id &&
        b.playerId === player.id &&
        b.status === 'paid'
    ).length;
    const loyaltyDiscount =
      completedVisits > 0 && completedVisits % tenant.loyaltyTargetVisits === 0
        ? tenant.loyaltyRewardAmount
        : 0;

    let appliedVoucherId: string | null = null;
    let appliedVoucherCode: string | null = null;
    let voucherDiscount = 0;

    if (typeof voucherCode === 'string' && voucherCode.trim()) {
      const code = voucherCode.trim().toUpperCase();
      const v = state.vouchers.find(
        (item) =>
          item.tenantId === tenant.id &&
          item.code.toUpperCase() === code &&
          item.isActive
      );
      if (v) {
        const usedCount = state.voucherRedemptions.filter(
          (r) => r.voucherId === v.id && r.playerId === player.id
        ).length;
        const isWknd = isWeekendDate(dateStr);
        const dayOk =
          v.validDays === 'all' ||
          (v.validDays === 'weekday' && !isWknd) ||
          (v.validDays === 'weekend' && isWknd);
        if (
          eHour - sHour >= v.minHours &&
          dayOk &&
          sHour >= v.validStartHour &&
          eHour <= v.validEndHour &&
          usedCount < v.maxUsagePerPlayer
        ) {
          voucherDiscount =
            v.discountType === 'percent'
              ? Math.round((baseAmount * v.discountValue) / 100)
              : Math.min(v.discountValue, baseAmount);
          appliedVoucherId = v.id;
          appliedVoucherCode = v.code;
        }
      }
    }

    const totalDiscount = Math.min(baseAmount, voucherDiscount + loyaltyDiscount);
    const method: PaymentMethod =
      paymentMethod === 'pg_qris' ||
      paymentMethod === 'pg_ewallet' ||
      paymentMethod === 'pg_va' ||
      paymentMethod === 'static_qris' ||
      paymentMethod === 'manual_transfer'
        ? paymentMethod
        : 'manual_transfer';

    const ps = state.paymentSettings.find((p) => p.tenantId === tenant.id);
    const isPgQris = isPgPaymentMethod(method);
    const convenienceFee = isPgQris ? (ps?.convenienceFee ?? 2500) : 0;
    const totalAmount = Math.max(0, baseAmount - totalDiscount) + convenienceFee;

    const bookingId = generateId('bk');
    const holdExpiresAt = new Date(Date.now() + 20 * 60_000).toISOString();
    let pgQris: {
      provider: 'mayar.id' | 'xendit';
      mode: 'live' | 'simulation';
      referenceId: string;
      qrString: string;
      paymentUrl: string;
      expiresAt: string;
      amount: number;
    } | null = null;

    // PRD §5 Mode B: Mayar.id Dynamic QRIS Adapter (Live when MAYAR_API_KEY is set, otherwise Realistic Simulation)
    if (isPgQris && ps) {
      if (MAYAR_API_KEY) {
        try {
          const mRes = await fetch(`${MAYAR_BASE_URL}/payment/create`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${MAYAR_API_KEY}`,
            },
            body: JSON.stringify({
              name: `${tenant.name} - ${court.name}`,
              email: player.email,
              amount: totalAmount,
              mobile: cleanWa,
              description: `Booking ${court.name} (${dateStr} ${sHour}:00-${eHour}:00)`,
              expiredAt: holdExpiresAt,
              extraData: { bookingId, tenantId: tenant.id },
            }),
          });
          if (mRes.ok) {
            const mData = (await mRes.json()) as {
              data?: { id?: string; link?: string; qrString?: string };
            };
            pgQris = {
              provider: 'mayar.id',
              mode: 'live',
              referenceId: mData.data?.id || `MYR-${bookingId.toUpperCase()}`,
              qrString:
                mData.data?.qrString ||
                `00020101021226670016ID.CO.MAYAR.WWW0215${bookingId}5303360540${totalAmount}5802ID6304MYR1`,
              paymentUrl: mData.data?.link || `https://mayar.id/pay/${bookingId}`,
              expiresAt: holdExpiresAt,
              amount: totalAmount,
            };
          }
        } catch (err) {
          console.error('[Mayar.id Create Payment Error]', err instanceof Error ? err.message : err);
        }
      } else if (XENDIT_SECRET_KEY) {
        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            Authorization: `Basic ${Buffer.from(`${XENDIT_SECRET_KEY}:`).toString('base64')}`,
            'api-version': '2022-07-31',
          };
          if (ps.pgSubaccountId) {
            headers['for-user-id'] = ps.pgSubaccountId;
          }
          const xRes = await fetch('https://api.xendit.co/qr_codes', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              reference_id: bookingId,
              type: 'DYNAMIC',
              currency: 'IDR',
              amount: totalAmount,
              expires_at: holdExpiresAt,
            }),
          });
          if (xRes.ok) {
            const xData = (await xRes.json()) as { qr_string?: string; reference_id?: string };
            if (xData.qr_string) {
              pgQris = {
                provider: 'xendit',
                mode: 'live',
                referenceId: xData.reference_id || bookingId,
                qrString: xData.qr_string,
                paymentUrl: '',
                expiresAt: holdExpiresAt,
                amount: totalAmount,
              };
            }
          }
        } catch (err) {
          console.error('[Xendit QRIS Create Error]', err instanceof Error ? err.message : err);
        }
      }

      // Realistic Mayar.id Sandbox Simulation (stays waiting_confirmation until Mayar webhook fires)
      if (!pgQris) {
        const cleanMerchant = tenant.name.replace(/[^A-Za-z0-9 ]/g, '').slice(0, 15).toUpperCase();
        pgQris = {
          provider: 'mayar.id',
          mode: 'simulation',
          referenceId: `MYR-QRIS-${bookingId.toUpperCase()}`,
          qrString: `00020101021226670016ID.CO.MAYAR.WWW01189360091430000001230215${bookingId.toUpperCase()}0303UMI51440014ID.CO.QRIS.WWW0215ID10253900000010303UMI520479975303360540${totalAmount}5802ID5915${cleanMerchant}6007JAKARTA6304MYR1`,
          paymentUrl: `https://mayar.id/simulasi/qris/${bookingId}`,
          expiresAt: holdExpiresAt,
          amount: totalAmount,
        };
      }
    }

    const booking: Booking = {
      id: bookingId,
      tenantId: tenant.id,
      courtId: court.id,
      playerId: player.id,
      recurringId: null,
      voucherId: appliedVoucherId,
      voucherCode: appliedVoucherCode,
      discountAmount: totalDiscount,
      bookingType: 'regular',
      date: dateStr,
      startHour: sHour,
      endHour: eHour,
      customerName: player.name,
      customerPhone: cleanWa,
      baseAmount,
      posAmount: 0,
      convenienceFee,
      totalAmount,
      paidAmount: 0,
      status: 'waiting_confirmation',
      paymentMethod: method,
      proofUrl: null,
      holdExpiresAt,
      mabarQuota: null,
      mabarFeePerPerson: null,
      mabarParticipants: [],
      openBillItems: [],
      createdAt: new Date().toISOString(),
    };

    state.bookings.unshift(booking);

    if (appliedVoucherId) {
      state.voucherRedemptions.push({
        id: generateId('vr'),
        voucherId: appliedVoucherId,
        playerId: player.id,
        bookingId,
        usedAt: new Date().toISOString(),
      });
    }

    await dbEngine.commit();
    res.status(201).json({ booking, pgQris });
  });

  // Join Open Play Mabar Session
  app.post('/api/bookings/:id/mabar-join', requireAuth, async (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const booking = state.bookings.find((b) => b.id === req.params.id);
    if (!booking || booking.bookingType !== 'mabar') {
      res.status(404).json({ error: 'Sesi Mabar tidak ditemukan.' });
      return;
    }
    const player = state.players.find((p) => p.id === req.session!.userId);
    if (!player) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    const quota = booking.mabarQuota ?? 8;
    if (booking.mabarParticipants.length >= quota) {
      res.status(400).json({ error: 'Kuota sesi Mabar sudah penuh.' });
      return;
    }
    const already = booking.mabarParticipants.some(
      (mp) => mp.phone && player.phoneWa && normalizePhone(mp.phone) === normalizePhone(player.phoneWa)
    );
    if (already) {
      res.status(400).json({ error: 'Anda sudah terdaftar di sesi Mabar ini.' });
      return;
    }

    booking.mabarParticipants.push({
      id: generateId('mp'),
      name: player.name,
      phone: player.phoneWa || req.body?.phoneWa || '08120000000',
      paid: Boolean(req.body?.paidNow),
    });

    if (req.body?.paidNow && booking.mabarFeePerPerson) {
      booking.paidAmount += booking.mabarFeePerPerson;
      if (booking.paidAmount >= booking.totalAmount) {
        booking.status = 'paid';
      }
    }

    await dbEngine.commit();
    res.json({ booking });
  });

  // Upload payment proof (Player own booking)
  app.post('/api/bookings/:id/proof', requireAuth, async (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const booking = state.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (
      booking.playerId !== req.session!.userId &&
      req.session!.role === 'player'
    ) {
      res.status(403).json({ error: 'Anda hanya dapat mengunggah bukti untuk pesanan sendiri.' });
      return;
    }
    const { proofUrl } = req.body ?? {};
    if (typeof proofUrl !== 'string' || !isSafeImageUrl(proofUrl)) {
      res.status(400).json({ error: 'Format gambar bukti transfer tidak valid.' });
      return;
    }
    booking.proofUrl = proofUrl;
    booking.status = 'waiting_confirmation';
    await dbEngine.commit();
    res.json({ booking });
  });

  // Player Dashboard: Active orders, full play history (+POS bills), voucher wallet & stamp progress
  app.get('/api/player/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const player = state.players.find((p) => p.id === req.session!.userId);
    if (!player) {
      res.status(404).json({ error: 'Akun pemain tidak ditemukan.' });
      return;
    }

    const myBookings = state.bookings
      .filter((b) => b.playerId === player.id)
      .map((b) => {
        const tenant = state.tenants.find((t) => t.id === b.tenantId);
        const court = state.courts.find((c) => c.id === b.courtId);
        const ps = state.paymentSettings.find((p) => p.tenantId === b.tenantId);
        return {
          ...b,
          tenantName: tenant?.name ?? 'GOR',
          tenantSlug: tenant?.slug ?? '',
          tenantWhatsapp: tenant?.whatsappNumber ?? '',
          courtName: court?.name ?? 'Lapangan',
          bankAccounts: ps?.bankAccounts ?? [],
        };
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

    const loyaltyByTenant = state.tenants.map((t) => {
      const paidVisits = state.bookings.filter(
        (b) =>
          b.tenantId === t.id &&
          b.playerId === player.id &&
          b.status === 'paid'
      ).length;
      return {
        tenantId: t.id,
        tenantName: t.name,
        tenantSlug: t.slug,
        paidVisits,
        targetVisits: t.loyaltyTargetVisits,
        rewardAmount: t.loyaltyRewardAmount,
        remainingForReward:
          t.loyaltyTargetVisits - (paidVisits % t.loyaltyTargetVisits),
        readyToClaim:
          paidVisits > 0 && paidVisits % t.loyaltyTargetVisits === 0,
      };
    });

    const walletVouchers = state.vouchers
      .filter((v) => v.isActive)
      .map((v) => {
        const tenant = state.tenants.find((t) => t.id === v.tenantId);
        const usedByMe = state.voucherRedemptions.filter(
          (r) => r.voucherId === v.id && r.playerId === player.id
        ).length;
        return {
          ...v,
          tenantName: tenant?.name ?? 'GOR',
          tenantSlug: tenant?.slug ?? '',
          usedByMe,
          remainingQuota: Math.max(0, v.maxUsagePerPlayer - usedByMe),
        };
      });

    res.json({
      player,
      bookings: myBookings,
      loyaltyByTenant,
      walletVouchers,
    });
  });

  // =========================================================================
  // 4. TENANT WORKSPACE: 1-SCREEN MATRIX, WALK-IN, RECURRING, POS OPEN BILL
  // =========================================================================

  app.get('/api/tenants/:tenantId/workspace', requireTenantRole(['cashier', 'owner', 'super_admin'], 'cashier'), (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant GOR tidak ditemukan.' });
      return;
    }
    const date =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : getTodayIsoDate();

    const plan = state.plans.find((p) => p.id === tenant.subscriptionPlanId)!;
    const courts = state.courts.filter((c) => c.tenantId === tenant.id);
    const bookings = state.bookings.filter(
      (b) => b.tenantId === tenant.id && b.date === date && b.status !== 'cancelled'
    );
    const allTenantBookings = state.bookings.filter((b) => b.tenantId === tenant.id);
    const posItems = state.posItems.filter((i) => i.tenantId === tenant.id);
    const pricingRules = state.pricingRules.filter((r) => r.tenantId === tenant.id);
    const vouchers = state.vouchers.filter((v) => v.tenantId === tenant.id);
    const ads = state.tenantAds.filter((a) => a.tenantId === tenant.id);
    const screens = state.courtScreens.filter((s) => s.tenantId === tenant.id);
    const paymentSettings = state.paymentSettings.find(
      (p) => p.tenantId === tenant.id
    )!;
    const payouts = state.payouts.filter((p) => p.tenantId === tenant.id);
    const staff = state.staff.filter((s) => s.tenantId === tenant.id);
    const auditLogs = state.auditLogs.filter((l) => l.tenantId === tenant.id);

    // Tenant-isolated CRM Mini (PRD 2 & 3.6: Owner ONLY sees player history at their own GOR)
    const crmMap = new Map<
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
    for (const b of allTenantBookings) {
      if (b.status === 'cancelled') continue;
      const key = b.playerId || normalizePhone(b.customerPhone) || b.customerName;
      const linkedPlayer = b.playerId
        ? state.players.find((p) => p.id === b.playerId)
        : null;
      const prev = crmMap.get(key);
      if (!prev) {
        crmMap.set(key, {
          customerName: b.customerName,
          customerPhone: b.customerPhone,
          email: linkedPlayer?.email ?? null,
          visits: 1,
          totalSpent: b.totalAmount,
          lastPlayed: b.date,
        });
      } else {
        prev.visits += 1;
        prev.totalSpent += b.totalAmount;
        if (b.date > prev.lastPlayed) prev.lastPlayed = b.date;
      }
    }
    const loyalCustomers = Array.from(crmMap.values()).sort(
      (a, b) => b.visits - a.visits
    );

    const todayRevenue = bookings.reduce((sum, b) => sum + b.paidAmount, 0);
    const pendingConfirmations = allTenantBookings.filter(
      (b) => b.status === 'waiting_confirmation'
    );

    const shifts = (state.shifts || []).filter((s) => s.tenantId === tenant.id);
    const courtMap = new Map(courts.map((c) => [c.id, c.name]));
    const courtUsageHistory = [...allTenantBookings]
      .sort((a, b) => `${b.date} ${b.startHour}`.localeCompare(`${a.date} ${a.startHour}`))
      .slice(0, 40)
      .map((b) => ({
        id: b.id,
        courtId: b.courtId,
        courtName: courtMap.get(b.courtId) || b.courtId,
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

    res.json({
      tenant,
      plan,
      date,
      courts,
      bookings,
      courtUsageHistory,
      pendingConfirmations,
      posItems,
      stockMovements: (state.stockMovements || [])
        .filter((sm) => sm.tenantId === tenant.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 60),
      pricingRules,
      vouchers,
      ads,
      screens,
      paymentSettings,
      payouts,
      staff,
      shifts,
      auditLogs,
      loyalCustomers,
      metrics: {
        todayRevenue,
        todayBookingCount: bookings.length,
        activeCourtsCount: courts.filter((c) => c.status === 'active').length,
        waitingCount: pendingConfirmations.length,
      },
    });
  });

  // Kasir 3-Click Booking Input (Regular / Member Recurring / Mabar Open Play)
  app.post('/api/tenants/:tenantId/bookings', requireTenantRole(['cashier', 'owner', 'super_admin'], 'cashier'), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }

    const {
      courtId,
      date,
      startHour,
      endHour,
      bookingType,
      customerName,
      customerPhone,
      status,
      paidAmount,
      paymentMethod,
      mabarQuota,
      mabarFeePerPerson,
      recurringWeeks,
    } = req.body ?? {};

    const court = state.courts.find(
      (c) => c.id === courtId && c.tenantId === tenant.id
    );
    if (!court || court.status !== 'active') {
      res.status(400).json({ error: 'Lapangan tidak aktif atau tidak ditemukan.' });
      return;
    }

    const cleanName =
      typeof customerName === 'string' && customerName.trim()
        ? customerName.trim().slice(0, 80)
        : '';
    if (!cleanName) {
      res.status(400).json({ error: 'Nama penyewa / grup wajib diisi.' });
      return;
    }

    const dateStr =
      typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : getTodayIsoDate();
    const sHour = Number(startHour);
    const eHour = Number(endHour);
    if (
      !Number.isInteger(sHour) ||
      !Number.isInteger(eHour) ||
      eHour <= sHour ||
      sHour < tenant.openHour ||
      eHour > tenant.closeHour
    ) {
      res.status(400).json({ error: 'Rentang jam tidak valid.' });
      return;
    }

    if (hasSlotConflict(state.bookings, court.id, dateStr, sHour, eHour)) {
      res.status(409).json({ error: 'Slot waktu bentrok dengan jadwal lain.' });
      return;
    }

    const bType: BookingType =
      bookingType === 'member' || bookingType === 'mabar' ? bookingType : 'regular';
    const cleanPhone = normalizePhone(String(customerPhone || ''));

    // Auto-link to Gmail player if WhatsApp number already registered!
    const matchedPlayer = cleanPhone
      ? state.players.find((p) => normalizePhone(p.phoneWa) === cleanPhone)
      : undefined;

    const rules = state.pricingRules.filter((r) => r.tenantId === tenant.id);
    const { baseAmount } = calculateDynamicPricing({
      rules,
      floorType: court.floorType,
      date: dateStr,
      startHour: sHour,
      endHour: eHour,
      customerType: bType === 'member' ? 'member' : 'umum',
    });

    const bStatus: BookingStatus =
      status === 'paid' || status === 'dp' || status === 'waiting_confirmation'
        ? status
        : 'paid';
    const paid =
      bStatus === 'paid'
        ? baseAmount
        : Math.max(0, Math.min(baseAmount, Number(paidAmount) || 0));

    const method: PaymentMethod =
      paymentMethod === 'manual_transfer' ||
      paymentMethod === 'static_qris' ||
      paymentMethod === 'edc' ||
      paymentMethod === 'pg_qris'
        ? paymentMethod
        : 'cash';

    let recurringId: string | null = null;
    const createdBookings: Booking[] = [];

    const weeks =
      bType === 'member'
        ? Math.min(Math.max(Number(recurringWeeks) || 4, 1), 8)
        : 1;

    if (bType === 'member') {
      recurringId = generateId('rec');
      const baseDt = new Date(`${dateStr}T00:00:00`);
      const untilDt = new Date(baseDt.getTime() + (weeks - 1) * 7 * 86400_000);
      state.recurringSchedules.push({
        id: recurringId,
        tenantId: tenant.id,
        courtId: court.id,
        playerId: matchedPlayer?.id ?? null,
        customerName: cleanName,
        customerPhone: cleanPhone,
        dayOfWeek: baseDt.getDay(),
        startHour: sHour,
        endHour: eHour,
        validUntil: untilDt.toISOString().slice(0, 10),
      });
    }

    for (let w = 0; w < weeks; w++) {
      const dt = new Date(`${dateStr}T00:00:00`);
      dt.setDate(dt.getDate() + w * 7);
      const iterDate = dt.toISOString().slice(0, 10);
      if (w > 0 && hasSlotConflict(state.bookings, court.id, iterDate, sHour, eHour)) {
        continue;
      }
      const bk: Booking = {
        id: generateId('bk'),
        tenantId: tenant.id,
        courtId: court.id,
        playerId: matchedPlayer?.id ?? null,
        recurringId,
        voucherId: null,
        voucherCode: null,
        discountAmount: 0,
        bookingType: bType,
        date: iterDate,
        startHour: sHour,
        endHour: eHour,
        customerName: cleanName,
        customerPhone: cleanPhone,
        baseAmount,
        posAmount: 0,
        convenienceFee: 0,
        totalAmount: baseAmount,
        paidAmount: w === 0 ? paid : bStatus === 'paid' ? baseAmount : 0,
        status: w === 0 ? bStatus : bStatus === 'paid' ? 'paid' : 'dp',
        paymentMethod: method,
        proofUrl: null,
        holdExpiresAt: null,
        mabarQuota: bType === 'mabar' ? Math.max(4, Number(mabarQuota) || 8) : null,
        mabarFeePerPerson:
          bType === 'mabar' ? Math.max(5000, Number(mabarFeePerPerson) || 35000) : null,
        mabarParticipants: [],
        openBillItems: [],
        createdAt: new Date().toISOString(),
      };
      state.bookings.unshift(bk);
      createdBookings.push(bk);
    }

    addAudit(
      tenant.id,
      'Kasir Operasional',
      'cashier',
      bType === 'member' ? 'RECURRING_BOOKING' : 'CREATE_BOOKING',
      `${cleanName} — ${court.name} (${String(sHour).padStart(2, '0')}:00–${String(eHour).padStart(2, '0')}:00, ${createdBookings.length} jadwal)`
    );

    await dbEngine.commit();
    res.status(201).json({
      booking: createdBookings[0],
      createdCount: createdBookings.length,
      linkedToGmail: Boolean(matchedPlayer),
    });
  });

  // Approve / Settle / Mixed Payment on Booking
  app.post(
    '/api/tenants/:tenantId/bookings/:bookingId/pay',
    async (req: Request, res: Response) => {
      const state = dbEngine.getState();
      const booking = state.bookings.find(
        (b) => b.id === req.params.bookingId && b.tenantId === req.params.tenantId
      );
      if (!booking) {
        res.status(404).json({ error: 'Booking tidak ditemukan.' });
        return;
      }

      const { amount, method, action } = req.body ?? {};
      const payMethod: PaymentMethod =
        method === 'manual_transfer' ||
        method === 'static_qris' ||
        method === 'edc' ||
        method === 'pg_qris'
          ? method
          : 'cash';

      if (action === 'approve_manual') {
        const payAmt = Number(amount) > 0 ? Number(amount) : booking.totalAmount - booking.paidAmount;
        booking.paidAmount = Math.min(booking.totalAmount, booking.paidAmount + payAmt);
        booking.status = booking.paidAmount >= booking.totalAmount ? 'paid' : 'dp';
        booking.holdExpiresAt = null;
        state.payments.unshift({
          id: generateId('pay'),
          tenantId: booking.tenantId,
          bookingId: booking.id,
          method: booking.paymentMethod || payMethod,
          amount: payAmt,
          convenienceFee: 0,
          status: 'verified',
          proofUrl: booking.proofUrl,
          pgRefId: null,
          verifiedBy: 'Kasir GOR',
          paidAt: new Date().toISOString(),
        });
        addAudit(
          booking.tenantId,
          'Kasir GOR',
          'cashier',
          'APPROVE_TRANSFER',
          `Konfirmasi pembayaran ${booking.customerName} sebesar Rp${payAmt.toLocaleString('id-ID')}`
        );
      } else {
        const payAmt = Math.max(0, Number(amount) || 0);
        if (payAmt <= 0) {
          res.status(400).json({ error: 'Nominal pembayaran harus lebih dari 0.' });
          return;
        }
        booking.paidAmount = Math.min(booking.totalAmount, booking.paidAmount + payAmt);
        booking.status = booking.paidAmount >= booking.totalAmount ? 'paid' : 'dp';
        booking.paymentMethod = payMethod;
        state.payments.unshift({
          id: generateId('pay'),
          tenantId: booking.tenantId,
          bookingId: booking.id,
          method: payMethod,
          amount: payAmt,
          convenienceFee: 0,
          status: 'verified',
          proofUrl: null,
          pgRefId: null,
          verifiedBy: 'Kasir GOR',
          paidAt: new Date().toISOString(),
        });
        addAudit(
          booking.tenantId,
          'Kasir GOR',
          'cashier',
          'PAYMENT_SETTLED',
          `Pelunasan ${payMethod} Rp${payAmt.toLocaleString('id-ID')} untuk ${booking.customerName}`
        );
      }

      await dbEngine.commit();
      res.json({ booking });
    }
  );

  // Add POS Kantin item to Open Bill attached to a Court Booking
  app.post(
    '/api/tenants/:tenantId/bookings/:bookingId/open-bill',
    async (req: Request, res: Response) => {
      const state = dbEngine.getState();
      const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
      const booking = state.bookings.find(
        (b) => b.id === req.params.bookingId && b.tenantId === req.params.tenantId
      );
      if (!tenant || !booking) {
        res.status(404).json({ error: 'Booking tidak ditemukan.' });
        return;
      }

      const plan = state.plans.find((p) => p.id === tenant.subscriptionPlanId);
      if (plan && !plan.hasPos) {
        res.status(402).json({
          error: 'Fitur POS Kantin (Open Bill) tersedia mulai paket Growth (Rp50.000/bulan).',
          upgradeRequired: true,
        });
        return;
      }

      const { itemId, qty } = req.body ?? {};
      const item = state.posItems.find(
        (i) => i.id === itemId && i.tenantId === tenant.id
      );
      const quantity = Math.max(1, Math.min(50, Number(qty) || 1));
      if (!item) {
        res.status(404).json({ error: 'Produk kantin tidak ditemukan.' });
        return;
      }
      if (item.stock < quantity) {
        res.status(400).json({
          error: `Stok ${item.name} tidak mencukupi (tersisa ${item.stock} ${item.unit}).`,
        });
        return;
      }

      // Deduct stock & log StockMovement OUT (Barang Keluar)
      item.stock = Math.max(0, item.stock - quantity);
      state.stockMovements = state.stockMovements || [];
      state.stockMovements.unshift({
        id: generateId('sm'),
        tenantId: tenant.id,
        itemId: item.id,
        itemName: item.name,
        type: 'out',
        qty: quantity,
        buyPrice: item.buyPrice ?? 0,
        sellPrice: item.price,
        note: `Terjual via Open Bill - ${booking.customerName}`,
        actorName: 'Kasir GOR',
        createdAt: new Date().toISOString(),
      });

      const existing = booking.openBillItems.find((ob) => ob.itemId === item.id);
      if (existing) {
        existing.qty += quantity;
        existing.subtotal = existing.qty * existing.unitPrice;
      } else {
        booking.openBillItems.push({
          id: generateId('ob'),
          bookingId: booking.id,
          itemId: item.id,
          itemName: item.name,
          category: item.category,
          qty: quantity,
          unitPrice: item.price,
          subtotal: item.price * quantity,
        });
      }

      booking.posAmount = booking.openBillItems.reduce((s, i) => s + i.subtotal, 0);
      booking.totalAmount =
        Math.max(0, booking.baseAmount - booking.discountAmount) +
        booking.posAmount +
        booking.convenienceFee;
      if (booking.paidAmount < booking.totalAmount && booking.status === 'paid') {
        booking.status = 'dp';
      }

      addAudit(
        tenant.id,
        'Kasir Kantin',
        'cashier',
        'POS_OPEN_BILL',
        `Tambah ${quantity}x ${item.name} ke nota ${booking.customerName}`
      );

      await dbEngine.commit();
      res.json({ booking });
    }
  );

  // Remove or decrement POS Kantin item from Open Bill (restores stock!)
  app.delete(
    '/api/tenants/:tenantId/bookings/:bookingId/open-bill/:openBillId',
    requireTenantRole(['cashier', 'owner', 'super_admin'], 'cashier'),
    async (req: Request, res: Response) => {
      const state = dbEngine.getState();
      const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
      const booking = state.bookings.find(
        (b) => b.id === req.params.bookingId && b.tenantId === req.params.tenantId
      );
      if (!tenant || !booking) {
        res.status(404).json({ error: 'Booking tidak ditemukan.' });
        return;
      }

      const idx = booking.openBillItems.findIndex((ob) => ob.id === req.params.openBillId);
      if (idx < 0) {
        res.status(404).json({ error: 'Item POS tidak ditemukan di nota ini.' });
        return;
      }

      const target = booking.openBillItems[idx];
      const reqQty = req.query.qty ? Number(req.query.qty) : target.qty;
      const removeQty = Math.max(1, Math.min(target.qty, Number.isFinite(reqQty) ? Math.round(reqQty) : target.qty));

      if (removeQty >= target.qty) {
        booking.openBillItems.splice(idx, 1);
      } else {
        target.qty -= removeQty;
        target.subtotal = target.qty * target.unitPrice;
      }

      // Restore stock & log StockMovement IN (Retur/Hapus POS)
      const posItem = state.posItems.find(
        (i) => i.id === target.itemId && i.tenantId === tenant.id
      );
      if (posItem) {
        posItem.stock += removeQty;
      }
      state.stockMovements = state.stockMovements || [];
      state.stockMovements.unshift({
        id: generateId('sm'),
        tenantId: tenant.id,
        itemId: target.itemId,
        itemName: target.itemName,
        type: 'in',
        qty: removeQty,
        buyPrice: posItem?.buyPrice ?? 0,
        sellPrice: target.unitPrice,
        note: `Hapus/Batal item POS Open Bill - ${booking.customerName}`,
        actorName: 'Kasir GOR',
        createdAt: new Date().toISOString(),
      });

      booking.posAmount = booking.openBillItems.reduce((s, i) => s + i.subtotal, 0);
      booking.totalAmount =
        Math.max(0, booking.baseAmount - booking.discountAmount) +
        booking.posAmount +
        booking.convenienceFee;
      if (booking.paidAmount >= booking.totalAmount && booking.status === 'dp') {
        booking.status = 'paid';
      }

      addAudit(
        tenant.id,
        'Kasir Kantin',
        'cashier',
        'POS_OPEN_BILL_REMOVE',
        `Hapus ${removeQty}x ${target.itemName} dari nota ${booking.customerName} (stok dikembalikan)`
      );

      await dbEngine.commit();
      res.json({ booking });
    }
  );

  // Standalone POS Kantin Checkout (Walk-in Canteen Purchase without Court Booking)
  app.post(
    '/api/tenants/:tenantId/pos-checkout',
    requireTenantRole(['cashier', 'owner', 'super_admin'], 'cashier'),
    async (req: Request, res: Response) => {
      const state = dbEngine.getState();
      const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
      if (!tenant) {
        res.status(404).json({ error: 'GOR tidak ditemukan.' });
        return;
      }
      const plan = state.plans.find((p) => p.id === tenant.subscriptionPlanId);
      if (plan && !plan.hasPos) {
        res.status(402).json({
          error: 'Fitur POS Kantin tersedia mulai paket Growth (Rp50.000/bulan).',
          upgradeRequired: true,
        });
        return;
      }

      const { items, paymentMethod, customerName } = req.body ?? {};
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Keranjang POS kosong.' });
        return;
      }

      const buyer = String(customerName || 'Pembeli Kantin Walk-in').trim().slice(0, 60);
      const method: PaymentMethod =
        paymentMethod === 'manual_transfer' ||
        paymentMethod === 'static_qris' ||
        paymentMethod === 'edc' ||
        paymentMethod === 'pg_qris'
          ? paymentMethod
          : 'cash';

      // Validate all items first
      const resolved: Array<{ item: (typeof state.posItems)[number]; qty: number }> = [];
      for (const entry of items) {
        const item = state.posItems.find(
          (i) => i.id === entry?.itemId && i.tenantId === tenant.id
        );
        const qty = Math.max(1, Math.min(99, Math.round(Number(entry?.qty) || 1)));
        if (!item) {
          res.status(404).json({ error: 'Salah satu produk kantin tidak ditemukan.' });
          return;
        }
        if (item.stock < qty) {
          res.status(400).json({
            error: `Stok ${item.name} tidak mencukupi (tersisa ${item.stock} ${item.unit}).`,
          });
          return;
        }
        resolved.push({ item, qty });
      }

      let totalAmount = 0;
      const receiptId = generateId('pospay');
      state.stockMovements = state.stockMovements || [];

      for (const { item, qty } of resolved) {
        item.stock = Math.max(0, item.stock - qty);
        totalAmount += item.price * qty;
        state.stockMovements.unshift({
          id: generateId('sm'),
          tenantId: tenant.id,
          itemId: item.id,
          itemName: item.name,
          type: 'out',
          qty,
          buyPrice: item.buyPrice ?? 0,
          sellPrice: item.price,
          note: `Penjualan POS Langsung (${method.toUpperCase()}) - ${buyer}`,
          actorName: 'Kasir Kantin',
          createdAt: new Date().toISOString(),
        });
      }

      state.payments.unshift({
        id: generateId('pay'),
        tenantId: tenant.id,
        bookingId: receiptId,
        method,
        amount: totalAmount,
        convenienceFee: 0,
        status: 'verified',
        proofUrl: null,
        pgRefId: null,
        verifiedBy: 'Kasir Kantin',
        paidAt: new Date().toISOString(),
      });

      addAudit(
        tenant.id,
        'Kasir Kantin',
        'cashier',
        'POS_STANDALONE_SALE',
        `Penjualan POS langsung (${buyer}) sebesar Rp${totalAmount.toLocaleString('id-ID')} via ${method.toUpperCase()}`
      );

      await dbEngine.commit();
      res.status(201).json({
        receipt: {
          id: receiptId,
          customerName: buyer,
          paymentMethod: method,
          totalAmount,
          itemCount: resolved.reduce((s, r) => s + r.qty, 0),
        },
      });
    }
  );

  // Toggle Mabar participant payment status
  app.patch(
    '/api/tenants/:tenantId/bookings/:bookingId/mabar-participant',
    async (req: Request, res: Response) => {
      const state = dbEngine.getState();
      const booking = state.bookings.find(
        (b) => b.id === req.params.bookingId && b.tenantId === req.params.tenantId
      );
      if (!booking || booking.bookingType !== 'mabar') {
        res.status(404).json({ error: 'Sesi Mabar tidak ditemukan.' });
        return;
      }
      const { participantId, addName, addPhone } = req.body ?? {};
      if (typeof addName === 'string' && addName.trim()) {
        if (booking.mabarParticipants.length >= (booking.mabarQuota ?? 8)) {
          res.status(400).json({ error: 'Kuota Mabar sudah penuh.' });
          return;
        }
        booking.mabarParticipants.push({
          id: generateId('mp'),
          name: addName.trim().slice(0, 60),
          phone: normalizePhone(String(addPhone || '')),
          paid: false,
        });
      } else if (participantId) {
        const target = booking.mabarParticipants.find((m) => m.id === participantId);
        if (target) {
          target.paid = !target.paid;
        }
      }
      const paidCount = booking.mabarParticipants.filter((m) => m.paid).length;
      booking.paidAmount = paidCount * (booking.mabarFeePerPerson ?? 35000);
      booking.status = booking.paidAmount >= booking.totalAmount ? 'paid' : 'dp';
      await dbEngine.commit();
      res.json({ booking });
    }
  );

  // =========================================================================
  // 5. OWNER GOR MANAGEMENT (Hard Limits, Courts, Pricing, Vouchers, Ads, Payouts)
  // =========================================================================

  // Add Court with SaaS Plan Hard Limit Enforcement (PRD §6)
  app.post('/api/tenants/:tenantId/courts', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }
    const plan = state.plans.find((p) => p.id === tenant.subscriptionPlanId)!;
    const activeCourts = state.courts.filter(
      (c) => c.tenantId === tenant.id && c.status === 'active'
    );
    if (plan.maxCourts !== null && activeCourts.length >= plan.maxCourts) {
      res.status(402).json({
        error: `Batas maksimal paket ${plan.name} tercapai (${plan.maxCourts} lapangan aktif). Upgrade ke paket Growth atau Pro untuk menambah lapangan.`,
        upgradeRequired: true,
        currentPlan: plan.id,
      });
      return;
    }

    const { name, floorType } = req.body ?? {};
    const nextNum = state.courts.filter((c) => c.tenantId === tenant.id).length + 1;
    const cleanName =
      typeof name === 'string' && name.trim()
        ? name.trim().slice(0, 40)
        : `Lapangan ${nextNum}`;
    const validFloor: FloorType =
      floorType === 'wood' || floorType === 'cement' ? floorType : 'vinyl';

    const courtId = generateId('c');
    const code = `L${nextNum}`;
    const court = {
      id: courtId,
      tenantId: tenant.id,
      name: cleanName,
      code,
      floorType: validFloor,
      status: 'active' as const,
    };
    state.courts.push(court);
    state.courtScreens.push({
      id: generateId('scr'),
      tenantId: tenant.id,
      courtId,
      deviceToken: `tv-${tenant.slug.slice(0, 6)}-${code.toLowerCase()}-${crypto.randomBytes(3).toString('hex')}`,
      adIntervalSec: 25,
      adDurationSec: 10,
      soundEnabled: true,
    });

    addAudit(
      tenant.id,
      'Owner GOR',
      'owner',
      'ADD_COURT',
      `Menambah ${cleanName} (${validFloor})`
    );
    await dbEngine.commit();
    res.status(201).json({ court });
  });

  app.patch('/api/tenants/:tenantId/courts/:courtId', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const court = state.courts.find(
      (c) => c.id === req.params.courtId && c.tenantId === req.params.tenantId
    );
    if (!court) {
      res.status(404).json({ error: 'Lapangan tidak ditemukan.' });
      return;
    }
    const { status, floorType } = req.body ?? {};
    if (status === 'active' || status === 'maintenance') {
      court.status = status;
    }
    if (floorType === 'vinyl' || floorType === 'wood' || floorType === 'cement') {
      court.floorType = floorType;
    }
    await dbEngine.commit();
    res.json({ court });
  });

  // Self-Service SaaS Plan Upgrade
  app.post('/api/tenants/:tenantId/upgrade', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    const plan = state.plans.find((p) => p.id === req.body?.planId);
    if (!tenant || !plan) {
      res.status(400).json({ error: 'Paket langganan tidak valid.' });
      return;
    }
    tenant.subscriptionPlanId = plan.id;
    const nextMonth = new Date();
    nextMonth.setDate(nextMonth.getDate() + 30);
    tenant.subscriptionExpiresAt = nextMonth.toISOString().slice(0, 10);

    addAudit(
      tenant.id,
      'Owner GOR',
      'owner',
      'PLAN_UPGRADE',
      `Upgrade paket langganan ke ${plan.name} (Rp${plan.priceMonthly.toLocaleString('id-ID')}/bulan) via QRIS Platform`
    );
    await dbEngine.commit();
    res.json({ tenant, plan });
  });

  // Create Tenant Voucher
  app.post('/api/tenants/:tenantId/vouchers', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }
    const plan = state.plans.find((p) => p.id === tenant.subscriptionPlanId)!;
    if (!plan.hasVouchers) {
      res.status(402).json({
        error: 'Program Voucher & Diskon tersedia mulai paket Growth.',
        upgradeRequired: true,
      });
      return;
    }

    const {
      code,
      title,
      discountType,
      discountValue,
      minHours,
      validDays,
      validStartHour,
      validEndHour,
      maxUsagePerPlayer,
    } = req.body ?? {};

    const cleanCode = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (cleanCode.length < 3) {
      res.status(400).json({ error: 'Kode voucher minimal 3 karakter alfanumerik.' });
      return;
    }

    const voucher = {
      id: generateId('v'),
      tenantId: tenant.id,
      code: cleanCode,
      title: String(title || `Promo ${cleanCode}`).trim().slice(0, 80),
      discountType: discountType === 'fixed' ? ('fixed' as const) : ('percent' as const),
      discountValue: Math.max(1, Number(discountValue) || 10),
      minHours: Math.max(1, Number(minHours) || 1),
      validDays:
        validDays === 'weekday' || validDays === 'weekend'
          ? (validDays as 'weekday' | 'weekend')
          : ('all' as const),
      validStartHour: Math.max(6, Number(validStartHour) || 7),
      validEndHour: Math.min(24, Number(validEndHour) || 23),
      maxUsagePerPlayer: Math.max(1, Number(maxUsagePerPlayer) || 2),
      expiresAt: '2027-06-30',
      isActive: true,
    };
    state.vouchers.unshift(voucher);
    await dbEngine.commit();
    res.status(201).json({ voucher });
  });

  // Create Tenant Partner Ad for Court TV Screen (with Plan Hard Limit!)
  app.post('/api/tenants/:tenantId/ads', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }
    const plan = state.plans.find((p) => p.id === tenant.subscriptionPlanId)!;
    const currentAds = state.tenantAds.filter((a) => a.tenantId === tenant.id && a.isActive);
    if (plan.maxAds !== null && currentAds.length >= plan.maxAds) {
      res.status(402).json({
        error: `Kuota iklan mitra paket ${plan.name} penuh (maks. ${plan.maxAds} iklan). Upgrade paket untuk menambah slot iklan TV.`,
        upgradeRequired: true,
      });
      return;
    }

    const { partnerName, headline, subtext, mediaUrl } = req.body ?? {};
    const imgUrl =
      typeof mediaUrl === 'string' && mediaUrl.trim() && isSafeImageUrl(mediaUrl.trim())
        ? mediaUrl.trim()
        : '/src/assets/images/ad_banner_shuttle_1796457434148.jpg';

    const ad = {
      id: generateId('ad'),
      tenantId: tenant.id,
      partnerName: String(partnerName || 'Mitra Lokal').trim().slice(0, 60),
      headline: String(headline || 'Promo Spesial Pengunjung GOR').trim().slice(0, 100),
      subtext: String(subtext || 'Tunjukkan bukti booking untuk klaim penawaran mitra.').trim().slice(0, 160),
      mediaType: 'image' as const,
      mediaUrl: imgUrl,
      targetCourtIds: [],
      startDate: getTodayIsoDate(),
      endDate: '2027-06-30',
      isActive: true,
    };
    state.tenantAds.unshift(ad);
    await dbEngine.commit();
    res.status(201).json({ ad });
  });

  // Update Court Screen settings or Revoke Device Token
  app.patch('/api/tenants/:tenantId/screens/:screenId', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const screen = state.courtScreens.find(
      (s) => s.id === req.params.screenId && s.tenantId === req.params.tenantId
    );
    if (!screen) {
      res.status(404).json({ error: 'Konfigurasi screen tidak ditemukan.' });
      return;
    }
    const { adIntervalSec, adDurationSec, soundEnabled, revokeToken } = req.body ?? {};
    if (typeof adIntervalSec === 'number') {
      screen.adIntervalSec = Math.max(10, Math.min(600, adIntervalSec));
    }
    if (typeof adDurationSec === 'number') {
      screen.adDurationSec = Math.max(5, Math.min(60, adDurationSec));
    }
    if (typeof soundEnabled === 'boolean') {
      screen.soundEnabled = soundEnabled;
    }
    if (revokeToken === true) {
      screen.deviceToken = `tv-revoked-${crypto.randomBytes(5).toString('hex')}`;
      addAudit(
        screen.tenantId,
        'Owner GOR',
        'owner',
        'REVOKE_SCREEN_TOKEN',
        `Token TV Screen diperbarui untuk keamanan perangkat`
      );
    }
    await dbEngine.commit();
    res.json({ screen });
  });

  // Update Hybrid Payment Settings / Submit KYC for QRIS Dinamis Sub-Account
  app.patch('/api/tenants/:tenantId/payment-settings', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const ps = state.paymentSettings.find((p) => p.tenantId === req.params.tenantId);
    if (!ps) {
      res.status(404).json({ error: 'Pengaturan pembayaran tidak ditemukan.' });
      return;
    }
    const {
      manualEnabled,
      staticQrisEnabled,
      staticQrisUrl,
      bankName,
      accountNumber,
      accountHolder,
      submitKyc,
    } = req.body ?? {};

    if (typeof manualEnabled === 'boolean') ps.manualEnabled = manualEnabled;
    if (typeof staticQrisEnabled === 'boolean') ps.staticQrisEnabled = staticQrisEnabled;
    if (typeof staticQrisUrl === 'string') {
      if (staticQrisUrl && !isSafeImageUrl(staticQrisUrl)) {
        res.status(400).json({ error: 'Format gambar QRIS Statis tidak valid.' });
        return;
      }
      ps.staticQrisUrl = staticQrisUrl || null;
    }
    if (bankName && accountNumber && accountHolder) {
      ps.bankAccounts = [
        {
          bankName: String(bankName).trim().slice(0, 30),
          accountNumber: String(accountNumber).replace(/[^\d]/g, '').slice(0, 24),
          accountHolder: String(accountHolder).trim().slice(0, 60),
        },
        ...ps.bankAccounts.slice(1),
      ];
    }
    if (submitKyc === true) {
      ps.kycStatus = 'pending';
      addAudit(
        ps.tenantId,
        'Owner GOR',
        'owner',
        'SUBMIT_PG_KYC',
        'Pengajuan KYC Sub-Account QRIS Dinamis dikirim ke Super Admin Platform'
      );
    }
    await dbEngine.commit();
    res.json({ paymentSettings: ps });
  });

  // Super Admin: Test email notification configuration
  app.post(
    '/api/super-admin/test-email',
    requireAuth,
    requireRoles(['super_admin']),
    async (_req: AuthedRequest, res: Response) => {
      const result = await sendSuperAdminTestEmail();
      if (!result.sent) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    }
  );

  // Request Payout (Tarik Saldo Sub-Account QRIS Dinamis)
  app.post('/api/tenants/:tenantId/payouts', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const ps = state.paymentSettings.find((p) => p.tenantId === req.params.tenantId);
    if (!ps || !ps.pgEnabled) {
      res.status(400).json({ error: 'Sub-Account QRIS Dinamis belum aktif.' });
      return;
    }
    const amount = Number(req.body?.amount) || 0;
    if (amount < 50000 || amount > ps.pgBalance) {
      res.status(400).json({
        error: `Nominal penarikan minimal Rp50.000 dan maksimal Rp${ps.pgBalance.toLocaleString('id-ID')}.`,
      });
      return;
    }
    const primaryBank = ps.bankAccounts[0] ?? {
      bankName: 'BCA',
      accountNumber: '0000000000',
      accountHolder: 'Owner GOR',
    };
    ps.pgBalance -= amount;
    const payout = {
      id: generateId('po'),
      tenantId: ps.tenantId,
      bankName: primaryBank.bankName,
      accountNumber: primaryBank.accountNumber,
      accountHolder: primaryBank.accountHolder,
      amount,
      payoutFee: 5000,
      status: 'completed' as const,
      pgPayoutId: `DISB-${Date.now().toString().slice(-8)}`,
      createdAt: new Date().toISOString(),
    };
    state.payouts.unshift(payout);
    addAudit(
      ps.tenantId,
      'Owner GOR',
      'owner',
      'PAYOUT_REQUEST',
      `Tarik saldo QRIS Rp${amount.toLocaleString('id-ID')} ke ${primaryBank.bankName} ${primaryBank.accountNumber}`
    );
    await dbEngine.commit();
    res.status(201).json({ payout, remainingBalance: ps.pgBalance });
  });

  // =========================================================================
  // 5B. PRIORITY 1 PRD COMPLETIONS: PROFILE/GPS, PRICING, POS, STAFF, SHIFTS, RESCHEDULE, CANCEL
  // =========================================================================

  // Update GOR Profile & GPS Coordinates (PRD §2 & §3.1)
  app.patch('/api/tenants/:tenantId/profile', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'GOR tidak ditemukan.' });
      return;
    }
    const { name, city, address, whatsappNumber, openHour, closeHour, latitude, longitude } =
      req.body ?? {};
    if (typeof name === 'string' && name.trim().length >= 3) tenant.name = name.trim().slice(0, 80);
    if (typeof city === 'string' && city.trim()) tenant.city = city.trim().slice(0, 50);
    if (typeof address === 'string' && address.trim()) tenant.address = address.trim().slice(0, 140);
    if (typeof whatsappNumber === 'string' && whatsappNumber.trim()) {
      tenant.whatsappNumber = normalizePhone(whatsappNumber);
    }
    if (typeof openHour === 'number' && openHour >= 5 && openHour <= 12) tenant.openHour = openHour;
    if (typeof closeHour === 'number' && closeHour >= 18 && closeHour <= 24) {
      tenant.closeHour = closeHour;
    }
    if (typeof latitude === 'number' && Number.isFinite(latitude)) tenant.latitude = latitude;
    if (typeof longitude === 'number' && Number.isFinite(longitude)) tenant.longitude = longitude;

    addAudit(
      tenant.id,
      'Owner GOR',
      'owner',
      'UPDATE_PROFILE',
      `Profil & koordinat GPS GOR (${tenant.latitude.toFixed(4)}, ${tenant.longitude.toFixed(4)}) diperbarui`
    );
    await dbEngine.commit();
    res.json({ tenant });
  });

  // Add Dynamic Pricing Rule (PRD §3.4)
  app.post('/api/tenants/:tenantId/pricing-rules', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'GOR tidak ditemukan.' });
      return;
    }
    const { floorType, dayType, startHour, endHour, customerType, hourlyRate } = req.body ?? {};
    const rate = Number(hourlyRate);
    const sHour = Number(startHour);
    const eHour = Number(endHour);
    if (!Number.isFinite(rate) || rate < 10000 || sHour >= eHour) {
      res.status(400).json({ error: 'Rentang jam atau tarif per jam tidak valid (min Rp10.000).' });
      return;
    }
    const rule = {
      id: generateId('pr'),
      tenantId: tenant.id,
      floorType: (floorType === 'wood' || floorType === 'cement' ? floorType : 'vinyl') as FloorType,
      dayType: (dayType === 'weekend' ? 'weekend' : 'weekday') as 'weekday' | 'weekend',
      startHour: Math.max(5, Math.min(23, sHour)),
      endHour: Math.max(6, Math.min(24, eHour)),
      customerType: (customerType === 'member' ? 'member' : 'umum') as 'umum' | 'member',
      hourlyRate: Math.round(rate),
    };
    state.pricingRules.push(rule);
    addAudit(
      tenant.id,
      'Owner GOR',
      'owner',
      'ADD_PRICING_RULE',
      `Tarif ${rule.floorType} (${rule.dayType} ${rule.startHour}:00–${rule.endHour}:00, ${rule.customerType}) Rp${rule.hourlyRate.toLocaleString('id-ID')}/jam`
    );
    await dbEngine.commit();
    res.status(201).json({ pricingRule: rule });
  });

  app.delete('/api/tenants/:tenantId/pricing-rules/:ruleId', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const idx = state.pricingRules.findIndex(
      (r) => r.id === req.params.ruleId && r.tenantId === req.params.tenantId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Aturan tarif tidak ditemukan.' });
      return;
    }
    state.pricingRules.splice(idx, 1);
    await dbEngine.commit();
    res.json({ ok: true });
  });

  // POS Kantin Product Master & Stock Restock (PRD §3.5)
  app.post('/api/tenants/:tenantId/pos-items', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'GOR tidak ditemukan.' });
      return;
    }
    const { name, category, unit, buyPrice, price, stock } = req.body ?? {};
    const cleanName = String(name || '').trim().slice(0, 60);
    const numPrice = Number(price);
    const numBuyPrice = Math.max(0, Math.round(Number(buyPrice) || 0));
    if (cleanName.length < 2 || !Number.isFinite(numPrice) || numPrice < 1000) {
      res.status(400).json({ error: 'Nama produk & harga jual valid wajib diisi.' });
      return;
    }
    const validCat =
      String(category || 'shuttlecock')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_')
        .slice(0, 32) || 'shuttlecock';
    const initStock = Math.max(0, Math.round(Number(stock) || 0));
    const item = {
      id: generateId('pos'),
      tenantId: tenant.id,
      name: cleanName,
      category: validCat,
      unit: String(unit || 'pcs').trim().slice(0, 16),
      buyPrice: numBuyPrice,
      price: Math.round(numPrice),
      stock: initStock,
    };
    state.posItems.push(item);
    if (initStock > 0) {
      state.stockMovements = state.stockMovements || [];
      state.stockMovements.unshift({
        id: generateId('sm'),
        tenantId: tenant.id,
        itemId: item.id,
        itemName: item.name,
        type: 'in',
        qty: initStock,
        buyPrice: numBuyPrice,
        sellPrice: item.price,
        note: 'Stok awal produk baru',
        actorName: 'Owner GOR',
        createdAt: new Date().toISOString(),
      });
    }
    addAudit(tenant.id, 'Owner GOR', 'owner', 'ADD_POS_ITEM', `Tambah produk kantin ${item.name} (Beli Rp${numBuyPrice.toLocaleString('id-ID')} / Jual Rp${item.price.toLocaleString('id-ID')})`);
    await dbEngine.commit();
    res.status(201).json({ item });
  });

  app.patch('/api/tenants/:tenantId/pos-items/:itemId', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const item = state.posItems.find(
      (i) => i.id === req.params.itemId && i.tenantId === req.params.tenantId
    );
    if (!item) {
      res.status(404).json({ error: 'Produk kantin tidak ditemukan.' });
      return;
    }
    const { name, category, unit, buyPrice, price, addStock, stock, note } = req.body ?? {};
    if (typeof name === 'string' && name.trim().length >= 2) item.name = name.trim().slice(0, 60);
    if (typeof category === 'string' && category.trim().length >= 2) {
      item.category = category.trim().toLowerCase().replace(/\s+/g, '_').slice(0, 32);
    }
    if (typeof unit === 'string' && unit.trim()) item.unit = unit.trim().slice(0, 16);
    if (typeof buyPrice === 'number' && buyPrice >= 0) item.buyPrice = Math.round(buyPrice);
    if (typeof price === 'number' && price >= 1000) item.price = Math.round(price);
    if (typeof addStock === 'number' && addStock !== 0) {
      const delta = Math.round(addStock);
      item.stock = Math.max(0, item.stock + delta);
      state.stockMovements = state.stockMovements || [];
      state.stockMovements.unshift({
        id: generateId('sm'),
        tenantId: item.tenantId,
        itemId: item.id,
        itemName: item.name,
        type: delta > 0 ? 'in' : 'out',
        qty: Math.abs(delta),
        buyPrice: item.buyPrice ?? 0,
        sellPrice: item.price,
        note: String(note || (delta > 0 ? 'Restock barang masuk' : 'Penyesuaian stok keluar')).slice(0, 120),
        actorName: 'Owner GOR',
        createdAt: new Date().toISOString(),
      });
    }
    if (typeof stock === 'number' && stock >= 0) item.stock = Math.round(stock);
    await dbEngine.commit();
    res.json({ item });
  });

  app.delete('/api/tenants/:tenantId/pos-items/:itemId', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const idx = state.posItems.findIndex(
      (i) => i.id === req.params.itemId && i.tenantId === req.params.tenantId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Produk kantin tidak ditemukan.' });
      return;
    }
    const [removed] = state.posItems.splice(idx, 1);
    addAudit(req.params.tenantId, 'Owner GOR', 'owner', 'DELETE_POS_ITEM', `Hapus produk kantin ${removed.name}`);
    await dbEngine.commit();
    res.json({ ok: true });
  });

  // Staff / Cashier Management with SaaS Hard Limit (PRD §2 & §6)
  app.post('/api/tenants/:tenantId/staff', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'GOR tidak ditemukan.' });
      return;
    }
    const plan = state.plans.find((p) => p.id === tenant.subscriptionPlanId)!;
    const activeStaffCount = state.staff.filter((s) => s.tenantId === tenant.id && s.active).length;
    if (plan.maxStaff !== null && activeStaffCount >= plan.maxStaff) {
      res.status(402).json({
        error: `Kuota staf paket ${plan.name} penuh (${activeStaffCount}/${plan.maxStaff} akun). Upgrade paket untuk menambah kasir/staf.`,
        upgradeRequired: true,
      });
      return;
    }
    const { name, email, role, shift, password } = req.body ?? {};
    const cleanName = String(name || '').trim().slice(0, 60);
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = typeof password === 'string' ? password.trim() : '';
    if (cleanName.length < 2 || !cleanEmail.includes('@')) {
      res.status(400).json({ error: 'Nama dan email staf valid wajib diisi.' });
      return;
    }
    if (rawPassword && rawPassword.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }
    const member = {
      id: generateId('stf'),
      tenantId: tenant.id,
      name: cleanName,
      email: cleanEmail,
      role: (role === 'owner' ? 'owner' : 'cashier') as 'owner' | 'cashier',
      shift: String(shift || 'Shift Pagi (07:00–15:00)').trim().slice(0, 50),
      active: true,
    };
    state.staff.push(member);

    // Sync staff login account in players table (supports Gmail & manual email+password)
    const existingPlayer = state.players.find(
      (p) => p.email.toLowerCase() === cleanEmail
    );
    if (existingPlayer) {
      existingPlayer.name = cleanName;
      existingPlayer.role = member.role;
      existingPlayer.tenantId = tenant.id;
      if (rawPassword) {
        existingPlayer.passwordHash = hashPassword(rawPassword);
      }
    } else {
      state.players.push({
        id: generateId('p'),
        googleId: rawPassword
          ? `local-${crypto.randomUUID().slice(0, 12)}`
          : `pending-${crypto.randomUUID().slice(0, 12)}`,
        email: cleanEmail,
        name: cleanName,
        phoneWa: '',
        avatarUrl: '',
        role: member.role,
        tenantId: tenant.id,
        passwordHash: rawPassword ? hashPassword(rawPassword) : null,
        createdAt: new Date().toISOString(),
      });
    }

    addAudit(
      tenant.id,
      'Owner GOR',
      'owner',
      'ADD_STAFF',
      `Tambah akun ${member.role} ${member.name} (${member.email})${rawPassword ? ' dengan password manual/auto' : ''}`
    );
    await dbEngine.commit();
    res.status(201).json({ staff: member, passwordSet: Boolean(rawPassword) });
  });

  app.patch('/api/tenants/:tenantId/staff/:staffId', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const member = state.staff.find(
      (s) => s.id === req.params.staffId && s.tenantId === req.params.tenantId
    );
    if (!member) {
      res.status(404).json({ error: 'Akun staf tidak ditemukan.' });
      return;
    }
    const prevEmail = member.email.toLowerCase();
    const { name, email, role, shift, password } = req.body ?? {};
    const rawPassword = typeof password === 'string' ? password.trim() : '';
    if (rawPassword && rawPassword.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }
    if (typeof name === 'string' && name.trim().length >= 2) {
      member.name = name.trim().slice(0, 60);
    }
    if (typeof email === 'string' && email.trim().includes('@')) {
      member.email = email.trim().toLowerCase();
    }
    if (role === 'owner' || role === 'cashier') {
      member.role = role;
    }
    if (typeof shift === 'string' && shift.trim()) {
      member.shift = shift.trim().slice(0, 50);
    }

    // Sync linked player account & password if provided
    let linkedPlayer =
      state.players.find((p) => p.email.toLowerCase() === prevEmail) ||
      state.players.find((p) => p.email.toLowerCase() === member.email.toLowerCase());
    if (linkedPlayer) {
      linkedPlayer.name = member.name;
      linkedPlayer.email = member.email;
      linkedPlayer.role = member.role;
      linkedPlayer.tenantId = member.tenantId;
      if (rawPassword) {
        linkedPlayer.passwordHash = hashPassword(rawPassword);
      }
    } else if (rawPassword) {
      linkedPlayer = {
        id: generateId('p'),
        googleId: `local-${crypto.randomUUID().slice(0, 12)}`,
        email: member.email,
        name: member.name,
        phoneWa: '',
        avatarUrl: '',
        role: member.role,
        tenantId: member.tenantId,
        passwordHash: hashPassword(rawPassword),
        createdAt: new Date().toISOString(),
      };
      state.players.push(linkedPlayer);
    }

    addAudit(
      member.tenantId,
      'Owner GOR',
      'owner',
      'UPDATE_STAFF',
      `Perbarui data staf ${member.name} (${member.role.toUpperCase()} · ${member.email} · ${member.shift})${rawPassword ? ' + reset password' : ''}`
    );
    await dbEngine.commit();
    res.json({ staff: member, passwordUpdated: Boolean(rawPassword) });
  });

  app.delete('/api/tenants/:tenantId/staff/:staffId', requireTenantRole(['owner', 'super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const member = state.staff.find(
      (s) => s.id === req.params.staffId && s.tenantId === req.params.tenantId
    );
    if (!member) {
      res.status(404).json({ error: 'Akun staf tidak ditemukan.' });
      return;
    }
    member.active = false;
    addAudit(member.tenantId, 'Owner GOR', 'owner', 'DEACTIVATE_STAFF', `Nonaktifkan akun staf ${member.name}`);
    await dbEngine.commit();
    res.json({ ok: true });
  });

  // Tutup Shift Kasir (PRD §2)
  app.post('/api/tenants/:tenantId/shifts/close', requireTenantRole(['cashier', 'owner', 'super_admin'], 'cashier'), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'GOR tidak ditemukan.' });
      return;
    }
    const { date, cashierName, shiftLabel, notes } = req.body ?? {};
    const targetDate = String(date || getTodayIsoDate());
    const dayBookings = state.bookings.filter(
      (b) => b.tenantId === tenant.id && b.date === targetDate && b.status !== 'cancelled'
    );
    let cashTotal = 0;
    let transferTotal = 0;
    let qrisTotal = 0;
    for (const b of dayBookings) {
      if (b.paidAmount <= 0) continue;
      if (b.paymentMethod === 'cash') cashTotal += b.paidAmount;
      else if (b.paymentMethod === 'manual_transfer') transferTotal += b.paidAmount;
      else qrisTotal += b.paidAmount;
    }
    const shiftRecord = {
      id: generateId('sh'),
      tenantId: tenant.id,
      cashierName: String(cashierName || 'Kasir Bertugas').trim().slice(0, 60),
      shiftLabel: String(shiftLabel || 'Shift Operasional').trim().slice(0, 60),
      date: targetDate,
      cashTotal,
      transferTotal,
      qrisTotal,
      totalRevenue: cashTotal + transferTotal + qrisTotal,
      bookingCount: dayBookings.length,
      notes: String(notes || '').trim().slice(0, 200),
      closedAt: new Date().toISOString(),
    };
    state.shifts = state.shifts || [];
    state.shifts.unshift(shiftRecord);
    addAudit(
      tenant.id,
      shiftRecord.cashierName,
      'cashier',
      'CLOSE_SHIFT',
      `Tutup ${shiftRecord.shiftLabel} (${targetDate}): Total Rp${shiftRecord.totalRevenue.toLocaleString('id-ID')} (Tunai Rp${cashTotal.toLocaleString('id-ID')}, Transfer Rp${transferTotal.toLocaleString('id-ID')}, QRIS Rp${qrisTotal.toLocaleString('id-ID')})`
    );
    await dbEngine.commit();
    res.status(201).json({ shift: shiftRecord });
  });

  // Incidental Reschedule for Member Rutin / Regular Booking (PRD §3.3)
  app.patch('/api/tenants/:tenantId/bookings/:bookingId/reschedule', requireTenantRole(['cashier', 'owner', 'super_admin'], 'cashier'), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const booking = state.bookings.find(
      (b) => b.id === req.params.bookingId && b.tenantId === req.params.tenantId
    );
    if (!booking) {
      res.status(404).json({ error: 'Jadwal booking tidak ditemukan.' });
      return;
    }
    const { date, courtId, startHour } = req.body ?? {};
    const nextDate = String(date || booking.date);
    const nextCourtId = String(courtId || booking.courtId);
    const duration = booking.endHour - booking.startHour;
    const nextStart = Number(startHour);
    const nextEnd = nextStart + duration;
    if (!Number.isFinite(nextStart) || nextStart < 6 || nextEnd > 24) {
      res.status(400).json({ error: 'Jam reschedule tidak valid.' });
      return;
    }
    if (hasSlotConflict(state.bookings, nextCourtId, nextDate, nextStart, nextEnd, booking.id)) {
      res.status(409).json({ error: 'Slot tujuan sudah terisi. Pilih lapangan atau jam lain.' });
      return;
    }
    const prevSummary = `${booking.date} ${booking.startHour}:00–${booking.endHour}:00`;
    booking.date = nextDate;
    booking.courtId = nextCourtId;
    booking.startHour = nextStart;
    booking.endHour = nextEnd;

    addAudit(
      booking.tenantId,
      'Kasir GOR',
      'cashier',
      'RESCHEDULE_BOOKING',
      `Reschedule ${booking.customerName} dari ${prevSummary} ke ${nextDate} ${nextStart}:00–${nextEnd}:00`
    );
    await dbEngine.commit();
    res.json({ booking });
  });

  // Cancel / Reject Pending Booking (PRD §2: Cashier strictly CANNOT cancel paid bookings!)
  app.post('/api/tenants/:tenantId/bookings/:bookingId/cancel', requireTenantRole(['cashier', 'owner', 'super_admin'], 'cashier'), async (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const booking = state.bookings.find(
      (b) => b.id === req.params.bookingId && b.tenantId === req.params.tenantId
    );
    if (!booking) {
      res.status(404).json({ error: 'Booking tidak ditemukan.' });
      return;
    }
    const actorRole = req.session?.role ?? (String(req.headers['x-staff-role'] || 'cashier') as UserRole);
    if (booking.status === 'paid' && actorRole === 'cashier') {
      res.status(403).json({
        error: 'PRD Security Rule: Kasir dilarang menghapus atau membatalkan transaksi yang sudah Lunas.',
      });
      return;
    }
    const reason = String(req.body?.reason || 'Ditolak / dibatalkan oleh kasir').trim().slice(0, 120);
    booking.status = 'cancelled';
    booking.holdExpiresAt = null;
    addAudit(
      booking.tenantId,
      actorRole === 'owner' ? 'Owner GOR' : 'Kasir GOR',
      actorRole,
      'CANCEL_BOOKING',
      `Batalkan booking ${booking.customerName} (${booking.date} ${booking.startHour}:00–${booking.endHour}:00): ${reason}`
    );
    await dbEngine.commit();
    res.json({ booking });
  });

  // Self-Service Register New GOR Tenant
  app.post('/api/tenants/register', async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const { name, ownerEmail, city, address, whatsappNumber, planId } = req.body ?? {};
    const cleanName = String(name || '').trim().slice(0, 80);
    const cleanOwnerEmail = String(ownerEmail || '').trim().toLowerCase();
    if (cleanName.length < 3) {
      res.status(400).json({ error: 'Nama GOR minimal 3 karakter.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanOwnerEmail)) {
      res.status(400).json({ error: 'Alamat email Gmail Pemilik GOR wajib valid.' });
      return;
    }
    const baseSlug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const slug = state.tenants.some((t) => t.slug === baseSlug)
      ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`
      : baseSlug;

    const validPlan =
      planId === 'growth' || planId === 'pro' ? planId : ('starter' as const);
    const tenantId = generateId('t');
    const tenant = {
      id: tenantId,
      name: cleanName,
      slug,
      address: String(address || 'Jl. Olahraga Utama No. 1').trim().slice(0, 120),
      city: String(city || 'Jakarta Selatan').trim().slice(0, 50),
      latitude: -6.21 + (Math.random() - 0.5) * 0.08,
      longitude: 106.82 + (Math.random() - 0.5) * 0.08,
      openHour: 7,
      closeHour: 22,
      whatsappNumber: normalizePhone(String(whatsappNumber || '6281200001111')),
      coverImage: '/src/assets/images/court_vinyl_pro_1796457432602.jpg',
      subscriptionPlanId: validPlan,
      subscriptionExpiresAt: '2027-01-30',
      loyaltyTargetVisits: 5,
      loyaltyRewardAmount: 15000,
      isActive: true,
    };
    state.tenants.push(tenant);

    // Bootstrap 2 starter courts + default pricing + screen tokens + manual payment settings
    for (let i = 1; i <= 2; i++) {
      const courtId = generateId('c');
      state.courts.push({
        id: courtId,
        tenantId,
        name: `Lapangan ${i}`,
        code: `L${i}`,
        floorType: 'vinyl',
        status: 'active',
      });
      state.courtScreens.push({
        id: generateId('scr'),
        tenantId,
        courtId,
        deviceToken: `tv-${slug.slice(0, 6)}-l${i}-${crypto.randomBytes(3).toString('hex')}`,
        adIntervalSec: 25,
        adDurationSec: 10,
        soundEnabled: true,
      });
    }
    state.pricingRules.push(
      {
        id: generateId('pr'),
        tenantId,
        floorType: 'vinyl',
        dayType: 'weekday',
        startHour: 7,
        endHour: 17,
        customerType: 'umum',
        hourlyRate: 50000,
      },
      {
        id: generateId('pr'),
        tenantId,
        floorType: 'vinyl',
        dayType: 'weekday',
        startHour: 17,
        endHour: 22,
        customerType: 'umum',
        hourlyRate: 75000,
      },
      {
        id: generateId('pr'),
        tenantId,
        floorType: 'vinyl',
        dayType: 'weekend',
        startHour: 7,
        endHour: 22,
        customerType: 'umum',
        hourlyRate: 85000,
      }
    );
    state.paymentSettings.push({
      tenantId,
      manualEnabled: true,
      bankAccounts: [
        { bankName: 'BCA', accountNumber: '1234567890', accountHolder: cleanName },
      ],
      staticQrisEnabled: true,
      pgEnabled: false,
      pgSubaccountId: null,
      kycStatus: 'not_submitted',
      convenienceFee: 2500,
      pgBalance: 0,
    });

    // Seed 4 starter POS canteen items with buyPrice (HPP) & sellPrice
    const starterPos = [
      { id: generateId('pos'), tenantId, name: 'Shuttlecock Pro (1 Slop)', category: 'shuttlecock' as const, unit: 'slop', buyPrice: 90000, price: 115000, stock: 20 },
      { id: generateId('pos'), tenantId, name: 'Air Mineral 600ml', category: 'minuman' as const, unit: 'botol', buyPrice: 3000, price: 6000, stock: 48 },
      { id: generateId('pos'), tenantId, name: 'Minuman Isotonik Dingin', category: 'minuman' as const, unit: 'botol', buyPrice: 6500, price: 10000, stock: 36 },
      { id: generateId('pos'), tenantId, name: 'Sewa Raket Carbon', category: 'sewa' as const, unit: 'sesi', buyPrice: 5000, price: 20000, stock: 6 },
    ];
    state.posItems.push(...starterPos);
    state.stockMovements = state.stockMovements || [];
    for (const sp of starterPos) {
      state.stockMovements.unshift({
        id: generateId('sm'),
        tenantId,
        itemId: sp.id,
        itemName: sp.name,
        type: 'in',
        qty: sp.stock,
        buyPrice: sp.buyPrice,
        sellPrice: sp.price,
        note: 'Stok awal pendaftaran GOR',
        actorName: 'Owner GOR',
        createdAt: new Date().toISOString(),
      });
    }

    // Register Owner Gmail into staff & user directory so Google Sign-In immediately grants Owner RBAC
    state.staff.push({
      id: generateId('stf'),
      tenantId,
      name: `Owner ${cleanName}`,
      email: cleanOwnerEmail,
      role: 'owner',
      shift: 'Owner / Penuh Waktu',
      active: true,
    });
    let ownerUser = state.players.find(
      (p) => p.email.toLowerCase() === cleanOwnerEmail
    );
    if (ownerUser) {
      ownerUser.role = 'owner';
      ownerUser.tenantId = tenantId;
    } else {
      ownerUser = {
        id: generateId('p'),
        googleId: `pending-${crypto.randomUUID().slice(0, 10)}`,
        email: cleanOwnerEmail,
        name: `Owner ${cleanName}`,
        phoneWa: normalizePhone(String(whatsappNumber || '')),
        avatarUrl: '',
        role: 'owner',
        tenantId,
        createdAt: new Date().toISOString(),
      };
      state.players.push(ownerUser);
    }

    addAudit(
      tenantId,
      'Self-Service Onboarding',
      'owner',
      'TENANT_REGISTERED',
      `Tenant baru ${cleanName} (${city || 'Jakarta Selatan'}) terdaftar pada paket ${validPlan.toUpperCase()} dengan Owner ${cleanOwnerEmail}`
    );

    await dbEngine.commit();
    await notifySuperAdminNewRegistration({
      registrationType: 'gor_owner',
      name: ownerUser.name,
      email: cleanOwnerEmail,
      phoneWa: tenant.whatsappNumber,
      role: 'owner',
      gorName: tenant.name,
      gorCity: tenant.city,
      gorSlug: tenant.slug,
      planId: validPlan,
      registeredAtIso: ownerUser.createdAt,
    });
    const ownerToken = signToken({
      userId: ownerUser.id,
      email: ownerUser.email,
      role: ownerUser.role,
      tenantId: ownerUser.tenantId,
    });
    setSessionCookie(req, res, ownerToken);
    res.status(201).json({ tenant, ownerEmail: cleanOwnerEmail, user: ownerUser, token: ownerToken });
  });

  // Comprehensive Financial & POS Stock Report (Daily, Weekly, Monthly)
  app.get('/api/tenants/:tenantId/reports', requireTenantRole(['owner', 'super_admin']), (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'GOR tidak ditemukan.' });
      return;
    }

    const today = getTodayIsoDate();
    const todayDate = new Date(`${today}T00:00:00`);
    const weekAgo = new Date(todayDate.getTime() - 6 * 86400_000).toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7); // YYYY-MM

    const posItemMap = new Map(
      state.posItems.filter((i) => i.tenantId === tenant.id).map((i) => [i.id, i])
    );

    const validBookings = state.bookings.filter(
      (b) => b.tenantId === tenant.id && b.status !== 'cancelled'
    );

    const calcBucket = (list: Booking[]) => {
      let courtRevenue = 0;
      let posRevenue = 0;
      let posCost = 0;
      for (const b of list) {
        const netCourt = Math.max(0, b.baseAmount - b.discountAmount);
        courtRevenue += netCourt;
        posRevenue += b.posAmount;
        for (const ob of b.openBillItems || []) {
          const item = posItemMap.get(ob.itemId);
          posCost += (item?.buyPrice ?? 0) * ob.qty;
        }
      }
      return {
        bookingCount: list.length,
        courtRevenue,
        posRevenue,
        posCost,
        posProfit: Math.max(0, posRevenue - posCost),
        totalRevenue: courtRevenue + posRevenue,
      };
    };

    const todayList = validBookings.filter((b) => b.date === today);
    const weekList = validBookings.filter((b) => b.date >= weekAgo && b.date <= today);
    const monthList = validBookings.filter((b) => b.date.startsWith(monthPrefix));

    // Daily breakdown grouped by date
    const byDate = new Map<string, Booking[]>();
    for (const b of validBookings) {
      const arr = byDate.get(b.date) || [];
      arr.push(b);
      byDate.set(b.date, arr);
    }
    const dailyBreakdown = Array.from(byDate.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 31)
      .map(([d, list]) => ({
        date: d,
        ...calcBucket(list),
      }));

    // Payment method breakdown
    const methodMap = new Map<string, { method: string; count: number; amount: number }>();
    for (const b of validBookings) {
      if (b.paidAmount <= 0) continue;
      const m = b.paymentMethod || 'cash';
      const prev = methodMap.get(m) || { method: m, count: 0, amount: 0 };
      prev.count += 1;
      prev.amount += b.paidAmount;
      methodMap.set(m, prev);
    }

    const movements = (state.stockMovements || [])
      .filter((sm) => sm.tenantId === tenant.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const totalStockIn = movements
      .filter((m) => m.type === 'in')
      .reduce((s, m) => s + m.qty, 0);
    const totalStockOut = movements
      .filter((m) => m.type === 'out')
      .reduce((s, m) => s + m.qty, 0);
    const totalPosRevenueFromMovements = movements
      .filter((m) => m.type === 'out')
      .reduce((s, m) => s + m.qty * m.sellPrice, 0);
    const totalPosCostFromMovements = movements
      .filter((m) => m.type === 'out')
      .reduce((s, m) => s + m.qty * m.buyPrice, 0);

    const lowStockItems = state.posItems
      .filter((i) => i.tenantId === tenant.id && i.stock <= 10)
      .map((i) => ({ id: i.id, name: i.name, stock: i.stock, unit: i.unit }));

    res.json({
      generatedAt: new Date().toISOString(),
      period: { today, weekAgo, monthPrefix },
      summary: {
        today: calcBucket(todayList),
        week: calcBucket(weekList),
        month: calcBucket(monthList),
        allTime: calcBucket(validBookings),
      },
      dailyBreakdown,
      paymentBreakdown: Array.from(methodMap.values()),
      posSummary: {
        totalStockIn,
        totalStockOut,
        totalPosRevenue: totalPosRevenueFromMovements,
        totalPosCost: totalPosCostFromMovements,
        totalPosProfit: Math.max(0, totalPosRevenueFromMovements - totalPosCostFromMovements),
        lowStockItems,
      },
      stockMovements: movements.slice(0, 60),
    });
  });

  // =========================================================================
  // 6. COURT TV SCREEN (Token-authenticated Read-Only Polling Endpoint)
  // =========================================================================

  app.get('/api/screen/:slug/:courtCode', (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.slug === req.params.slug);
    if (!tenant) {
      res.status(404).json({ error: 'GOR tidak ditemukan.' });
      return;
    }
    const court = state.courts.find(
      (c) =>
        c.tenantId === tenant.id &&
        c.code.toLowerCase() === req.params.courtCode.toLowerCase()
    );
    if (!court) {
      res.status(404).json({ error: 'Lapangan tidak ditemukan.' });
      return;
    }
    const screen = state.courtScreens.find((s) => s.courtId === court.id);
    const providedToken = String(req.query.token || '').trim();
    if (!screen || !providedToken || providedToken !== screen.deviceToken) {
      res.status(403).json({
        error: 'Token perangkat Screen TV wajib valid dan tidak dicabut oleh Owner GOR.',
      });
      return;
    }

    const today = getTodayIsoDate();
    const serverNow = new Date();
    const nowHour = serverNow.getHours();
    const todaysBookings = state.bookings
      .filter(
        (b) =>
          b.courtId === court.id &&
          b.date === today &&
          b.status !== 'cancelled' &&
          b.status !== 'pending_payment'
      )
      .sort((a, b) => a.startHour - b.startHour);

    // Strictly match current live server hour — if outside booking range, court is Idle / Kosong
    const activeBooking =
      todaysBookings.find((b) => nowHour >= b.startHour && nowHour < b.endHour) ||
      null;

    const nextBooking = activeBooking
      ? todaysBookings.find((b) => b.startHour >= activeBooking.endHour) || null
      : todaysBookings.find((b) => b.startHour > nowHour) || null;

    const ads = state.tenantAds.filter(
      (a) =>
        a.tenantId === tenant.id &&
        a.isActive &&
        (a.targetCourtIds.length === 0 || a.targetCourtIds.includes(court.id))
    );

    res.json({
      tenant: {
        name: tenant.name,
        slug: tenant.slug,
        city: tenant.city,
      },
      court,
      screen,
      activeBooking: activeBooking
        ? {
            id: activeBooking.id,
            customerName: activeBooking.customerName,
            bookingType: activeBooking.bookingType,
            startHour: activeBooking.startHour,
            endHour: activeBooking.endHour,
            status: activeBooking.status,
          }
        : null,
      nextBooking: nextBooking
        ? {
            customerName: nextBooking.customerName,
            startHour: nextBooking.startHour,
            endHour: nextBooking.endHour,
          }
        : null,
      ads,
      serverTimeIso: new Date().toISOString(),
    });
  });

  // =========================================================================
  // 6B. PAYMENT GATEWAY WEBHOOK (PRD §5 Mode B: QRIS Dinamis Sub-Account)
  // =========================================================================

  app.post('/api/webhooks/pg/qris', async (req: Request, res: Response) => {
    const callbackToken = String(req.headers['x-callback-token'] || '');
    if (!callbackToken || callbackToken !== PG_WEBHOOK_SECRET) {
      res.status(401).json({ error: 'Invalid PG webhook callback token.' });
      return;
    }

    const { bookingId, externalId, status, paidAmount, pgReference } = req.body ?? {};
    const targetId = String(bookingId || externalId || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'bookingId atau externalId wajib diisi.' });
      return;
    }

    const state = dbEngine.getState();
    const booking = state.bookings.find((b) => b.id === targetId);
    if (!booking) {
      res.status(404).json({ error: 'Booking tidak ditemukan.' });
      return;
    }

    const normalizedStatus = String(status || 'PAID').toUpperCase();
    if (normalizedStatus === 'PAID' || normalizedStatus === 'SETTLED') {
      if (booking.status !== 'paid') {
        const ps = state.paymentSettings.find((p) => p.tenantId === booking.tenantId);
        const amount = Number(paidAmount) || booking.totalAmount;
        const netToGor = Math.max(0, amount - (ps?.convenienceFee ?? 0));

        booking.status = 'paid';
        booking.paidAmount = booking.totalAmount;
        booking.holdExpiresAt = null;

        if (ps) {
          ps.pgBalance += netToGor;
        }

        state.payments.unshift({
          id: generateId('pay'),
          tenantId: booking.tenantId,
          bookingId: booking.id,
          amount,
          convenienceFee: ps?.convenienceFee ?? 0,
          method: isPgPaymentMethod(booking.paymentMethod) ? booking.paymentMethod! : 'pg_qris',
          status: 'verified',
          proofUrl: null,
          pgRefId: String(pgReference || `PG-WH-${Date.now()}`),
          verifiedBy: 'PG Webhook (Auto)',
          paidAt: new Date().toISOString(),
        });

        addAudit(
          booking.tenantId,
          'PG Webhook',
          'super_admin',
          'PG_QRIS_WEBHOOK_SETTLED',
          `QRIS Dinamis lunas otomatis Rp${amount.toLocaleString('id-ID')} (bersih ke GOR Rp${netToGor.toLocaleString('id-ID')})`
        );
        await dbEngine.commit();
      }
      res.json({ ok: true, bookingId: booking.id, status: booking.status });
      return;
    }

    res.json({ ok: true, ignoredStatus: normalizedStatus });
  });

  // Mayar.id Dynamic QRIS Webhook (Live & Local Simulation)
  app.post('/api/webhooks/pg/mayar', async (req: Request, res: Response) => {
    const callbackToken = String(
      req.headers['x-callback-token'] || req.headers['x-mayar-signature'] || ''
    );
    const isSimulationCall = Boolean(req.body?.simulation) && !MAYAR_API_KEY;
    if (!isSimulationCall && callbackToken !== PG_WEBHOOK_SECRET) {
      res.status(401).json({ error: 'Invalid Mayar.id webhook callback token.' });
      return;
    }

    const bodyData = (req.body?.data || req.body || {}) as {
      id?: string;
      status?: string;
      amount?: number;
      extraData?: { bookingId?: string };
      bookingId?: string;
      referenceId?: string;
    };
    const targetId = String(
      bodyData.extraData?.bookingId || bodyData.bookingId || req.body?.bookingId || ''
    ).trim();
    if (!targetId) {
      res.status(400).json({ error: 'bookingId wajib ada pada payload webhook Mayar.id.' });
      return;
    }

    const state = dbEngine.getState();
    const booking = state.bookings.find((b) => b.id === targetId);
    if (!booking) {
      res.status(404).json({ error: 'Booking tidak ditemukan.' });
      return;
    }

    const eventName = String(req.body?.event || 'payment.received').toLowerCase();
    const payStatus = String(bodyData.status || 'SUCCESS').toUpperCase();
    if (
      eventName === 'payment.received' &&
      (payStatus === 'SUCCESS' || payStatus === 'PAID' || payStatus === 'SETTLED')
    ) {
      if (booking.status !== 'paid') {
        const ps = state.paymentSettings.find((p) => p.tenantId === booking.tenantId);
        const amount = Number(bodyData.amount) || booking.totalAmount;
        const netToGor = Math.max(0, amount - (ps?.convenienceFee ?? 0));
        const refId = String(
          bodyData.id || bodyData.referenceId || `MYR-WH-${Date.now().toString().slice(-8)}`
        );

        booking.status = 'paid';
        booking.paidAmount = booking.totalAmount;
        booking.holdExpiresAt = null;

        if (ps) {
          ps.pgBalance += netToGor;
        }

        state.payments.unshift({
          id: generateId('pay'),
          tenantId: booking.tenantId,
          bookingId: booking.id,
          amount,
          convenienceFee: ps?.convenienceFee ?? 0,
          method: isPgPaymentMethod(booking.paymentMethod) ? booking.paymentMethod! : 'pg_qris',
          status: 'verified',
          proofUrl: null,
          pgRefId: refId,
          verifiedBy: isSimulationCall ? 'Mayar.id Webhook (Simulasi)' : 'Mayar.id Webhook (Live)',
          paidAt: new Date().toISOString(),
        });

        addAudit(
          booking.tenantId,
          'Mayar.id Webhook',
          'super_admin',
          'MAYAR_QRIS_SETTLED',
          `QRIS Dinamis Mayar.id lunas (${refId}) Rp${amount.toLocaleString('id-ID')} — GOR terima bersih Rp${netToGor.toLocaleString('id-ID')}`
        );
        await dbEngine.commit();
      }
      res.json({
        ok: true,
        provider: 'mayar.id',
        bookingId: booking.id,
        status: booking.status,
      });
      return;
    }

    res.json({ ok: true, ignored: true });
  });

  // =========================================================================
  // 7. SUPER ADMIN PLATFORM (Multi-Tenant Overview & KYC Verification)
  // =========================================================================

  app.get('/api/super-admin/overview', requireAuth, requireRoles(['super_admin']), (_req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenantMap = new Map(state.tenants.map((t) => [t.id, t]));

    const tenantSummaries = state.tenants.map((t) => {
      const plan = state.plans.find((p) => p.id === t.subscriptionPlanId)!;
      const courtsCount = state.courts.filter((c) => c.tenantId === t.id).length;
      const bookingsCount = state.bookings.filter((b) => b.tenantId === t.id).length;
      const staffCount = state.staff.filter((s) => s.tenantId === t.id && s.active).length;
      const ownerStaff = state.staff.find((s) => s.tenantId === t.id && s.role === 'owner' && s.active);
      const ps = state.paymentSettings.find((p) => p.tenantId === t.id)!;
      return {
        tenant: t,
        plan,
        courtsCount,
        bookingsCount,
        staffCount,
        ownerEmail: ownerStaff?.email || null,
        paymentSettings: ps,
      };
    });

    const mrr = tenantSummaries
      .filter((item) => item.tenant.isActive)
      .reduce((s, item) => s + item.plan.priceMonthly, 0);
    const totalPgGmv = state.payments
      .filter((p) => isPgPaymentMethod(p.method) && p.status === 'verified')
      .reduce((s, p) => s + p.amount, 0);
    const totalPlatformFee = state.payments
      .filter((p) => p.status === 'verified')
      .reduce((s, p) => s + (p.convenienceFee || 0), 0);
    const totalPayouts = state.payouts.reduce((s, p) => s + p.amount, 0);

    const users = state.players.map((u) => {
      const userBookings = state.bookings.filter((b) => b.playerId === u.id);
      const bookedTenantIds = Array.from(new Set(userBookings.map((b) => b.tenantId)));
      return {
        ...sanitizeUser(u),
        tenantName: u.tenantId ? tenantMap.get(u.tenantId)?.name ?? null : null,
        bookingsCount: userBookings.length,
        bookedTenantIds,
      };
    });

    const payments = state.payments
      .slice(0, 50)
      .map((p) => {
        const booking = state.bookings.find((b) => b.id === p.bookingId);
        return {
          ...p,
          tenantName: tenantMap.get(p.tenantId)?.name ?? p.tenantId,
          customerName: booking?.customerName ?? '—',
        };
      });

    const payouts = state.payouts.map((po) => ({
      ...po,
      tenantName: tenantMap.get(po.tenantId)?.name ?? po.tenantId,
    }));

    const activationHistory = [...state.auditLogs]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 40)
      .map((log) => ({
        ...log,
        tenantName: tenantMap.get(log.tenantId)?.name ?? 'Platform Global',
      }));

    res.json({
      tenantSummaries,
      plans: state.plans,
      users,
      payments,
      payouts,
      activationHistory,
      stats: {
        totalTenants: state.tenants.length,
        activeTenants: state.tenants.filter((t) => t.isActive).length,
        totalUsers: state.players.length,
        totalPlayers: state.players.filter((p) => p.role === 'player').length,
        mrr,
        totalPgGmv,
        totalPlatformFee,
        totalPayouts,
        pendingKycCount: tenantSummaries.filter(
          (t) => t.paymentSettings.kycStatus === 'pending'
        ).length,
      },
    });
  });

  // Super Admin: Activate/Suspend Tenant, Change Plan, Extend Subscription
  app.patch('/api/super-admin/tenants/:tenantId', requireAuth, requireRoles(['super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const tenant = state.tenants.find((t) => t.id === req.params.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }
    const { isActive, subscriptionPlanId, subscriptionExpiresAt, extendDays } = req.body ?? {};
    const changes: string[] = [];

    if (typeof isActive === 'boolean' && isActive !== tenant.isActive) {
      tenant.isActive = isActive;
      changes.push(isActive ? 'Diaktifkan kembali' : 'Disuspend');
    }
    if (
      subscriptionPlanId === 'starter' ||
      subscriptionPlanId === 'growth' ||
      subscriptionPlanId === 'pro'
    ) {
      if (subscriptionPlanId !== tenant.subscriptionPlanId) {
        tenant.subscriptionPlanId = subscriptionPlanId;
        changes.push(`Paket diubah ke ${subscriptionPlanId.toUpperCase()}`);
      }
    }
    if (typeof extendDays === 'number' && extendDays > 0 && extendDays <= 365) {
      const todayMs = new Date(`${getTodayIsoDate()}T00:00:00`).getTime();
      const curMs = new Date(`${tenant.subscriptionExpiresAt}T00:00:00`).getTime();
      const baseMs = Number.isFinite(curMs) && curMs > todayMs ? curMs : todayMs;
      const nextDate = new Date(baseMs + Math.round(extendDays) * 86400_000)
        .toISOString()
        .slice(0, 10);
      tenant.subscriptionExpiresAt = nextDate;
      tenant.isActive = true;
      changes.push(`Perpanjang +${Math.round(extendDays)} hari (s/d ${nextDate})`);
    } else if (typeof subscriptionExpiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(subscriptionExpiresAt)) {
      tenant.subscriptionExpiresAt = subscriptionExpiresAt;
      changes.push(`Masa aktif s/d ${subscriptionExpiresAt}`);
    }

    if (changes.length > 0) {
      addAudit(
        tenant.id,
        'Super Admin Platform',
        'super_admin',
        'SUPER_ADMIN_TENANT_UPDATE',
        `${tenant.name}: ${changes.join(' · ')}`
      );
      await dbEngine.commit();
    }
    res.json({ tenant });
  });

  // Super Admin: Platform Financial & Tenant Subscription Reports (Daily / Monthly / Custom Range)
  app.get('/api/super-admin/reports', requireAuth, requireRoles(['super_admin']), (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const today = getTodayIsoDate();
    const modeRaw = String(req.query.mode || 'monthly').toLowerCase();
    const mode: 'daily' | 'monthly' | 'range' =
      modeRaw === 'daily' || modeRaw === 'range' ? modeRaw : 'monthly';

    let rangeStart = today;
    let rangeEnd = today;

    if (mode === 'daily') {
      const qDate = String(req.query.date || today);
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : today;
      rangeStart = validDate;
      rangeEnd = validDate;
    } else if (mode === 'monthly') {
      const qMonth = String(req.query.month || today.slice(0, 7));
      const validMonth = /^\d{4}-\d{2}$/.test(qMonth) ? qMonth : today.slice(0, 7);
      const [yr, mo] = validMonth.split('-').map(Number);
      const lastDay = new Date(yr, mo, 0).getDate();
      rangeStart = `${validMonth}-01`;
      rangeEnd = `${validMonth}-${String(lastDay).padStart(2, '0')}`;
    } else {
      const qStart = String(req.query.startDate || `${today.slice(0, 7)}-01`);
      const qEnd = String(req.query.endDate || today);
      rangeStart = /^\d{4}-\d{2}-\d{2}$/.test(qStart) ? qStart : `${today.slice(0, 7)}-01`;
      rangeEnd = /^\d{4}-\d{2}-\d{2}$/.test(qEnd) ? qEnd : today;
      if (rangeStart > rangeEnd) {
        const tmp = rangeStart;
        rangeStart = rangeEnd;
        rangeEnd = tmp;
      }
    }

    const startMs = new Date(`${rangeStart}T00:00:00`).getTime();
    const endMs = new Date(`${rangeEnd}T00:00:00`).getTime();
    const daysInPeriod = Math.max(1, Math.round((endMs - startMs) / 86400_000) + 1);
    const todayMs = new Date(`${today}T00:00:00`).getTime();

    const inRangeDate = (isoOrDate: string) => {
      const d = (isoOrDate || '').slice(0, 10);
      return d >= rangeStart && d <= rangeEnd;
    };

    const periodPayments = state.payments.filter(
      (p) => p.status === 'verified' && inRangeDate(p.paidAt)
    );
    const periodPayouts = state.payouts.filter((po) => inRangeDate(po.createdAt));

    const mrr = state.tenants
      .filter((t) => t.isActive)
      .reduce((sum, t) => {
        const plan = state.plans.find((p) => p.id === t.subscriptionPlanId);
        return sum + (plan?.priceMonthly ?? 0);
      }, 0);

    // Prorated SaaS subscription revenue for selected period (daily = MRR/30, monthly = MRR, range = MRR * days/30)
    const saasRevenue =
      mode === 'monthly'
        ? mrr
        : Math.round((mrr * daysInPeriod) / 30);

    const subAccountFeeRevenue = periodPayments.reduce(
      (sum, p) => sum + (p.convenienceFee || 0),
      0
    );
    const pgGmv = periodPayments
      .filter((p) => isPgPaymentMethod(p.method))
      .reduce((sum, p) => sum + p.amount, 0);
    const payoutTotal = periodPayouts.reduce((sum, po) => sum + po.amount, 0);
    const totalPlatformIncome = saasRevenue + subAccountFeeRevenue;

    // Daily breakdown inside selected range
    const dailyMap = new Map<
      string,
      {
        date: string;
        txCount: number;
        pgGmv: number;
        subAccountFee: number;
        payoutAmount: number;
        estimatedSaasDaily: number;
      }
    >();

    for (const p of periodPayments) {
      const d = p.paidAt.slice(0, 10);
      const row = dailyMap.get(d) || {
        date: d,
        txCount: 0,
        pgGmv: 0,
        subAccountFee: 0,
        payoutAmount: 0,
        estimatedSaasDaily: Math.round(mrr / 30),
      };
      row.txCount += 1;
      if (isPgPaymentMethod(p.method)) row.pgGmv += p.amount;
      row.subAccountFee += p.convenienceFee || 0;
      dailyMap.set(d, row);
    }
    for (const po of periodPayouts) {
      const d = po.createdAt.slice(0, 10);
      const row = dailyMap.get(d) || {
        date: d,
        txCount: 0,
        pgGmv: 0,
        subAccountFee: 0,
        payoutAmount: 0,
        estimatedSaasDaily: Math.round(mrr / 30),
      };
      row.payoutAmount += po.amount;
      dailyMap.set(d, row);
    }
    const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    // Tenant subscription status, overdue detection & per-tenant revenue contribution
    const tenantReports = state.tenants.map((t) => {
      const plan = state.plans.find((p) => p.id === t.subscriptionPlanId)!;
      const ps = state.paymentSettings.find((p) => p.tenantId === t.id);
      const ownerStaff = state.staff.find(
        (s) => s.tenantId === t.id && s.role === 'owner' && s.active
      );
      const expMs = new Date(`${t.subscriptionExpiresAt}T00:00:00`).getTime();
      const daysRemaining = Number.isFinite(expMs)
        ? Math.ceil((expMs - todayMs) / 86400_000)
        : 0;

      let billingStatus: 'active' | 'expiring_soon' | 'overdue' | 'suspended' = 'active';
      if (!t.isActive) {
        billingStatus = 'suspended';
      } else if (daysRemaining < 0) {
        billingStatus = 'overdue';
      } else if (daysRemaining <= 7) {
        billingStatus = 'expiring_soon';
      }

      const tPayments = periodPayments.filter((p) => p.tenantId === t.id);
      const tPgGmv = tPayments
        .filter((p) => isPgPaymentMethod(p.method))
        .reduce((s, p) => s + p.amount, 0);
      const tSubFee = tPayments.reduce((s, p) => s + (p.convenienceFee || 0), 0);
      const tSaasPeriod = t.isActive
        ? mode === 'monthly'
          ? plan.priceMonthly
          : Math.round((plan.priceMonthly * daysInPeriod) / 30)
        : 0;

      return {
        tenantId: t.id,
        tenantName: t.name,
        slug: t.slug,
        city: t.city,
        ownerEmail: ownerStaff?.email || null,
        planId: plan.id,
        planName: plan.name,
        planPriceMonthly: plan.priceMonthly,
        isActive: t.isActive,
        subscriptionExpiresAt: t.subscriptionExpiresAt,
        daysRemaining,
        billingStatus,
        kycStatus: ps?.kycStatus || 'not_submitted',
        pgSubaccountId: ps?.pgSubaccountId || null,
        pgBalance: ps?.pgBalance || 0,
        courtsCount: state.courts.filter((c) => c.tenantId === t.id).length,
        periodTxCount: tPayments.length,
        periodPgGmv: tPgGmv,
        periodSubAccountFee: tSubFee,
        periodSaasRevenue: tSaasPeriod,
        periodTotalContribution: tSaasPeriod + tSubFee,
      };
    });

    const statusOrder: Record<string, number> = {
      overdue: 0,
      expiring_soon: 1,
      suspended: 2,
      active: 3,
    };
    tenantReports.sort(
      (a, b) =>
        (statusOrder[a.billingStatus] ?? 9) - (statusOrder[b.billingStatus] ?? 9) ||
        a.daysRemaining - b.daysRemaining
    );

    const tenantCounts = {
      total: tenantReports.length,
      active: tenantReports.filter((r) => r.billingStatus === 'active').length,
      expiringSoon: tenantReports.filter((r) => r.billingStatus === 'expiring_soon').length,
      overdue: tenantReports.filter((r) => r.billingStatus === 'overdue').length,
      suspended: tenantReports.filter((r) => r.billingStatus === 'suspended').length,
      verifiedSubAccount: tenantReports.filter((r) => r.kycStatus === 'verified').length,
      pendingKyc: tenantReports.filter((r) => r.kycStatus === 'pending').length,
    };

    res.json({
      generatedAt: new Date().toISOString(),
      filter: { mode, rangeStart, rangeEnd, daysInPeriod },
      financialSummary: {
        mrr,
        saasRevenue,
        subAccountFeeRevenue,
        totalPlatformIncome,
        pgGmv,
        payoutTotal,
        transactionCount: periodPayments.length,
      },
      tenantCounts,
      dailyBreakdown,
      tenantReports,
    });
  });

  // Super Admin: Create New User at Any RBAC Level
  app.post('/api/super-admin/users', requireAuth, requireRoles(['super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const { name, email, phoneWa, password, role, tenantId } = req.body ?? {};
    const cleanName = String(name || '').trim().slice(0, 80);
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = typeof phoneWa === 'string' ? normalizePhone(phoneWa) : '';
    const validRole: UserRole =
      role === 'super_admin' || role === 'owner' || role === 'cashier' ? role : 'player';

    if (cleanName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Nama dan email valid wajib diisi.' });
      return;
    }
    if (state.players.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
      return;
    }

    const assignedTenantId =
      validRole === 'owner' || validRole === 'cashier'
        ? typeof tenantId === 'string' && tenantId
          ? tenantId
          : state.tenants[0]?.id ?? null
        : null;

    const newUser: Player = {
      id: generateId('p'),
      googleId: `admin-created-${crypto.randomUUID().slice(0, 10)}`,
      email: cleanEmail,
      name: cleanName,
      phoneWa: cleanPhone,
      avatarUrl: '',
      role: validRole,
      tenantId: assignedTenantId,
      passwordHash:
        typeof password === 'string' && password.length >= 6
          ? hashPassword(password)
          : null,
      createdAt: new Date().toISOString(),
    };
    state.players.push(newUser);

    if ((validRole === 'owner' || validRole === 'cashier') && assignedTenantId) {
      state.staff.push({
        id: generateId('stf'),
        tenantId: assignedTenantId,
        name: cleanName,
        email: cleanEmail,
        role: validRole,
        shift: validRole === 'owner' ? 'Owner / Penuh Waktu' : 'Shift Operasional',
        active: true,
      });
    }

    addAudit(
      assignedTenantId || state.tenants[0]?.id || 'platform',
      'Super Admin Platform',
      'super_admin',
      'CREATE_USER',
      `Super Admin menambahkan user ${cleanName} (${cleanEmail}) sebagai ${validRole.toUpperCase()}`
    );
    await dbEngine.commit();
    res.status(201).json({ user: sanitizeUser(newUser) });
  });

  // Super Admin: Delete User
  app.delete('/api/super-admin/users/:userId', requireAuth, requireRoles(['super_admin']), async (req: AuthedRequest, res: Response) => {
    const state = dbEngine.getState();
    const idx = state.players.findIndex((u) => u.id === req.params.userId);
    if (idx < 0) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }
    const target = state.players[idx];
    if (req.session && req.session.userId === target.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun Super Admin yang sedang login.' });
      return;
    }
    state.players.splice(idx, 1);
    for (const s of state.staff) {
      if (s.email.toLowerCase() === target.email.toLowerCase()) {
        s.active = false;
      }
    }
    addAudit(
      target.tenantId || state.tenants[0]?.id || 'platform',
      'Super Admin Platform',
      'super_admin',
      'DELETE_USER',
      `Super Admin menghapus user ${target.name} (${target.email})`
    );
    await dbEngine.commit();
    res.json({ ok: true });
  });

  // Super Admin: Update User RBAC Role & Tenant Binding
  app.patch('/api/super-admin/users/:userId/role', requireAuth, requireRoles(['super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const user = state.players.find((u) => u.id === req.params.userId);
    if (!user) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }
    const { role, tenantId } = req.body ?? {};
    if (role !== 'player' && role !== 'cashier' && role !== 'owner' && role !== 'super_admin') {
      res.status(400).json({ error: 'Role tidak valid.' });
      return;
    }
    const nextTenantId =
      role === 'owner' || role === 'cashier'
        ? typeof tenantId === 'string' && tenantId
          ? tenantId
          : state.tenants[0]?.id ?? null
        : null;

    user.role = role;
    user.tenantId = nextTenantId;

    // Sync tenant staff table so Google Sign-In RBAC stays consistent
    for (const s of state.staff) {
      if (s.email.toLowerCase() === user.email.toLowerCase()) {
        s.active = false;
      }
    }
    if ((role === 'owner' || role === 'cashier') && nextTenantId) {
      state.staff.push({
        id: generateId('stf'),
        tenantId: nextTenantId,
        name: user.name,
        email: user.email,
        role,
        shift: role === 'owner' ? 'Owner / Penuh Waktu' : 'Shift Operasional',
        active: true,
      });
    }

    addAudit(
      nextTenantId || state.tenants[0]?.id || 'platform',
      'Super Admin Platform',
      'super_admin',
      'UPDATE_USER_ROLE',
      `Role ${user.email} diubah menjadi ${role.toUpperCase()}${nextTenantId ? ` (tenant ${nextTenantId})` : ''}`
    );
    await dbEngine.commit();
    res.json({ user });
  });

  // Super Admin: Update Payout Status
  app.patch('/api/super-admin/payouts/:payoutId/status', requireAuth, requireRoles(['super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const payout = state.payouts.find((p) => p.id === req.params.payoutId);
    if (!payout) {
      res.status(404).json({ error: 'Data payout tidak ditemukan.' });
      return;
    }
    const nextStatus = req.body?.status === 'processing' ? 'processing' : 'completed';
    payout.status = nextStatus;
    addAudit(
      payout.tenantId,
      'Super Admin Platform',
      'super_admin',
      'UPDATE_PAYOUT_STATUS',
      `Status payout ${payout.pgPayoutId} (Rp${payout.amount.toLocaleString('id-ID')}) diubah menjadi ${nextStatus.toUpperCase()}`
    );
    await dbEngine.commit();
    res.json({ payout });
  });

  app.post('/api/super-admin/tenants/:tenantId/verify-kyc', requireAuth, requireRoles(['super_admin']), async (req: Request, res: Response) => {
    const state = dbEngine.getState();
    const ps = state.paymentSettings.find((p) => p.tenantId === req.params.tenantId);
    if (!ps) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }
    const approve = req.body?.approve !== false;
    ps.kycStatus = approve ? 'verified' : 'not_submitted';
    ps.pgEnabled = approve;
    if (approve && !ps.pgSubaccountId) {
      ps.pgSubaccountId = `xen_sub_${ps.tenantId.replace('t-', '')}_${crypto.randomBytes(2).toString('hex')}`;
    }
    addAudit(
      ps.tenantId,
      'Super Admin Platform',
      'super_admin',
      approve ? 'KYC_APPROVED' : 'KYC_REJECTED',
      approve
        ? `Sub-Account QRIS Dinamis (${ps.pgSubaccountId}) disetujui dan aktif`
        : 'Dokumen KYC ditolak, mohon unggah ulang'
    );
    await dbEngine.commit();
    res.json({ paymentSettings: ps });
  });

  // Super Admin: Test email notification configuration
  app.post(
    '/api/super-admin/test-email',
    requireAuth,
    requireRoles(['super_admin']),
    async (_req: AuthedRequest, res: Response) => {
      const result = await sendSuperAdminTestEmail();
      if (!result.sent) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    }
  );

  return app;
}

async function startServer() {
  await dbEngine.ensureReady();
  const app = createApiApp();

  // =========================================================================
  // 8. VITE DEV MIDDLEWARE / PRODUCTION STATIC HANDLER
  // =========================================================================

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `SmashCourt SaaS server running on http://0.0.0.0:${PORT} (storage: ${dbEngine.storageMode})`
    );
  });
}

if (!process.env.VERCEL) {
  startServer();
}

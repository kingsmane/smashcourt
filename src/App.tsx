import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Menu, X } from 'lucide-react';
import { CashierMatrixWorkspace } from './components/CashierMatrixWorkspace';
import { CourtTvScreen } from './components/CourtTvScreen';
import { GoogleAuthModal } from './components/GoogleAuthModal';
import { GorOwnerLanding } from './components/GorOwnerLanding';
import { OwnerAdminConsole } from './components/OwnerAdminConsole';
import { PlayerPortal } from './components/PlayerPortal';
import { PublicGorLanding } from './components/PublicGorLanding';
import { api, setAuthToken } from './lib/api';
import { DEMO_TV_DEFAULT } from './lib/demoSandbox';
import type { Player } from './types';

export type ActiveSection =
  | 'landing'
  | 'for-owners'
  | 'cashier'
  | 'player'
  | 'screen'
  | 'owner';

const PUBLIC_NAV_ITEMS: Array<{ id: ActiveSection; label: string }> = [
  { id: 'landing', label: 'Cari Lapangan' },
  { id: 'player', label: 'Pesanan Saya' },
  { id: 'for-owners', label: 'Mitra GOR' },
];

const WORKSPACE_ITEMS: Array<{
  id: ActiveSection;
  label: string;
  desc: string;
}> = [
  { id: 'cashier', label: 'Kasir Lapangan', desc: 'Jadwal 1-layar & POS Kantin' },
  { id: 'screen', label: 'Layar TV Lapangan', desc: 'Timer & rotasi iklan mitra' },
  { id: 'owner', label: 'Dasbor Pemilik', desc: 'Pengaturan GOR, KYC & Payout' },
];

function parseLocationRoute(): {
  section: ActiveSection;
  gorSlug: string | null;
  tvTarget?: { slug: string; courtCode: string; token: string };
} {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);

  if (pathname === '/') {
    return { section: 'landing', gorSlug: null };
  }
  if (pathname === '/untuk-gor') {
    return { section: 'for-owners', gorSlug: null };
  }
  if (pathname === '/cashier') {
    return { section: 'cashier', gorSlug: null };
  }
  if (pathname === '/player') {
    return { section: 'player', gorSlug: null };
  }
  if (pathname === '/owner') {
    return { section: 'owner', gorSlug: null };
  }

  const screenMatch = pathname.match(/^\/screen\/([^/]+)\/([^/]+)$/);
  if (screenMatch) {
    return {
      section: 'screen',
      gorSlug: null,
      tvTarget: {
        slug: decodeURIComponent(screenMatch[1]),
        courtCode: decodeURIComponent(screenMatch[2]),
        token: params.get('token') || '',
      },
    };
  }
  if (pathname === '/screen') {
    return { section: 'screen', gorSlug: null };
  }

  // Zero-Friction Public GOR Link: app.com/{slug-gor}
  const slugMatch = pathname.match(/^\/([a-z0-9-]+)$/i);
  if (slugMatch) {
    return { section: 'landing', gorSlug: slugMatch[1].toLowerCase() };
  }

  return { section: 'landing', gorSlug: null };
}

export default function App() {
  const initialRoute = parseLocationRoute();
  const [section, setSection] = useState<ActiveSection>(initialRoute.section);
  const [activeGorSlug, setActiveGorSlug] = useState<string | null>(initialRoute.gorSlug);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('t-senayan');

  // Screen TV deep link params (defaults to isolated DEMO TV when not deep-linked)
  const [tvTarget, setTvTarget] = useState(
    initialRoute.tvTarget ?? DEMO_TV_DEFAULT
  );

  // Google OAuth User State (Bearer token held strictly in JS memory)
  const [currentUser, setCurrentUser] = useState<Player | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [authCallback, setAuthCallback] = useState<((u: Player) => void) | null>(null);
  const [playerRefreshTick, setPlayerRefreshTick] = useState(0);

  // Restore persistent HttpOnly session cookie on page reload
  useEffect(() => {
    api
      .getMe()
      .then((res) => {
        if (res.token) {
          setAuthToken(res.token);
        }
        setCurrentUser(res.user);
        if (res.user.tenantId) {
          setSelectedTenantId(res.user.tenantId);
        }
      })
      .catch(() => {
        // Not logged in yet — stay in public guest state
      });
  }, []);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setCurrentUser(null);
    setMobileMenuOpen(false);
    handleNavigate('landing');
  };

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseLocationRoute();
      setSection(parsed.section);
      setActiveGorSlug(parsed.gorSlug);
      if (parsed.tvTarget) {
        setTvTarget(parsed.tvTarget);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) {
        setWorkspaceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const pushPath = (nextPath: string) => {
    if (window.location.pathname + window.location.search !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  };

  const openAuthModal = (reason?: string, onAuthed?: (u: Player) => void) => {
    setAuthReason(reason);
    setAuthCallback(() => onAuthed || null);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (user: Player) => {
    setCurrentUser(user);
    if (user.tenantId) {
      setSelectedTenantId(user.tenantId);
    }
    if (authCallback) {
      authCallback(user);
      setAuthCallback(null);
      return;
    }
    // Auto-route authenticated staff/owners/super-admin to their RBAC workspace
    if (user.role === 'cashier') {
      handleNavigate('cashier');
    } else if (user.role === 'owner' || user.role === 'super_admin') {
      handleNavigate('owner');
    }
  };

  const handleNavigate = (next: ActiveSection) => {
    setSection(next);
    setMobileMenuOpen(false);
    setWorkspaceMenuOpen(false);
    if (next === 'landing') {
      setActiveGorSlug(null);
      pushPath('/');
    } else if (next === 'for-owners') {
      setActiveGorSlug(null);
      pushPath('/untuk-gor');
    } else if (next === 'screen') {
      const isDemoUser = !currentUser || currentUser.role === 'player';
      if (isDemoUser) {
        setTvTarget(DEMO_TV_DEFAULT);
        pushPath('/screen');
      } else {
        pushPath(
          `/screen/${encodeURIComponent(tvTarget.slug)}/${encodeURIComponent(
            tvTarget.courtCode
          )}?token=${encodeURIComponent(tvTarget.token)}`
        );
      }
    } else {
      pushPath(`/${next}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCourtScreen = (slug: string, courtCode: string, token: string) => {
    setTvTarget({ slug, courtCode, token });
    setSection('screen');
    setWorkspaceMenuOpen(false);
    pushPath(
      `/screen/${encodeURIComponent(slug)}/${encodeURIComponent(
        courtCode
      )}?token=${encodeURIComponent(token)}`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTenantWorkspace = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setSection('cashier');
    setWorkspaceMenuOpen(false);
    pushPath('/cashier');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOwnerUpgrade = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setSection('owner');
    setWorkspaceMenuOpen(false);
    pushPath('/owner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGorSlugChange = (slug: string | null) => {
    setActiveGorSlug(slug);
    pushPath(slug ? `/${encodeURIComponent(slug)}` : '/');
  };

  const isWorkspaceActive =
    section === 'cashier' || section === 'screen' || section === 'owner';

  const visibleWorkspaceItems = WORKSPACE_ITEMS.filter((item) => {
    if (!currentUser || currentUser.role === 'super_admin' || currentUser.role === 'player') {
      return true;
    }
    if (currentUser.role === 'cashier') {
      return item.id === 'cashier' || item.id === 'screen';
    }
    return true;
  });

  const roleBadgeLabel =
    currentUser?.role === 'super_admin'
      ? 'SUPER ADMIN'
      : currentUser?.role === 'owner'
      ? 'OWNER'
      : currentUser?.role === 'cashier'
      ? 'KASIR'
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-[#212120]">
      {/* Racqon-Style Light Architectural Header */}
      <header className="sticky top-0 z-40 border-b border-[#212120]/15 bg-[#FAFAFA]/95 backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-[1400px] items-stretch justify-between px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Signature Racqon Lime Brand Box */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => handleNavigate('landing')}
              className="font-display inline-flex items-center gap-2 bg-[#E0FF4F] px-5 py-3 text-sm font-black uppercase tracking-tight text-[#212120] transition-colors hover:bg-[#212120] hover:text-[#E0FF4F]"
            >
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-current" />
              SMASHCOURT
            </button>
          </div>

          {/* Zone 2: 3 Clear Public Navigation Links */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden items-center gap-2 lg:flex"
          >
            {PUBLIC_NAV_ITEMS.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`font-display px-4 py-2 text-[11px] font-bold uppercase tracking-wider transition-colors ${
                    active
                      ? 'bg-[#212120] text-[#E0FF4F]'
                      : 'text-[#212120] hover:bg-[#EFF0EC]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Workspace Dropdown + Primary Google Auth Pill */}
          <div className="flex items-center gap-2.5">
            {/* Workspace / Demo Dropdown (Kasir, TV, Owner) */}
            <div ref={workspaceRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setWorkspaceMenuOpen((v) => !v)}
                className={`font-display inline-flex items-center gap-1.5 border px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider transition-colors ${
                  isWorkspaceActive || workspaceMenuOpen
                    ? 'border-[#212120] bg-[#212120] text-[#E0FF4F]'
                    : 'border-[#212120]/25 bg-white text-[#212120] hover:border-[#212120] hover:bg-[#EFF0EC]'
                }`}
              >
                <span>
                  {currentUser && currentUser.role !== 'player'
                    ? 'Kelola GOR'
                    : 'Demo Kelola GOR'}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    workspaceMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {workspaceMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 border-2 border-[#212120] bg-white shadow-xl">
                  <div className="border-b border-[#212120]/15 bg-[#EFF0EC] px-4 py-2 font-display text-[10px] font-bold uppercase tracking-widest text-[#4F4F4E]">
                    Menu Operasional GOR
                  </div>
                  <div className="divide-y divide-[#212120]/10">
                    {visibleWorkspaceItems.map((item) => {
                      const active = section === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigate(item.id)}
                          className={`flex w-full flex-col px-4 py-3 text-left transition-colors ${
                            active
                              ? 'bg-[#212120] text-[#E0FF4F]'
                              : 'text-[#212120] hover:bg-[#EFF0EC]'
                          }`}
                        >
                          <span className="font-display text-[11px] font-bold uppercase tracking-wider">
                            {item.label}
                          </span>
                          <span
                            className={`mt-0.5 text-xs ${
                              active ? 'text-[#C5C5C4]' : 'text-[#4F4F4E]'
                            }`}
                          >
                            {item.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openAuthModal('Ganti akun Google atau periksa sesi.')}
                  className="font-display inline-flex max-w-[230px] items-center gap-2 rounded-full bg-[#212120] py-1.5 pr-1.5 pl-4 text-[11px] font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#00434A]"
                  title={`${currentUser.email} (${currentUser.role})`}
                >
                  {roleBadgeLabel && (
                    <span className="bg-[#E0FF4F] px-1.5 py-0.5 text-[9px] font-black text-[#212120]">
                      {roleBadgeLabel}
                    </span>
                  )}
                  <span className="truncate">{currentUser.name}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E0FF4F] text-[#212120]">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="hidden border border-[#212120]/25 bg-white px-3 py-2 text-xs font-bold text-[#BC2D3B] transition-colors hover:bg-red-50 sm:inline-flex"
                  title="Keluar dari sesi"
                >
                  Keluar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="font-display inline-flex items-center gap-2.5 rounded-full bg-[#212120] py-1.5 pr-1.5 pl-5 text-[11px] font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#00434A]"
              >
                <span>Login</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E0FF4F] text-[#212120]">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu Navigasi"
              className="flex h-10 w-10 items-center justify-center border border-[#212120]/20 text-[#212120] hover:bg-[#EFF0EC] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#212120]/15 bg-[#EFF0EC] px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-1">
              {PUBLIC_NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`font-display px-4 py-3 text-left text-xs font-bold uppercase tracking-wider ${
                    section === item.id
                      ? 'bg-[#212120] text-[#E0FF4F]'
                      : 'text-[#212120] hover:bg-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}

              <div className="mt-2 border-t border-[#212120]/15 pt-2">
                <div className="px-4 py-1 font-display text-[10px] font-bold uppercase tracking-widest text-[#4F4F4E]">
                  Demo Kelola GOR
                </div>
                {WORKSPACE_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`font-display block w-full px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wider ${
                      section === item.id
                        ? 'bg-[#212120] text-[#E0FF4F]'
                        : 'text-[#212120] hover:bg-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {currentUser && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-2 border-t border-[#212120]/15 px-4 pt-3 text-left text-xs font-bold text-[#BC2D3B]"
                >
                  Keluar ({currentUser.email})
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Active Workspace Viewport */}
      <main className="flex-1">
        {section === 'landing' && (
          <PublicGorLanding
            currentUser={currentUser}
            onRequestAuth={openAuthModal}
            onBookingCreated={() => setPlayerRefreshTick((n) => n + 1)}
            onSelectTenantWorkspace={handleSelectTenantWorkspace}
            onNavigateSection={handleNavigate}
            initialSlug={activeGorSlug}
            onSlugChange={handleGorSlugChange}
          />
        )}

        {section === 'for-owners' && (
          <GorOwnerLanding
            onSelectTenantWorkspace={handleSelectTenantWorkspace}
            onOwnerRegistered={(tenantId, user) => {
              setCurrentUser(user);
              setSelectedTenantId(tenantId);
              handleNavigate('owner');
            }}
            onNavigateSection={handleNavigate}
          />
        )}

        {section === 'cashier' && (
          <CashierMatrixWorkspace
            currentUser={currentUser}
            selectedTenantId={selectedTenantId}
            onSelectTenantId={setSelectedTenantId}
            onOpenCourtScreen={handleOpenCourtScreen}
            onOpenOwnerUpgrade={handleOpenOwnerUpgrade}
          />
        )}

        {section === 'player' && (
          <PlayerPortal
            key={playerRefreshTick}
            currentUser={currentUser}
            onRequestAuth={(reason) => openAuthModal(reason)}
            onUserUpdated={setCurrentUser}
          />
        )}

        {section === 'screen' && (
          <CourtTvScreen
            currentUser={currentUser}
            initialSlug={tvTarget.slug}
            initialCourtCode={tvTarget.courtCode}
            initialToken={tvTarget.token}
          />
        )}

        {section === 'owner' && (
          <OwnerAdminConsole
            currentUser={currentUser}
            selectedTenantId={selectedTenantId}
            onSelectTenantId={setSelectedTenantId}
            onOpenCourtScreen={handleOpenCourtScreen}
          />
        )}
      </main>

      {/* Racqon-Style Bold Editorial Dark Footer */}
      <footer className="border-t border-[#212120] bg-[#212120] text-[#C5C5C4]">
        <div className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 border-b border-white/15 pb-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="font-display inline-flex items-center gap-2 bg-[#E0FF4F] px-4 py-2 text-xs font-black uppercase tracking-wider text-[#212120]">
                SMASHCOURT · INDONESIA
              </div>
              <h2 className="font-display mt-5 text-3xl font-extrabold uppercase leading-tight text-white sm:text-4xl">
                Stay Ahead On <span className="text-[#E0FF4F]">Every Court.</span>
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-[#BABAB8]">
                Platform booking lapangan bulu tangkis real-time untuk pemain dan sistem operasional 1-layar untuk pemilik GOR modern.
              </p>
            </div>

            <div className="lg:col-span-3">
              <div className="font-display text-[11px] font-bold uppercase tracking-widest text-[#E0FF4F]">
                Untuk Pemain
              </div>
              <ul className="mt-4 space-y-2.5 text-sm">
                {PUBLIC_NAV_ITEMS.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className="font-medium text-white/80 transition-colors hover:text-[#E0FF4F]"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-3">
              <div className="font-display text-[11px] font-bold uppercase tracking-widest text-[#E0FF4F]">
                Demo Kelola GOR
              </div>
              <ul className="mt-4 space-y-2.5 text-sm">
                {WORKSPACE_ITEMS.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className="font-medium text-white/80 transition-colors hover:text-[#E0FF4F]"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Oversized Racqon Wordmark Strip */}
          <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
            <div className="font-display text-4xl font-black uppercase tracking-tighter text-white/10 sm:text-6xl lg:text-7xl select-none">
              SMASHCOURT
            </div>
            <div className="font-display text-[11px] font-bold uppercase tracking-widest text-[#E0FF4F]">
              PLAY · MANAGE · SCALE
            </div>
          </div>
        </div>
      </footer>

      <GoogleAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
        promptReason={authReason}
      />
    </div>
  );
}

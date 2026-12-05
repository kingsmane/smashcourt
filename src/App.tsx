import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { CashierMatrixWorkspace } from './components/CashierMatrixWorkspace';
import { CourtTvScreen } from './components/CourtTvScreen';
import { GoogleAuthModal } from './components/GoogleAuthModal';
import { OwnerAdminConsole } from './components/OwnerAdminConsole';
import { PlayerPortal } from './components/PlayerPortal';
import { PublicGorLanding } from './components/PublicGorLanding';
import { setAuthToken } from './lib/api';
import type { Player } from './types';

type ActiveSection = 'landing' | 'cashier' | 'player' | 'screen' | 'owner';

const NAV_ITEMS: Array<{ id: ActiveSection; label: string }> = [
  { id: 'landing', label: 'Cari GOR' },
  { id: 'cashier', label: 'Kasir Matrix' },
  { id: 'player', label: 'Portal Pemain' },
  { id: 'screen', label: 'Layar TV' },
  { id: 'owner', label: 'Konsol Owner' },
];

export default function App() {
  const [section, setSection] = useState<ActiveSection>('landing');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('t-senayan');

  // Screen TV deep link params
  const [tvTarget, setTvTarget] = useState({
    slug: 'gor-smash-senayan',
    courtCode: 'L1',
    token: 'tv-senayan-l1-98f2a',
  });

  // Google OAuth User State (Bearer token held strictly in JS memory)
  const [currentUser, setCurrentUser] = useState<Player | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [authCallback, setAuthCallback] = useState<((u: Player) => void) | null>(null);
  const [playerRefreshTick, setPlayerRefreshTick] = useState(0);

  const openAuthModal = (reason?: string, onAuthed?: (u: Player) => void) => {
    setAuthReason(reason);
    setAuthCallback(() => onAuthed || null);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (user: Player) => {
    setCurrentUser(user);
    if (authCallback) {
      authCallback(user);
      setAuthCallback(null);
    }
  };

  const handleOpenCourtScreen = (slug: string, courtCode: string, token: string) => {
    setTvTarget({ slug, courtCode, token });
    setSection('screen');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTenantWorkspace = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setSection('cashier');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOwnerUpgrade = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setSection('owner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F7F5] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#1F3B32] bg-[#0B1915] text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single clean text wordmark */}
          <button
            type="button"
            onClick={() => setSection('landing')}
            className="shrink-0 whitespace-nowrap text-lg font-extrabold tracking-tight text-white transition-opacity hover:opacity-90"
          >
            SmashCourt
          </button>

          {/* Zone 2: 5 single-line clean typography nav links */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden items-center gap-6 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 py-1 text-sm font-semibold transition-colors ${
                    active
                      ? 'border-[#C5F82A] text-[#C5F82A]'
                      : 'border-transparent text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex shrink-0 items-center gap-2">
            {currentUser ? (
              <button
                type="button"
                onClick={() => openAuthModal('Ganti akun Google atau keluar sesi.')}
                className="max-w-[160px] shrink-0 truncate whitespace-nowrap rounded-lg bg-[#C5F82A] px-4 py-2 text-xs font-bold text-[#0B1915] transition-opacity hover:opacity-90"
                title={currentUser.email}
              >
                {currentUser.name}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="shrink-0 whitespace-nowrap rounded-lg bg-[#C5F82A] px-4 py-2 text-xs font-bold text-[#0B1915] transition-opacity hover:opacity-90"
              >
                Masuk Google
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu Navigasi"
              className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#1F3B32] bg-[#0B1915] px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`rounded-lg px-3 py-2 text-left text-sm font-semibold ${
                    section === item.id
                      ? 'bg-[#132822] text-[#C5F82A]'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthToken(null);
                    setCurrentUser(null);
                    setMobileMenuOpen(false);
                  }}
                  className="mt-1 border-t border-white/10 px-3 pt-2 text-left text-xs font-semibold text-red-300"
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
          />
        )}

        {section === 'cashier' && (
          <CashierMatrixWorkspace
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
            initialSlug={tvTarget.slug}
            initialCourtCode={tvTarget.courtCode}
            initialToken={tvTarget.token}
          />
        )}

        {section === 'owner' && (
          <OwnerAdminConsole
            selectedTenantId={selectedTenantId}
            onSelectTenantId={setSelectedTenantId}
            onOpenCourtScreen={handleOpenCourtScreen}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="font-semibold text-slate-700">
            SmashCourt · Platform Operasional GOR Bulu Tangkis Multi-Tenant
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="transition-colors hover:text-slate-900"
              >
                {item.label}
              </button>
            ))}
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

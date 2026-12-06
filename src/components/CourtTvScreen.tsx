import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  QrCode,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { api, floorTypeLabel, formatHourRange } from '../lib/api';
import { DEMO_TV_DEFAULT, demoApi, isDemoTvTarget } from '../lib/demoSandbox';
import type { Player } from '../types';

interface CourtTvScreenProps {
  currentUser?: Player | null;
  initialSlug?: string;
  initialCourtCode?: string;
  initialToken?: string;
}

type SimMode = 'auto' | 'active' | 'ad_break' | 'warning' | 'times_up' | 'idle';

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
    secs
  ).padStart(2, '0')}`;
}

function playGentleChime(type: 'warning' | 'over') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(type === 'warning' ? 660 : 440, ctx.currentTime);
    if (type === 'over') {
      osc.frequency.setValueAtTime(330, ctx.currentTime + 0.25);
    }
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
  } catch {
    // Browser autoplay policy may block audio before interaction
  }
}

export const CourtTvScreen: React.FC<CourtTvScreenProps> = ({
  currentUser,
  initialSlug = DEMO_TV_DEFAULT.slug,
  initialCourtCode = DEMO_TV_DEFAULT.courtCode,
  initialToken = DEMO_TV_DEFAULT.token,
}) => {
  const [slug, setSlug] = useState(initialSlug);
  const [courtCode, setCourtCode] = useState(initialCourtCode);
  const [token, setToken] = useState(initialToken);
  const isStaffOrOwner =
    currentUser?.role === 'owner' ||
    currentUser?.role === 'cashier' ||
    currentUser?.role === 'super_admin';
  const isDemoMode = !isStaffOrOwner && (isDemoTvTarget(slug, token) || !token);
  const [availableScreens, setAvailableScreens] = useState<
    Array<{
      label: string;
      slug: string;
      courtCode: string;
      token: string;
    }>
  >([]);

  const [screenData, setScreenData] = useState<Awaited<
    ReturnType<typeof api.getCourtScreenData>
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(4825);
  const [adIndex, setAdIndex] = useState(0);
  const [showingAd, setShowingAd] = useState(false);
  const [simMode, setSimMode] = useState<SimMode>('auto');
  const [soundOn, setSoundOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const tvContainerRef = useRef<HTMLDivElement | null>(null);
  const secondsSinceLastAdRef = useRef(0);
  const adElapsedRef = useRef(0);

  // Discover available courts & device tokens (isolated DEMO data for guests/players; scoped to own GOR for Owner/Cashier)
  useEffect(() => {
    const loadChoices = async () => {
      if (!isStaffOrOwner) {
        if (isDemoMode) {
          const demoScreens = await demoApi.getDemoScreens();
          setAvailableScreens(demoScreens);
          if (demoScreens.length > 0 && !demoScreens.some((i) => i.courtCode === courtCode)) {
            setSlug(demoScreens[0].slug);
            setCourtCode(demoScreens[0].courtCode);
            setToken(demoScreens[0].token);
          }
        } else {
          // Direct deep-link TV mode: never enumerate other real GORs/tokens
          setAvailableScreens([]);
        }
        return;
      }

      const isTenantScoped =
        (currentUser?.role === 'owner' || currentUser?.role === 'cashier') &&
        Boolean(currentUser.tenantId);

      const pub = await api.getPublicTenants({});
      const targetTenants = isTenantScoped
        ? pub.tenants.filter((c) => c.tenant.id === currentUser!.tenantId)
        : pub.tenants;

      const items: Array<{
        label: string;
        slug: string;
        courtCode: string;
        token: string;
      }> = [];
      for (const card of targetTenants) {
        try {
          const ws = await api.getTenantWorkspace(
            card.tenant.id,
            new Date().toISOString().slice(0, 10)
          );
          for (const c of ws.courts.filter((ct) => ct.status === 'active')) {
            const scr = ws.screens.find((s) => s.courtId === c.id);
            if (scr) {
              items.push({
                label: `${card.tenant.name} — ${c.name}`,
                slug: card.tenant.slug,
                courtCode: c.code,
                token: scr.deviceToken,
              });
            }
          }
        } catch {
          // Skip unauthorized tenants
        }
      }
      setAvailableScreens(items);

      // If logged in as Owner/Cashier, auto-switch TV screen to their own GOR's court
      if (isTenantScoped && items.length > 0 && !items.some((i) => i.slug === slug)) {
        setSlug(items[0].slug);
        setCourtCode(items[0].courtCode);
        setToken(items[0].token);
      }
    };
    loadChoices().catch(() => {});
  }, [currentUser?.id, currentUser?.role, currentUser?.tenantId, isDemoMode, isStaffOrOwner]);

  useEffect(() => {
    setSlug(initialSlug);
    setCourtCode(initialCourtCode);
    setToken(initialToken);
  }, [initialSlug, initialCourtCode, initialToken]);

  // Lightweight polling every 30s (offline-resilient local countdown continues even if Wi-Fi drops)
  useEffect(() => {
    let active = true;
    const fetchScreen = async () => {
      try {
        const res = isDemoMode
          ? await demoApi.getCourtScreenData(slug, courtCode, token)
          : await api.getCourtScreenData(slug, courtCode, token);
        if (!active) return;
        setScreenData(res);
        setSoundOn(res.screen.soundEnabled);
        setError(null);
        if (res.activeBooking) {
          const serverNow = res.serverTimeIso ? new Date(res.serverTimeIso) : new Date();
          const endDt = new Date(serverNow);
          endDt.setHours(res.activeBooking.endHour, 0, 0, 0);
          const diff = Math.floor((endDt.getTime() - serverNow.getTime()) / 1000);
          setRemainingSec(Math.max(0, diff));
        } else {
          setRemainingSec(0);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal terhubung ke server screen.');
      }
    };

    fetchScreen();
    const poll = setInterval(fetchScreen, 30_000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [slug, courtCode, token, isDemoMode]);

  // Client-side local 1-second timer + automatic Ad Break rotation
  useEffect(() => {
    const tick = setInterval(() => {
      setRemainingSec((prev) => {
        const next = Math.max(0, prev - 1);
        if (soundOn && simMode === 'auto') {
          if (next === 300) playGentleChime('warning');
          if (next === 0 && prev === 1) playGentleChime('over');
        }
        return next;
      });

      if (!screenData || screenData.ads.length === 0) return;

      const intervalSec = screenData.screen.adIntervalSec || 25;
      const durationSec = screenData.screen.adDurationSec || 10;

      if (simMode === 'auto') {
        if (showingAd) {
          adElapsedRef.current += 1;
          if (adElapsedRef.current >= durationSec) {
            adElapsedRef.current = 0;
            secondsSinceLastAdRef.current = 0;
            setShowingAd(false);
            setAdIndex((i) => (i + 1) % screenData.ads.length);
          }
        } else {
          secondsSinceLastAdRef.current += 1;
          if (secondsSinceLastAdRef.current >= intervalSec) {
            secondsSinceLastAdRef.current = 0;
            adElapsedRef.current = 0;
            setShowingAd(true);
          }
        }
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [screenData, showingAd, simMode, soundOn]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && tvContainerRef.current) {
      tvContainerRef.current.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Determine effective state across the 4 PRD Screen Modes
  const effectiveMode: 'active' | 'ad_break' | 'warning' | 'times_up' | 'idle' = (() => {
    if (simMode !== 'auto') return simMode;
    if (!screenData?.activeBooking) return 'idle';
    if (remainingSec <= 0) return 'times_up';
    if (remainingSec <= 300) return 'warning'; // Warning halts ads automatically!
    if (showingAd && screenData.ads.length > 0) return 'ad_break';
    return 'active';
  })();

  const displaySeconds =
    simMode === 'warning'
      ? Math.min(remainingSec > 0 ? remainingSec : 289, 289)
      : simMode === 'times_up'
      ? 0
      : simMode === 'active'
      ? remainingSec > 0
        ? remainingSec
        : 3600
      : remainingSec;

  const currentAd = screenData?.ads[adIndex % Math.max(1, screenData?.ads.length || 1)];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Discreet Operator Control Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#212120]/15 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={`${slug}|${courtCode}|${token}`}
            onChange={(e) => {
              const [s, c, t] = e.target.value.split('|');
              if (s && c && t) {
                setSlug(s);
                setCourtCode(c);
                setToken(t);
              }
            }}
            aria-label="Pilih Perangkat TV Lapangan"
            className="rounded-none border border-[#212120]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#212120]"
          >
            {availableScreens.map((item) => (
              <option
                key={`${item.slug}-${item.courtCode}`}
                value={`${item.slug}|${item.courtCode}|${item.token}`}
              >
                {item.label}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1 rounded-none bg-[#EFF0EC] p-1">
            {[
              { id: 'auto', label: 'Otomatis' },
              { id: 'active', label: '1. Main' },
              { id: 'ad_break', label: '2. Jeda Iklan' },
              { id: 'warning', label: '3. Sisa 5 Mnt' },
              { id: 'times_up', label: '4. Waktu Habis' },
              { id: 'idle', label: 'Idle / Kosong' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setSimMode(m.id as SimMode);
                  if (m.id === 'warning' && soundOn) playGentleChime('warning');
                  if (m.id === 'times_up' && soundOn) playGentleChime('over');
                }}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  simMode === m.id
                    ? 'bg-[#212120] text-[#E0FF4F]'
                    : 'text-[#4F4F4E] hover:text-[#212120]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#212120]/25 px-3 py-1.5 text-xs font-semibold text-[#212120] hover:bg-[#FAFAFA]"
          >
            {soundOn ? <Volume2 className="h-4 w-4 text-emerald-600" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            Chime {soundOn ? 'Aktif' : 'Mati'}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-none bg-[#212120] px-3.5 py-1.5 text-xs font-bold text-[#E0FF4F]"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            Layar Penuh TV
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-none border border-red-300 bg-red-50 p-10 text-center text-red-900">
          <div className="text-lg font-bold">Akses Perangkat TV Ditolak</div>
          <p className="mt-2 text-sm">{error}</p>
        </div>
      ) : !screenData ? (
        <div className="h-[580px] animate-pulse rounded-none bg-[#212120]" />
      ) : (
        <div
          ref={tvContainerRef}
          className={`relative flex flex-col justify-between overflow-hidden rounded-none transition-colors duration-300 ${
            isFullscreen
              ? 'h-screen w-screen min-h-screen border-0'
              : 'min-h-[600px] border'
          } ${
            effectiveMode === 'warning'
              ? 'border-amber-400 bg-[#FFFBEB] text-amber-950'
              : effectiveMode === 'times_up'
              ? 'border-red-500 bg-[#991B1B] text-white'
              : 'border-[#3A3A38] bg-[#212120] text-white'
          }`}
        >
          {/* Floating Exit Fullscreen button (only visible in fullscreen) */}
          {isFullscreen && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="absolute right-5 bottom-12 z-30 inline-flex items-center gap-1.5 border border-white/25 bg-[#212120]/80 px-3 py-1.5 text-xs font-semibold text-white/80 opacity-40 backdrop-blur-xs transition-opacity hover:opacity-100"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Keluar Fullscreen
            </button>
          )}

          {/* MODE 2: AD BREAK MODE — Full-screen Partner Banner + Persistent Thin Top Timer Bar */}
          {effectiveMode === 'ad_break' && currentAd ? (
            <div className="relative flex h-full w-full flex-1 flex-col justify-between">
              {/* Thin Top Bar keeping remaining time always visible */}
              <div className="relative z-20 flex items-center justify-between border-b border-white/15 bg-[#212120]/95 px-6 py-4 text-white backdrop-blur-xs sm:px-10">
                <div className="flex items-center gap-3 text-base font-bold sm:text-xl">
                  <span>{screenData.court.name}</span>
                  <span className="text-[#8C8C89]">·</span>
                  <span className="text-slate-300">
                    {screenData.activeBooking?.customerName || 'Sesi Aktif'}
                  </span>
                </div>
                <div
                  className={`font-display font-black tabular-nums tracking-tight text-[#E0FF4F] ${
                    isFullscreen ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-4xl'
                  }`}
                >
                  SISA {formatCountdown(displaySeconds)}
                </div>
              </div>

              <img
                src={currentAd.mediaUrl}
                alt={currentAd.partnerName}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#212120]/95 via-[#212120]/70 to-transparent" />

              <div className="relative z-10 flex flex-1 flex-col justify-center px-10 py-12 sm:px-16">
                <div className="max-w-2xl">
                  <div className="text-sm font-semibold tracking-wide text-[#E0FF4F]">
                    Mitra Resmi {screenData.tenant.name} · {currentAd.partnerName}
                  </div>
                  <h2 className="mt-3 text-3xl font-extrabold leading-tight text-white sm:text-5xl">
                    {currentAd.headline}
                  </h2>
                  <p className="mt-4 text-lg text-slate-200">{currentAd.subtext}</p>
                </div>
              </div>

              <div className="relative z-20 flex items-center justify-between bg-black/50 px-6 py-2.5 text-xs text-slate-300">
                <span>Jeda Iklan Mitra · Kembali ke timer penuh otomatis</span>
                <span className="font-display">
                  Interval {screenData.screen.adIntervalSec}d · Durasi {screenData.screen.adDurationSec}d
                </span>
              </div>
            </div>
          ) : effectiveMode === 'idle' ? (
            /* IDLE MODE: Court Empty — Sponsor Slideshow + Booking QR Code */
            <div className="relative flex h-full w-full flex-1 flex-col justify-between p-8 sm:p-12">
              {currentAd && (
                <>
                  <img
                    src={currentAd.mediaUrl}
                    alt={currentAd.partnerName}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover opacity-35"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#212120] via-[#212120]/75 to-[#212120]/85" />
                </>
              )}

              <div className="relative z-10 flex items-center justify-between border-b border-white/15 pb-5">
                <div>
                  <div className="text-sm font-semibold text-[#E0FF4F]">
                    {screenData.tenant.name}
                  </div>
                  <h2 className="text-3xl font-extrabold text-white">
                    {screenData.court.name} · Tersedia Sekarang
                  </h2>
                </div>
                <div className="text-right font-display text-sm text-slate-300">
                  {floorTypeLabel(screenData.court.floorType)}
                </div>
              </div>

              <div className="relative z-10 my-8 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  {currentAd ? (
                    <>
                      <div className="text-xs font-semibold text-[#E0FF4F]">
                        Penawaran Mitra · {currentAd.partnerName}
                      </div>
                      <h3 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
                        {currentAd.headline}
                      </h3>
                      <p className="mt-3 max-w-xl text-base text-slate-300">
                        {currentAd.subtext}
                      </p>
                    </>
                  ) : (
                    <h3 className="text-3xl font-extrabold text-white">
                      Lapangan Siap Digunakan
                    </h3>
                  )}
                </div>

                <div className="rounded-none border border-white/15 bg-white p-6 text-center text-[#212120] lg:col-span-4">
                  <QrCode className="mx-auto h-28 w-28 text-[#212120]" />
                  <div className="mt-3 text-sm font-extrabold">
                    Scan untuk Booking Online
                  </div>
                  <div className="mt-1 font-display text-xs text-[#4F4F4E]">
                    smashcourt.id/{screenData.tenant.slug}
                  </div>
                </div>
              </div>

              <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-slate-300">
                <span>
                  Jadwal Berikutnya:{' '}
                  <strong className="text-white">
                    {screenData.nextBooking
                      ? `${screenData.nextBooking.customerName} (${formatHourRange(
                          screenData.nextBooking.startHour,
                          screenData.nextBooking.endHour
                        )})`
                      : 'Belum ada pesanan berikutnya'}
                  </strong>
                </span>
                <span className="font-display">Token: {screenData.screen.deviceToken}</span>
              </div>
            </div>
          ) : (
            /* MODE 1 (ACTIVE), MODE 3 (WARNING <=5m), MODE 4 (TIME'S UP) */
            <div className="flex h-full w-full flex-1 flex-col justify-between p-8 sm:p-12">
              {/* Top Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-current/15 pb-5">
                <div>
                  <div
                    className={`text-sm font-bold ${
                      effectiveMode === 'warning'
                        ? 'text-amber-700'
                        : effectiveMode === 'times_up'
                        ? 'text-red-200'
                        : 'text-[#E0FF4F]'
                    }`}
                  >
                    {screenData.tenant.name} · {floorTypeLabel(screenData.court.floorType)}
                  </div>
                  <h2 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
                    {screenData.court.name}
                  </h2>
                </div>

                <div className="text-right">
                  <div className="text-xs opacity-75">Penyewa / Grup Aktif</div>
                  <div className="text-2xl font-extrabold">
                    {screenData.activeBooking?.customerName || 'Budi Santoso'}
                  </div>
                  <div className="font-display text-sm tabular-nums opacity-80">
                    Sesi{' '}
                    {screenData.activeBooking
                      ? formatHourRange(
                          screenData.activeBooking.startHour,
                          screenData.activeBooking.endHour
                        )
                      : '19:00–21:00'}
                  </div>
                </div>
              </div>

              {/* Giant Readable Countdown (10–15 Meter Distance) */}
              <div className="my-8 text-center">
                <div
                  className={`text-sm font-bold tracking-widest uppercase ${
                    effectiveMode === 'warning'
                      ? 'text-amber-700'
                      : effectiveMode === 'times_up'
                      ? 'text-red-200'
                      : 'text-slate-400'
                  }`}
                >
                  {effectiveMode === 'warning'
                    ? 'PERINGATAN — SISA WAKTU KURANG DARI 5 MENIT'
                    : effectiveMode === 'times_up'
                    ? 'SESI BERMAIN SELESAI'
                    : 'SISA WAKTU BERMAIN'}
                </div>

                <div
                  className={`mt-4 font-display font-black leading-none tracking-tight tabular-nums ${
                    effectiveMode === 'times_up'
                      ? isFullscreen
                        ? 'text-[clamp(4rem,10vw,11rem)]'
                        : 'text-[clamp(3.25rem,8vw,7.5rem)]'
                      : isFullscreen
                      ? 'text-[clamp(6rem,16vw,20rem)]'
                      : 'text-[clamp(4.5rem,13vw,13rem)]'
                  } ${
                    effectiveMode === 'warning'
                      ? 'text-amber-600'
                      : effectiveMode === 'times_up'
                      ? 'text-white'
                      : 'text-[#E0FF4F]'
                  }`}
                >
                  {effectiveMode === 'times_up'
                    ? 'WAKTU HABIS'
                    : formatCountdown(displaySeconds)}
                </div>

                {effectiveMode === 'warning' && (
                  <p className="mt-3 text-base font-semibold text-amber-800">
                    Rotasi iklan dihentikan otomatis. Harap bersiap mengakhiri sesi atau perpanjang di kasir.
                  </p>
                )}
              </div>

              {/* Bottom Info Strip */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-current/15 pt-5 text-sm">
                <div>
                  <span className="opacity-75">Jadwal Berikutnya: </span>
                  <strong className="font-bold">
                    {screenData.nextBooking
                      ? `${screenData.nextBooking.customerName} (${formatHourRange(
                          screenData.nextBooking.startHour,
                          screenData.nextBooking.endHour
                        )})`
                      : 'Lapangan kosong setelah sesi ini'}
                  </strong>
                </div>
                <div className="flex items-center gap-3 font-display text-xs opacity-75">
                  <span className="inline-flex items-center gap-1.5">
                    <Wifi className="h-3.5 w-3.5" />
                    Timer Lokal Tahan Putus Wi-Fi
                  </span>
                  <span>·</span>
                  <span>
                    /screen/{screenData.tenant.slug}/{screenData.court.code}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Check, X } from 'lucide-react';
import { api, formatRp, setAuthToken } from '../lib/api';
import type { Player, SubscriptionPlan } from '../types';

interface GorOwnerLandingProps {
  onSelectTenantWorkspace: (tenantId: string) => void;
  onOwnerRegistered?: (tenantId: string, user: Player) => void;
  onNavigateSection: (section: 'landing' | 'for-owners' | 'cashier' | 'player' | 'screen' | 'owner') => void;
}

export const GorOwnerLanding: React.FC<GorOwnerLandingProps> = ({
  onSelectTenantWorkspace,
  onOwnerRegistered,
  onNavigateSection,
}) => {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);

  // Self-Service Register GOR Modal
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    name: '',
    ownerEmail: '',
    city: 'Jakarta Selatan',
    address: '',
    whatsappNumber: '',
    planId: 'growth',
  });
  const [regError, setRegError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  useEffect(() => {
    api
      .getPlans()
      .then((res) => setPlans(res.plans))
      .finally(() => setLoadingPlans(false));
  }, []);

  const handleRegisterGor = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegBusy(true);
    setRegError(null);
    try {
      const res = await api.registerTenant(regForm);
      setRegisterOpen(false);
      if (res.token) {
        setAuthToken(res.token);
      }
      if (res.user && onOwnerRegistered) {
        onOwnerRegistered(res.tenant.id, res.user);
      } else {
        onSelectTenantWorkspace(res.tenant.id);
      }
    } catch (err) {
      setRegError((err as Error).message);
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <div className="bg-[#FAFAFA] text-[#212120]">
      {/* 1. B2B OWNER HERO — Sharp Racqon Editorial Layout */}
      <section className="relative overflow-hidden border-b border-[#212120]/15 bg-[#212120] text-white">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 lg:grid-cols-12">
          <div className="flex flex-col justify-between border-b border-white/15 px-4 py-12 sm:px-6 lg:col-span-7 lg:border-r lg:border-b-0 lg:px-10 lg:py-16">
            <div>
              <div className="font-display inline-flex items-center gap-2 bg-[#E0FF4F] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-widest text-[#212120]">
                UNTUK PEMILIK &amp; PENGELOLA GOR
              </div>

              <h1 className="font-display mt-7 text-4xl font-black uppercase leading-[1.05] tracking-tight text-white sm:text-5xl xl:text-[58px]">
                Kelola GOR Dalam{' '}
                <span className="inline-block bg-[#E0FF4F] px-3 py-1 text-[#212120]">
                  1 Layar.
                </span>{' '}
                Monetisasi TV Iklan.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-[#C5C5C4]">
                Ubah operasional GOR bulu tangkis Anda dari pencatatan manual menjadi sistem modern: matriks kasir 1-layar, POS kantin open bill, pembayaran Hybrid QRIS Dinamis, hingga layar TV timer beriklan mitra mulai Rp25.000/bulan.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => setRegisterOpen(true)}
                  className="font-display inline-flex items-center gap-3 rounded-full bg-[#E0FF4F] py-2 pr-2 pl-6 text-xs font-black uppercase tracking-wider text-[#212120] transition-colors hover:bg-[#BCD73C]"
                >
                  <span>Daftarkan GOR Sekarang</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#212120] text-[#E0FF4F]">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateSection('cashier')}
                  className="font-display inline-flex items-center gap-2 border-2 border-white/30 bg-transparent px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:border-[#E0FF4F] hover:text-[#E0FF4F]"
                >
                  Coba Demo Kasir
                </button>
              </div>
            </div>

            <div className="mt-12 grid grid-cols-3 border-t border-white/15 pt-6">
              <div className="pr-4">
                <div className="font-display text-2xl font-black text-[#E0FF4F] sm:text-3xl">
                  Rp25K
                </div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wide text-[#C5C5C4]">
                  Mulai / Bulan
                </div>
              </div>
              <div className="border-x border-white/15 px-4">
                <div className="font-display text-2xl font-black text-white sm:text-3xl">
                  100%
                </div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wide text-[#C5C5C4]">
                  Bersih ke GOR
                </div>
              </div>
              <div className="pl-4">
                <div className="font-display text-2xl font-black text-white sm:text-3xl">
                  5 Mnt
                </div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wide text-[#C5C5C4]">
                  Setup Mandiri
                </div>
              </div>
            </div>
          </div>

          <div className="relative min-h-[360px] bg-[#282827] lg:col-span-5 lg:min-h-[540px]">
            <img
              src="/src/assets/images/court_vinyl_pro_1796457432602.jpg"
              alt="Lapangan bulu tangkis komersial modern"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#212120] via-[#212120]/20 to-transparent" />

            <button
              type="button"
              onClick={() => onNavigateSection('screen')}
              className="font-display absolute top-6 right-6 flex h-28 w-28 flex-col items-center justify-center rounded-full border-2 border-[#212120] bg-[#E0FF4F] text-center text-[10px] font-black uppercase leading-tight text-[#212120] transition-transform hover:scale-105"
            >
              <span>DEMO</span>
              <span>TV SCREEN</span>
              <ArrowUpRight className="mt-1 h-4 w-4" />
            </button>

            <div className="absolute right-0 bottom-0 left-0 border-t border-white/15 bg-[#212120]/90 p-6 backdrop-blur-xs">
              <div className="font-display text-[10px] font-bold uppercase tracking-widest text-[#E0FF4F]">
                ZERO-FRICTION PUBLIC LINK
              </div>
              <div className="font-display mt-1 text-base font-extrabold uppercase text-white">
                Pasang Link GOR di Bio Instagram &amp; WhatsApp
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ELECTRIC LIME MARQUEE */}
      <div className="overflow-hidden border-b border-[#212120] bg-[#E0FF4F] py-3.5 text-[#212120]">
        <div className="animate-racqon-marquee font-display text-xs font-black uppercase tracking-widest">
          {[0, 1].map((loop) => (
            <div key={loop} className="flex shrink-0 items-center gap-10 pr-10">
              <span>★ KASIR MATRIX 1-LAYAR</span>
              <span>★ POS KANTIN OPEN BILL</span>
              <span>★ LAYAR TV TIMER &amp; SLOT IKLAN</span>
              <span>★ PEMBAYARAN HYBRID QRIS DINAMIS</span>
              <span>★ MEMBER RUTIN &amp; SESI MABAR</span>
              <span>★ CRM LOYALTY STAMP</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3. EKOSISTEM OPERASIONAL (3 Workspace Cards) */}
      <section className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-end gap-8 border-b border-[#212120]/15 pb-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="font-display inline-block bg-[#212120] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#E0FF4F]">
              WORKSPACE LIVE DEMO
            </span>
            <h2 className="font-display mt-4 text-3xl font-black uppercase leading-tight text-[#212120] sm:text-4xl">
              Coba Langsung Seluruh Modul Operasional
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-[#4F4F4E] lg:col-span-5">
            Klik modul di bawah untuk menjajal langsung alur kerja kasir, layar TV lapangan, hingga pengaturan owner &amp; pencairan dana QRIS.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 border-t border-l border-[#212120]/20 md:grid-cols-3">
          {[
            {
              num: '01',
              title: 'Kasir Matrix 1-Layar',
              desc: 'Pantau seluruh lapangan & jam dalam satu grid interaktif. Input walk-in, member rutin, sesi mabar, dan gabung nota kantin open bill.',
              cta: 'Buka Kasir Matrix',
              target: 'cashier' as const,
            },
            {
              num: '02',
              title: 'Layar TV & Iklan Mitra',
              desc: 'Countdown timer otomatis per lapangan dengan 4 mode (Active, Ad Break, Warning 5 menit, Idle QR) untuk menjual slot iklan sponsor lokal.',
              cta: 'Buka Layar TV',
              target: 'screen' as const,
            },
            {
              num: '03',
              title: 'Konsol Owner & Payout',
              desc: 'Atur lapangan, voucher jam sepi, materi iklan TV, rekening bank / KYC QRIS Dinamis, CRM pelanggan loyal, dan tarik saldo.',
              cta: 'Buka Konsol Owner',
              target: 'owner' as const,
            },
          ].map((feat) => (
            <div
              key={feat.num}
              className="flex flex-col justify-between border-r border-b border-[#212120]/20 bg-white p-8 transition-colors hover:bg-[#EFF0EC]"
            >
              <div>
                <div className="font-display text-4xl font-black text-[#212120]">
                  <span className="bg-[#E0FF4F] px-2">{feat.num}</span>
                </div>
                <h3 className="font-display mt-5 text-xl font-extrabold uppercase text-[#212120]">
                  {feat.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#4F4F4E]">
                  {feat.desc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection(feat.target)}
                className="font-display mt-8 inline-flex w-fit items-center gap-2 bg-[#212120] px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-[#E0FF4F] transition-colors hover:bg-[#00434A]"
              >
                <span>{feat.cta}</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 4. FLEXIBLE SAAS PLANS */}
      <section className="border-t border-[#212120]/15 bg-[#EFF0EC] py-20">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#212120]/15 pb-8">
            <div>
              <span className="font-display inline-block bg-[#212120] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#E0FF4F]">
                FLEXIBLE PLANS
              </span>
              <h2 className="font-display mt-4 text-3xl font-black uppercase text-[#212120] sm:text-4xl">
                Paket Langganan Berdasarkan Jumlah Lapangan
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-[#4F4F4E]">
                Lebih murah dari tarif sewa 1 jam lapangan. Jual 1–2 slot iklan mitra di TV lapangan untuk menutup biaya software Anda setiap bulan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRegisterOpen(true)}
              className="font-display inline-flex items-center gap-2 rounded-full bg-[#212120] py-2 pr-2 pl-6 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#00434A]"
            >
              <span>Daftarkan GOR</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E0FF4F] text-[#212120]">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </button>
          </div>

          {loadingPlans ? (
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-96 animate-pulse border border-[#212120]/15 bg-white" />
              ))}
            </div>
          ) : (
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {plans.map((plan) => {
                const featured = plan.id === 'growth';
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between border ${
                      featured
                        ? 'border-[#212120] bg-[#212120] text-white'
                        : 'border-[#212120]/20 bg-white text-[#212120]'
                    }`}
                  >
                    <div>
                      <div
                        className={`font-display flex items-center justify-between px-7 py-3 text-[10px] font-black uppercase tracking-widest ${
                          featured
                            ? 'bg-[#E0FF4F] text-[#212120]'
                            : 'border-b border-[#212120]/15 bg-[#FAFAFA] text-[#4F4F4E]'
                        }`}
                      >
                        <span>{plan.tagline}</span>
                        {featured && <span>★ POPULER</span>}
                      </div>

                      <div className="p-7">
                        <h3 className="font-display text-2xl font-black uppercase">
                          {plan.name}
                        </h3>
                        <div className="mt-4 flex items-baseline gap-1.5 border-b border-current/15 pb-6">
                          <span className="font-display text-3xl font-black tabular-nums sm:text-4xl">
                            {formatRp(plan.priceMonthly)}
                          </span>
                          <span
                            className={`text-xs font-semibold uppercase ${
                              featured ? 'text-[#C5C5C4]' : 'text-[#4F4F4E]'
                            }`}
                          >
                            / bulan
                          </span>
                        </div>

                        <ul
                          className={`mt-6 space-y-3 text-sm ${
                            featured ? 'text-[#E3E4DF]' : 'text-[#4F4F4E]'
                          }`}
                        >
                          <li className="flex items-start gap-2.5">
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                featured ? 'text-[#E0FF4F]' : 'text-[#00434A]'
                              }`}
                            />
                            <span>
                              Maksimal{' '}
                              <strong className={featured ? 'text-[#E0FF4F]' : 'text-[#212120]'}>
                                {plan.maxCourts === null
                                  ? 'Unlimited'
                                  : `${plan.maxCourts} lapangan aktif`}
                              </strong>
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                featured ? 'text-[#E0FF4F]' : 'text-[#00434A]'
                              }`}
                            />
                            <span>
                              Slot iklan TV mitra:{' '}
                              <strong className={featured ? 'text-[#E0FF4F]' : 'text-[#212120]'}>
                                {plan.maxAds === null ? 'Unlimited' : `${plan.maxAds} iklan`}
                              </strong>
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                featured ? 'text-[#E0FF4F]' : 'text-[#00434A]'
                              }`}
                            />
                            <span>
                              Akun admin/kasir:{' '}
                              <strong className={featured ? 'text-[#E0FF4F]' : 'text-[#212120]'}>
                                {plan.maxStaff === null
                                  ? 'Multi-kasir & Shift'
                                  : `${plan.maxStaff} akun`}
                              </strong>
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                featured ? 'text-[#E0FF4F]' : 'text-[#00434A]'
                              }`}
                            />
                            <span>
                              POS Kantin &amp; Voucher:{' '}
                              <strong>{plan.hasPos ? 'Termasuk' : 'Upgrade ke Growth'}</strong>
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                featured ? 'text-[#E0FF4F]' : 'text-[#00434A]'
                              }`}
                            />
                            <span>
                              Pembayaran:{' '}
                              <strong>
                                {plan.hasPg
                                  ? 'Hybrid (Manual + QRIS Dinamis PG)'
                                  : 'Manual + QRIS Statis'}
                              </strong>
                            </span>
                          </li>
                        </ul>
                      </div>
                    </div>

                    <div className="px-7 pb-7">
                      <button
                        type="button"
                        onClick={() => {
                          setRegForm((prev) => ({ ...prev, planId: plan.id }));
                          setRegisterOpen(true);
                        }}
                        className={`font-display flex w-full items-center justify-center gap-2 py-3.5 text-xs font-black uppercase tracking-wider transition-colors ${
                          featured
                            ? 'bg-[#E0FF4F] text-[#212120] hover:bg-[#BCD73C]'
                            : 'bg-[#212120] text-white hover:bg-[#00434A]'
                        }`}
                      >
                        <span>Mulai {plan.name}</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 5. BOLD LIME CTA BANNER */}
      <section className="border-t border-[#212120] bg-[#E0FF4F] py-16 text-[#212120]">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="font-display text-xs font-black uppercase tracking-widest">
              SELF-SERVICE ONBOARDING
            </div>
            <h2 className="font-display mt-3 text-3xl font-black uppercase leading-tight sm:text-5xl">
              Aktifkan GOR Anda Dalam 5 Menit.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setRegisterOpen(true)}
            className="font-display inline-flex items-center gap-3 rounded-full bg-[#212120] py-2.5 pr-2.5 pl-7 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#00434A]"
          >
            <span>Daftarkan GOR</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E0FF4F] text-[#212120]">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      </section>

      {/* Self-Service Register GOR Modal */}
      {registerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#212120]/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg border-2 border-[#212120] bg-white shadow-2xl">
            <div className="flex items-start justify-between bg-[#212120] px-6 py-5 text-white">
              <div>
                <h3 className="font-display text-base font-extrabold uppercase text-[#E0FF4F]">
                  Pendaftaran GOR Self-Service
                </h3>
                <p className="mt-1 text-xs text-[#C5C5C4]">
                  Otomatis membuat 2 lapangan awal, tarif standar, dan token TV Screen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                className="p-1 text-[#C5C5C4] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              {regError && (
                <div className="mb-4 border-l-4 border-[#BC2D3B] bg-red-50 px-3 py-2 text-xs font-medium text-[#BC2D3B]">
                  {regError}
                </div>
              )}

              <form onSubmit={handleRegisterGor} className="space-y-4">
                <div>
                  <label className="font-display text-[11px] font-bold uppercase tracking-wider text-[#212120]">
                    Nama GOR Bulu Tangkis
                  </label>
                  <input
                    type="text"
                    required
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    placeholder="Contoh: GOR Cendrawasih Sport"
                    className="mt-1.5 w-full border border-[#212120]/30 px-3.5 py-2.5 text-sm focus:border-[#212120] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-display text-[11px] font-bold uppercase tracking-wider text-[#212120]">
                    Email Google (Gmail) Pemilik GOR
                  </label>
                  <input
                    type="email"
                    required
                    value={regForm.ownerEmail}
                    onChange={(e) => setRegForm({ ...regForm, ownerEmail: e.target.value })}
                    placeholder="pemilik.gor@gmail.com"
                    className="mt-1.5 w-full border border-[#212120]/30 px-3.5 py-2.5 text-sm focus:border-[#212120] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#4F4F4E]">
                    Email ini otomatis mendapat hak akses <strong>Owner GOR</strong> saat login menggunakan Google.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="font-display text-[11px] font-bold uppercase tracking-wider text-[#212120]">
                      Kota
                    </label>
                    <input
                      type="text"
                      required
                      value={regForm.city}
                      onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                      className="mt-1.5 w-full border border-[#212120]/30 px-3.5 py-2.5 text-sm focus:border-[#212120] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-display text-[11px] font-bold uppercase tracking-wider text-[#212120]">
                      WhatsApp Admin GOR
                    </label>
                    <input
                      type="tel"
                      required
                      value={regForm.whatsappNumber}
                      onChange={(e) =>
                        setRegForm({ ...regForm, whatsappNumber: e.target.value })
                      }
                      placeholder="62812xxxxxxx"
                      className="mt-1.5 w-full border border-[#212120]/30 px-3.5 py-2.5 text-sm focus:border-[#212120] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-display text-[11px] font-bold uppercase tracking-wider text-[#212120]">
                    Alamat Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={regForm.address}
                    onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                    placeholder="Jl. Merdeka No. 12..."
                    className="mt-1.5 w-full border border-[#212120]/30 px-3.5 py-2.5 text-sm focus:border-[#212120] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-display text-[11px] font-bold uppercase tracking-wider text-[#212120]">
                    Paket Langganan
                  </label>
                  <select
                    value={regForm.planId}
                    onChange={(e) => setRegForm({ ...regForm, planId: e.target.value })}
                    className="mt-1.5 w-full border border-[#212120]/30 bg-white px-3.5 py-2.5 text-sm focus:border-[#212120] focus:outline-none"
                  >
                    <option value="starter">Starter — Rp25.000/bulan (1–2 Lapangan)</option>
                    <option value="growth">Growth — Rp50.000/bulan (3–5 Lapangan + POS)</option>
                    <option value="pro">Pro — Rp120.000/bulan (Unlimited + CRM)</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setRegisterOpen(false)}
                    className="font-display border border-[#212120]/30 px-5 py-2.5 text-[11px] font-bold uppercase text-[#212120] hover:bg-[#EFF0EC]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={regBusy}
                    className="font-display bg-[#212120] px-6 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#E0FF4F] hover:bg-[#00434A] disabled:opacity-50"
                  >
                    {regBusy ? 'Mendaftarkan...' : 'Aktifkan GOR'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

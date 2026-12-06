import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  Loader2,
  LocateFixed,
  MapPin,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { api, formatRp } from '../lib/api';

interface RecommendedTenant {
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
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  targetDate?: string;
  recommendedTenants?: RecommendedTenant[];
  offTopic?: boolean;
}

interface PublicAiChatWidgetProps {
  coords: { lat: number; lng: number } | null;
  locationCity: string | null;
  locationSource: 'gps' | 'vercel_geo' | 'cloudflare_geo' | 'unavailable';
  nearestGorName?: string | null;
  nearestGorDistanceKm?: number | null;
  activeTenantSlug: string | null;
  activeTenantName?: string | null;
  scheduleDate: string;
  onRequestGps: () => void;
  onSelectGor: (slug: string, date?: string) => void;
}

const QUICK_PROMPTS = [
  'Lapangan terdekat dari lokasi saya',
  'Jadwal kosong hari ini',
  'Harga & jenis lantai lapangan',
  'Ada sesi mabar hari ini?',
];

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, partIdx) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
              <strong key={partIdx} className="font-bold text-[#212120]">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            return (
              <code
                key={partIdx}
                className="bg-[#212120]/10 px-1 py-0.5 font-mono text-[11px] font-bold text-[#00434A]"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={partIdx}>{part}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export const PublicAiChatWidget: React.FC<PublicAiChatWidgetProps> = ({
  coords,
  locationCity,
  locationSource,
  nearestGorName,
  nearestGorDistanceKm,
  activeTenantSlug,
  activeTenantName,
  scheduleDate,
  onRequestGps,
  onSelectGor,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiMode, setAiMode] = useState<'gemini_live' | 'local_assistant' | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Initialize or update greeting when no user message has been sent yet
  useEffect(() => {
    setMessages((prev) => {
      if (prev.some((m) => m.role === 'user')) return prev;
      const locLine =
        coords && nearestGorName && nearestGorDistanceKm != null
          ? `\n\nLokasi Anda terdeteksi otomatis (${locationSource === 'gps' ? 'GPS' : 'Jaringan'}). GOR terdekat: **${nearestGorName}** (~${nearestGorDistanceKm.toFixed(1)} km).`
          : locationCity
          ? `\n\nLokasi Anda terdeteksi di area **${locationCity}**.`
          : '\n\nAktifkan izin lokasi agar saya bisa melacak GOR terdekat secara otomatis.';

      const contextLine = activeTenantName
        ? ` Saat ini Anda sedang melihat **${activeTenantName}**.`
        : '';

      return [
        {
          id: 'welcome',
          role: 'assistant',
          content:
            `Halo! Saya **Asisten AI SmashCourt**.${contextLine}\nSaya khusus membantu cek **ketersediaan jadwal lapangan**, **informasi GOR & tarif**, dan **pelacakan lapangan terdekat**.${locLine}`,
        },
      ];
    });
  }, [
    coords,
    locationCity,
    locationSource,
    nearestGorName,
    nearestGorDistanceKm,
    activeTenantName,
  ]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, busy]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || busy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextHistory = [...messages, userMsg]
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput('');
    setBusy(true);

    try {
      const res = await api.sendPublicAiChat({
        message: text,
        history: nextHistory.slice(0, -1),
        location: coords
          ? {
              lat: coords.lat,
              lng: coords.lng,
              city: locationCity,
              source: locationSource,
            }
          : locationCity
          ? { city: locationCity, source: locationSource }
          : null,
        activeTenantSlug,
        date: scheduleDate,
      });

      setAiMode(res.mode);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          targetDate: res.targetDate,
          recommendedTenants: res.recommendedTenants,
          offTopic: res.offTopic,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Maaf, terjadi gangguan saat menghubungi Asisten AI. Silakan coba lagi.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 sm:right-6 sm:bottom-6">
      {open ? (
        <div className="flex h-[min(580px,calc(100vh-5rem))] w-[min(400px,calc(100vw-2rem))] flex-col border-2 border-[#212120] bg-[#FAFAFA] shadow-[8px_8px_0px_0px_#212120]">
          {/* Header */}
          <div className="border-b-2 border-[#212120] bg-[#212120] px-4 py-3 text-white">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#E0FF4F] text-[#212120]">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-display flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white">
                    <span>Asisten AI Lapangan</span>
                    {aiMode === 'gemini_live' && (
                      <span className="bg-[#E0FF4F] px-1.5 py-0.5 text-[9px] font-black text-[#212120]">
                        GEMINI
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#C5C5C4]">
                    Khusus jadwal, info GOR &amp; lacak lapangan terdekat
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup Chat AI"
                className="p-1 text-[#C5C5C4] transition-colors hover:bg-white/10 hover:text-[#E0FF4F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Auto-Location Status Bar */}
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/15 pt-2 text-[11px]">
              <div className="flex min-w-0 items-center gap-1.5 text-[#E0FF4F]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {coords
                    ? nearestGorName && nearestGorDistanceKm != null
                      ? `Terdeteksi (${locationSource === 'gps' ? 'GPS' : 'Auto'}) · Terdekat: ${nearestGorName} (${nearestGorDistanceKm.toFixed(1)} km)`
                      : `Lokasi aktif (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`
                    : locationCity
                    ? `Area terdeteksi: ${locationCity}`
                    : 'Lokasi GPS belum aktif'}
                </span>
              </div>
              {locationSource !== 'gps' && (
                <button
                  type="button"
                  onClick={onRequestGps}
                  className="inline-flex shrink-0 items-center gap-1 bg-[#E0FF4F] px-2 py-0.5 font-display text-[10px] font-bold uppercase text-[#212120] transition-colors hover:bg-[#BCD73C]"
                >
                  <LocateFixed className="h-3 w-3" />
                  GPS
                </button>
              )}
            </div>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#212120] text-white'
                      : msg.offTopic
                      ? 'border border-[#BC2D3B]/40 bg-[#FFF5F5] text-[#212120]'
                      : 'border border-[#212120]/20 bg-white text-[#212120]'
                  }`}
                >
                  {renderFormattedText(msg.content)}
                </div>

                {/* Clickable Recommended GOR Cards */}
                {msg.role === 'assistant' &&
                  msg.recommendedTenants &&
                  msg.recommendedTenants.length > 0 && (
                    <div className="mt-2 w-full max-w-[92%] space-y-1.5">
                      {msg.recommendedTenants.map((t) => (
                        <button
                          key={t.slug}
                          type="button"
                          onClick={() => {
                            onSelectGor(t.slug, msg.targetDate);
                            setOpen(false);
                          }}
                          className="group flex w-full items-center justify-between gap-2 border border-[#212120] bg-[#EFF0EC] px-3 py-2 text-left transition-colors hover:bg-[#E0FF4F]"
                        >
                          <div className="min-w-0">
                            <div className="font-display truncate text-[11px] font-extrabold uppercase text-[#212120]">
                              {t.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-[#4F4F4E]">
                              <span>{t.city}</span>
                              {t.distanceKm !== null && (
                                <span className="font-bold text-[#00434A]">
                                  • {t.distanceKm.toFixed(1)} km
                                </span>
                              )}
                              <span>• Mulai {formatRp(t.lowestHourlyRate)}/jam</span>
                            </div>
                          </div>
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#212120] text-[#E0FF4F] transition-transform group-hover:translate-x-0.5">
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            ))}

            {busy && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 border border-[#212120]/20 bg-white px-3 py-2 text-xs text-[#4F4F4E]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00434A]" />
                  <span>Mengecek data jadwal &amp; lapangan...</span>
                </div>
              </div>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="border-t border-[#E3E4DF] bg-[#EFF0EC] px-3 py-2">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={busy}
                  onClick={() => sendMessage(prompt)}
                  className="border border-[#212120]/25 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#212120] transition-colors hover:border-[#212120] hover:bg-[#E0FF4F] disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t-2 border-[#212120] bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tanya jadwal, harga, atau GOR terdekat..."
              maxLength={600}
              disabled={busy}
              className="flex-1 bg-transparent px-2 py-1.5 text-xs text-[#212120] placeholder:text-[#8A8A88] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Kirim pesan"
              className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#212120] text-[#E0FF4F] transition-colors hover:bg-[#00434A] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex items-center gap-3 border-2 border-[#212120] bg-[#212120] py-2.5 pr-4 pl-3 text-left text-white shadow-[5px_5px_0px_0px_#E0FF4F] transition-transform hover:-translate-y-0.5"
        >
          <span className="flex h-9 w-9 items-center justify-center bg-[#E0FF4F] text-[#212120]">
            <MessageSquare className="h-4 w-4" />
          </span>
          <span className="hidden sm:block">
            <span className="font-display flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#E0FF4F]">
              <Sparkles className="h-3 w-3" />
              Tanya AI Lapangan
            </span>
            <span className="block text-[11px] text-[#C5C5C4]">
              Jadwal, info GOR &amp; lokasi terdekat
            </span>
          </span>
        </button>
      )}
    </div>
  );
};

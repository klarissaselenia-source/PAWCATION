import {useState} from 'react';
import {Send, Sparkles, Stethoscope} from 'lucide-react';
import {
  PawbotIcon,
  PawcationBottomNav,
  PawcationHeader,
} from '../components/MobilePrimitives';
import type {RouteKey} from '../utils/pawcationLogic';

interface PawbotMessage {
  id: string;
  text: string;
  time: string;
  isUser: boolean;
  actionLabel?: string;
  actionRoute?: RouteKey;
}

const INITIAL_PAWBOT_MESSAGES: PawbotMessage[] = [
  {
    id: 'pb-1',
    text: 'Guk! Halo, aku Pawbot 🤖🐶 Asisten AI Pawcation siap bantu cek jadwal Dodo, rekomendasi makanan & vitamin, info Pet Hotel, atau keluhan ringan anabul.',
    time: 'Sekarang',
    isUser: false,
  },
];

const QUICK_PROMPTS = [
  'Rekomendasi makanan Dodo',
  'Cek jadwal hari ini',
  'Booking Pet Hotel',
  'Anabul terlihat lesu',
];

function formatCurrentTime(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function buildPawbotReply(query: string): Omit<PawbotMessage, 'id' | 'time' | 'isUser'> {
  const q = query.toLowerCase();

  if (q.includes('makan') || q.includes('produk') || q.includes('vitamin') || q.includes('belanja')) {
    return {
      text: 'Untuk Dodo, Pawbot rekomendasikan Royal Canin Mini Adult untuk nutrisi harian dan PawDental Fresh Chews untuk menjaga kesehatan gigi. Kamu bisa cek stoknya di menu Belanja!',
      actionLabel: 'Lihat Produk di Belanja →',
      actionRoute: 'marketplace',
    };
  }

  if (q.includes('jadwal') || q.includes('grooming') || q.includes('vaksin')) {
    return {
      text: 'Kamu bisa memantau jadwal makan, jalan sore, vaksin, dan grooming Dodo di menu Jadwal. Mau langsung buka halaman Jadwal sekarang?',
      actionLabel: 'Buka Jadwal Dodo →',
      actionRoute: 'schedule',
    };
  }

  if (q.includes('hotel') || q.includes('menginap') || q.includes('kamar') || q.includes('booking')) {
    return {
      text: 'Pawcation Pet Hotel punya suite ber-AC dengan live cam 24 jam dan laporan harian dari pengasuh. Yuk pilih kamar yang cocok untuk Dodo!',
      actionLabel: 'Pesan Pet Hotel →',
      actionRoute: 'pet-hotel',
    };
  }

  if (q.includes('sakit') || q.includes('lesu') || q.includes('muntah') || q.includes('demam') || q.includes('dokter')) {
    return {
      text: 'Kalau Dodo terlihat lesu, nafsu makan turun, atau ada gejala fisik, pastikan air minumnya cukup dan pantau kondisinya. Untuk pemeriksaan medis lebih lanjut, kamu bisa langsung konsultasi dengan dokter hewan berlisensi.',
      actionLabel: 'Konsultasi Dokter Hewan →',
      actionRoute: 'vet-consult',
    };
  }

  return {
    text: 'Siap, Pawbot catat! Kamu bisa tanya seputar jadwal Dodo, rekomendasi makanan di Belanja, reservasi Pet Hotel, atau konsultasi awal kesehatan anabul.',
  };
}

export function PawbotScreen({
  onNavigate,
}: {
  onNavigate: (r: RouteKey) => void;
}) {
  const [messages, setMessages] = useState<PawbotMessage[]>(INITIAL_PAWBOT_MESSAGES);
  const [draft, setDraft] = useState('');

  const sendMessage = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    const time = formatCurrentTime();
    const userMsg: PawbotMessage = {
      id: `pb-u-${Date.now()}`,
      text,
      time,
      isUser: true,
    };
    const reply = buildPawbotReply(text);
    const botMsg: PawbotMessage = {
      id: `pb-b-${Date.now() + 1}`,
      ...reply,
      time,
      isUser: false,
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setDraft('');
  };

  return (
    <div className="flex min-h-full flex-col bg-[#F4F8FC]">
      <PawcationHeader showBack onBack={() => onNavigate('home')} />

      <div className="flex items-center gap-3 border-b border-[#E6EEF5] bg-white px-4 py-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E6F4FD] text-[#0284C7]">
          <PawbotIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-[14px] font-extrabold text-[#1E293B]">Pawbot AI</p>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4FD] px-2 py-0.5 text-[10px] font-bold text-[#0284C7]">
              <Sparkles className="h-2.5 w-2.5" />
              Bot
            </span>
          </div>
          <p className="text-[12px] font-semibold text-[#0D9488]">
            Online • Chatbot Asisten Anabul
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('vet-consult')}
          className="flex items-center gap-1 rounded-full bg-[#F0F7FC] px-2.5 py-1.5 text-[11px] font-bold text-[#0284C7] cursor-pointer hover:bg-[#E0F2FE]"
        >
          <Stethoscope className="h-3.5 w-3.5" />
          <span>Dokter</span>
        </button>
      </div>

      <div className="flex-1 space-y-3 p-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.isUser ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[82%] rounded-2xl p-3.5 text-[13px] leading-relaxed ${
                m.isUser
                  ? 'bg-[#0FA5E9] text-white'
                  : 'border border-[#E6EEF5] bg-white text-[#1E293B] shadow-xs'
              }`}
            >
              <p>{m.text}</p>
              {m.actionLabel && m.actionRoute && (
                <button
                  type="button"
                  onClick={() => onNavigate(m.actionRoute!)}
                  className="mt-2.5 inline-flex items-center rounded-xl bg-[#F0F7FC] px-3 py-2 text-[12px] font-extrabold text-[#0284C7] cursor-pointer hover:bg-[#E0F2FE]"
                >
                  {m.actionLabel}
                </button>
              )}
              <p
                className={`mt-1.5 text-right text-[10.5px] ${
                  m.isUser ? 'text-white/80' : 'text-[#94A3B8]'
                }`}
              >
                {m.time}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="px-4 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              className="rounded-full border border-[#DCEAF5] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#0284C7] cursor-pointer hover:bg-[#E6F4FD]"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(draft);
        }}
        className="flex items-center gap-2 border-t border-[#E6EEF5] bg-white px-3.5 py-2.5"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Tanya Pawbot tentang anabul..."
          className="h-11 flex-1 rounded-full bg-[#F3F5F8] px-4 text-[13.5px] outline-none"
        />
        <button
          type="submit"
          aria-label="Kirim pesan ke Pawbot"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0FA5E9] text-white cursor-pointer"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      <PawcationBottomNav activeRoute="pawbot" onNavigate={onNavigate} />
    </div>
  );
}

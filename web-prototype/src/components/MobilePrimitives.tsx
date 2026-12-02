import React from 'react';
import {
  Bell,
  Calendar,
  ChevronLeft,
  Home,
  PawPrint,
  Store,
  User,
} from 'lucide-react';
import type {RouteKey} from '../utils/pawcationLogic';

export function PawbotIcon({className = 'h-5 w-5'}: {className?: string}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Robot antenna */}
      <circle cx="12" cy="2.5" r="1" />
      <path d="M12 3.5V6" />
      {/* Robot dog head */}
      <rect x="6" y="6" width="12" height="13" rx="3.5" />
      {/* Mechanical floppy dog ears */}
      <path d="M6 8.5L3.5 10.5v4.5a1 1 0 0 0 1 1H6" />
      <path d="M18 8.5L20.5 10.5v4.5a1 1 0 0 1-1 1H18" />
      {/* LED eyes */}
      <circle cx="9.5" cy="10.8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="10.8" r="0.9" fill="currentColor" stroke="none" />
      {/* Dog nose & snout */}
      <path d="M10.5 13.5h3l-1.5 1.5-1.5-1.5z" fill="currentColor" stroke="none" />
      <path d="M12 15v1.5" />
      <path d="M10 16.5h4" />
    </svg>
  );
}

export function PawcationHeader({
  showBack = true,
  onBack,
  trailing,
}: {
  showBack?: boolean;
  onBack?: () => void;
  trailing?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E6EEF5] bg-white px-3.5">
      <div className="w-10">
        {showBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#1E293B] hover:bg-[#F3F5F8] cursor-pointer"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <PawPrint className="h-5 w-5 fill-[#0FA5E9] text-[#0FA5E9]" />
        <span className="text-[17px] font-extrabold tracking-tight text-[#1E293B]">
          Pawcation
        </span>
      </div>
      <div className="flex w-10 justify-end">{trailing}</div>
    </header>
  );
}

export function NotificationBellButton({onClick}: {onClick: () => void}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Notifikasi Jadwal"
      className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#1E293B] hover:bg-[#F3F5F8] cursor-pointer"
    >
      <Bell className="h-5 w-5" />
      <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#EF4444]" />
    </button>
  );
}

export function ProfileCircleButton({onClick}: {onClick: () => void}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Profil Akun"
      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B4F6C] text-white cursor-pointer"
    >
      <User className="h-4 w-4" />
    </button>
  );
}

export function PawcationBottomNav({
  activeRoute,
  onNavigate,
}: {
  activeRoute: RouteKey;
  onNavigate: (r: RouteKey) => void;
}) {
  const items: Array<{key: RouteKey; label: string; icon: React.ReactNode}> = [
    {key: 'home', label: 'Beranda', icon: <Home className="h-5 w-5" />},
    {key: 'marketplace', label: 'Belanja', icon: <Store className="h-5 w-5" />},
    {key: 'schedule', label: 'Jadwal', icon: <Calendar className="h-5 w-5" />},
    {
      key: 'pawbot',
      label: 'Pawbot',
      icon: <PawbotIcon className="h-5 w-5" />,
    },
    {key: 'account', label: 'Akun', icon: <User className="h-5 w-5" />},
  ];

  return (
    <nav
      aria-label="Navigasi utama"
      className="sticky bottom-0 mt-auto shrink-0 z-20 grid grid-cols-5 border-t border-[#E6EEF5] bg-white px-2 py-1.5"
    >
      {items.map((item) => {
        const active = activeRoute === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onNavigate(item.key)}
            className="flex flex-col items-center gap-0.5 py-1 cursor-pointer"
          >
            <span
              className={`rounded-full px-3 py-1 transition-colors ${
                active
                  ? 'bg-[#E6F4FD] text-[#0FA5E9]'
                  : 'text-[#94A3B8] hover:text-[#64748B]'
              }`}
            >
              {item.icon}
            </span>
            <span
              className={`text-[11px] ${
                active
                  ? 'font-bold text-[#0284C7]'
                  : 'font-medium text-[#94A3B8]'
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

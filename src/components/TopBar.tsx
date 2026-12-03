import { useState } from 'react';
import { User } from 'firebase/auth';
import { SlidersHorizontal, UserCircle2 } from 'lucide-react';
import { AppTab } from '../types/loan';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: AppTab;
  user: User | null;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
}

const TAB_TITLES: Record<AppTab, string> = {
  dashboard: 'RupeeLedger',
  loans: 'Your Loans',
  calendar: 'EMI Calendar',
  simulate: 'Prepay Simulator',
  schedule: 'Amortization',
};

export function TopBar({ activeTab, user, onOpenProfile, onOpenSettings }: TopBarProps) {
  const [imgError, setImgError] = useState(false);

  const initials = (user?.displayName || user?.email || '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <header className="sticky top-0 z-30 h-[52px] bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          aria-hidden="true"
          className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0"
        >
          ₹
        </span>
        <h1 className="font-display text-base font-bold tracking-tight text-slate-900 truncate whitespace-nowrap">
          {TAB_TITLES[activeTab]}
        </h1>
      </div>

      <div className="flex items-center gap-1 shrink-0 -mr-2">
        <PWAInstallButton variant="topbar" />

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label={user ? 'Open profile and KYC details' : 'Sign in and view profile'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          {user ? (
            user.photoURL && !imgError ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Profile'}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-7 h-7 rounded-full object-cover border border-emerald-500"
              />
            ) : (
              <span className="w-7 h-7 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center">
                {initials || 'U'}
              </span>
            )
          ) : (
            <UserCircle2 className="w-5 h-5" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open alerts and backup settings"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <SlidersHorizontal className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}

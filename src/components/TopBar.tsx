import type { User } from 'firebase/auth';
import { Calendar, Cloud, Download, Truck, User as UserIcon } from 'lucide-react';
import { formatIndonesianDateShort } from '../utils/scheduleEngine';
import { ActiveTab } from './Sidebar';

interface TopBarProps {
  activeTab: ActiveTab;
  targetDate: string;
  user: User | null;
  onDateChange: (date: string) => void;
  onDownloadJpg: () => void;
  onOpenMobileAccount: () => void;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Dashboard Realtime',
  scheduling: 'Penjadwalan H-1',
  master: 'Master Data',
  output: 'Output.JPG',
};

export function TopBar({
  activeTab,
  targetDate,
  user,
  onDateChange,
  onDownloadJpg,
  onOpenMobileAccount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2">
      {/* Left: Mobile brand + title OR Desktop breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="lg:hidden w-8 h-8 rounded-lg bg-[#0B3D6B] flex items-center justify-center shrink-0">
          <Truck className="w-4 h-4 text-sky-300" />
        </div>
        <div className="min-w-0">
          <div className="hidden lg:flex items-center gap-2 text-sm">
            <span className="text-slate-500 font-medium">FT Samarinda</span>
            <span className="text-slate-300">/</span>
            <h1 className="font-bold text-slate-900 truncate">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>
          <div className="lg:hidden">
            <h1 className="text-sm font-bold text-slate-900 leading-tight truncate">
              {TAB_TITLES[activeTab]}
            </h1>
            <div className="text-[11px] text-slate-500 leading-tight truncate tabular-nums">
              FT Samarinda · {formatIndonesianDateShort(targetDate)}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Date Picker (Desktop) + Download Output.JPG + Mobile Account trigger */}
      <div className="flex items-center gap-2 shrink-0">
        <label className="hidden lg:flex items-center gap-2 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 hover:border-slate-300 transition-colors">
          <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-slate-500 font-medium">Tgl H-1</span>
          <input
            type="date"
            aria-label="Tanggal Penjadwalan H-1"
            value={targetDate}
            onChange={(e) => {
              if (e.target.value) onDateChange(e.target.value);
            }}
            className="bg-transparent font-mono font-semibold text-slate-900 text-xs focus:outline-none cursor-pointer"
          />
        </label>

        <button
          type="button"
          onClick={onDownloadJpg}
          className="h-10 lg:h-9 px-3 lg:px-4 rounded-lg bg-[#0B3D6B] hover:bg-[#092F54] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Unduh Output.JPG</span>
          <span className="sm:hidden">JPG</span>
        </button>

        <button
          type="button"
          onClick={onOpenMobileAccount}
          className="lg:hidden w-10 h-10 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center justify-center shrink-0 cursor-pointer"
          aria-label="Status jadwal dan akun cloud"
        >
          {user ? (
            <Cloud className="w-4 h-4 text-emerald-600" />
          ) : (
            <UserIcon className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}

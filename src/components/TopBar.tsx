import { Download, Menu } from 'lucide-react';
import { ActiveTab } from './Sidebar';

interface TopBarProps {
  activeTab: ActiveTab;
  targetDate: string;
  onDateChange: (newDate: string) => void;
  onDownloadJpg: () => void;
  onOpenMobileMenu: () => void;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Dashboard Realtime',
  scheduling: 'Penjadwalan H-1',
  output: 'Preview & Output.JPG',
};

export function TopBar({
  activeTab,
  targetDate,
  onDateChange,
  onDownloadJpg,
  onOpenMobileMenu,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
      {/* Zone 1: Mobile toggle + Breadcrumb title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-400 whitespace-nowrap">FT Samarinda</span>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <h1 className="text-base font-semibold text-slate-900 truncate">
            {TAB_TITLES[activeTab]}
          </h1>
        </div>
      </div>

      {/* Zone 2: H-1 Date Selector */}
      <div className="hidden md:flex items-center gap-2.5">
        <label htmlFor="topbar-h1-date" className="text-xs font-medium text-slate-500 whitespace-nowrap">
          Tanggal Plan H-1
        </label>
        <input
          id="topbar-h1-date"
          type="date"
          value={targetDate}
          onChange={(e) => {
            if (e.target.value) onDateChange(e.target.value);
          }}
          className="px-3 py-1.5 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
        />
      </div>

      {/* Zone 3: Single Primary Action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onDownloadJpg}
          aria-label="Unduh Output.JPG"
          className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0B3B66] hover:bg-[#082D4F] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>
            <span className="hidden sm:inline">Unduh </span>Output.JPG
          </span>
        </button>
      </div>
    </header>
  );
}

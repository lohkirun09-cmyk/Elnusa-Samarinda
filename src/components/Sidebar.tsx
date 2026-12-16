import type { User } from 'firebase/auth';
import {
  CalendarClock,
  Cloud,
  CloudOff,
  FileSpreadsheet,
  ImageDown,
  LayoutDashboard,
  LogOut,
  X,
} from 'lucide-react';
import { formatIndonesianDateUpper } from '../utils/scheduleEngine';

export type ActiveTab = 'dashboard' | 'scheduling' | 'output';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  targetDate: string;
  rosterDayNumber: number;
  rosterStats: {
    personnelCount: number;
    nopolCount: number;
    cadanganCount: number;
    hasLinkedSheet: boolean;
  };
  unresolvedAbsences: number;
  user: User | null;
  cloudSyncing: boolean;
  onOpenImportModal: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  targetDate,
  rosterDayNumber,
  rosterStats,
  unresolvedAbsences,
  user,
  cloudSyncing,
  onOpenImportModal,
  onSignIn,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    hint?: string;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard Realtime',
      icon: LayoutDashboard,
    },
    {
      id: 'scheduling',
      label: 'Penjadwalan H-1',
      icon: CalendarClock,
      hint: unresolvedAbsences > 0 ? `${unresolvedAbsences} belum diganti` : undefined,
    },
    {
      id: 'output',
      label: 'Output.JPG',
      icon: ImageDown,
    },
  ];

  const handleNavClick = (id: ActiveTab) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-200 border-r border-slate-800">
      {/* Brand Block */}
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <div>
          <div className="text-base font-bold tracking-tight text-white">
            FT Samarinda
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            PT. Elnusa Petrofin · Operasi AMT
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="lg:hidden p-2 text-slate-400 hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Navigasi Utama" className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md text-sm font-medium transition-colors text-left ${
                isActive
                  ? 'bg-[#0B3B66] text-white'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.hint && (
                <span className="text-[11px] font-mono text-amber-300 whitespace-nowrap shrink-0">
                  {item.hint}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active H-1 Schedule Context & Roster Import Shortcut */}
      <div className="px-4 py-4 border-t border-slate-800 space-y-2.5 text-xs">
        <div className="px-1 space-y-1">
          <div className="text-slate-400">Plan Kerja Aktif (H-1)</div>
          <div className="font-mono font-semibold text-white">
            {formatIndonesianDateUpper(targetDate)}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Tgl Roster {rosterDayNumber} · {rosterStats.personnelCount} AMT · {rosterStats.nopolCount} Nopol
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onOpenImportModal();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>Import Link Spreadsheet</span>
        </button>
      </div>

      {/* Cloud Sync / Google Auth */}
      <div className="px-4 py-4 border-t border-slate-800">
        {user ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium text-white truncate">
                  {user.displayName || user.email}
                </div>
                <div className="text-[11px] text-slate-400">
                  {cloudSyncing ? 'Menyinkronkan...' : 'Sinkron Cloud Aktif'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Akun Cloud
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CloudOff className="w-3.5 h-3.5 shrink-0" />
              <span>Mode Penyimpanan Lokal</span>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="w-full px-3 py-2 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors"
            >
              Masuk Google (Sinkron Cloud)
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[272px] max-w-[82vw] h-full z-10">{content}</div>
        </div>
      )}
    </>
  );
}

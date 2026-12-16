import type { User } from 'firebase/auth';
import {
  CalendarClock,
  Cloud,
  Database,
  FileImage,
  LayoutDashboard,
  LogIn,
  LogOut,
  Truck,
  X,
} from 'lucide-react';
import { formatIndonesianDateShort } from '../utils/scheduleEngine';

export type ActiveTab = 'dashboard' | 'scheduling' | 'master' | 'output';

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
  onSignIn: () => void;
  onSignOut: () => void;
  mobileAccountOpen: boolean;
  onCloseMobileAccount: () => void;
}

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  hint: string;
  icon: typeof LayoutDashboard;
}[] = [
  {
    id: 'dashboard',
    label: 'Dashboard Realtime',
    hint: 'Ringkasan Awak & Armada',
    icon: LayoutDashboard,
  },
  {
    id: 'scheduling',
    label: 'Penjadwalan H-1',
    hint: 'Sakit/Izin, Pengganti & RAE',
    icon: CalendarClock,
  },
  {
    id: 'master',
    label: 'Master Data',
    hint: 'Link Spreadsheet & Roster',
    icon: Database,
  },
  {
    id: 'output',
    label: 'Output.JPG',
    hint: 'Pratinjau & Unduh Jadwal',
    icon: FileImage,
  },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  targetDate,
  rosterDayNumber,
  rosterStats,
  unresolvedAbsences,
  user,
  cloudSyncing,
  onSignIn,
  onSignOut,
  mobileAccountOpen,
  onCloseMobileAccount,
}: SidebarProps) {
  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-[#0F172A] text-white border-r border-slate-800 sticky top-0 h-screen">
        {/* Brand Header */}
        <div className="px-5 h-16 flex items-center gap-3 border-b border-slate-800/80">
          <div className="w-9 h-9 rounded-lg bg-[#0B3D6B] flex items-center justify-center shrink-0 ring-1 ring-white/10">
            <Truck className="w-4 h-4 text-sky-300" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-bold tracking-tight text-white truncate">
              FT Samarinda
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Penjadwalan AMT H-1
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav aria-label="Navigasi utama" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Menu Utama
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0B3D6B] text-white'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-sky-300' : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold leading-tight truncate">
                    {item.label}
                  </div>
                  <div
                    className={`text-[11px] leading-tight mt-0.5 truncate ${
                      isActive ? 'text-sky-200/80' : 'text-slate-500'
                    }`}
                  >
                    {item.hint}
                  </div>
                </div>
                {item.id === 'scheduling' && unresolvedAbsences > 0 && (
                  <span
                    className="text-[11px] font-mono font-bold text-amber-300 shrink-0"
                    title={`${unresolvedAbsences} absen belum diganti`}
                  >
                    {unresolvedAbsences}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Context & Cloud Sync Footer */}
        <div className="p-4 border-t border-slate-800/80 space-y-3 bg-slate-950/30">
          <div className="text-[11px] text-slate-400 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span>Jadwal Aktif</span>
              <span className="font-mono font-semibold text-slate-200 tabular-nums">
                {formatIndonesianDateShort(targetDate)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Database Roster</span>
              <span className="font-mono text-slate-300 tabular-nums">
                {rosterStats.personnelCount} AMT · {rosterStats.nopolCount} MT
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Sumber Data</span>
              <span className="text-slate-300 truncate max-w-[130px] text-right">
                {rosterStats.hasLinkedSheet ? 'Google Sheet' : `Tgl ${rosterDayNumber} Master`}
              </span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-800/80">
            {user ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200 truncate">
                    {user.displayName || user.email}
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                    <Cloud className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span>{cloudSyncing ? 'Menyimpan...' : 'Cloud aktif'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Keluar dari akun Google"
                  title="Keluar"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-300" />
                <span>Masuk Google (Cloud Sync)</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Compact Bottom Sheet for Account & Database Info */}
      {mobileAccountOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/50 backdrop-blur-xs flex items-end"
          onClick={onCloseMobileAccount}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Info Jadwal dan Sinkronisasi Cloud"
            className="w-full bg-white rounded-t-2xl border-t border-slate-200 p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto -mt-1 mb-2" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">FT Samarinda — Status & Akun</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jadwal aktif {formatIndonesianDateShort(targetDate)} · {rosterStats.personnelCount} AMT · {rosterStats.nopolCount} NOPOL
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseMobileAccount}
                className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup panel akun"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border-t border-slate-100 pt-3">
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {user.displayName || user.email}
                    </div>
                    <div className="text-xs text-emerald-700 mt-0.5">
                      {cloudSyncing ? 'Menyimpan ke Cloud...' : 'Sinkronisasi Cloud aktif'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      onCloseMobileAccount();
                    }}
                    className="h-11 px-4 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Keluar</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onSignIn();
                    onCloseMobileAccount();
                  }}
                  className="w-full h-11 px-4 rounded-xl bg-[#0B3D6B] hover:bg-[#092F54] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Masuk dengan Google (Simpan Cloud)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

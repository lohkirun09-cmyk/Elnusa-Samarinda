import {
  CalendarClock,
  Database,
  FileImage,
  LayoutDashboard,
} from 'lucide-react';
import { ActiveTab } from './Sidebar';

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  unresolvedAbsences: number;
}

const MOBILE_TABS: {
  id: ActiveTab;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'scheduling', label: 'Jadwal H-1', icon: CalendarClock },
  { id: 'master', label: 'Master Data', icon: Database },
  { id: 'output', label: 'Output.JPG', icon: FileImage },
];

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  unresolvedAbsences,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navigasi mobile"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200"
    >
      <div className="grid grid-cols-4 h-14 max-w-lg mx-auto">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive ? 'text-[#0B3D6B]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-3 right-3 h-0.5 bg-[#0B3D6B]"
                />
              )}
              <div className="relative">
                <Icon className="w-[19px] h-[19px]" strokeWidth={isActive ? 2.25 : 1.75} />
                {tab.id === 'scheduling' && unresolvedAbsences > 0 && (
                  <span className="absolute -top-1 -right-2.5 text-[9px] font-mono font-bold text-red-600 leading-none">
                    {unresolvedAbsences}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] leading-tight tracking-tight ${
                  isActive ? 'font-bold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

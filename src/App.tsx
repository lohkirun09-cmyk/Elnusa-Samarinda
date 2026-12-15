import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DashboardView } from './components/DashboardView';
import { OutputPreviewView } from './components/OutputPreviewView';
import { ScheduleFilterKey, SchedulingView } from './components/SchedulingView';
import { ActiveTab, Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { auth, googleProvider, testConnection } from './firebase/client';
import {
  ensureUserProfile,
  saveScheduleToCloud,
  subscribeToUserSchedules,
} from './firebase/scheduleSync';
import { triggerJpgDownload } from './utils/outputJpgRenderer';
import { DEFAULT_ROSTER_CSV } from './utils/rosterSeed';
import {
  addManualScheduleRow,
  applyAbsenceAndReplacement,
  applyFleetAssignment,
  buildDailyPlanFromRoster,
  computeDashboardMetrics,
  formatIndonesianDateUpper,
  getTomorrowIsoDate,
  parseRosterCsv,
  removeScheduleRow,
} from './utils/scheduleEngine';
import {
  AttendanceStatus,
  DailySchedulePlan,
  FleetAssignmentType,
  ParsedRoster,
} from './utils/types';

const STORAGE_PLAN_KEY = 'ft_samarinda_h1_plan_v1';
const STORAGE_ROSTER_KEY = 'ft_samarinda_roster_csv_v1';

function loadInitialRoster(): ParsedRoster {
  try {
    const savedCsv = localStorage.getItem(STORAGE_ROSTER_KEY);
    if (savedCsv && savedCsv.includes(',')) {
      const parsed = parseRosterCsv(savedCsv);
      if (parsed.crews.length > 0) return parsed;
    }
  } catch {
    // Fallback to embedded master CSV
  }
  return parseRosterCsv(DEFAULT_ROSTER_CSV);
}

function loadInitialPlan(roster: ParsedRoster): DailySchedulePlan {
  try {
    const saved = localStorage.getItem(STORAGE_PLAN_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as DailySchedulePlan;
      if (parsed && Array.isArray(parsed.rows) && parsed.rows.length > 0 && parsed.targetDate) {
        return parsed;
      }
    }
  } catch {
    // Fallback to deterministic seed plan
  }
  return buildDailyPlanFromRoster(roster, 0, getTomorrowIsoDate(), true);
}

export default function App() {
  const [roster, setRoster] = useState<ParsedRoster>(() => loadInitialRoster());
  const [plan, setPlan] = useState<DailySchedulePlan>(() => loadInitialPlan(roster));
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilterKey>('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth + Realtime Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextCloudPushRef = useRef(false);

  // Startup Firestore connectivity check
  useEffect(() => {
    testConnection();
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser && currentUser.emailVerified) {
        try {
          await ensureUserProfile(
            currentUser.uid,
            currentUser.displayName || currentUser.email || 'Dispatcher FT Samarinda',
          );
        } catch {
          // Handled inside ensureUserProfile
        }
      }
    });
    return unsub;
  }, []);

  // Persist locally on every plan change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PLAN_KEY, JSON.stringify(plan));
    } catch {
      // Ignore storage quota errors
    }
  }, [plan]);

  // Realtime Firestore subscription when signed in & verified
  const uid = user?.emailVerified ? user.uid : null;
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = subscribeToUserSchedules(uid, (cloudPlans) => {
      const matching = cloudPlans.find((p) => p.targetDate === plan.targetDate);
      if (matching && matching.updatedAtIso > plan.updatedAtIso) {
        skipNextCloudPushRef.current = true;
        setPlan(matching);
      }
    });
    return unsub;
  }, [authReady, uid, plan.targetDate]);

  // Debounced cloud push when dispatcher edits H-1 plan while signed in
  useEffect(() => {
    if (!authReady || !uid) return;
    if (skipNextCloudPushRef.current) {
      skipNextCloudPushRef.current = false;
      return;
    }

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(async () => {
      setCloudSyncing(true);
      try {
        await saveScheduleToCloud(uid, plan);
      } catch {
        // Structured error logged in handleFirestoreError
      } finally {
        setCloudSyncing(false);
      }
    }, 1200);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [authReady, uid, plan]);

  const metrics = useMemo(() => computeDashboardMetrics(plan), [plan]);

  const handleSignIn = async () => {
    setAuthMessage('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthMessage(
        err instanceof Error
          ? 'Login Google dibatalkan atau popup diblokir browser.'
          : 'Gagal masuk dengan Google.',
      );
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore signout error
    }
  };

  const handleDateChange = (newDate: string) => {
    setPlan((prev) => ({
      ...prev,
      id: `plan-${newDate}`,
      targetDate: newDate,
      documentTitle: `JADWAL PLAN KERJA AMT ${formatIndonesianDateUpper(newDate)}`,
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const handleRosterDayChange = (dayIndex: number) => {
    setPlan((prev) => buildDailyPlanFromRoster(roster, dayIndex, prev.targetDate, false));
  };

  const handleImportCsv = (csvText: string) => {
    const parsed = parseRosterCsv(csvText);
    if (parsed.crews.length === 0) return;
    setRoster(parsed);
    try {
      localStorage.setItem(STORAGE_ROSTER_KEY, csvText);
    } catch {
      // Ignore storage error
    }
    setPlan((prev) => buildDailyPlanFromRoster(parsed, 0, prev.targetDate, false));
  };

  const handleResetDefault = () => {
    const master = parseRosterCsv(DEFAULT_ROSTER_CSV);
    setRoster(master);
    try {
      localStorage.removeItem(STORAGE_ROSTER_KEY);
      localStorage.removeItem(STORAGE_PLAN_KEY);
    } catch {
      // Ignore storage error
    }
    setPlan(buildDailyPlanFromRoster(master, 0, getTomorrowIsoDate(), true));
  };

  const handleApplyAbsence = (
    rowId: string,
    role: 'awak1' | 'awak2',
    status: AttendanceStatus,
    replacementName: string,
    note: string,
  ) => {
    setPlan((prev) =>
      applyAbsenceAndReplacement(prev, rowId, role, status, replacementName, note),
    );
  };

  const handleApplyFleet = (
    rowId: string,
    assignment: FleetAssignmentType,
    jam?: string,
    keterangan?: string,
  ) => {
    setPlan((prev) => applyFleetAssignment(prev, rowId, assignment, jam, keterangan));
  };

  const handleAddManualRow = (input: {
    nopol: string;
    jam: string;
    awak1Name: string;
    awak2Name: string;
    fleetAssignment: FleetAssignmentType;
    keterangan: string;
  }) => {
    setPlan((prev) => addManualScheduleRow(prev, input));
  };

  const handleRemoveRow = (rowId: string) => {
    setPlan((prev) => removeScheduleRow(prev, rowId));
  };

  const handleUpdateDocumentTitle = (newTitle: string) => {
    setPlan((prev) => ({
      ...prev,
      documentTitle: newTitle,
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const handleQuickDownload = () => {
    triggerJpgDownload(plan, { showReplacementTag: false, includeExtendedSummary: true });
  };

  const handleJumpToScheduling = (filter?: string) => {
    if (filter) {
      setScheduleFilter(filter as ScheduleFilterKey);
    }
    setActiveTab('scheduling');
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        targetDate={plan.targetDate}
        rosterDayNumber={plan.rosterDayNumber}
        unresolvedAbsences={metrics.awak1BelumDiganti + metrics.awak2BelumDiganti}
        user={user}
        cloudSyncing={cloudSyncing}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeTab={activeTab}
          targetDate={plan.targetDate}
          onDateChange={handleDateChange}
          onDownloadJpg={handleQuickDownload}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {authMessage && (
            <div
              role="alert"
              className="mb-4 px-4 py-2.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-md flex items-center justify-between"
            >
              <span>{authMessage}</span>
              <button
                type="button"
                onClick={() => setAuthMessage('')}
                className="text-amber-700 hover:text-amber-950 ml-4 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              plan={plan}
              metrics={metrics}
              onGoToScheduling={handleJumpToScheduling}
              onGoToOutput={() => setActiveTab('output')}
            />
          )}

          {activeTab === 'scheduling' && (
            <SchedulingView
              plan={plan}
              roster={roster}
              activeFilter={scheduleFilter}
              onFilterChange={setScheduleFilter}
              onDateChange={handleDateChange}
              onRosterDayChange={handleRosterDayChange}
              onImportCsv={handleImportCsv}
              onResetDefault={handleResetDefault}
              onApplyAbsence={handleApplyAbsence}
              onApplyFleet={handleApplyFleet}
              onAddManualRow={handleAddManualRow}
              onRemoveRow={handleRemoveRow}
            />
          )}

          {activeTab === 'output' && (
            <OutputPreviewView
              plan={plan}
              metrics={metrics}
              onUpdateDocumentTitle={handleUpdateDocumentTitle}
            />
          )}
        </main>
      </div>
    </div>
  );
}

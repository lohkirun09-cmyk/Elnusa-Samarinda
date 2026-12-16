import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DashboardView } from './components/DashboardView';
import { OutputPreviewView } from './components/OutputPreviewView';
import { ScheduleFilterKey, SchedulingView } from './components/SchedulingView';
import { ActiveTab, Sidebar } from './components/Sidebar';
import { SpreadsheetImportModal } from './components/SpreadsheetImportModal';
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
  findDayIndexForDate,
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

// v2 keys cleanly adopt the December 2026 154-AMT / 34-NOPOL master database
const STORAGE_PLAN_KEY = 'ft_samarinda_h1_plan_v2';
const STORAGE_ROSTER_KEY = 'ft_samarinda_roster_csv_v2';
const STORAGE_SHEET_URL_KEY = 'ft_samarinda_sheet_url_v2';
const STORAGE_ROSTER_LABEL_KEY = 'ft_samarinda_roster_label_v2';

function loadSavedSheetUrl(): string {
  try {
    return localStorage.getItem(STORAGE_SHEET_URL_KEY) || '';
  } catch {
    return '';
  }
}

function loadInitialRoster(): ParsedRoster {
  try {
    const savedCsv = localStorage.getItem(STORAGE_ROSTER_KEY);
    const savedUrl = localStorage.getItem(STORAGE_SHEET_URL_KEY) || undefined;
    const savedLabel = localStorage.getItem(STORAGE_ROSTER_LABEL_KEY) || undefined;
    if (savedCsv && savedCsv.includes(',')) {
      const parsed = parseRosterCsv(savedCsv, {
        sourceUrl: savedUrl,
        sourceLabel: savedLabel,
      });
      if (parsed.personnel.length > 0 || parsed.crews.length > 0) return parsed;
    }
  } catch {
    // Fallback to embedded December 2026 master CSV
  }
  return parseRosterCsv(DEFAULT_ROSTER_CSV, {
    sourceLabel: 'Jadwal Desember 2026 (Master FT Samarinda)',
  });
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
    // Fallback to deterministic seed plan matching tomorrow's date
  }
  const targetDate = getTomorrowIsoDate();
  const matchedDayIdx = findDayIndexForDate(roster, targetDate);
  return buildDailyPlanFromRoster(roster, matchedDayIdx, targetDate, true);
}

export default function App() {
  const [roster, setRoster] = useState<ParsedRoster>(() => loadInitialRoster());
  const [plan, setPlan] = useState<DailySchedulePlan>(() => loadInitialPlan(roster));
  const [savedSheetUrl, setSavedSheetUrl] = useState<string>(() => loadSavedSheetUrl());
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [sheetSyncing, setSheetSyncing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'info' | 'error';
    message: string;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilterKey>('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth + Realtime Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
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
    setStatusBanner(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message:
          err instanceof Error
            ? 'Login Google dibatalkan atau popup diblokir browser.'
            : 'Gagal masuk dengan Google.',
      });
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
    if (!newDate || newDate === plan.targetDate) return;
    // If the active roster has an exact ISO date column for newDate, automatically sync crew ON/OFF status
    const exactIdx = roster.dateIsoList.indexOf(newDate);
    if (exactIdx >= 0) {
      setPlan(buildDailyPlanFromRoster(roster, exactIdx, newDate, false));
      return;
    }
    setPlan((prev) => ({
      ...prev,
      id: `plan-${newDate}`,
      targetDate: newDate,
      documentTitle: `JADWAL PLAN KERJA AMT ${formatIndonesianDateUpper(newDate)}`,
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const handleRosterDayChange = (dayIndex: number) => {
    const matchedIso = roster.dateIsoList[dayIndex];
    const nextTargetDate = matchedIso || plan.targetDate;
    setPlan(buildDailyPlanFromRoster(roster, dayIndex, nextTargetDate, false));
  };

  const handleApplyImportedRoster = (payload: {
    csvText: string;
    parsed: ParsedRoster;
    sourceUrl?: string;
    sourceLabel?: string;
  }) => {
    const { csvText, parsed, sourceUrl, sourceLabel } = payload;
    setRoster(parsed);
    if (sourceUrl) {
      setSavedSheetUrl(sourceUrl);
    }

    try {
      localStorage.setItem(STORAGE_ROSTER_KEY, csvText);
      if (sourceUrl) {
        localStorage.setItem(STORAGE_SHEET_URL_KEY, sourceUrl);
      }
      if (sourceLabel) {
        localStorage.setItem(STORAGE_ROSTER_LABEL_KEY, sourceLabel);
      }
    } catch {
      // Ignore storage quota errors
    }

    const matchedIdx = findDayIndexForDate(parsed, plan.targetDate);
    const nextDate = parsed.dateIsoList[matchedIdx] || plan.targetDate;
    setPlan(buildDailyPlanFromRoster(parsed, matchedIdx, nextDate, false));
    setStatusBanner({
      type: 'info',
      message: `Database roster berhasil diperbarui: ${parsed.personnel.length} AMT, ${parsed.allNopols.length} NOPOL, ${parsed.cadanganCount} Cadangan (${parsed.dayNumbers.length} hari).`,
    });
  };

  const handleResyncSheetUrl = async () => {
    if (!savedSheetUrl || sheetSyncing) return;
    setSheetSyncing(true);
    setStatusBanner(null);
    try {
      const response = await fetch('/api/import-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: savedSheetUrl }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        csvText?: string;
        error?: string;
        gid?: string | null;
      };
      if (!response.ok || !data.csvText) {
        setStatusBanner({
          type: 'error',
          message: data.error || 'Gagal menyinkronkan ulang Google Spreadsheet.',
        });
        return;
      }

      const label = data.gid
        ? `Google Spreadsheet (Sheet #${data.gid})`
        : 'Google Spreadsheet Roster';
      const parsed = parseRosterCsv(data.csvText, {
        sourceUrl: savedSheetUrl,
        sourceLabel: label,
      });

      if (parsed.personnel.length === 0 && parsed.crews.length === 0) {
        setStatusBanner({
          type: 'error',
          message: 'Data dari tautan spreadsheet tidak memiliki baris roster yang valid.',
        });
        return;
      }

      handleApplyImportedRoster({
        csvText: data.csvText,
        parsed,
        sourceUrl: savedSheetUrl,
        sourceLabel: label,
      });
    } catch {
      setStatusBanner({
        type: 'error',
        message: 'Gagal terhubung ke server saat sinkronisasi ulang Google Spreadsheet.',
      });
    } finally {
      setSheetSyncing(false);
    }
  };

  const handleResetDefault = () => {
    const master = parseRosterCsv(DEFAULT_ROSTER_CSV, {
      sourceLabel: 'Jadwal Desember 2026 (Master FT Samarinda)',
    });
    setRoster(master);
    setSavedSheetUrl('');
    try {
      localStorage.removeItem(STORAGE_ROSTER_KEY);
      localStorage.removeItem(STORAGE_PLAN_KEY);
      localStorage.removeItem(STORAGE_SHEET_URL_KEY);
      localStorage.removeItem(STORAGE_ROSTER_LABEL_KEY);
    } catch {
      // Ignore storage error
    }
    const targetDate = getTomorrowIsoDate();
    const matchedIdx = findDayIndexForDate(master, targetDate);
    setPlan(buildDailyPlanFromRoster(master, matchedIdx, targetDate, true));
    setStatusBanner({
      type: 'info',
      message: 'Database dikembalikan ke Master Roster Desember 2026 (154 AMT · 34 NOPOL).',
    });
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
        rosterStats={{
          personnelCount: roster.personnel.length,
          nopolCount: roster.allNopols.length,
          cadanganCount: roster.cadanganCount,
          hasLinkedSheet: Boolean(savedSheetUrl),
        }}
        unresolvedAbsences={metrics.awak1BelumDiganti + metrics.awak2BelumDiganti}
        user={user}
        cloudSyncing={cloudSyncing}
        onOpenImportModal={() => setImportModalOpen(true)}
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
          {statusBanner && (
            <div
              role={statusBanner.type === 'error' ? 'alert' : 'status'}
              className={`mb-4 px-4 py-2.5 text-xs font-medium border rounded-md flex items-center justify-between ${
                statusBanner.type === 'error'
                  ? 'text-red-900 bg-red-50 border-red-200'
                  : 'text-emerald-950 bg-emerald-50 border-emerald-200'
              }`}
            >
              <span>{statusBanner.message}</span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="ml-4 text-current opacity-75 hover:opacity-100 cursor-pointer"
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
              savedSheetUrl={savedSheetUrl}
              sheetSyncing={sheetSyncing}
              activeFilter={scheduleFilter}
              onFilterChange={setScheduleFilter}
              onDateChange={handleDateChange}
              onRosterDayChange={handleRosterDayChange}
              onOpenImportModal={() => setImportModalOpen(true)}
              onResyncSheetUrl={handleResyncSheetUrl}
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

      <SpreadsheetImportModal
        open={importModalOpen}
        savedSheetUrl={savedSheetUrl}
        onClose={() => setImportModalOpen(false)}
        onApplyRoster={handleApplyImportedRoster}
      />
    </div>
  );
}

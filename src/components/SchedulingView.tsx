import {
  Calendar,
  Check,
  Database,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserMinus,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatIndonesianDateShort,
  getAvailableReplacements,
} from '../utils/scheduleEngine';
import {
  AttendanceStatus,
  DailySchedulePlan,
  FleetAssignmentType,
  ParsedRoster,
  ScheduleRow,
} from '../utils/types';

export type ScheduleFilterKey =
  | 'ALL'
  | 'ABSENCE'
  | 'RAE_BALIKPAPAN'
  | 'RAE_BERAU'
  | 'OPERASIONAL';

interface SchedulingViewProps {
  plan: DailySchedulePlan;
  roster: ParsedRoster;
  savedSheetUrl: string;
  sheetSyncing: boolean;
  activeFilter: ScheduleFilterKey;
  initialFocusTool?: 'absence' | 'rae';
  onFilterChange: (filter: ScheduleFilterKey) => void;
  onDateChange: (date: string) => void;
  onRosterDayChange: (dayIndex: number) => void;
  onGoToMaster: () => void;
  onResyncSheetUrl: () => void;
  onApplyAbsence: (
    rowId: string,
    role: 'awak1' | 'awak2',
    status: AttendanceStatus,
    replacementName: string,
    note: string,
  ) => void;
  onApplyFleet: (
    rowId: string,
    assignment: FleetAssignmentType,
    jam?: string,
    keterangan?: string,
  ) => void;
  onAddManualRow: (input: {
    nopol: string;
    jam: string;
    awak1Name: string;
    awak2Name: string;
    fleetAssignment: FleetAssignmentType;
    keterangan: string;
  }) => void;
  onRemoveRow: (rowId: string) => void;
}

const ASSIGNMENT_OPTIONS: {
  value: FleetAssignmentType;
  label: string;
  shortLabel: string;
  defaultKeterangan: string;
  defaultJam: string;
}[] = [
  {
    value: FleetAssignmentType.RAE_BALIKPAPAN,
    label: 'RAE Balikpapan',
    shortLabel: 'RAE BPN',
    defaultKeterangan: 'RAE BALIKPAPAN',
    defaultJam: '03:30',
  },
  {
    value: FleetAssignmentType.RAE_BERAU,
    label: 'RAE Berau',
    shortLabel: 'RAE Berau',
    defaultKeterangan: 'RAE BERAU',
    defaultJam: '03:30',
  },
  {
    value: FleetAssignmentType.OPERASIONAL,
    label: 'Operasional',
    shortLabel: 'Operasional',
    defaultKeterangan: 'SHIFT 1',
    defaultJam: '03:30',
  },
  {
    value: FleetAssignmentType.MAINTENANCE,
    label: 'Maintenance',
    shortLabel: 'Maint',
    defaultKeterangan: 'MAINTENANCE',
    defaultJam: '00:00',
  },
];

const QUICK_KETERANGAN_CHOICES = [
  'SHIFT 1',
  'SHIFT 2',
  'MT PRIORITAS',
  'MT SAMBUT MELAK',
] as const;

const KETERANGAN_OPTIONS: { value: string; label: string }[] = [
  { value: 'SHIFT 1', label: 'SHIFT 1' },
  { value: 'SHIFT 2', label: 'SHIFT 2' },
  { value: 'MT PRIORITAS', label: 'MT PRIORITAS' },
  { value: 'MT SAMBUT MELAK', label: 'MT SAMBUT MELAK' },
  { value: 'MT PRIORITAS LUAR KOTA', label: 'MT PRIORITAS LUAR KOTA' },
  { value: 'RAE BALIKPAPAN', label: 'RAE BALIKPAPAN' },
  { value: 'RAE BERAU', label: 'RAE BERAU' },
  { value: 'MAINTENANCE', label: 'MAINTENANCE' },
  { value: '', label: '— Tanpa Keterangan —' },
];

function getFleetLabel(type: FleetAssignmentType): string {
  switch (type) {
    case FleetAssignmentType.RAE_BALIKPAPAN:
      return 'RAE Balikpapan';
    case FleetAssignmentType.RAE_BERAU:
      return 'RAE Berau';
    case FleetAssignmentType.MAINTENANCE:
      return 'Maintenance';
    default:
      return 'Operasional';
  }
}

export function SchedulingView({
  plan,
  roster,
  savedSheetUrl,
  sheetSyncing,
  activeFilter,
  initialFocusTool = 'absence',
  onFilterChange,
  onDateChange,
  onRosterDayChange,
  onGoToMaster,
  onResyncSheetUrl,
  onApplyAbsence,
  onApplyFleet,
  onAddManualRow,
  onRemoveRow,
}: SchedulingViewProps) {
  const toolsAnchorRef = useRef<HTMLDivElement | null>(null);
  const [mobileActiveTool, setMobileActiveTool] = useState<'absence' | 'rae'>(
    initialFocusTool,
  );

  // Sync mobile active tool when navigated from Dashboard Quick Actions
  useEffect(() => {
    setMobileActiveTool(initialFocusTool);
  }, [initialFocusTool]);

  // Tool 1: Awak I / II (Sakit & Izin) -> MT Pengganti
  const [selectedAbsenceRowId, setSelectedAbsenceRowId] = useState<string>(
    plan.rows[0]?.id || '',
  );
  const [absenceRole, setAbsenceRole] = useState<'awak1' | 'awak2'>('awak1');
  const [absenceStatus, setAbsenceStatus] = useState<AttendanceStatus>(
    AttendanceStatus.SAKIT,
  );
  const [replacementChoice, setReplacementChoice] = useState<string>('');
  const [customReplacement, setCustomReplacement] = useState<string>('');
  const [absenceNote, setAbsenceNote] = useState<string>('');
  const [absenceSavedFlash, setAbsenceSavedFlash] = useState<string | null>(null);

  // Tool 2: Nomor Polisi (RAE Balikpapan / RAE Berau)
  const [selectedFleetRowId, setSelectedFleetRowId] = useState<string>(
    plan.rows[0]?.id || '',
  );
  const [fleetType, setFleetType] = useState<FleetAssignmentType>(
    FleetAssignmentType.RAE_BALIKPAPAN,
  );
  const [fleetJam, setFleetJam] = useState<string>('03:30');
  const [fleetKeterangan, setFleetKeterangan] = useState<string>('RAE BALIKPAPAN');
  const [fleetSavedFlash, setFleetSavedFlash] = useState<string | null>(null);

  // Add manual unit row drawer
  const [showAddRow, setShowAddRow] = useState(false);
  const [newNopol, setNewNopol] = useState('');
  const [newJam, setNewJam] = useState('03:30');
  const [newAwak1, setNewAwak1] = useState('');
  const [newAwak2, setNewAwak2] = useState('');
  const [newFleetType, setNewFleetType] = useState<FleetAssignmentType>(
    FleetAssignmentType.OPERASIONAL,
  );
  const [newKeterangan, setNewKeterangan] = useState('SHIFT 1');

  // Search
  const [searchQuery, setSearchQuery] = useState('');

  // Keep selected rows valid when plan changes (e.g., date/roster switch)
  useEffect(() => {
    if (plan.rows.length > 0 && !plan.rows.some((r) => r.id === selectedAbsenceRowId)) {
      setSelectedAbsenceRowId(plan.rows[0].id);
    }
    if (plan.rows.length > 0 && !plan.rows.some((r) => r.id === selectedFleetRowId)) {
      setSelectedFleetRowId(plan.rows[0].id);
    }
  }, [plan.rows, selectedAbsenceRowId, selectedFleetRowId]);

  const activeAbsenceRow = useMemo(
    () => plan.rows.find((r) => r.id === selectedAbsenceRowId) || plan.rows[0],
    [plan.rows, selectedAbsenceRowId],
  );

  const activeAbsenceSlot = activeAbsenceRow
    ? absenceRole === 'awak1'
      ? activeAbsenceRow.awak1
      : activeAbsenceRow.awak2
    : null;

  const replacementCandidates = useMemo(
    () => getAvailableReplacements(plan, absenceRole, activeAbsenceRow?.id),
    [plan, absenceRole, activeAbsenceRow?.id],
  );

  const activeFleetRow = useMemo(
    () => plan.rows.find((r) => r.id === selectedFleetRowId) || plan.rows[0],
    [plan.rows, selectedFleetRowId],
  );

  // Sync default replacement dropdown when selecting row/role
  const handlePickRowForAbsence = (row: ScheduleRow, role: 'awak1' | 'awak2') => {
    const slot = role === 'awak1' ? row.awak1 : row.awak2;
    setSelectedAbsenceRowId(row.id);
    setAbsenceRole(role);
    setAbsenceStatus(
      slot.status === AttendanceStatus.HADIR ? AttendanceStatus.SAKIT : slot.status,
    );
    setReplacementChoice(slot.replacementName || '');
    setCustomReplacement('');
    setAbsenceNote(slot.note || '');
    setMobileActiveTool('absence');
    toolsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmitAbsence = (e: FormEvent) => {
    e.preventDefault();
    if (!activeAbsenceRow) return;

    const finalReplacement =
      absenceStatus === AttendanceStatus.HADIR
        ? ''
        : (customReplacement.trim() || replacementChoice.trim()).toUpperCase();

    onApplyAbsence(
      activeAbsenceRow.id,
      absenceRole,
      absenceStatus,
      finalReplacement,
      absenceNote.trim(),
    );

    const roleLabel = absenceRole === 'awak1' ? 'Awak I' : 'Awak II';
    const statusLabel =
      absenceStatus === AttendanceStatus.HADIR
        ? 'Hadir'
        : absenceStatus === AttendanceStatus.SAKIT
          ? 'Sakit'
          : 'Izin';
    setAbsenceSavedFlash(
      `${activeAbsenceRow.nopol} (${roleLabel}) → ${statusLabel}${
        finalReplacement ? ` · Pengganti: ${finalReplacement}` : ''
      }`,
    );
    setCustomReplacement('');
    setTimeout(() => setAbsenceSavedFlash(null), 4000);
  };

  const handleSelectFleetType = (nextType: FleetAssignmentType) => {
    setFleetType(nextType);
    const meta = ASSIGNMENT_OPTIONS.find((opt) => opt.value === nextType);
    if (meta) {
      setFleetKeterangan(meta.defaultKeterangan);
      setFleetJam(meta.defaultJam);
    }
  };

  const handleSubmitFleet = (e: FormEvent) => {
    e.preventDefault();
    if (!activeFleetRow) return;
    onApplyFleet(activeFleetRow.id, fleetType, fleetJam, fleetKeterangan);
    setFleetSavedFlash(
      `${activeFleetRow.nopol} → ${getFleetLabel(fleetType)} (${fleetJam})`,
    );
    setTimeout(() => setFleetSavedFlash(null), 4000);
  };

  const handleRowKeteranganChange = (row: ScheduleRow, nextKet: string) => {
    if (nextKet === 'RAE BALIKPAPAN') {
      onApplyFleet(
        row.id,
        FleetAssignmentType.RAE_BALIKPAPAN,
        row.jam || '03:30',
        'RAE BALIKPAPAN',
      );
      return;
    }
    if (nextKet === 'RAE BERAU') {
      onApplyFleet(
        row.id,
        FleetAssignmentType.RAE_BERAU,
        row.jam || '03:30',
        'RAE BERAU',
      );
      return;
    }
    if (nextKet === 'MAINTENANCE') {
      onApplyFleet(row.id, FleetAssignmentType.MAINTENANCE, '', 'MAINTENANCE');
      return;
    }
    if (nextKet === 'SHIFT 1') {
      onApplyFleet(row.id, FleetAssignmentType.OPERASIONAL, '03:30', 'SHIFT 1');
      return;
    }
    if (nextKet === 'SHIFT 2') {
      onApplyFleet(row.id, FleetAssignmentType.OPERASIONAL, '07:30', 'SHIFT 2');
      return;
    }
    if (nextKet === '') {
      onApplyFleet(row.id, FleetAssignmentType.OPERASIONAL, '05:00', '');
      return;
    }
    const nextAssignment =
      row.fleetAssignment === FleetAssignmentType.MAINTENANCE
        ? FleetAssignmentType.OPERASIONAL
        : row.fleetAssignment;
    onApplyFleet(row.id, nextAssignment, row.jam || '03:30', nextKet);
  };

  const handleSubmitAddRow = (e: FormEvent) => {
    e.preventDefault();
    if (!newNopol.trim() || !newAwak1.trim()) return;
    onAddManualRow({
      nopol: newNopol.trim().toUpperCase(),
      jam: newJam,
      awak1Name: newAwak1.trim().toUpperCase(),
      awak2Name: newAwak2.trim().toUpperCase(),
      fleetAssignment: newFleetType,
      keterangan: newKeterangan.trim().toUpperCase(),
    });
    setNewNopol('');
    setNewAwak1('');
    setNewAwak2('');
    setShowAddRow(false);
  };

  // Counts for filter buttons
  const filterCounts = useMemo(() => {
    let absence = 0;
    let raeBpn = 0;
    let raeBerau = 0;
    let operasional = 0;
    for (const r of plan.rows) {
      if (
        r.awak1.status !== AttendanceStatus.HADIR ||
        r.awak2.status !== AttendanceStatus.HADIR
      ) {
        absence += 1;
      }
      if (r.fleetAssignment === FleetAssignmentType.RAE_BALIKPAPAN) raeBpn += 1;
      if (r.fleetAssignment === FleetAssignmentType.RAE_BERAU) raeBerau += 1;
      if (r.fleetAssignment !== FleetAssignmentType.MAINTENANCE) operasional += 1;
    }
    return {
      ALL: plan.rows.length,
      ABSENCE: absence,
      RAE_BALIKPAPAN: raeBpn,
      RAE_BERAU: raeBerau,
      OPERASIONAL: operasional,
    };
  }, [plan.rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plan.rows.filter((row) => {
      if (
        activeFilter === 'ABSENCE' &&
        row.awak1.status === AttendanceStatus.HADIR &&
        row.awak2.status === AttendanceStatus.HADIR
      ) {
        return false;
      }
      if (
        activeFilter === 'RAE_BALIKPAPAN' &&
        row.fleetAssignment !== FleetAssignmentType.RAE_BALIKPAPAN
      ) {
        return false;
      }
      if (
        activeFilter === 'RAE_BERAU' &&
        row.fleetAssignment !== FleetAssignmentType.RAE_BERAU
      ) {
        return false;
      }
      if (
        activeFilter === 'OPERASIONAL' &&
        row.fleetAssignment === FleetAssignmentType.MAINTENANCE
      ) {
        return false;
      }

      if (!q) return true;
      return (
        row.nopol.toLowerCase().includes(q) ||
        row.awak1.originalName.toLowerCase().includes(q) ||
        row.awak1.replacementName.toLowerCase().includes(q) ||
        row.awak2.originalName.toLowerCase().includes(q) ||
        row.awak2.replacementName.toLowerCase().includes(q) ||
        row.keterangan.toLowerCase().includes(q)
      );
    });
  }, [plan.rows, activeFilter, searchQuery]);

  const currentRosterDayIdx = Math.max(
    0,
    roster.dayNumbers.indexOf(plan.rosterDayNumber),
  );

  return (
    <div className="space-y-5">
      {/* Date & Roster Context Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#0B3D6B] shrink-0" />
            <span className="text-slate-500 font-medium">Tgl H-1</span>
            <input
              type="date"
              aria-label="Tanggal jadwal H-1"
              value={plan.targetDate}
              onChange={(e) => {
                if (e.target.value) onDateChange(e.target.value);
              }}
              className="bg-transparent font-mono font-bold text-slate-900 focus:outline-none"
            />
          </label>

          <label className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs">
            <span className="text-slate-500 font-medium">Kolom Roster</span>
            <select
              aria-label="Pilih kolom tanggal roster"
              value={currentRosterDayIdx}
              onChange={(e) => onRosterDayChange(Number(e.target.value))}
              className="bg-transparent font-mono font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              {roster.dayNumbers.map((dayNum, idx) => (
                <option key={`${dayNum}-${idx}`} value={idx}>
                  {roster.dayLabels[idx] || `Tgl ${dayNum}`}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2">
          {savedSheetUrl ? (
            <button
              type="button"
              onClick={onResyncSheetUrl}
              disabled={sheetSyncing}
              className="h-10 px-3.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${sheetSyncing ? 'animate-spin' : ''}`} />
              <span>{sheetSyncing ? 'Memperbarui...' : 'Sync Spreadsheet'}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onGoToMaster}
            className="h-10 px-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-[#0B3D6B]" />
            <span>Master Spreadsheet</span>
          </button>
        </div>
      </section>

      {/* Mobile Tool Switcher (keeps mobile clean so only 1 form is open at a time) */}
      <div ref={toolsAnchorRef} className="lg:hidden grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setMobileActiveTool('absence')}
          className={`h-11 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border whitespace-nowrap transition-colors cursor-pointer ${
            mobileActiveTool === 'absence'
              ? 'bg-[#0B3D6B] text-white border-[#0B3D6B]'
              : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          <UserMinus className="w-4 h-4 shrink-0" />
          <span>Sakit/Izin & AMT</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileActiveTool('rae')}
          className={`h-11 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border whitespace-nowrap transition-colors cursor-pointer ${
            mobileActiveTool === 'rae'
              ? 'bg-[#0B3D6B] text-white border-[#0B3D6B]'
              : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          <MapPin className="w-4 h-4 shrink-0" />
          <span>Atur Mobil RAE</span>
        </button>
      </div>

      {/* 2 Guided H-1 Processing Tools */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* TOOL 1: Awak I / II (Sakit & Izin) -> MT Pengganti */}
        <form
          onSubmit={handleSubmitAbsence}
          className={`bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 ${
            mobileActiveTool === 'absence' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <UserMinus className="w-4 h-4 text-red-600" />
                <span>1. Awak I / II (Sakit & Izin) → AMT Pengganti</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih unit, tentukan Awak I atau II, ubah status, lalu pilih AMT Pengganti.
              </p>
            </div>
          </div>

          {/* Step 1: Select Unit */}
          <div className="space-y-1.5">
            <label
              htmlFor="absence-unit-select"
              className="block text-xs font-semibold text-slate-700"
            >
              Pilih Unit / NOPOL
            </label>
            <select
              id="absence-unit-select"
              value={activeAbsenceRow?.id || ''}
              onChange={(e) => setSelectedAbsenceRowId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:border-[#0B3D6B]"
            >
              {plan.rows.map((r) => (
                <option key={r.id} value={r.id}>
                  #{r.no} · {r.nopol} ({r.jam}) — {r.awak1.originalName}
                  {r.awak2.originalName ? ` / ${r.awak2.originalName}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Step 2: Awak I / Awak II + Status Segmented Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700">
                Posisi Awak
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAbsenceRole('awak1')}
                  className={`h-11 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    absenceRole === 'awak1'
                      ? 'bg-[#0B3D6B] text-white border-[#0B3D6B]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Awak I
                </button>
                <button
                  type="button"
                  onClick={() => setAbsenceRole('awak2')}
                  className={`h-11 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    absenceRole === 'awak2'
                      ? 'bg-[#0B3D6B] text-white border-[#0B3D6B]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Awak II
                </button>
              </div>
              {activeAbsenceSlot && (
                <div className="text-[11px] text-slate-600 truncate">
                  Nama asal:{' '}
                  <strong className="text-slate-900">
                    {activeAbsenceSlot.originalName || '(Kosong)'}
                  </strong>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700">
                Status Kehadiran
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    [AttendanceStatus.SAKIT, 'Sakit', 'bg-red-600 border-red-600 text-white'],
                    [AttendanceStatus.IZIN, 'Izin', 'bg-amber-600 border-amber-600 text-white'],
                    [AttendanceStatus.HADIR, 'Hadir', 'bg-emerald-700 border-emerald-700 text-white'],
                  ] as const
                ).map(([st, label, activeCls]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAbsenceStatus(st)}
                    className={`h-11 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      absenceStatus === st
                        ? activeCls
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step 3: Replacement Picker (when Sakit or Izin) */}
          {absenceStatus !== AttendanceStatus.HADIR && (
            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <label
                htmlFor="replacement-select"
                className="block text-xs font-semibold text-slate-800"
              >
                Nama AMT Pengganti ({replacementCandidates.length} kandidat dari roster)
              </label>
              <select
                id="replacement-select"
                value={replacementChoice}
                onChange={(e) => setReplacementChoice(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-[#0B3D6B]"
              >
                <option value="">-- Pilih AMT Pengganti (Standby / Cadangan) --</option>
                {replacementCandidates.map((cand) => (
                  <option key={`${cand.name}-${cand.nipp}`} value={cand.name}>
                    {cand.name}
                    {cand.nipp ? ` [${cand.nipp}]` : ''} · {cand.sourceStatus}
                    {cand.alreadyAssignedCount > 0
                      ? ` (Terpakai ${cand.alreadyAssignedCount}x)`
                      : ''}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Atau ketik nama AMT pengganti manual"
                  value={customReplacement}
                  onChange={(e) => setCustomReplacement(e.target.value)}
                  placeholder="Atau ketik nama AMT pengganti manual..."
                  className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B3D6B]"
                />
                <input
                  type="text"
                  aria-label="Catatan sakit atau izin"
                  value={absenceNote}
                  onChange={(e) => setAbsenceNote(e.target.value)}
                  placeholder="Catatan singkat (opsional)"
                  className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B3D6B]"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            {absenceSavedFlash ? (
              <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                <span className="truncate">{absenceSavedFlash}</span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                Otomatis memperbarui Dashboard & Output.JPG
              </span>
            )}
            <button
              type="submit"
              className="h-11 px-5 rounded-xl bg-[#0B3D6B] hover:bg-[#092F54] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Simpan Pengganti
            </button>
          </div>
        </form>

        {/* TOOL 2: Nomor Polisi (RAE Balikpapan / RAE Berau) */}
        <form
          onSubmit={handleSubmitFleet}
          className={`bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 ${
            mobileActiveTool === 'rae' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#0B3D6B]" />
                <span>2. Nomor Polisi (RAE Balikpapan / RAE Berau)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tetapkan NOPOL untuk penugasan RAE Balikpapan, RAE Berau, Operasional, atau Maintenance.
              </p>
            </div>
          </div>

          {/* Step 1: Select NOPOL */}
          <div className="space-y-1.5">
            <label
              htmlFor="fleet-unit-select"
              className="block text-xs font-semibold text-slate-700"
            >
              Pilih Nomor Polisi
            </label>
            <select
              id="fleet-unit-select"
              value={activeFleetRow?.id || ''}
              onChange={(e) => {
                setSelectedFleetRowId(e.target.value);
                const found = plan.rows.find((r) => r.id === e.target.value);
                if (found) {
                  setFleetJam(found.jam);
                }
              }}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:border-[#0B3D6B]"
            >
              {plan.rows.map((r) => (
                <option key={r.id} value={r.id}>
                  #{r.no} · {r.nopol} ({r.jam}) — {r.keterangan || getFleetLabel(r.fleetAssignment)}
                </option>
              ))}
            </select>
          </div>

          {/* Step 2: Fleet Assignment 2x2 Tactile Buttons */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-700">
              Jenis Penugasan Armada
            </span>
            <div className="grid grid-cols-2 gap-2">
              {ASSIGNMENT_OPTIONS.map((opt) => {
                const isSelected = fleetType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectFleetType(opt.value)}
                    className={`h-11 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? opt.value === FleetAssignmentType.RAE_BERAU
                          ? 'bg-orange-600 text-white border-orange-600'
                          : opt.value === FleetAssignmentType.MAINTENANCE
                            ? 'bg-slate-800 text-white border-slate-800'
                            : 'bg-[#0B3D6B] text-white border-[#0B3D6B]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Jam & Keterangan Output.JPG */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="fleet-jam-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Jam Shift
              </label>
              <select
                id="fleet-jam-select"
                value={fleetJam}
                onChange={(e) => setFleetJam(e.target.value)}
                className="w-full h-11 px-2.5 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold text-slate-900 focus:outline-none focus:border-[#0B3D6B]"
              >
                <option value="03:30">03:30</option>
                <option value="05:00">05:00</option>
                <option value="07:30">07:30</option>
                <option value="00:00">00:00</option>
              </select>
            </div>
            <div className="col-span-2 space-y-1">
              <label
                htmlFor="fleet-ket-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Label Keterangan di Output.JPG
              </label>
              <input
                id="fleet-ket-input"
                type="text"
                value={fleetKeterangan}
                onChange={(e) => setFleetKeterangan(e.target.value)}
                placeholder="Mis. SHIFT 1 / MT PRIORITAS"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 uppercase focus:outline-none focus:border-[#0B3D6B]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_KETERANGAN_CHOICES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setFleetKeterangan(preset);
                  if (preset === 'SHIFT 1') setFleetJam('03:30');
                  else if (preset === 'SHIFT 2') setFleetJam('07:30');
                  else if (!fleetJam || fleetJam === '00:00') setFleetJam('03:30');
                }}
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                  fleetKeterangan.trim().toUpperCase() === preset
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            {fleetSavedFlash ? (
              <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                <span className="truncate">{fleetSavedFlash}</span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                Terhitung otomatis di KPI RAE & Operasional
              </span>
            )}
            <button
              type="submit"
              className="h-11 px-5 rounded-xl bg-[#0B3D6B] hover:bg-[#092F54] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Terapkan Penugasan
            </button>
          </div>
        </form>
      </section>

      {/* Schedule List Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Toolbar: Filters + Search + Add Unit */}
        <div className="p-4 sm:px-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Jadwal H-1 ({formatIndonesianDateShort(plan.targetDate)})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Menampilkan {filteredRows.length} dari {plan.rows.length} baris jadwal
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Cari NOPOL atau nama awak"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari NOPOL atau nama AMT..."
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0B3D6B]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowAddRow((v) => !v)}
                className="h-10 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Unit</span>
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['ALL', `Semua (${filterCounts.ALL})`],
                ['ABSENCE', `Sakit/Izin (${filterCounts.ABSENCE})`],
                ['RAE_BALIKPAPAN', `RAE BPN (${filterCounts.RAE_BALIKPAPAN})`],
                ['RAE_BERAU', `RAE Berau (${filterCounts.RAE_BERAU})`],
                ['OPERASIONAL', `Operasional (${filterCounts.OPERASIONAL})`],
              ] as [ScheduleFilterKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onFilterChange(key)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeFilter === key
                    ? 'bg-[#0B3D6B] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Expandable Add Manual Unit Form */}
          {showAddRow && (
            <form
              onSubmit={handleSubmitAddRow}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
            >
              <input
                type="text"
                required
                aria-label="NOPOL unit baru"
                value={newNopol}
                onChange={(e) => setNewNopol(e.target.value)}
                placeholder="NOPOL (mis. B9729SFV)"
                className="h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs uppercase"
              />
              <select
                aria-label="Jam unit baru"
                value={newJam}
                onChange={(e) => setNewJam(e.target.value)}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
              >
                <option value="03:30">03:30</option>
                <option value="05:00">05:00</option>
                <option value="07:30">07:30</option>
              </select>
              <input
                type="text"
                required
                aria-label="Nama Awak I baru"
                value={newAwak1}
                onChange={(e) => setNewAwak1(e.target.value)}
                placeholder="Nama Awak I"
                className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs uppercase"
              />
              <input
                type="text"
                aria-label="Nama Awak II baru"
                value={newAwak2}
                onChange={(e) => setNewAwak2(e.target.value)}
                placeholder="Nama Awak II (opsional)"
                className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs uppercase"
              />
              <select
                aria-label="Armada unit baru"
                value={newFleetType}
                onChange={(e) => {
                  const val = e.target.value as FleetAssignmentType;
                  setNewFleetType(val);
                  const meta = ASSIGNMENT_OPTIONS.find((m) => m.value === val);
                  if (meta) setNewKeterangan(meta.defaultKeterangan);
                }}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                {ASSIGNMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-[#0B3D6B] hover:bg-[#092F54] text-white text-xs font-semibold cursor-pointer"
              >
                Simpan Baris
              </button>
            </form>
          )}
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tidak ada unit jadwal yang cocok dengan filter aktif.
          </div>
        ) : (
          <>
            {/* Desktop Clean Data Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[11px] border-b border-slate-200">
                    <th className="py-2.5 px-3 font-semibold w-10">No</th>
                    <th className="py-2.5 px-3 font-semibold w-16">Jam</th>
                    <th className="py-2.5 px-3 font-semibold w-28">NOPOL</th>
                    <th className="py-2.5 px-3 font-semibold">Awak I</th>
                    <th className="py-2.5 px-3 font-semibold">Awak II</th>
                    <th className="py-2.5 px-3 font-semibold w-40">Armada</th>
                    <th className="py-2.5 px-3 font-semibold w-52">Keterangan</th>
                    <th className="py-2.5 px-3 font-semibold w-12 text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/80 align-top">
                      <td className="py-3 px-3 font-mono text-slate-400 tabular-nums">
                        {row.no}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-800 tabular-nums">
                        {row.jam}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-[#0B3D6B] whitespace-nowrap">
                        {row.nopol}
                      </td>
                      {/* Awak I Cell */}
                      <td className="py-3 px-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className={`font-semibold ${
                                row.awak1.status !== AttendanceStatus.HADIR
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900'
                              }`}
                            >
                              {row.awak1.originalName}
                            </div>
                            {row.awak1.status !== AttendanceStatus.HADIR && (
                              <div className="mt-0.5 text-[11px]">
                                <span
                                  className={`font-bold ${
                                    row.awak1.status === AttendanceStatus.SAKIT
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  {row.awak1.status}
                                </span>
                                {' → '}
                                <span
                                  className={
                                    row.awak1.replacementName
                                      ? 'font-bold text-emerald-700'
                                      : 'font-bold text-red-600'
                                  }
                                >
                                  {row.awak1.replacementName || 'Belum ada pengganti'}
                                </span>
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handlePickRowForAbsence(row, 'awak1')}
                            className="text-[11px] font-semibold text-[#0B3D6B] hover:underline shrink-0 cursor-pointer"
                          >
                            Ubah
                          </button>
                        </div>
                      </td>
                      {/* Awak II Cell */}
                      <td className="py-3 px-3">
                        {row.awak2.originalName ? (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div
                                className={`font-semibold ${
                                  row.awak2.status !== AttendanceStatus.HADIR
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-900'
                                }`}
                              >
                                {row.awak2.originalName}
                              </div>
                              {row.awak2.status !== AttendanceStatus.HADIR && (
                                <div className="mt-0.5 text-[11px]">
                                  <span
                                    className={`font-bold ${
                                      row.awak2.status === AttendanceStatus.SAKIT
                                        ? 'text-red-700'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    {row.awak2.status}
                                  </span>
                                  {' → '}
                                  <span
                                    className={
                                      row.awak2.replacementName
                                        ? 'font-bold text-emerald-700'
                                        : 'font-bold text-red-600'
                                    }
                                  >
                                    {row.awak2.replacementName || 'Belum ada pengganti'}
                                  </span>
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handlePickRowForAbsence(row, 'awak2')}
                              className="text-[11px] font-semibold text-[#0B3D6B] hover:underline shrink-0 cursor-pointer"
                            >
                              Ubah
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      {/* Armada Inline Select */}
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`Armada untuk ${row.nopol}`}
                          value={row.fleetAssignment}
                          onChange={(e) => {
                            const val = e.target.value as FleetAssignmentType;
                            const meta = ASSIGNMENT_OPTIONS.find((m) => m.value === val);
                            onApplyFleet(
                              row.id,
                              val,
                              val === FleetAssignmentType.OPERASIONAL ? row.jam : meta?.defaultJam,
                              val === FleetAssignmentType.OPERASIONAL
                                ? row.jam === '07:30'
                                  ? 'SHIFT 2'
                                  : row.jam === '05:00'
                                    ? ''
                                    : 'SHIFT 1'
                                : meta?.defaultKeterangan,
                            );
                          }}
                          className={`w-full h-8 px-2 rounded-md border text-xs font-semibold cursor-pointer focus:outline-none ${
                            row.fleetAssignment === FleetAssignmentType.RAE_BALIKPAPAN
                              ? 'border-sky-300 bg-sky-50 text-[#0B3D6B]'
                              : row.fleetAssignment === FleetAssignmentType.RAE_BERAU
                                ? 'border-orange-300 bg-orange-50 text-orange-800'
                                : row.fleetAssignment === FleetAssignmentType.MAINTENANCE
                                  ? 'border-slate-300 bg-slate-100 text-slate-600'
                                  : 'border-slate-200 bg-white text-slate-800'
                          }`}
                        >
                          {ASSIGNMENT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`Keterangan untuk ${row.nopol} baris ${row.no}`}
                          value={row.keterangan}
                          onChange={(e) => handleRowKeteranganChange(row, e.target.value)}
                          className="w-full h-8 px-2 rounded-md border border-slate-200 bg-white hover:border-slate-300 text-[11px] font-bold text-red-700 cursor-pointer focus:outline-none focus:border-[#0B3D6B]"
                        >
                          {!KETERANGAN_OPTIONS.some((opt) => opt.value === row.keterangan) &&
                            row.keterangan && (
                              <option value={row.keterangan}>{row.keterangan}</option>
                            )}
                          {KETERANGAN_OPTIONS.map((opt) => (
                            <option key={opt.value || 'empty'} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveRow(row.id)}
                          aria-label={`Hapus jadwal ${row.nopol}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Touch-Friendly Unit Cards (Zero Horizontal Overflow) */}
            <div className="lg:hidden divide-y divide-slate-200">
              {filteredRows.map((row) => (
                <div key={row.id} className="p-4 space-y-3">
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        #{row.no}
                      </span>
                      <span className="font-mono text-sm font-bold text-[#0B3D6B]">
                        {row.nopol}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                        · {row.jam}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-red-700 truncate">
                      {row.keterangan || getFleetLabel(row.fleetAssignment)}
                    </span>
                  </div>

                  {/* Awak I Row */}
                  <div className="flex items-center justify-between gap-2 py-2 border-t border-slate-100">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-500">Awak I</div>
                      <div
                        className={`text-xs font-semibold truncate ${
                          row.awak1.status !== AttendanceStatus.HADIR
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {row.awak1.originalName}
                      </div>
                      {row.awak1.status !== AttendanceStatus.HADIR && (
                        <div className="text-[11px] mt-0.5">
                          <span
                            className={`font-bold ${
                              row.awak1.status === AttendanceStatus.SAKIT
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {row.awak1.status}
                          </span>
                          {' → '}
                          <span
                            className={
                              row.awak1.replacementName
                                ? 'font-bold text-emerald-700'
                                : 'font-bold text-red-600'
                            }
                          >
                            {row.awak1.replacementName || 'Belum diganti'}
                          </span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePickRowForAbsence(row, 'awak1')}
                      className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0B3D6B] shrink-0 cursor-pointer"
                    >
                      Sakit/Izin
                    </button>
                  </div>

                  {/* Awak II Row */}
                  {row.awak2.originalName && (
                    <div className="flex items-center justify-between gap-2 py-2 border-t border-slate-100">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-slate-500">Awak II</div>
                        <div
                          className={`text-xs font-semibold truncate ${
                            row.awak2.status !== AttendanceStatus.HADIR
                              ? 'line-through text-slate-400'
                              : 'text-slate-900'
                          }`}
                        >
                          {row.awak2.originalName}
                        </div>
                        {row.awak2.status !== AttendanceStatus.HADIR && (
                          <div className="text-[11px] mt-0.5">
                            <span
                              className={`font-bold ${
                                row.awak2.status === AttendanceStatus.SAKIT
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {row.awak2.status}
                            </span>
                            {' → '}
                            <span
                              className={
                                row.awak2.replacementName
                                  ? 'font-bold text-emerald-700'
                                  : 'font-bold text-red-600'
                              }
                            >
                              {row.awak2.replacementName || 'Belum diganti'}
                            </span>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePickRowForAbsence(row, 'awak2')}
                        className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0B3D6B] shrink-0 cursor-pointer"
                      >
                        Sakit/Izin
                      </button>
                    </div>
                  )}

                  {/* Mobile Card Footer: Armada + Keterangan Selectors + Delete */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label={`Pilih penugasan armada untuk ${row.nopol}`}
                        value={row.fleetAssignment}
                        onChange={(e) => {
                          const val = e.target.value as FleetAssignmentType;
                          const meta = ASSIGNMENT_OPTIONS.find((m) => m.value === val);
                          onApplyFleet(
                            row.id,
                            val,
                            val === FleetAssignmentType.OPERASIONAL ? row.jam : meta?.defaultJam,
                            val === FleetAssignmentType.OPERASIONAL
                              ? row.jam === '07:30'
                                ? 'SHIFT 2'
                                : row.jam === '05:00'
                                  ? ''
                                  : 'SHIFT 1'
                              : meta?.defaultKeterangan,
                          );
                        }}
                        className="h-10 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                      >
                        {ASSIGNMENT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label={`Pilih keterangan untuk ${row.nopol} baris ${row.no}`}
                        value={row.keterangan}
                        onChange={(e) => handleRowKeteranganChange(row, e.target.value)}
                        className="h-10 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-red-700"
                      >
                        {!KETERANGAN_OPTIONS.some((opt) => opt.value === row.keterangan) &&
                          row.keterangan && (
                            <option value={row.keterangan}>{row.keterangan}</option>
                          )}
                        {KETERANGAN_OPTIONS.map((opt) => (
                          <option key={opt.value || 'empty'} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onRemoveRow(row.id)}
                        aria-label={`Hapus jadwal ${row.nopol}`}
                        className="h-9 px-3 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus Baris</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

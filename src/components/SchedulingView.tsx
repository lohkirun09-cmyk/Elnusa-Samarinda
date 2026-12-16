import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Loader2, Plus, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  defaultKeteranganForAssignment,
  getAvailableReplacements,
} from '../utils/scheduleEngine';
import {
  AttendanceStatus,
  DailySchedulePlan,
  FleetAssignmentType,
  ParsedRoster,
  ShiftCategory,
} from '../utils/types';

export type ScheduleFilterKey =
  | 'ALL'
  | 'ABSENCE'
  | 'RAE_BALIKPAPAN'
  | 'RAE_BERAU'
  | 'OPERASIONAL'
  | 'MAINTENANCE';

interface SchedulingViewProps {
  plan: DailySchedulePlan;
  roster: ParsedRoster;
  savedSheetUrl: string;
  sheetSyncing: boolean;
  activeFilter: ScheduleFilterKey;
  onFilterChange: (filter: ScheduleFilterKey) => void;
  onDateChange: (newDate: string) => void;
  onRosterDayChange: (dayIndex: number) => void;
  onOpenImportModal: () => void;
  onResyncSheetUrl: () => void;
  onResetDefault: () => void;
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

const JAM_OPTIONS = ['03:30', '05:00', '07:30', ''];

const PRESET_KETERANGAN = [
  'SHIFT 1',
  'SHIFT 2',
  'MT MELAK',
  'MT TURBO LANJUT RAE BPN',
  'RAE BALIKPAPAN',
  'RAE BERAU',
  'MT PRIORITAS LUAR KOTA',
  'SHIFT 1 MT PRIORITAS LUAR KOTA',
  'SHIFT 2 SAMBUT MT',
  'SAMBUT MT MELAK',
  'MT MAINTENANCE',
];

export function SchedulingView({
  plan,
  roster,
  savedSheetUrl,
  sheetSyncing,
  activeFilter,
  onFilterChange,
  onDateChange,
  onRosterDayChange,
  onOpenImportModal,
  onResyncSheetUrl,
  onResetDefault,
  onApplyAbsence,
  onApplyFleet,
  onAddManualRow,
  onRemoveRow,
}: SchedulingViewProps) {
  // Search query
  const [searchQuery, setSearchQuery] = useState('');

  // Quick Form 1: Absensi Awak I / II (Sakit & Izin) -> MT Pengganti
  const [absRowId, setAbsRowId] = useState<string>(plan.rows[0]?.id || '');
  const [absRole, setAbsRole] = useState<'awak1' | 'awak2'>('awak1');
  const [absStatus, setAbsStatus] = useState<AttendanceStatus>(AttendanceStatus.SAKIT);
  const [absReplacement, setAbsReplacement] = useState<string>('');
  const [absCustomReplacement, setAbsCustomReplacement] = useState<string>('');
  const [absNote, setAbsNote] = useState<string>('');
  const [absFeedback, setAbsFeedback] = useState<string>('');

  // Quick Form 2: Penugasan Nomor Polisi (RAE Balikpapan / RAE Berau / Operasional)
  const [fleetRowId, setFleetRowId] = useState<string>(plan.rows[0]?.id || '');
  const [fleetType, setFleetType] = useState<FleetAssignmentType>(
    FleetAssignmentType.RAE_BALIKPAPAN,
  );
  const [fleetJam, setFleetJam] = useState<string>('03:30');
  const [fleetKet, setFleetKet] = useState<string>('RAE BALIKPAPAN');
  const [fleetFeedback, setFleetFeedback] = useState<string>('');

  // Add manual unit row form
  const [showAddForm, setShowAddForm] = useState(false);
  const [manualNopol, setManualNopol] = useState('');
  const [manualJam, setManualJam] = useState('03:30');
  const [manualAwak1, setManualAwak1] = useState('');
  const [manualAwak2, setManualAwak2] = useState('');
  const [manualFleet, setManualFleet] = useState<FleetAssignmentType>(
    FleetAssignmentType.OPERASIONAL,
  );
  const [manualKet, setManualKet] = useState('SHIFT 1');
  const [manualError, setManualError] = useState('');

  // Keep selected row IDs valid if plan changes
  const effectiveAbsRowId = plan.rows.some((r) => r.id === absRowId)
    ? absRowId
    : plan.rows[0]?.id || '';
  const effectiveFleetRowId = plan.rows.some((r) => r.id === fleetRowId)
    ? fleetRowId
    : plan.rows[0]?.id || '';

  const selectedAbsRow = plan.rows.find((r) => r.id === effectiveAbsRowId);

  const candidatesAwak1 = useMemo(
    () => getAvailableReplacements(plan, 'awak1'),
    [plan],
  );
  const candidatesAwak2 = useMemo(
    () => getAvailableReplacements(plan, 'awak2'),
    [plan],
  );
  const activeQuickCandidates = absRole === 'awak1' ? candidatesAwak1 : candidatesAwak2;

  const currentDayIndex = Math.max(
    0,
    roster.dayNumbers.findIndex((d) => d === plan.rosterDayNumber),
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plan.rows.filter((row) => {
      if (activeFilter === 'ABSENCE') {
        const hasAbsence =
          row.awak1.status !== AttendanceStatus.HADIR ||
          row.awak2.status !== AttendanceStatus.HADIR;
        if (!hasAbsence) return false;
      } else if (activeFilter === 'RAE_BALIKPAPAN') {
        if (row.fleetAssignment !== FleetAssignmentType.RAE_BALIKPAPAN) return false;
      } else if (activeFilter === 'RAE_BERAU') {
        if (row.fleetAssignment !== FleetAssignmentType.RAE_BERAU) return false;
      } else if (activeFilter === 'OPERASIONAL') {
        if (row.fleetAssignment !== FleetAssignmentType.OPERASIONAL) return false;
      } else if (activeFilter === 'MAINTENANCE') {
        if (row.fleetAssignment !== FleetAssignmentType.MAINTENANCE) return false;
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

  const handleQuickAbsenceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAbsRowId) return;
    const chosenReplacement =
      absStatus === AttendanceStatus.HADIR
        ? ''
        : (absCustomReplacement.trim() || absReplacement.trim()).toUpperCase();

    if (absStatus !== AttendanceStatus.HADIR && !chosenReplacement) {
      setAbsFeedback('Pilih atau ketik Nama MT Pengganti terlebih dahulu.');
      return;
    }

    onApplyAbsence(effectiveAbsRowId, absRole, absStatus, chosenReplacement, absNote);
    const targetPlate = selectedAbsRow?.nopol || '';
    setAbsFeedback(
      absStatus === AttendanceStatus.HADIR
        ? `Status ${absRole === 'awak1' ? 'Awak I' : 'Awak II'} (${targetPlate}) dikembalikan ke Hadir.`
        : `${absRole === 'awak1' ? 'Awak I' : 'Awak II'} (${targetPlate}) ditandai ${absStatus} → Pengganti: ${chosenReplacement}.`,
    );
    setAbsCustomReplacement('');
    setAbsNote('');
  };

  const handleQuickFleetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveFleetRowId) return;
    onApplyFleet(effectiveFleetRowId, fleetType, fleetJam, fleetKet);
    const row = plan.rows.find((r) => r.id === effectiveFleetRowId);
    setFleetFeedback(
      `NOPOL ${row?.nopol || ''} ditetapkan ke ${fleetType.replace('_', ' ')} (${fleetKet || '-'}).`,
    );
  };

  const handleManualAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualNopol.trim()) {
      setManualError('Nomor Polisi wajib diisi.');
      return;
    }
    setManualError('');
    onAddManualRow({
      nopol: manualNopol,
      jam: manualJam,
      awak1Name: manualAwak1,
      awak2Name: manualAwak2,
      fleetAssignment: manualFleet,
      keterangan: manualKet,
    });
    setManualNopol('');
    setManualAwak1('');
    setManualAwak2('');
    setShowAddForm(false);
  };

  const filterTabs: { key: ScheduleFilterKey; label: string }[] = [
    { key: 'ALL', label: `Semua (${plan.rows.length})` },
    { key: 'ABSENCE', label: 'Sakit & Izin' },
    { key: 'RAE_BALIKPAPAN', label: 'RAE Balikpapan' },
    { key: 'RAE_BERAU', label: 'RAE Berau' },
    { key: 'OPERASIONAL', label: 'Operasional' },
    { key: 'MAINTENANCE', label: 'Maintenance' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Schedule Controls Bar */}
      <section
        aria-label="Pengaturan Siklus dan Tanggal Penjadwalan H-1"
        className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label
                htmlFor="sched-target-date"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Tanggal Plan Kerja (H-1)
              </label>
              <input
                id="sched-target-date"
                type="date"
                value={plan.targetDate}
                onChange={(e) => {
                  if (e.target.value) onDateChange(e.target.value);
                }}
                className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
              />
            </div>

            <div>
              <label
                htmlFor="sched-roster-day"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Tanggal Kolom Roster Database
              </label>
              <select
                id="sched-roster-day"
                value={currentDayIndex}
                onChange={(e) => onRosterDayChange(Number(e.target.value))}
                className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
              >
                {roster.dayNumbers.map((dayNum, idx) => (
                  <option key={`${dayNum}-${idx}`} value={idx}>
                    {roster.dateIsoList[idx]
                      ? `${roster.dayLabels[idx]} (${roster.dateIsoList[idx]})`
                      : `Hari ke-${dayNum} (${roster.dayLabels[idx] || '-'})`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenImportModal}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0B3B66] bg-slate-50 hover:bg-slate-100 border border-[#0B3B66]/30 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Import Link Spreadsheet</span>
            </button>
            {savedSheetUrl && (
              <button
                type="button"
                disabled={sheetSyncing}
                onClick={onResyncSheetUrl}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-50 border border-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                {sheetSyncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Sinkron Ulang</span>
              </button>
            )}
            <button
              type="button"
              onClick={onResetDefault}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Master</span>
            </button>
          </div>
        </div>

        {/* Active Roster Database Summary Strip */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
            <span>
              Database: <strong className="text-slate-900">{roster.personnel.length} AMT</strong>
            </span>
            <span>
              Armada: <strong className="text-slate-900">{roster.allNopols.length} Nopol</strong>
            </span>
            <span>
              Cadangan: <strong className="text-slate-900">{roster.cadanganCount} Kru</strong>
            </span>
            <span>
              Periode: <strong className="text-slate-900">{roster.dayNumbers.length} Hari</strong>
            </span>
          </div>
          <div className="text-slate-500 truncate max-w-md">
            Sumber: <span className="font-medium text-slate-700">{roster.sourceLabel || roster.title}</span>
          </div>
        </div>
      </section>

      {/* Two Dedicated Data-Processing Forms for H-1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form 1: Awak I / II (Izin & Sakit) -> Nama MT Pengganti */}
        <section
          aria-label="Proses Data Awak Sakit atau Izin ke MT Pengganti"
          className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col"
        >
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              1. Proses Absensi Awak I / II (Sakit &amp; Izin) → MT Pengganti
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tandai Awak I atau Awak II yang Sakit/Izin lalu pilih personel MT Pengganti dari kru Standby/OFF.
            </p>
          </div>

          <form onSubmit={handleQuickAbsenceSubmit} className="flex-1 flex flex-col justify-between gap-3.5">
            <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="abs-unit-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Pilih Unit / NOPOL
                </label>
                <select
                  id="abs-unit-select"
                  value={effectiveAbsRowId}
                  onChange={(e) => setAbsRowId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                >
                  {plan.rows
                    .filter((r) => r.fleetAssignment !== FleetAssignmentType.MAINTENANCE)
                    .map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.nopol} [{row.jam || '-'}] — {row.awak1.originalName || '-'} / {row.awak2.originalName || '-'}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="abs-role-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Posisi Awak
                </label>
                <select
                  id="abs-role-select"
                  value={absRole}
                  onChange={(e) => setAbsRole(e.target.value as 'awak1' | 'awak2')}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                >
                  <option value="awak1">
                    Awak I ({selectedAbsRow?.awak1.originalName || '-'})
                  </option>
                  <option value="awak2">
                    Awak II ({selectedAbsRow?.awak2.originalName || '-'})
                  </option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="abs-status-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Status Kehadiran
                </label>
                <select
                  id="abs-status-select"
                  value={absStatus}
                  onChange={(e) => setAbsStatus(e.target.value as AttendanceStatus)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                >
                  <option value={AttendanceStatus.SAKIT}>Sakit</option>
                  <option value={AttendanceStatus.IZIN}>Izin</option>
                  <option value={AttendanceStatus.HADIR}>Hadir (Batalkan Absensi)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="abs-replacement-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nama MT Pengganti (Standby / OFF)
                </label>
                <select
                  id="abs-replacement-select"
                  value={absReplacement}
                  disabled={absStatus === AttendanceStatus.HADIR}
                  onChange={(e) => setAbsReplacement(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                >
                  <option value="">-- Pilih Kru Pengganti --</option>
                  {activeQuickCandidates.map((cand) => (
                    <option key={`${cand.name}-${cand.preferredRole}`} value={cand.name}>
                      {cand.name} ({cand.sourceStatus}
                      {cand.alreadyAssignedCount > 0 ? ' · Sudah bertugas' : ''})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="abs-custom-replacement"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Atau Ketik Nama Pengganti Manual
                </label>
                <input
                  id="abs-custom-replacement"
                  type="text"
                  disabled={absStatus === AttendanceStatus.HADIR}
                  value={absCustomReplacement}
                  onChange={(e) => setAbsCustomReplacement(e.target.value)}
                  placeholder="Opsional jika di luar daftar"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                />
              </div>
              <div>
                <label
                  htmlFor="abs-note-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="abs-note-input"
                  type="text"
                  disabled={absStatus === AttendanceStatus.HADIR}
                  value={absNote}
                  onChange={(e) => setAbsNote(e.target.value)}
                  placeholder="Mis. Surat dokter / izin keluarga"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                />
              </div>
            </div>

            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-600 min-h-[1rem]" role="status">
                {absFeedback}
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B66] hover:bg-[#082D4F] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Terapkan Pengganti MT
              </button>
            </div>
          </form>
        </section>

        {/* Form 2: Penugasan Nomor Polisi (RAE Balikpapan / RAE Berau / Operasional) */}
        <section
          aria-label="Proses Penugasan Nomor Polisi RAE Balikpapan dan RAE Berau"
          className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col"
        >
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              2. Penugasan Nomor Polisi (RAE Balikpapan / RAE Berau)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tetapkan Nomor Polisi ke penugasan RAE Balikpapan, RAE Berau, Operasional Reguler, atau Maintenance.
            </p>
          </div>

          <form onSubmit={handleQuickFleetSubmit} className="flex-1 flex flex-col justify-between gap-3.5">
            <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="fleet-nopol-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nomor Polisi (NOPOL)
                </label>
                <select
                  id="fleet-nopol-select"
                  value={effectiveFleetRowId}
                  onChange={(e) => setFleetRowId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                >
                  {plan.rows.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.nopol} [{row.jam || 'MAINT'}] ({row.fleetAssignment.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="fleet-type-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Penugasan Armada
                </label>
                <select
                  id="fleet-type-select"
                  value={fleetType}
                  onChange={(e) => {
                    const next = e.target.value as FleetAssignmentType;
                    setFleetType(next);
                    const shift =
                      fleetJam === '07:30'
                        ? ShiftCategory.SHIFT_2
                        : fleetJam === '05:00'
                          ? ShiftCategory.NO_SHIFT
                          : ShiftCategory.SHIFT_1;
                    setFleetKet(defaultKeteranganForAssignment(next, shift));
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                >
                  <option value={FleetAssignmentType.RAE_BALIKPAPAN}>RAE Balikpapan</option>
                  <option value={FleetAssignmentType.RAE_BERAU}>RAE Berau</option>
                  <option value={FleetAssignmentType.OPERASIONAL}>Operasional Reguler</option>
                  <option value={FleetAssignmentType.MAINTENANCE}>MT Maintenance</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="fleet-jam-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Jam / Shift Berangkat
                </label>
                <select
                  id="fleet-jam-select"
                  value={fleetJam}
                  disabled={fleetType === FleetAssignmentType.MAINTENANCE}
                  onChange={(e) => setFleetJam(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                >
                  <option value="03:30">03:30 (Shift 1)</option>
                  <option value="07:30">07:30 (Shift 2)</option>
                  <option value="05:00">05:00 (No Shift)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="fleet-ket-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Keterangan di Output.JPG
                </label>
                <input
                  id="fleet-ket-input"
                  type="text"
                  list="ket-presets"
                  value={fleetKet}
                  onChange={(e) => setFleetKet(e.target.value)}
                  placeholder="Mis. MT TURBO LANJUT RAE BPN"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                />
                <datalist id="ket-presets">
                  {PRESET_KETERANGAN.map((preset) => (
                    <option key={preset} value={preset} />
                  ))}
                </datalist>
              </div>
            </div>

            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-600 min-h-[1rem]" role="status">
                {fleetFeedback}
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B66] hover:bg-[#082D4F] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Tetapkan Penugasan Armada
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Main Editable H-1 Schedule Data Grid */}
      <section
        aria-label="Tabel Penjadwalan H-1 Interaktif"
        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
      >
        {/* Filter & Search Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {filterTabs.map((tab) => {
              const isActive = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onFilterChange(tab.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Cari NOPOL, nama Awak, atau keterangan"
                placeholder="Cari NOPOL / Awak / Keterangan..."
                className="w-full sm:w-64 pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B3B66] bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Unit</span>
            </button>
          </div>
        </div>

        {/* Optional Add Manual Row Form */}
        {showAddForm && (
          <form
            onSubmit={handleManualAddSubmit}
            className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label htmlFor="manual-nopol" className="block text-[11px] font-medium text-slate-600 mb-1">
                NOPOL *
              </label>
              <input
                id="manual-nopol"
                type="text"
                value={manualNopol}
                onChange={(e) => setManualNopol(e.target.value)}
                placeholder="B9650SFV"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="manual-jam" className="block text-[11px] font-medium text-slate-600 mb-1">
                Jam
              </label>
              <select
                id="manual-jam"
                value={manualJam}
                onChange={(e) => setManualJam(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
              >
                <option value="03:30">03:30</option>
                <option value="05:00">05:00</option>
                <option value="07:30">07:30</option>
              </select>
            </div>
            <div>
              <label htmlFor="manual-awak1" className="block text-[11px] font-medium text-slate-600 mb-1">
                Nama Awak I
              </label>
              <input
                id="manual-awak1"
                type="text"
                value={manualAwak1}
                onChange={(e) => setManualAwak1(e.target.value)}
                placeholder="Nama Awak I"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="manual-awak2" className="block text-[11px] font-medium text-slate-600 mb-1">
                Nama Awak II
              </label>
              <input
                id="manual-awak2"
                type="text"
                value={manualAwak2}
                onChange={(e) => setManualAwak2(e.target.value)}
                placeholder="Nama Awak II"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="manual-fleet" className="block text-[11px] font-medium text-slate-600 mb-1">
                Armada &amp; Ket.
              </label>
              <div className="flex gap-1.5">
                <select
                  id="manual-fleet"
                  value={manualFleet}
                  onChange={(e) => {
                    const next = e.target.value as FleetAssignmentType;
                    setManualFleet(next);
                    setManualKet(defaultKeteranganForAssignment(next, ShiftCategory.SHIFT_1));
                  }}
                  className="w-1/2 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value={FleetAssignmentType.OPERASIONAL}>Operasional</option>
                  <option value={FleetAssignmentType.RAE_BALIKPAPAN}>RAE BPN</option>
                  <option value={FleetAssignmentType.RAE_BERAU}>RAE Berau</option>
                  <option value={FleetAssignmentType.MAINTENANCE}>Maint</option>
                </select>
                <input
                  type="text"
                  aria-label="Keterangan unit baru"
                  value={manualKet}
                  onChange={(e) => setManualKet(e.target.value)}
                  className="w-1/2 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0B3B66] hover:bg-[#082D4F] rounded-md cursor-pointer"
              >
                Simpan
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setManualError('');
                }}
                className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Batal
              </button>
            </div>
            {manualError && (
              <div className="col-span-full text-xs text-red-700 font-medium">{manualError}</div>
            )}
          </form>
        )}

        {/* Data Table */}
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm font-medium text-slate-900">
              Tidak ada baris jadwal yang cocok
            </div>
            <p className="text-xs text-slate-500">
              Coba ubah filter kategori atau kata kunci pencarian.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onFilterChange('ALL');
              }}
              className="mt-2 px-3 py-1.5 text-xs font-medium text-[#0B3B66] border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Tampilkan Semua Unit
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1040px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3 w-10 text-center">No</th>
                  <th className="py-2.5 px-2 w-24">Jam</th>
                  <th className="py-2.5 px-3 w-36">NOPOL &amp; Armada</th>
                  <th className="py-2.5 px-3">Awak I (Status &amp; MT Pengganti)</th>
                  <th className="py-2.5 px-3">Awak II (Status &amp; MT Pengganti)</th>
                  <th className="py-2.5 px-3 w-52">Keterangan (Output.JPG)</th>
                  <th className="py-2.5 px-2 w-10 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRows.map((row) => {
                  const isMaintenance = row.fleetAssignment === FleetAssignmentType.MAINTENANCE;
                  return (
                    <tr
                      key={row.id}
                      className={isMaintenance ? 'bg-slate-50/90' : 'hover:bg-slate-50/60'}
                    >
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                        {row.no}
                      </td>

                      {/* JAM */}
                      <td className="py-2.5 px-2">
                        <select
                          aria-label={`Jam berangkat ${row.nopol}`}
                          value={row.jam}
                          disabled={isMaintenance}
                          onChange={(e) =>
                            onApplyFleet(row.id, row.fleetAssignment, e.target.value, row.keterangan)
                          }
                          className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          {JAM_OPTIONS.map((j) => (
                            <option key={j || 'none'} value={j}>
                              {j || '-'}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* NOPOL & Fleet Assignment */}
                      <td className="py-2.5 px-3 space-y-1">
                        <div className="font-mono font-bold text-slate-900">{row.nopol}</div>
                        <select
                          aria-label={`Penugasan armada ${row.nopol}`}
                          value={row.fleetAssignment}
                          onChange={(e) => {
                            const nextFleet = e.target.value as FleetAssignmentType;
                            onApplyFleet(row.id, nextFleet);
                          }}
                          className="w-full px-1.5 py-1 text-[11px] bg-white border border-slate-200 rounded text-slate-700"
                        >
                          <option value={FleetAssignmentType.OPERASIONAL}>Operasional</option>
                          <option value={FleetAssignmentType.RAE_BALIKPAPAN}>RAE Balikpapan</option>
                          <option value={FleetAssignmentType.RAE_BERAU}>RAE Berau</option>
                          <option value={FleetAssignmentType.MAINTENANCE}>Maintenance</option>
                        </select>
                      </td>

                      {/* AWAK I */}
                      <td className="py-2.5 px-3">
                        {isMaintenance ? (
                          <span className="text-slate-400 italic">Unit maintenance</span>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-900 truncate">
                                {row.awak1.originalName || '-'}
                              </span>
                              <select
                                aria-label={`Status Awak I ${row.nopol}`}
                                value={row.awak1.status}
                                onChange={(e) =>
                                  onApplyAbsence(
                                    row.id,
                                    'awak1',
                                    e.target.value as AttendanceStatus,
                                    row.awak1.replacementName,
                                    row.awak1.note,
                                  )
                                }
                                className={`px-2 py-0.5 text-[11px] font-medium border rounded shrink-0 ${
                                  row.awak1.status === AttendanceStatus.SAKIT
                                    ? 'bg-red-50 text-red-800 border-red-200'
                                    : row.awak1.status === AttendanceStatus.IZIN
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-white text-slate-700 border-slate-200'
                                }`}
                              >
                                <option value={AttendanceStatus.HADIR}>Hadir</option>
                                <option value={AttendanceStatus.SAKIT}>Sakit</option>
                                <option value={AttendanceStatus.IZIN}>Izin</option>
                              </select>
                            </div>
                            {row.awak1.status !== AttendanceStatus.HADIR && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-slate-500 shrink-0">Pengganti:</span>
                                <select
                                  aria-label={`MT Pengganti Awak I ${row.nopol}`}
                                  value={row.awak1.replacementName}
                                  onChange={(e) =>
                                    onApplyAbsence(
                                      row.id,
                                      'awak1',
                                      row.awak1.status,
                                      e.target.value,
                                      row.awak1.note,
                                    )
                                  }
                                  className="w-full px-2 py-1 text-[11px] font-medium bg-emerald-50/70 border border-emerald-300 rounded text-emerald-950"
                                >
                                  <option value="">-- Pilih MT Pengganti --</option>
                                  {row.awak1.replacementName &&
                                    !candidatesAwak1.some(
                                      (c) => c.name === row.awak1.replacementName,
                                    ) && (
                                      <option value={row.awak1.replacementName}>
                                        {row.awak1.replacementName} (Manual)
                                      </option>
                                    )}
                                  {candidatesAwak1.map((c) => (
                                    <option key={`${c.name}-a1`} value={c.name}>
                                      {c.name} ({c.sourceStatus})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* AWAK II */}
                      <td className="py-2.5 px-3">
                        {isMaintenance ? (
                          <span className="text-slate-400 italic">-</span>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-900 truncate">
                                {row.awak2.originalName || '-'}
                              </span>
                              <select
                                aria-label={`Status Awak II ${row.nopol}`}
                                value={row.awak2.status}
                                onChange={(e) =>
                                  onApplyAbsence(
                                    row.id,
                                    'awak2',
                                    e.target.value as AttendanceStatus,
                                    row.awak2.replacementName,
                                    row.awak2.note,
                                  )
                                }
                                className={`px-2 py-0.5 text-[11px] font-medium border rounded shrink-0 ${
                                  row.awak2.status === AttendanceStatus.SAKIT
                                    ? 'bg-red-50 text-red-800 border-red-200'
                                    : row.awak2.status === AttendanceStatus.IZIN
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-white text-slate-700 border-slate-200'
                                }`}
                              >
                                <option value={AttendanceStatus.HADIR}>Hadir</option>
                                <option value={AttendanceStatus.SAKIT}>Sakit</option>
                                <option value={AttendanceStatus.IZIN}>Izin</option>
                              </select>
                            </div>
                            {row.awak2.status !== AttendanceStatus.HADIR && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-slate-500 shrink-0">Pengganti:</span>
                                <select
                                  aria-label={`MT Pengganti Awak II ${row.nopol}`}
                                  value={row.awak2.replacementName}
                                  onChange={(e) =>
                                    onApplyAbsence(
                                      row.id,
                                      'awak2',
                                      row.awak2.status,
                                      e.target.value,
                                      row.awak2.note,
                                    )
                                  }
                                  className="w-full px-2 py-1 text-[11px] font-medium bg-emerald-50/70 border border-emerald-300 rounded text-emerald-950"
                                >
                                  <option value="">-- Pilih MT Pengganti --</option>
                                  {row.awak2.replacementName &&
                                    !candidatesAwak2.some(
                                      (c) => c.name === row.awak2.replacementName,
                                    ) && (
                                      <option value={row.awak2.replacementName}>
                                        {row.awak2.replacementName} (Manual)
                                      </option>
                                    )}
                                  {candidatesAwak2.map((c) => (
                                    <option key={`${c.name}-a2`} value={c.name}>
                                      {c.name} ({c.sourceStatus})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* KETERANGAN */}
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          list="ket-presets"
                          aria-label={`Keterangan ${row.nopol}`}
                          value={row.keterangan}
                          onChange={(e) =>
                            onApplyFleet(row.id, row.fleetAssignment, row.jam, e.target.value)
                          }
                          className="w-full px-2 py-1 text-xs font-semibold text-red-700 bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-[#0B3B66]"
                        />
                      </td>

                      {/* REMOVE */}
                      <td className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => onRemoveRow(row.id)}
                          aria-label={`Hapus baris ${row.nopol}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

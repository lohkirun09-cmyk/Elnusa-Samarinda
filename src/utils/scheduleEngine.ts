import { lookupNipp } from './rosterSeed';
import {
  AbsenceRecordView,
  AttendanceStatus,
  CrewSlotState,
  DailySchedulePlan,
  DashboardMetrics,
  FleetAssignmentType,
  OutputSummaryStats,
  ParsedRoster,
  ReplacementCandidate,
  RosterCrewRow,
  ScheduleRow,
  ShiftCategory,
  StandbyCrewMember,
} from './types';

const INDONESIAN_MONTHS_UPPER = [
  'JANUARI',
  'FEBRUARI',
  'MARET',
  'APRIL',
  'MEI',
  'JUNI',
  'JULI',
  'AGUSTUS',
  'SEPTEMBER',
  'OKTOBER',
  'NOVEMBER',
  'DESEMBER',
];

export function formatIndonesianDateUpper(isoDate: string): string {
  const parts = isoDate.split('-').map((p) => Number(p));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate.toUpperCase();
  }
  const [year, month, day] = parts;
  const monthName = INDONESIAN_MONTHS_UPPER[(month - 1) % 12] || '';
  return `${day} ${monthName} ${year}`;
}

export function getTomorrowIsoDate(referenceDate = new Date()): string {
  const next = new Date(referenceDate);
  next.setDate(next.getDate() + 1);
  const y = next.getFullYear();
  const m = String(next.getMonth() + 1).padStart(2, '0');
  const d = String(next.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Normalizes shorthand numeric typos inside the FT Samarinda CSV roster
 * (for example "89" -> "B9489SFV", "04" -> "B9704SFU", "03" -> "B9703SFU")
 * using the row's homeNopol or adjacent day's plate.
 */
function normalizeAssignmentCell(
  rawCell: string,
  homeNopol: string,
  previousValidPlate: string,
  knownNopols: Set<string>,
): string {
  const val = rawCell.trim().toUpperCase();
  if (!val) return 'OFF';
  if (val === 'OFF' || val === 'STANDBY') return val;

  // Shorthand numeric suffix typo (e.g. "03", "04", "89")
  if (/^\d{2,3}$/.test(val)) {
    if (previousValidPlate && previousValidPlate.includes(val)) {
      return previousValidPlate;
    }
    if (homeNopol && homeNopol.includes(val)) {
      return homeNopol;
    }
    for (const plate of knownNopols) {
      if (plate.includes(val)) {
        return plate;
      }
    }
  }
  return val;
}

export function parseRosterCsv(csvText: string): ParsedRoster {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  const title = (lines[0]?.split(',')[0] || 'JADWAL KERJA AMT FT SAMARINDA').trim();

  // Locate header row starting with "NO,"
  let headerRowIdx = lines.findIndex((l) => /^NO\s*,/i.test(l.trim()));
  if (headerRowIdx < 0) {
    headerRowIdx = 4;
  }

  const dayLabelRow = (lines[headerRowIdx + 1] || '').split(',');
  const dayNumberRow = (lines[headerRowIdx + 2] || '').split(',');

  const dayNumbers: number[] = [];
  const dayLabels: string[] = [];

  for (let col = 5; col < dayNumberRow.length; col++) {
    const num = Number((dayNumberRow[col] || '').trim());
    if (!Number.isNaN(num) && num > 0) {
      dayNumbers.push(num);
      dayLabels.push((dayLabelRow[col] || '').trim() || `H${num}`);
    }
  }

  // First pass: collect all valid home NOPOLs so shorthand cell fixes have full context
  const knownNopols = new Set<string>();
  const dataStartIdx = headerRowIdx + 3;
  for (let i = dataStartIdx; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const home = (cols[1] || '').trim().toUpperCase();
    if (home && home.length >= 6) {
      knownNopols.add(home);
    }
  }

  const crews: RosterCrewRow[] = [];
  for (let i = dataStartIdx; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const no = Number((cols[0] || '').trim());
    if (Number.isNaN(no) || no <= 0) continue;

    const homeNopol = (cols[1] || '').trim().toUpperCase();
    const kl = (cols[2] || '').trim() || '16';
    const awak1 = (cols[3] || '').trim().toUpperCase();
    const awak2 = (cols[4] || '').trim().toUpperCase();

    const dailyAssignments: string[] = [];
    let lastPlate = homeNopol;
    for (let d = 0; d < dayNumbers.length; d++) {
      const rawCell = cols[5 + d] || '';
      const normalized = normalizeAssignmentCell(rawCell, homeNopol, lastPlate, knownNopols);
      if (normalized !== 'OFF' && normalized !== 'STANDBY') {
        lastPlate = normalized;
        knownNopols.add(normalized);
      }
      dailyAssignments.push(normalized);
    }

    crews.push({
      no,
      homeNopol,
      kl,
      awak1,
      awak2,
      dailyAssignments,
    });
  }

  return {
    title,
    dayLabels,
    dayNumbers,
    crews,
    allNopols: Array.from(knownNopols).sort(),
  };
}

function makeCrewSlot(name: string): CrewSlotState {
  const clean = name.trim().toUpperCase();
  return {
    originalName: clean,
    nipp: lookupNipp(clean),
    status: AttendanceStatus.HADIR,
    replacementName: '',
    replacementNipp: '',
    note: '',
  };
}

/**
 * Generates an H-1 DailySchedulePlan from a ParsedRoster for a given day index.
 * Optionally seeds realistic operational overrides (Sakit/Izin + MT Pengganti,
 * RAE Balikpapan, RAE Berau, Maintenance) so the dashboard is immediately
 * representative of daily FT Samarinda operations.
 */
export function buildDailyPlanFromRoster(
  roster: ParsedRoster,
  dayIndex: number,
  targetDate: string,
  seedDemoOverrides = false,
): DailySchedulePlan {
  const safeDayIndex = Math.max(0, Math.min(dayIndex, Math.max(0, roster.dayNumbers.length - 1)));
  const dayNumber = roster.dayNumbers[safeDayIndex] ?? safeDayIndex + 2;

  const activeRows: ScheduleRow[] = [];
  const standbyPool: StandbyCrewMember[] = [];

  for (const crew of roster.crews) {
    const cell = (crew.dailyAssignments[safeDayIndex] || 'OFF').toUpperCase();

    if (cell === 'STANDBY' || cell === 'OFF') {
      const sourceStatus: 'STANDBY' | 'OFF' = cell === 'STANDBY' ? 'STANDBY' : 'OFF';
      if (crew.awak1) {
        standbyPool.push({
          name: crew.awak1,
          nipp: lookupNipp(crew.awak1),
          role: 'awak1',
          sourceStatus,
          rosterNo: crew.no,
        });
      }
      if (crew.awak2) {
        standbyPool.push({
          name: crew.awak2,
          nipp: lookupNipp(crew.awak2),
          role: 'awak2',
          sourceStatus,
          rosterNo: crew.no,
        });
      }
      continue;
    }

    // Active truck assignment for this day
    const seq = activeRows.length;
    let jam = '03:30';
    let shiftCategory = ShiftCategory.SHIFT_1;
    let keterangan = 'SHIFT 1';

    if (seq < 2) {
      jam = '03:30';
      shiftCategory = ShiftCategory.SHIFT_1;
      keterangan = 'MT MELAK';
    } else if (seq < 18) {
      if (seq % 2 === 0) {
        jam = '03:30';
        shiftCategory = ShiftCategory.SHIFT_1;
        keterangan = 'SHIFT 1';
      } else {
        jam = '07:30';
        shiftCategory = ShiftCategory.SHIFT_2;
        keterangan = 'SHIFT 2';
      }
    } else if (seq < 28) {
      jam = '03:30';
      shiftCategory = ShiftCategory.SHIFT_1;
      keterangan = 'MT PRIORITAS LUAR KOTA';
    } else {
      jam = '05:00';
      shiftCategory = ShiftCategory.NO_SHIFT;
      keterangan = '';
    }

    activeRows.push({
      id: `row-${cell}-${crew.no}`,
      no: activeRows.length + 1,
      jam,
      shiftCategory,
      nopol: cell,
      kl: crew.kl || '16',
      awak1: makeCrewSlot(crew.awak1),
      awak2: makeCrewSlot(crew.awak2),
      fleetAssignment: FleetAssignmentType.OPERASIONAL,
      keterangan,
    });
  }

  // Sort standbyPool so STANDBY personnel appear first, then OFF personnel
  standbyPool.sort((a, b) => {
    if (a.sourceStatus !== b.sourceStatus) {
      return a.sourceStatus === 'STANDBY' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  // Apply realistic FT Samarinda operational overrides when requested on initial boot
  if (seedDemoOverrides && activeRows.length >= 10) {
    const standbyAwak1 = standbyPool.filter((p) => p.role === 'awak1');
    const standbyAwak2 = standbyPool.filter((p) => p.role === 'awak2');

    // 1. RAE Balikpapan units (2 trucks, matching reference B9217SFV + another)
    const b9217Idx = activeRows.findIndex((r) => r.nopol === 'B9217SFV');
    const raeBpnFirst = b9217Idx >= 0 ? b9217Idx : 2;
    activeRows[raeBpnFirst].fleetAssignment = FleetAssignmentType.RAE_BALIKPAPAN;
    activeRows[raeBpnFirst].jam = '03:30';
    activeRows[raeBpnFirst].shiftCategory = ShiftCategory.SHIFT_1;
    activeRows[raeBpnFirst].keterangan = 'MT TURBO LANJUT RAE BPN';

    const raeBpnSecond = raeBpnFirst === 3 ? 4 : 3;
    if (activeRows[raeBpnSecond]) {
      activeRows[raeBpnSecond].fleetAssignment = FleetAssignmentType.RAE_BALIKPAPAN;
      activeRows[raeBpnSecond].jam = '03:30';
      activeRows[raeBpnSecond].shiftCategory = ShiftCategory.SHIFT_1;
      activeRows[raeBpnSecond].keterangan = 'RAE BALIKPAPAN';
    }

    // 2. RAE Berau units (2 trucks)
    const raeBerauFirst = activeRows.findIndex(
      (r, idx) => idx !== raeBpnFirst && idx !== raeBpnSecond && r.nopol === 'B9656SFV',
    );
    const berauIdx1 = raeBerauFirst >= 0 ? raeBerauFirst : 5;
    if (activeRows[berauIdx1]) {
      activeRows[berauIdx1].fleetAssignment = FleetAssignmentType.RAE_BERAU;
      activeRows[berauIdx1].jam = '03:30';
      activeRows[berauIdx1].shiftCategory = ShiftCategory.SHIFT_1;
      activeRows[berauIdx1].keterangan = 'RAE BERAU';
    }
    const berauIdx2 = berauIdx1 === 6 ? 7 : 6;
    if (activeRows[berauIdx2]) {
      activeRows[berauIdx2].fleetAssignment = FleetAssignmentType.RAE_BERAU;
      activeRows[berauIdx2].jam = '07:30';
      activeRows[berauIdx2].shiftCategory = ShiftCategory.SHIFT_2;
      activeRows[berauIdx2].keterangan = 'RAE BERAU';
    }

    // 3. Maintenance unit (KB8564SG as in reference image, or last row)
    const maintIdx = activeRows.findIndex((r) => r.nopol === 'KB8564SG');
    const targetMaint = maintIdx >= 0 ? maintIdx : activeRows.length - 1;
    if (activeRows[targetMaint]) {
      activeRows[targetMaint].fleetAssignment = FleetAssignmentType.MAINTENANCE;
      activeRows[targetMaint].jam = '';
      activeRows[targetMaint].shiftCategory = ShiftCategory.MAINTENANCE;
      activeRows[targetMaint].keterangan = 'MT MAINTENANCE';
    }

    // 4. Sample Awak I & Awak II Sakit & Izin with MT Pengganti on active operational units
    const operationalRows = activeRows.filter(
      (r) => r.fleetAssignment !== FleetAssignmentType.MAINTENANCE,
    );

    if (operationalRows[0] && standbyAwak1[0]) {
      operationalRows[0].awak1.status = AttendanceStatus.SAKIT;
      operationalRows[0].awak1.replacementName = standbyAwak1[0].name;
      operationalRows[0].awak1.replacementNipp = standbyAwak1[0].nipp;
      operationalRows[0].awak1.note = 'Surat dokter (istirahat 2 hari)';
    }
    if (operationalRows[4] && standbyAwak1[1]) {
      operationalRows[4].awak1.status = AttendanceStatus.IZIN;
      operationalRows[4].awak1.replacementName = standbyAwak1[1].name;
      operationalRows[4].awak1.replacementNipp = standbyAwak1[1].nipp;
      operationalRows[4].awak1.note = 'Izin keperluan keluarga';
    }

    if (operationalRows[1] && standbyAwak2[0]) {
      operationalRows[1].awak2.status = AttendanceStatus.SAKIT;
      operationalRows[1].awak2.replacementName = standbyAwak2[0].name;
      operationalRows[1].awak2.replacementNipp = standbyAwak2[0].nipp;
      operationalRows[1].awak2.note = 'Demam, diganti kru standby';
    }
    if (operationalRows[7] && standbyAwak2[1]) {
      operationalRows[7].awak2.status = AttendanceStatus.IZIN;
      operationalRows[7].awak2.replacementName = standbyAwak2[1].name;
      operationalRows[7].awak2.replacementNipp = standbyAwak2[1].nipp;
      operationalRows[7].awak2.note = 'Izin urusan administrasi';
    }
  }

  return {
    id: `plan-${targetDate}`,
    targetDate,
    rosterDayNumber: dayNumber,
    rosterTitle: roster.title,
    documentTitle: `JADWAL PLAN KERJA AMT ${formatIndonesianDateUpper(targetDate)}`,
    rows: reindexRows(activeRows),
    standbyPool,
    updatedAtIso: new Date().toISOString(),
  };
}

export function reindexRows(rows: ScheduleRow[]): ScheduleRow[] {
  return rows.map((r, idx) => ({ ...r, no: idx + 1 }));
}

export function getEffectiveCrewName(
  slot: CrewSlotState,
  includeReplacementBadge = false,
): { name: string; nipp: string; isReplaced: boolean } {
  if (
    (slot.status === AttendanceStatus.SAKIT || slot.status === AttendanceStatus.IZIN) &&
    slot.replacementName.trim().length > 0
  ) {
    const cleanName = slot.replacementName.trim().toUpperCase();
    return {
      name: includeReplacementBadge ? `${cleanName} (PENGGANTI)` : cleanName,
      nipp: slot.replacementNipp || lookupNipp(cleanName),
      isReplaced: true,
    };
  }
  return {
    name: slot.originalName,
    nipp: slot.nipp,
    isReplaced: false,
  };
}

export function computeDashboardMetrics(plan: DailySchedulePlan): DashboardMetrics {
  let totalAwak1 = 0;
  let awak1Hadir = 0;
  let awak1Sakit = 0;
  let awak1Izin = 0;
  let awak1PenggantiTerisi = 0;
  let awak1BelumDiganti = 0;

  let totalAwak2 = 0;
  let awak2Hadir = 0;
  let awak2Sakit = 0;
  let awak2Izin = 0;
  let awak2PenggantiTerisi = 0;
  let awak2BelumDiganti = 0;

  const raeBpnSet = new Set<string>();
  const raeBerauSet = new Set<string>();
  const regulerSet = new Set<string>();
  const operasionalSet = new Set<string>();
  const maintenanceSet = new Set<string>();

  const absences: AbsenceRecordView[] = [];

  let amt1Output = 0;
  let amt2Output = 0;
  let amtShift1 = 0;
  let amtShift2 = 0;
  let amtRaeShift1 = 0;
  let amtRaeShift2 = 0;
  let amtNoShift = 0;

  for (const row of plan.rows) {
    const isMaintenance = row.fleetAssignment === FleetAssignmentType.MAINTENANCE;
    const plate = row.nopol.trim().toUpperCase();

    if (plate) {
      if (isMaintenance) {
        maintenanceSet.add(plate);
      } else {
        operasionalSet.add(plate);
        if (row.fleetAssignment === FleetAssignmentType.RAE_BALIKPAPAN) {
          raeBpnSet.add(plate);
        } else if (row.fleetAssignment === FleetAssignmentType.RAE_BERAU) {
          raeBerauSet.add(plate);
        } else {
          regulerSet.add(plate);
        }
      }
    }

    if (isMaintenance) {
      continue;
    }

    const eff1 = getEffectiveCrewName(row.awak1);
    const eff2 = getEffectiveCrewName(row.awak2);

    let rowCrewCount = 0;

    if (row.awak1.originalName || eff1.name) {
      totalAwak1 += 1;
      if (row.awak1.status === AttendanceStatus.SAKIT) {
        awak1Sakit += 1;
        if (row.awak1.replacementName.trim()) {
          awak1PenggantiTerisi += 1;
          amt1Output += 1;
          rowCrewCount += 1;
        } else {
          awak1BelumDiganti += 1;
        }
        absences.push({
          rowId: row.id,
          rowNo: row.no,
          nopol: plate,
          jam: row.jam,
          role: 'awak1',
          originalName: row.awak1.originalName,
          status: AttendanceStatus.SAKIT,
          replacementName: row.awak1.replacementName,
          note: row.awak1.note,
        });
      } else if (row.awak1.status === AttendanceStatus.IZIN) {
        awak1Izin += 1;
        if (row.awak1.replacementName.trim()) {
          awak1PenggantiTerisi += 1;
          amt1Output += 1;
          rowCrewCount += 1;
        } else {
          awak1BelumDiganti += 1;
        }
        absences.push({
          rowId: row.id,
          rowNo: row.no,
          nopol: plate,
          jam: row.jam,
          role: 'awak1',
          originalName: row.awak1.originalName,
          status: AttendanceStatus.IZIN,
          replacementName: row.awak1.replacementName,
          note: row.awak1.note,
        });
      } else {
        awak1Hadir += 1;
        amt1Output += 1;
        rowCrewCount += 1;
      }
    }

    if (row.awak2.originalName || eff2.name) {
      totalAwak2 += 1;
      if (row.awak2.status === AttendanceStatus.SAKIT) {
        awak2Sakit += 1;
        if (row.awak2.replacementName.trim()) {
          awak2PenggantiTerisi += 1;
          amt2Output += 1;
          rowCrewCount += 1;
        } else {
          awak2BelumDiganti += 1;
        }
        absences.push({
          rowId: row.id,
          rowNo: row.no,
          nopol: plate,
          jam: row.jam,
          role: 'awak2',
          originalName: row.awak2.originalName,
          status: AttendanceStatus.SAKIT,
          replacementName: row.awak2.replacementName,
          note: row.awak2.note,
        });
      } else if (row.awak2.status === AttendanceStatus.IZIN) {
        awak2Izin += 1;
        if (row.awak2.replacementName.trim()) {
          awak2PenggantiTerisi += 1;
          amt2Output += 1;
          rowCrewCount += 1;
        } else {
          awak2BelumDiganti += 1;
        }
        absences.push({
          rowId: row.id,
          rowNo: row.no,
          nopol: plate,
          jam: row.jam,
          role: 'awak2',
          originalName: row.awak2.originalName,
          status: AttendanceStatus.IZIN,
          replacementName: row.awak2.replacementName,
          note: row.awak2.note,
        });
      } else {
        awak2Hadir += 1;
        amt2Output += 1;
        rowCrewCount += 1;
      }
    }

    const isRae =
      row.fleetAssignment === FleetAssignmentType.RAE_BALIKPAPAN ||
      row.fleetAssignment === FleetAssignmentType.RAE_BERAU;

    if (row.shiftCategory === ShiftCategory.SHIFT_1) {
      if (isRae) {
        amtRaeShift1 += rowCrewCount;
      } else {
        amtShift1 += rowCrewCount;
      }
    } else if (row.shiftCategory === ShiftCategory.SHIFT_2) {
      if (isRae) {
        amtRaeShift2 += rowCrewCount;
      } else {
        amtShift2 += rowCrewCount;
      }
    } else {
      amtNoShift += rowCrewCount;
    }
  }

  const outputSummary: OutputSummaryStats = {
    amt1: amt1Output,
    amt2: amt2Output,
    amtShift1,
    amtShift2,
    amtRaeShift1,
    amtRaeShift2,
    amtNoShift,
  };

  return {
    totalAwak1,
    awak1Hadir,
    awak1Sakit,
    awak1Izin,
    awak1PenggantiTerisi,
    awak1BelumDiganti,

    totalAwak2,
    awak2Hadir,
    awak2Sakit,
    awak2Izin,
    awak2PenggantiTerisi,
    awak2BelumDiganti,

    totalMobilRaeBalikpapan: raeBpnSet.size,
    raeBalikpapanNopols: Array.from(raeBpnSet).sort(),

    totalMobilRaeBerau: raeBerauSet.size,
    raeBerauNopols: Array.from(raeBerauSet).sort(),

    totalMobilOperasional: operasionalSet.size,
    totalMobilReguler: regulerSet.size,
    totalMobilMaintenance: maintenanceSet.size,
    maintenanceNopols: Array.from(maintenanceSet).sort(),

    absences,
    outputSummary,
  };
}

export function getAvailableReplacements(
  plan: DailySchedulePlan,
  role: 'awak1' | 'awak2',
  excludeRowId?: string,
): ReplacementCandidate[] {
  const usageCounts = new Map<string, number>();

  for (const row of plan.rows) {
    if (row.id === excludeRowId) continue;
    if (row.awak1.replacementName.trim()) {
      const k = row.awak1.replacementName.trim().toUpperCase();
      usageCounts.set(k, (usageCounts.get(k) || 0) + 1);
    }
    if (row.awak2.replacementName.trim()) {
      const k = row.awak2.replacementName.trim().toUpperCase();
      usageCounts.set(k, (usageCounts.get(k) || 0) + 1);
    }
  }

  return plan.standbyPool
    .map((member) => ({
      name: member.name,
      nipp: member.nipp,
      sourceStatus: member.sourceStatus,
      preferredRole: member.role,
      alreadyAssignedCount: usageCounts.get(member.name.toUpperCase()) || 0,
    }))
    .sort((a, b) => {
      // Unassigned first
      if ((a.alreadyAssignedCount === 0) !== (b.alreadyAssignedCount === 0)) {
        return a.alreadyAssignedCount === 0 ? -1 : 1;
      }
      // STANDBY before OFF
      if (a.sourceStatus !== b.sourceStatus) {
        return a.sourceStatus === 'STANDBY' ? -1 : 1;
      }
      // Same role preference
      if ((a.preferredRole === role) !== (b.preferredRole === role)) {
        return a.preferredRole === role ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
}

export function applyAbsenceAndReplacement(
  plan: DailySchedulePlan,
  rowId: string,
  role: 'awak1' | 'awak2',
  status: AttendanceStatus,
  replacementName: string,
  note = '',
): DailySchedulePlan {
  const cleanReplacement = status === AttendanceStatus.HADIR ? '' : replacementName.trim().toUpperCase();
  const cleanNote = status === AttendanceStatus.HADIR ? '' : note.trim();

  const updatedRows = plan.rows.map((row) => {
    if (row.id !== rowId) return row;
    const currentSlot = row[role];
    const nextSlot: CrewSlotState = {
      ...currentSlot,
      status,
      replacementName: cleanReplacement,
      replacementNipp: cleanReplacement ? lookupNipp(cleanReplacement) : '',
      note: cleanNote,
    };
    return {
      ...row,
      [role]: nextSlot,
    };
  });

  return {
    ...plan,
    rows: updatedRows,
    updatedAtIso: new Date().toISOString(),
  };
}

export function defaultKeteranganForAssignment(
  assignment: FleetAssignmentType,
  shiftCategory: ShiftCategory,
): string {
  switch (assignment) {
    case FleetAssignmentType.RAE_BALIKPAPAN:
      return 'RAE BALIKPAPAN';
    case FleetAssignmentType.RAE_BERAU:
      return 'RAE BERAU';
    case FleetAssignmentType.MAINTENANCE:
      return 'MT MAINTENANCE';
    case FleetAssignmentType.OPERASIONAL:
    default:
      if (shiftCategory === ShiftCategory.SHIFT_1) return 'SHIFT 1';
      if (shiftCategory === ShiftCategory.SHIFT_2) return 'SHIFT 2';
      return '';
  }
}

export function applyFleetAssignment(
  plan: DailySchedulePlan,
  rowId: string,
  fleetAssignment: FleetAssignmentType,
  jam?: string,
  keterangan?: string,
): DailySchedulePlan {
  const updatedRows = plan.rows.map((row) => {
    if (row.id !== rowId) return row;

    let nextJam = jam !== undefined ? jam : row.jam;
    let nextShift = row.shiftCategory;

    if (fleetAssignment === FleetAssignmentType.MAINTENANCE) {
      nextJam = '';
      nextShift = ShiftCategory.MAINTENANCE;
    } else {
      if (!nextJam) {
        nextJam = '03:30';
      }
      if (nextJam === '07:30') {
        nextShift = ShiftCategory.SHIFT_2;
      } else if (nextJam === '05:00') {
        nextShift = ShiftCategory.NO_SHIFT;
      } else {
        nextShift = ShiftCategory.SHIFT_1;
      }
    }

    const nextKeterangan =
      keterangan !== undefined
        ? keterangan.trim().toUpperCase()
        : defaultKeteranganForAssignment(fleetAssignment, nextShift);

    return {
      ...row,
      fleetAssignment,
      jam: nextJam,
      shiftCategory: nextShift,
      keterangan: nextKeterangan,
    };
  });

  return {
    ...plan,
    rows: updatedRows,
    updatedAtIso: new Date().toISOString(),
  };
}

export function addManualScheduleRow(
  plan: DailySchedulePlan,
  input: {
    nopol: string;
    jam: string;
    awak1Name: string;
    awak2Name: string;
    fleetAssignment: FleetAssignmentType;
    keterangan: string;
  },
): DailySchedulePlan {
  const plate = input.nopol.trim().toUpperCase();
  if (!plate) return plan;

  const isMaintenance = input.fleetAssignment === FleetAssignmentType.MAINTENANCE;
  const jam = isMaintenance ? '' : input.jam.trim() || '03:30';
  const shiftCategory = isMaintenance
    ? ShiftCategory.MAINTENANCE
    : jam === '07:30'
      ? ShiftCategory.SHIFT_2
      : jam === '05:00'
        ? ShiftCategory.NO_SHIFT
        : ShiftCategory.SHIFT_1;

  const newRow: ScheduleRow = {
    id: `row-manual-${plate}-${Date.now()}`,
    no: plan.rows.length + 1,
    jam,
    shiftCategory,
    nopol: plate,
    kl: '16',
    awak1: makeCrewSlot(input.awak1Name),
    awak2: makeCrewSlot(input.awak2Name),
    fleetAssignment: input.fleetAssignment,
    keterangan:
      input.keterangan.trim().toUpperCase() ||
      defaultKeteranganForAssignment(input.fleetAssignment, shiftCategory),
  };

  return {
    ...plan,
    rows: reindexRows([...plan.rows, newRow]),
    updatedAtIso: new Date().toISOString(),
  };
}

export function removeScheduleRow(plan: DailySchedulePlan, rowId: string): DailySchedulePlan {
  return {
    ...plan,
    rows: reindexRows(plan.rows.filter((r) => r.id !== rowId)),
    updatedAtIso: new Date().toISOString(),
  };
}

export function formatWhatsAppSummary(plan: DailySchedulePlan, metrics: DashboardMetrics): string {
  const lines: string[] = [
    `*${plan.documentTitle}*`,
    `PT. ELNUSA PETROFIN — FT SAMARINDA`,
    ``,
    `*RINGKASAN ARMADA REALTIME:*`,
    `• Total Mobil Operasional: ${metrics.totalMobilOperasional} unit`,
    `• Mobil RAE Balikpapan: ${metrics.totalMobilRaeBalikpapan} unit (${metrics.raeBalikpapanNopols.join(', ') || '-'})`,
    `• Mobil RAE Berau: ${metrics.totalMobilRaeBerau} unit (${metrics.raeBerauNopols.join(', ') || '-'})`,
    `• Mobil Maintenance: ${metrics.totalMobilMaintenance} unit (${metrics.maintenanceNopols.join(', ') || '-'})`,
    ``,
    `*RINGKASAN AWAK MOBIL TANGKI (AMT):*`,
    `• Awak I: ${metrics.totalAwak1} total (Hadir: ${metrics.awak1Hadir}, Sakit: ${metrics.awak1Sakit}, Izin: ${metrics.awak1Izin})`,
    `• Awak II: ${metrics.totalAwak2} total (Hadir: ${metrics.awak2Hadir}, Sakit: ${metrics.awak2Sakit}, Izin: ${metrics.awak2Izin})`,
  ];

  if (metrics.absences.length > 0) {
    lines.push(``, `*DAFTAR PENGGANTI MT (SAKIT / IZIN):*`);
    for (const ab of metrics.absences) {
      const roleLabel = ab.role === 'awak1' ? 'Awak I' : 'Awak II';
      const replacement = ab.replacementName ? ab.replacementName : 'BELUM ADA PENGGANTI';
      lines.push(`• [${ab.nopol}] ${roleLabel}: ${ab.originalName} (${ab.status}) → ${replacement}`);
    }
  }

  return lines.join('\n');
}

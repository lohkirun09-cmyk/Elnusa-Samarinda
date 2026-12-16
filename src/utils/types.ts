export enum AttendanceStatus {
  HADIR = 'HADIR',
  SAKIT = 'SAKIT',
  IZIN = 'IZIN',
}

export enum FleetAssignmentType {
  OPERASIONAL = 'OPERASIONAL',
  RAE_BALIKPAPAN = 'RAE_BALIKPAPAN',
  RAE_BERAU = 'RAE_BERAU',
  MAINTENANCE = 'MAINTENANCE',
}

export enum ShiftCategory {
  SHIFT_1 = 'SHIFT_1',
  SHIFT_2 = 'SHIFT_2',
  NO_SHIFT = 'NO_SHIFT',
  MAINTENANCE = 'MAINTENANCE',
}

export interface RosterCrewRow {
  no: number;
  homeNopol: string;
  kl: string;
  awak1: string;
  awak2: string;
  /** Daily assignment values indexed by dayIndex (0 .. dayNumbers.length - 1). Value is a NOPOL, 'OFF', or 'STANDBY'. */
  dailyAssignments: string[];
}

export interface RosterPersonRow {
  no: number;
  nopol: string;
  name: string;
  nipp: string;
  posisi: 'AMT I' | 'AMT II';
  rosterPattern: string;
  isCadangan: boolean;
  /** Daily status indexed by dayIndex (0 .. dayNumbers.length - 1). */
  dailyStatus: ('ON' | 'OFF')[];
}

export interface ParsedRoster {
  format: 'matrix_v2' | 'legacy_v1';
  title: string;
  dayLabels: string[];
  dayNumbers: number[];
  /** ISO dates (YYYY-MM-DD) when the spreadsheet header provides calendar dates (e.g. 12-01-26). */
  dateIsoList: string[];
  /** Legacy paired-crew format rows (populated for legacy_v1, empty for matrix_v2). */
  crews: RosterCrewRow[];
  /** New per-person matrix format rows (populated for matrix_v2, synthesized for legacy_v1). */
  personnel: RosterPersonRow[];
  allNopols: string[];
  cadanganCount: number;
  sourceUrl?: string;
  sourceLabel?: string;
}

export interface CrewSlotState {
  originalName: string;
  nipp: string;
  status: AttendanceStatus;
  replacementName: string;
  replacementNipp: string;
  note: string;
}

export interface ScheduleRow {
  id: string;
  no: number;
  jam: string;
  shiftCategory: ShiftCategory;
  nopol: string;
  kl: string;
  awak1: CrewSlotState;
  awak2: CrewSlotState;
  fleetAssignment: FleetAssignmentType;
  keterangan: string;
}

export interface StandbyCrewMember {
  name: string;
  nipp: string;
  role: 'awak1' | 'awak2';
  sourceStatus: 'STANDBY' | 'OFF';
  rosterNo: number;
}

export interface DailySchedulePlan {
  id: string;
  targetDate: string; // YYYY-MM-DD
  rosterDayNumber: number;
  rosterTitle: string;
  documentTitle: string;
  rows: ScheduleRow[];
  standbyPool: StandbyCrewMember[];
  updatedAtIso: string;
}

export interface ReplacementCandidate {
  name: string;
  nipp: string;
  sourceStatus: 'STANDBY' | 'OFF';
  preferredRole: 'awak1' | 'awak2';
  alreadyAssignedCount: number;
}

export interface OutputSummaryStats {
  amt1: number;
  amt2: number;
  amtShift1: number;
  amtShift2: number;
  amtRaeShift1: number;
  amtRaeShift2: number;
  amtNoShift: number;
}

export interface AbsenceRecordView {
  rowId: string;
  rowNo: number;
  nopol: string;
  jam: string;
  role: 'awak1' | 'awak2';
  originalName: string;
  status: AttendanceStatus.SAKIT | AttendanceStatus.IZIN;
  replacementName: string;
  note: string;
}

export interface DashboardMetrics {
  totalAwak1: number;
  awak1Hadir: number;
  awak1Sakit: number;
  awak1Izin: number;
  awak1PenggantiTerisi: number;
  awak1BelumDiganti: number;

  totalAwak2: number;
  awak2Hadir: number;
  awak2Sakit: number;
  awak2Izin: number;
  awak2PenggantiTerisi: number;
  awak2BelumDiganti: number;

  totalMobilRaeBalikpapan: number;
  raeBalikpapanNopols: string[];

  totalMobilRaeBerau: number;
  raeBerauNopols: string[];

  totalMobilOperasional: number;
  totalMobilReguler: number;
  totalMobilMaintenance: number;
  maintenanceNopols: string[];

  absences: AbsenceRecordView[];
  outputSummary: OutputSummaryStats;
}

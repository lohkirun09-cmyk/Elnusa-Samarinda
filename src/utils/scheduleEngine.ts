import { lookupNipp, splitNameAndNipp } from './rosterSeed';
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
  RosterPersonRow,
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

const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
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

export function formatIndonesianDateShort(isoDate: string): string {
  const parts = isoDate.split('-').map((p) => Number(p));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const monthName = INDONESIAN_MONTHS_SHORT[(month - 1) % 12] || '';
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
 * RFC-4180 compliant single CSV line splitter supporting quoted fields and escaped quotes.
 */
function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function normalizeYear(rawYear: number): number {
  if (rawYear >= 100) return rawYear;
  return rawYear >= 70 ? 1900 + rawYear : 2000 + rawYear;
}

interface ParsedHeaderDates {
  dayNumbers: number[];
  dayLabels: string[];
  dateIsoList: string[];
  inferredMonthYear: string;
}

function parseMatrixDateHeaders(rawHeaders: string[]): ParsedHeaderDates {
  const trimmedHeaders = rawHeaders.map((h) => h.trim());

  // Inspect 3-part delimited dates (MM-DD-YY, DD-MM-YY, YYYY-MM-DD, MM/DD/YYYY, DD/MM/YYYY)
  const triples: (number[] | null)[] = trimmedHeaders.map((h) => {
    const m = h.match(/^(\d{1,4})[-/](\d{1,2})[-/](\d{1,4})$/);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  });

  // Detect whether 2-digit first/second parts are MM-DD-YY or DD-MM-YY across the whole header row
  const nonIsoTriples = triples.filter((t): t is number[] => t !== null && t[0] < 1000);
  const firstPartSet = new Set(nonIsoTriples.map((t) => t[0]));
  const secondPartSet = new Set(nonIsoTriples.map((t) => t[1]));
  const firstHasOver12 = nonIsoTriples.some((t) => t[0] > 12);
  const secondHasOver12 = nonIsoTriples.some((t) => t[1] > 12);

  let isMonthFirst = true;
  if (firstHasOver12 && !secondHasOver12) {
    isMonthFirst = false;
  } else if (secondHasOver12 && !firstHasOver12) {
    isMonthFirst = true;
  } else if (secondPartSet.size < firstPartSet.size) {
    // Second position stays constant (month), first varies (day) -> DD-MM-YY
    isMonthFirst = false;
  }

  const dayNumbers: number[] = [];
  const dayLabels: string[] = [];
  const dateIsoList: string[] = [];
  let inferredMonthYear = '';

  for (let i = 0; i < trimmedHeaders.length; i++) {
    const raw = trimmedHeaders[i];
    if (!raw) continue;

    const triple = triples[i];
    if (triple) {
      let year: number;
      let month: number;
      let day: number;

      if (triple[0] >= 1000) {
        // YYYY-MM-DD
        [year, month, day] = triple;
      } else if (isMonthFirst) {
        // MM-DD-YY or MM/DD/YYYY
        month = triple[0];
        day = triple[1];
        year = normalizeYear(triple[2]);
      } else {
        // DD-MM-YY or DD/MM/YYYY
        day = triple[0];
        month = triple[1];
        year = normalizeYear(triple[2]);
      }

      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const shortMonth = INDONESIAN_MONTHS_SHORT[month - 1] || '';
        dayNumbers.push(day);
        dayLabels.push(`${String(day).padStart(2, '0')} ${shortMonth}`);
        dateIsoList.push(iso);
        if (!inferredMonthYear) {
          inferredMonthYear = `${INDONESIAN_MONTHS_UPPER[month - 1]} ${year}`;
        }
        continue;
      }
    }

    // Plain day number column fallback (e.g., "1", "2", ..., "31")
    const plainNum = Number(raw);
    if (!Number.isNaN(plainNum) && plainNum >= 1 && plainNum <= 31) {
      dayNumbers.push(plainNum);
      dayLabels.push(`Tgl ${plainNum}`);
      dateIsoList.push('');
    }
  }

  return { dayNumbers, dayLabels, dateIsoList, inferredMonthYear };
}

function normalizeMatrixStatusCell(rawCell: string): 'ON' | 'OFF' {
  const val = (rawCell || '').trim().toUpperCase();
  if (!val || val === 'OFF' || val === '0' || val === 'LIBUR' || val === '-') {
    return 'OFF';
  }
  if (
    val === '1' ||
    val === 'ON' ||
    val === 'HADIR' ||
    val === 'MASUK' ||
    val === 'KERJA' ||
    val === 'SHIFT' ||
    val === 'S1' ||
    val === 'S2' ||
    val === 'YES'
  ) {
    return 'ON';
  }
  // Any non-OFF non-empty code (e.g. a truck plate or shift marker) counts as ON
  return 'ON';
}

/**
 * Normalizes shorthand numeric typos inside the legacy FT Samarinda CSV roster
 * (for example "89" -> "B9489SFV", "04" -> "B9704SFU", "03" -> "B9703SFU")
 * using the row's homeNopol or adjacent day's plate.
 */
function normalizeLegacyAssignmentCell(
  rawCell: string,
  homeNopol: string,
  previousValidPlate: string,
  knownNopols: Set<string>,
): string {
  const val = rawCell.trim().toUpperCase();
  if (!val) return 'OFF';
  if (val === 'OFF' || val === 'STANDBY') return val;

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

function parseMatrixV2Csv(
  lines: string[],
  headerRowIdx: number,
  options?: { sourceUrl?: string; sourceLabel?: string },
): ParsedRoster {
  const headerCols = splitCsvLine(lines[headerRowIdx]).map((c) => c.trim());
  const lowerHeaders = headerCols.map((c) => c.toLowerCase());

  const nopolColIdx = lowerHeaders.findIndex((h) => /^no\.?\s*pol$|^nopol$/.test(h));
  const namaColIdx = lowerHeaders.findIndex((h) => h.includes('nama'));
  const posisiColIdx = lowerHeaders.findIndex((h) => h.includes('posisi') || h.includes('jabatan'));
  const rosterColIdx = lowerHeaders.findIndex((h) => h.includes('roster') || h.includes('pola'));

  const firstDateColIdx = Math.max(nopolColIdx, namaColIdx, posisiColIdx, rosterColIdx) + 1;
  const rawDateHeaders = headerCols.slice(firstDateColIdx);
  const { dayNumbers, dayLabels, dateIsoList, inferredMonthYear } =
    parseMatrixDateHeaders(rawDateHeaders);

  const personnel: RosterPersonRow[] = [];
  const nopolOrder: string[] = [];
  const nopolSeen = new Set<string>();
  let cadanganCount = 0;

  for (let i = headerRowIdx + 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const rawNopol = (cols[nopolColIdx >= 0 ? nopolColIdx : 0] || '').trim().toUpperCase();
    const rawNama = (cols[namaColIdx >= 0 ? namaColIdx : 1] || '').trim();
    const rawPosisi = (cols[posisiColIdx >= 0 ? posisiColIdx : 2] || '').trim().toUpperCase();
    const rawRoster = (rosterColIdx >= 0 ? cols[rosterColIdx] || '' : '4:2').trim() || '4:2';

    // Skip blank rows and legend/footer rows (e.g. "AMT TERJADWAL ON = 1")
    if (!rawNama) continue;
    if (rawNopol.startsWith('AMT TERJADWAL') || rawNama.startsWith('AMT TERJADWAL')) continue;
    if (/^KETERANGAN|^CATATAN|^LEGEND/i.test(rawNopol)) continue;

    const { name, nipp: extractedNipp } = splitNameAndNipp(rawNama);
    if (!name) continue;

    const isCadangan =
      !rawNopol || rawNopol === 'CADANGAN' || rawNopol === 'STANDBY' || rawNopol === 'BACKUP';
    const normalizedNopol = isCadangan ? 'CADANGAN' : rawNopol.replace(/\s+/g, '');

    if (isCadangan) {
      cadanganCount += 1;
    } else if (!nopolSeen.has(normalizedNopol)) {
      nopolSeen.add(normalizedNopol);
      nopolOrder.push(normalizedNopol);
    }

    const posisi: 'AMT I' | 'AMT II' =
      rawPosisi.includes('II') || /\b2\b/.test(rawPosisi) ? 'AMT II' : 'AMT I';

    const dailyStatus: ('ON' | 'OFF')[] = [];
    for (let d = 0; d < dayNumbers.length; d++) {
      dailyStatus.push(normalizeMatrixStatusCell(cols[firstDateColIdx + d] || ''));
    }

    personnel.push({
      no: personnel.length + 1,
      nopol: normalizedNopol,
      name,
      nipp: extractedNipp || lookupNipp(name),
      posisi,
      rosterPattern: rawRoster,
      isCadangan,
      dailyStatus,
    });
  }

  const title =
    options?.sourceLabel ||
    (inferredMonthYear
      ? `JADWAL ROSTER AMT FT SAMARINDA ${inferredMonthYear}`
      : 'JADWAL ROSTER AMT FT SAMARINDA');

  return {
    format: 'matrix_v2',
    title,
    dayLabels,
    dayNumbers,
    dateIsoList,
    crews: [],
    personnel,
    allNopols: nopolOrder,
    cadanganCount,
    sourceUrl: options?.sourceUrl,
    sourceLabel: options?.sourceLabel,
  };
}

function parseLegacyV1Csv(
  lines: string[],
  options?: { sourceUrl?: string; sourceLabel?: string },
): ParsedRoster {
  const title =
    options?.sourceLabel ||
    (splitCsvLine(lines[0] || '')[0] || 'JADWAL KERJA AMT FT SAMARINDA').trim();

  let headerRowIdx = lines.findIndex((l) => /^NO\s*,/i.test(l.trim()));
  if (headerRowIdx < 0) {
    headerRowIdx = 4;
  }

  const dayLabelRow = splitCsvLine(lines[headerRowIdx + 1] || '');
  const dayNumberRow = splitCsvLine(lines[headerRowIdx + 2] || '');

  const dayNumbers: number[] = [];
  const dayLabels: string[] = [];
  const dateIsoList: string[] = [];

  for (let col = 5; col < dayNumberRow.length; col++) {
    const num = Number((dayNumberRow[col] || '').trim());
    if (!Number.isNaN(num) && num > 0) {
      dayNumbers.push(num);
      dayLabels.push((dayLabelRow[col] || '').trim() || `H${num}`);
      dateIsoList.push('');
    }
  }

  const knownNopols = new Set<string>();
  const dataStartIdx = headerRowIdx + 3;
  for (let i = dataStartIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const home = (cols[1] || '').trim().toUpperCase();
    if (home && home.length >= 6) {
      knownNopols.add(home);
    }
  }

  const crews: RosterCrewRow[] = [];
  const personnel: RosterPersonRow[] = [];
  let cadanganCount = 0;

  for (let i = dataStartIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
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
      const normalized = normalizeLegacyAssignmentCell(rawCell, homeNopol, lastPlate, knownNopols);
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

    const isCadangan = !homeNopol;
    const statusList: ('ON' | 'OFF')[] = dailyAssignments.map((a) => (a === 'OFF' ? 'OFF' : 'ON'));
    if (awak1) {
      if (isCadangan) cadanganCount += 1;
      personnel.push({
        no: personnel.length + 1,
        nopol: homeNopol || 'CADANGAN',
        name: awak1,
        nipp: lookupNipp(awak1),
        posisi: 'AMT I',
        rosterPattern: '4:2',
        isCadangan,
        dailyStatus: statusList,
      });
    }
    if (awak2) {
      if (isCadangan) cadanganCount += 1;
      personnel.push({
        no: personnel.length + 1,
        nopol: homeNopol || 'CADANGAN',
        name: awak2,
        nipp: lookupNipp(awak2),
        posisi: 'AMT II',
        rosterPattern: '4:2',
        isCadangan,
        dailyStatus: statusList,
      });
    }
  }

  return {
    format: 'legacy_v1',
    title,
    dayLabels,
    dayNumbers,
    dateIsoList,
    crews,
    personnel,
    allNopols: Array.from(knownNopols).sort(),
    cadanganCount,
    sourceUrl: options?.sourceUrl,
    sourceLabel: options?.sourceLabel,
  };
}

/**
 * Parses either:
 * - Format A (matrix_v2): Nopol,Nama AMT,Posisi,Roster,12-01-26,... (December 2026 Google Sheet format)
 * - Format B (legacy_v1): NO,NO. POL,KL,NAMA AWAK I,NAMA AWAK II,... (Legacy FT Samarinda format)
 */
export function parseRosterCsv(
  csvText: string,
  options?: { sourceUrl?: string; sourceLabel?: string },
): ParsedRoster {
  const cleanedText = (csvText || '').replace(/^\uFEFF/, '');
  const lines = cleanedText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.replace(/[,"]/g, '').trim().length > 0);

  if (lines.length === 0) {
    return {
      format: 'matrix_v2',
      title: options?.sourceLabel || 'JADWAL ROSTER AMT FT SAMARINDA',
      dayLabels: [],
      dayNumbers: [],
      dateIsoList: [],
      crews: [],
      personnel: [],
      allNopols: [],
      cadanganCount: 0,
      sourceUrl: options?.sourceUrl,
      sourceLabel: options?.sourceLabel,
    };
  }

  // Detect Format A (matrix_v2) in the first 10 non-empty rows
  const scanLimit = Math.min(lines.length, 10);
  for (let i = 0; i < scanLimit; i++) {
    const cols = splitCsvLine(lines[i]).map((c) => c.trim().toLowerCase());
    const hasNopol = cols.some((c) => /^no\.?\s*pol$|^nopol$/.test(c));
    const hasNama = cols.some((c) => c.includes('nama amt') || c === 'nama');
    const hasPosisi = cols.some((c) => c.includes('posisi') || c.includes('jabatan'));
    if (hasNopol && hasNama && hasPosisi) {
      return parseMatrixV2Csv(lines, i, options);
    }
  }

  return parseLegacyV1Csv(lines, options);
}

/**
 * Resolves the best matching dayIndex in a ParsedRoster for a given YYYY-MM-DD targetDate.
 */
export function findDayIndexForDate(roster: ParsedRoster, isoDate: string): number {
  if (roster.dateIsoList.length > 0) {
    const exactIdx = roster.dateIsoList.indexOf(isoDate);
    if (exactIdx >= 0) return exactIdx;
  }
  const dayPart = Number(isoDate.split('-')[2]);
  if (!Number.isNaN(dayPart) && dayPart >= 1 && dayPart <= 31) {
    const byDayNum = roster.dayNumbers.indexOf(dayPart);
    if (byDayNum >= 0) return byDayNum;
  }
  return 0;
}

function makeCrewSlot(name: string, explicitNipp = ''): CrewSlotState {
  const { name: clean, nipp: inlineNipp } = splitNameAndNipp(name);
  return {
    originalName: clean,
    nipp: explicitNipp || inlineNipp || lookupNipp(clean),
    status: AttendanceStatus.HADIR,
    replacementName: '',
    replacementNipp: '',
    note: '',
  };
}

function makeEmptyCrewSlot(): CrewSlotState {
  return {
    originalName: '',
    nipp: '',
    status: AttendanceStatus.HADIR,
    replacementName: '',
    replacementNipp: '',
    note: '',
  };
}

function buildMatrixV2RowsAndStandby(
  roster: ParsedRoster,
  safeDayIndex: number,
): { activeRows: ScheduleRow[]; standbyPool: StandbyCrewMember[] } {
  // Group home personnel by Nopol and separate CADANGAN personnel
  const homeByNopol = new Map<string, RosterPersonRow[]>();
  for (const nopol of roster.allNopols) {
    homeByNopol.set(nopol, []);
  }

  const cadanganOnAmt1: RosterPersonRow[] = [];
  const cadanganOnAmt2: RosterPersonRow[] = [];
  const offPool: StandbyCrewMember[] = [];

  for (const person of roster.personnel) {
    const statusToday = person.dailyStatus[safeDayIndex] || 'OFF';
    if (person.isCadangan) {
      if (statusToday === 'ON') {
        if (person.posisi === 'AMT II') {
          cadanganOnAmt2.push(person);
        } else {
          cadanganOnAmt1.push(person);
        }
      } else {
        offPool.push({
          name: person.name,
          nipp: person.nipp,
          role: person.posisi === 'AMT II' ? 'awak2' : 'awak1',
          sourceStatus: 'OFF',
          rosterNo: person.no,
        });
      }
      continue;
    }

    if (statusToday === 'ON') {
      const list = homeByNopol.get(person.nopol) || [];
      list.push(person);
      homeByNopol.set(person.nopol, list);
    } else {
      offPool.push({
        name: person.name,
        nipp: person.nipp,
        role: person.posisi === 'AMT II' ? 'awak2' : 'awak1',
        sourceStatus: 'OFF',
        rosterNo: person.no,
      });
    }
  }

  const takeCadanganAwak1 = (): RosterPersonRow | undefined =>
    cadanganOnAmt1.shift() || cadanganOnAmt2.shift();
  const takeCadanganAwak2 = (): RosterPersonRow | undefined =>
    cadanganOnAmt2.shift() || cadanganOnAmt1.shift();

  const shiftPairedRows: ScheduleRow[] = [];
  const prioritasRows: ScheduleRow[] = [];
  const noShiftRows: ScheduleRow[] = [];

  for (const nopol of roster.allNopols) {
    const activeHome = homeByNopol.get(nopol) || [];

    if (activeHome.length === 0) {
      // Home crew is OFF on this date — cover the unit from active CADANGAN (ON) pool
      const cover1 = takeCadanganAwak1();
      const cover2 = takeCadanganAwak2();
      if (!cover1 && !cover2) continue;

      prioritasRows.push({
        id: `row-${nopol}-cov`,
        no: 0,
        jam: '03:30',
        shiftCategory: ShiftCategory.SHIFT_1,
        nopol,
        kl: '16',
        awak1: cover1 ? makeCrewSlot(cover1.name, cover1.nipp) : makeEmptyCrewSlot(),
        awak2: cover2 ? makeCrewSlot(cover2.name, cover2.nipp) : makeEmptyCrewSlot(),
        fleetAssignment: FleetAssignmentType.OPERASIONAL,
        keterangan: 'MT PRIORITAS LUAR KOTA',
      });
      continue;
    }

    const amt1List = activeHome.filter((p) => p.posisi === 'AMT I');
    const amt2List = activeHome.filter((p) => p.posisi === 'AMT II');

    if (activeHome.length >= 4) {
      // 4 crew ON -> Shift 1 (03:30) pair + Shift 2 (07:30) pair
      const s1a1 = amt1List.shift() || amt2List.shift();
      const s1a2 = amt2List.shift() || amt1List.shift();
      const s2a1 = amt1List.shift() || amt2List.shift();
      const s2a2 = amt2List.shift() || amt1List.shift();

      shiftPairedRows.push({
        id: `row-${nopol}-s1`,
        no: 0,
        jam: '03:30',
        shiftCategory: ShiftCategory.SHIFT_1,
        nopol,
        kl: '16',
        awak1: s1a1 ? makeCrewSlot(s1a1.name, s1a1.nipp) : makeEmptyCrewSlot(),
        awak2: s1a2 ? makeCrewSlot(s1a2.name, s1a2.nipp) : makeEmptyCrewSlot(),
        fleetAssignment: FleetAssignmentType.OPERASIONAL,
        keterangan: 'SHIFT 1',
      });
      shiftPairedRows.push({
        id: `row-${nopol}-s2`,
        no: 0,
        jam: '07:30',
        shiftCategory: ShiftCategory.SHIFT_2,
        nopol,
        kl: '16',
        awak1: s2a1 ? makeCrewSlot(s2a1.name, s2a1.nipp) : makeEmptyCrewSlot(),
        awak2: s2a2 ? makeCrewSlot(s2a2.name, s2a2.nipp) : makeEmptyCrewSlot(),
        fleetAssignment: FleetAssignmentType.OPERASIONAL,
        keterangan: 'SHIFT 2',
      });
    } else if (activeHome.length === 3) {
      // 3 crew ON -> Shift 1 (03:30) solo AMT I + Shift 2 (07:30) pair (matching reference sheet)
      const s1a1 = amt1List.shift() || amt2List.shift();
      const s2a1 = amt1List.shift() || amt2List.shift();
      const s2a2 = amt2List.shift() || amt1List.shift();

      shiftPairedRows.push({
        id: `row-${nopol}-s1`,
        no: 0,
        jam: '03:30',
        shiftCategory: ShiftCategory.SHIFT_1,
        nopol,
        kl: '16',
        awak1: s1a1 ? makeCrewSlot(s1a1.name, s1a1.nipp) : makeEmptyCrewSlot(),
        awak2: makeEmptyCrewSlot(),
        fleetAssignment: FleetAssignmentType.OPERASIONAL,
        keterangan: 'SHIFT 1',
      });
      shiftPairedRows.push({
        id: `row-${nopol}-s2`,
        no: 0,
        jam: '07:30',
        shiftCategory: ShiftCategory.SHIFT_2,
        nopol,
        kl: '16',
        awak1: s2a1 ? makeCrewSlot(s2a1.name, s2a1.nipp) : makeEmptyCrewSlot(),
        awak2: s2a2 ? makeCrewSlot(s2a2.name, s2a2.nipp) : makeEmptyCrewSlot(),
        fleetAssignment: FleetAssignmentType.OPERASIONAL,
        keterangan: 'SHIFT 2',
      });
    } else {
      // 1 or 2 crew ON -> Single shift (05:00)
      const a1 = amt1List.shift() || amt2List.shift();
      const a2 = amt2List.shift() || amt1List.shift();
      noShiftRows.push({
        id: `row-${nopol}-ns`,
        no: 0,
        jam: '05:00',
        shiftCategory: ShiftCategory.NO_SHIFT,
        nopol,
        kl: '16',
        awak1: a1 ? makeCrewSlot(a1.name, a1.nipp) : makeEmptyCrewSlot(),
        awak2: a2 ? makeCrewSlot(a2.name, a2.nipp) : makeEmptyCrewSlot(),
        fleetAssignment: FleetAssignmentType.OPERASIONAL,
        keterangan: '',
      });
    }
  }

  // Remaining unassigned CADANGAN (ON) personnel become preferred STANDBY replacements
  const standbyPool: StandbyCrewMember[] = [
    ...cadanganOnAmt1.map((p) => ({
      name: p.name,
      nipp: p.nipp,
      role: 'awak1' as const,
      sourceStatus: 'STANDBY' as const,
      rosterNo: p.no,
    })),
    ...cadanganOnAmt2.map((p) => ({
      name: p.name,
      nipp: p.nipp,
      role: 'awak2' as const,
      sourceStatus: 'STANDBY' as const,
      rosterNo: p.no,
    })),
    ...offPool,
  ];

  standbyPool.sort((a, b) => {
    if (a.sourceStatus !== b.sourceStatus) {
      return a.sourceStatus === 'STANDBY' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  const activeRows = [...shiftPairedRows, ...prioritasRows, ...noShiftRows];
  return { activeRows, standbyPool };
}

function buildLegacyV1RowsAndStandby(
  roster: ParsedRoster,
  safeDayIndex: number,
): { activeRows: ScheduleRow[]; standbyPool: StandbyCrewMember[] } {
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

  standbyPool.sort((a, b) => {
    if (a.sourceStatus !== b.sourceStatus) {
      return a.sourceStatus === 'STANDBY' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  return { activeRows, standbyPool };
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
  const dayNumber = roster.dayNumbers[safeDayIndex] ?? safeDayIndex + 1;

  const { activeRows, standbyPool } =
    roster.format === 'matrix_v2'
      ? buildMatrixV2RowsAndStandby(roster, safeDayIndex)
      : buildLegacyV1RowsAndStandby(roster, safeDayIndex);

  if (seedDemoOverrides && activeRows.length >= 10) {
    const standbyAwak1 = standbyPool.filter((p) => p.role === 'awak1');
    const standbyAwak2 = standbyPool.filter((p) => p.role === 'awak2');

    // Pick distinct NOPOLs for RAE Balikpapan (2 units) and RAE Berau (2 units)
    const usedNopols = new Set<string>();

    const assignNopolFleet = (
      preferredNopol: string,
      fallbackFilter: (r: ScheduleRow) => boolean,
      assignment: FleetAssignmentType,
      keterangan: string,
    ) => {
      let targetNopol = '';
      if (
        preferredNopol &&
        !usedNopols.has(preferredNopol) &&
        activeRows.some((r) => r.nopol === preferredNopol)
      ) {
        targetNopol = preferredNopol;
      } else {
        const candidate = activeRows.find(
          (r) => !usedNopols.has(r.nopol) && fallbackFilter(r),
        );
        if (candidate) targetNopol = candidate.nopol;
      }
      if (!targetNopol) return;
      usedNopols.add(targetNopol);

      for (const row of activeRows) {
        if (row.nopol === targetNopol) {
          row.fleetAssignment = assignment;
          if (assignment === FleetAssignmentType.MAINTENANCE) {
            row.jam = '';
            row.shiftCategory = ShiftCategory.MAINTENANCE;
            row.keterangan = keterangan;
          } else {
            row.keterangan = keterangan;
          }
        }
      }
    };

    // 1. Maintenance unit (KB8564SG as in reference image, collapsed to 1 row if split)
    const kbMaintRows = activeRows.filter((r) => r.nopol === 'KB8564SG');
    if (kbMaintRows.length > 1) {
      // Remove extra shift rows of KB8564SG so Maintenance appears as 1 clean row at bottom
      const firstId = kbMaintRows[0].id;
      for (let i = activeRows.length - 1; i >= 0; i--) {
        if (activeRows[i].nopol === 'KB8564SG' && activeRows[i].id !== firstId) {
          activeRows.splice(i, 1);
        }
      }
    }
    assignNopolFleet(
      'KB8564SG',
      () => true,
      FleetAssignmentType.MAINTENANCE,
      'MT MAINTENANCE',
    );

    // 2. RAE Balikpapan (2 distinct NOPOLs)
    assignNopolFleet(
      'B9217SFV',
      (r) => r.fleetAssignment === FleetAssignmentType.OPERASIONAL,
      FleetAssignmentType.RAE_BALIKPAPAN,
      'MT TURBO LANJUT RAE BPN',
    );
    assignNopolFleet(
      'B9645SFV',
      (r) => r.fleetAssignment === FleetAssignmentType.OPERASIONAL,
      FleetAssignmentType.RAE_BALIKPAPAN,
      'RAE BALIKPAPAN',
    );

    // 3. RAE Berau (2 distinct NOPOLs)
    assignNopolFleet(
      'B9656SFV',
      (r) => r.fleetAssignment === FleetAssignmentType.OPERASIONAL,
      FleetAssignmentType.RAE_BERAU,
      'RAE BERAU',
    );
    assignNopolFleet(
      'B9489SFV',
      (r) => r.fleetAssignment === FleetAssignmentType.OPERASIONAL,
      FleetAssignmentType.RAE_BERAU,
      'RAE BERAU',
    );

    // 4. Sample Awak I & Awak II Sakit & Izin with MT Pengganti on active operational rows that have that slot populated
    const operationalWithAwak1 = activeRows.filter(
      (r) =>
        r.fleetAssignment !== FleetAssignmentType.MAINTENANCE &&
        r.awak1.originalName.trim().length > 0,
    );
    const operationalWithAwak2 = activeRows.filter(
      (r) =>
        r.fleetAssignment !== FleetAssignmentType.MAINTENANCE &&
        r.awak2.originalName.trim().length > 0,
    );

    if (operationalWithAwak1[0] && standbyAwak1[0]) {
      operationalWithAwak1[0].awak1.status = AttendanceStatus.SAKIT;
      operationalWithAwak1[0].awak1.replacementName = standbyAwak1[0].name;
      operationalWithAwak1[0].awak1.replacementNipp = standbyAwak1[0].nipp;
      operationalWithAwak1[0].awak1.note = 'Surat dokter (istirahat 2 hari)';
    }
    if (operationalWithAwak1[3] && standbyAwak1[1]) {
      operationalWithAwak1[3].awak1.status = AttendanceStatus.IZIN;
      operationalWithAwak1[3].awak1.replacementName = standbyAwak1[1].name;
      operationalWithAwak1[3].awak1.replacementNipp = standbyAwak1[1].nipp;
      operationalWithAwak1[3].awak1.note = 'Izin keperluan keluarga';
    }

    if (operationalWithAwak2[0] && standbyAwak2[0]) {
      operationalWithAwak2[0].awak2.status = AttendanceStatus.SAKIT;
      operationalWithAwak2[0].awak2.replacementName = standbyAwak2[0].name;
      operationalWithAwak2[0].awak2.replacementNipp = standbyAwak2[0].nipp;
      operationalWithAwak2[0].awak2.note = 'Demam, diganti kru cadangan';
    }
    if (operationalWithAwak2[3] && standbyAwak2[1]) {
      operationalWithAwak2[3].awak2.status = AttendanceStatus.IZIN;
      operationalWithAwak2[3].awak2.replacementName = standbyAwak2[1].name;
      operationalWithAwak2[3].awak2.replacementNipp = standbyAwak2[1].nipp;
      operationalWithAwak2[3].awak2.note = 'Izin urusan administrasi';
    }
  }

  // Keep Maintenance rows at the bottom cleanly
  const orderedRows = [
    ...activeRows.filter((r) => r.fleetAssignment !== FleetAssignmentType.MAINTENANCE),
    ...activeRows.filter((r) => r.fleetAssignment === FleetAssignmentType.MAINTENANCE),
  ];

  return {
    id: `plan-${targetDate}`,
    targetDate,
    rosterDayNumber: dayNumber,
    rosterTitle: roster.title,
    documentTitle: `JADWAL PLAN KERJA AMT ${formatIndonesianDateUpper(targetDate)}`,
    rows: reindexRows(orderedRows),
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
    const { name: cleanName, nipp: inlineNipp } = splitNameAndNipp(slot.replacementName);
    return {
      name: includeReplacementBadge ? `${cleanName} (PENGGANTI)` : cleanName,
      nipp: slot.replacementNipp || inlineNipp || lookupNipp(cleanName),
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

  // Ensure a plate listed in both RAE and Reguler (e.g. only 1 shift marked RAE) is counted in RAE
  for (const plate of raeBpnSet) regulerSet.delete(plate);
  for (const plate of raeBerauSet) regulerSet.delete(plate);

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
      if ((a.alreadyAssignedCount === 0) !== (b.alreadyAssignedCount === 0)) {
        return a.alreadyAssignedCount === 0 ? -1 : 1;
      }
      if (a.sourceStatus !== b.sourceStatus) {
        return a.sourceStatus === 'STANDBY' ? -1 : 1;
      }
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
  const parsedRep = splitNameAndNipp(replacementName);
  const cleanReplacement = status === AttendanceStatus.HADIR ? '' : parsedRep.name;
  const cleanNote = status === AttendanceStatus.HADIR ? '' : note.trim();

  // Resolve replacement NIPP from standbyPool first (supports newly imported spreadsheets), then inline/map
  const poolMatch = cleanReplacement
    ? plan.standbyPool.find((m) => m.name.toUpperCase() === cleanReplacement)
    : undefined;
  const resolvedNipp = cleanReplacement
    ? poolMatch?.nipp || parsedRep.nipp || lookupNipp(cleanReplacement)
    : '';

  const updatedRows = plan.rows.map((row) => {
    if (row.id !== rowId) return row;
    const currentSlot = row[role];
    const nextSlot: CrewSlotState = {
      ...currentSlot,
      status,
      replacementName: cleanReplacement,
      replacementNipp: resolvedNipp,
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
    lines.push(``, `*DAFTAR AMT PENGGANTI (SAKIT / IZIN):*`);
    for (const ab of metrics.absences) {
      const roleLabel = ab.role === 'awak1' ? 'Awak I' : 'Awak II';
      const replacement = ab.replacementName ? ab.replacementName : 'BELUM ADA PENGGANTI';
      lines.push(`• [${ab.nopol}] ${roleLabel}: ${ab.originalName} (${ab.status}) → ${replacement}`);
    }
  }

  return lines.join('\n');
}

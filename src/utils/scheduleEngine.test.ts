import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_ROSTER_CSV, splitNameAndNipp } from './rosterSeed';
import {
  addManualScheduleRow,
  applyAbsenceAndReplacement,
  applyFleetAssignment,
  buildDailyPlanFromRoster,
  computeDashboardMetrics,
  findDayIndexForDate,
  formatIndonesianDateUpper,
  getAvailableReplacements,
  getEffectiveCrewName,
  parseRosterCsv,
} from './scheduleEngine';
import { AttendanceStatus, FleetAssignmentType, ShiftCategory } from './types';

test('parseRosterCsv parses all 154 December 2026 AMT personnel, 34 NOPOLs, 51 CADANGAN, and 31 dates', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  assert.equal(roster.format, 'matrix_v2');
  assert.equal(roster.personnel.length, 154);
  assert.equal(roster.allNopols.length, 34);
  assert.equal(roster.cadanganCount, 51);
  assert.equal(roster.dayNumbers.length, 31);
  assert.equal(roster.dateIsoList[0], '2026-12-01');
  assert.equal(roster.dateIsoList[12], '2026-12-13');
  assert.equal(roster.dateIsoList[30], '2026-12-31');

  // Verify [NIPP] extraction
  const wandi = roster.personnel.find((p) => p.name === 'WANDI WAHAB');
  assert.ok(wandi);
  assert.equal(wandi.nopol, 'B9656SFV');
  assert.equal(wandi.nipp, '73102225/29');
  assert.equal(wandi.posisi, 'AMT I');
  assert.equal(wandi.dailyStatus[12], 'ON'); // 12-13-26
  assert.equal(wandi.dailyStatus[15], 'OFF'); // 12-16-26

  // Verify exact ISO date matching
  assert.equal(findDayIndexForDate(roster, '2026-12-13'), 12);
  assert.equal(findDayIndexForDate(roster, '2026-12-17'), 16);
});

test('parseRosterCsv ignores trailing blank comma rows and legend rows and supports legacy_v1 CSV', () => {
  const withNoise = `${DEFAULT_ROSTER_CSV}\n,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,\nAMT TERJADWAL ON = 1,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,\nAMT TERJADWAL OFF = OFF,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,`;
  const parsed = parseRosterCsv(withNoise);
  assert.equal(parsed.personnel.length, 154);

  // Legacy format fallback check
  const legacyCsv = [
    'JADWAL KERJA AMT FT SAMARINDA FEBRUARI 2024,,,,',
    'NO,NO. POL,KL,NAMA AWAK I,NAMA AWAK II,,,',
    ',,,,,J,S,M',
    ',,,,,2,3,4',
    '1,B9278TFV,16,YULIANSYAH,JAINAL ARIFIN,B9278TFV,OFF,B9278TFV',
    '2,,16,SYUKRI,RENALDI SAHPUTRA,STANDBY,B9278TFV,OFF',
  ].join('\n');
  const legacy = parseRosterCsv(legacyCsv);
  assert.equal(legacy.format, 'legacy_v1');
  assert.equal(legacy.crews.length, 2);
  assert.equal(legacy.dayNumbers.length, 3);
});

test('buildDailyPlanFromRoster splits 3- and 4-crew trucks into Shift 1/2, covers OFF trucks with CADANGAN, and applies demo overrides', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  const idxDec13 = findDayIndexForDate(roster, '2026-12-13');
  const plan = buildDailyPlanFromRoster(roster, idxDec13, '2026-12-13', false);

  assert.equal(plan.documentTitle, 'JADWAL PLAN KERJA AMT 13 DESEMBER 2026');

  // B9656SFV has 3 crew ON on 12-13-26 -> should generate 2 rows (Shift 1 solo + Shift 2 pair)
  const b9656Rows = plan.rows.filter((r) => r.nopol === 'B9656SFV');
  assert.equal(b9656Rows.length, 2);
  assert.equal(b9656Rows[0].shiftCategory, ShiftCategory.SHIFT_1);
  assert.equal(b9656Rows[0].awak1.originalName, 'WANDI WAHAB');
  assert.equal(b9656Rows[0].awak1.nipp, '73102225/29');
  assert.equal(b9656Rows[0].awak2.originalName, '');
  assert.equal(b9656Rows[1].shiftCategory, ShiftCategory.SHIFT_2);
  assert.equal(b9656Rows[1].awak1.originalName, 'DENY SAPUTRA');
  assert.equal(b9656Rows[1].awak2.originalName, 'IKHWAN');

  // B9660SFU has 4 crew ON on 12-13-26 -> should generate 2 paired rows (Shift 1 + Shift 2)
  const b9660Rows = plan.rows.filter((r) => r.nopol === 'B9660SFU');
  assert.equal(b9660Rows.length, 2);
  assert.ok(b9660Rows[0].awak1.originalName && b9660Rows[0].awak2.originalName);
  assert.ok(b9660Rows[1].awak1.originalName && b9660Rows[1].awak2.originalName);

  // B9729SFV home crew is OFF on 12-13-26 -> should be covered by active CADANGAN
  const b9729Rows = plan.rows.filter((r) => r.nopol === 'B9729SFV');
  assert.equal(b9729Rows.length, 1);
  assert.ok(b9729Rows[0].awak1.originalName.length > 0);

  // All 34 unique trucks should be present on 12-13-26
  const uniquePlates = new Set(plan.rows.map((r) => r.nopol));
  assert.equal(uniquePlates.size, 34);

  // Demo overrides check on 2026-12-17
  const idxDec17 = findDayIndexForDate(roster, '2026-12-17');
  const demoPlan = buildDailyPlanFromRoster(roster, idxDec17, '2026-12-17', true);
  const metrics = computeDashboardMetrics(demoPlan);
  assert.equal(metrics.awak1Sakit, 1);
  assert.equal(metrics.awak1Izin, 1);
  assert.equal(metrics.awak2Sakit, 1);
  assert.equal(metrics.awak2Izin, 1);
  assert.equal(metrics.totalMobilRaeBalikpapan, 2);
  assert.equal(metrics.totalMobilRaeBerau, 2);
  assert.equal(metrics.totalMobilMaintenance, 1);
  assert.equal(
    metrics.totalMobilOperasional,
    metrics.totalMobilReguler + metrics.totalMobilRaeBalikpapan + metrics.totalMobilRaeBerau,
  );
});

test('applyAbsenceAndReplacement updates Awak I/II Sakit & Izin counts and resolves replacement NIPP from standby pool', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  let plan = buildDailyPlanFromRoster(roster, 15, '2026-12-16', false);
  const rowWithAwak1 = plan.rows.find((r) => r.awak1.originalName)!;
  const rowWithAwak2 = plan.rows.find((r) => r.awak2.originalName)!;

  const candidates1 = getAvailableReplacements(plan, 'awak1');
  assert.ok(candidates1.length > 0);
  assert.equal(candidates1[0].sourceStatus, 'STANDBY');
  const replacement1 = candidates1[0];

  plan = applyAbsenceAndReplacement(
    plan,
    rowWithAwak1.id,
    'awak1',
    AttendanceStatus.SAKIT,
    replacement1.name,
    'Demam tinggi',
  );
  plan = applyAbsenceAndReplacement(
    plan,
    rowWithAwak2.id,
    'awak2',
    AttendanceStatus.IZIN,
    'EMERSON SIMBOLON',
    'Urusan keluarga',
  );

  const metrics = computeDashboardMetrics(plan);
  assert.equal(metrics.awak1Sakit, 1);
  assert.equal(metrics.awak1Izin, 0);
  assert.equal(metrics.awak1PenggantiTerisi, 1);
  assert.equal(metrics.awak2Izin, 1);
  assert.equal(metrics.awak2PenggantiTerisi, 1);

  const updatedRow1 = plan.rows.find((r) => r.id === rowWithAwak1.id)!;
  const eff1 = getEffectiveCrewName(updatedRow1.awak1);
  assert.equal(eff1.name, replacement1.name);
  assert.equal(eff1.nipp, replacement1.nipp);
  assert.equal(eff1.isReplaced, true);

  // Marking back to HADIR clears replacement and decrements Sakit count
  plan = applyAbsenceAndReplacement(plan, rowWithAwak1.id, 'awak1', AttendanceStatus.HADIR, '');
  const afterClear = computeDashboardMetrics(plan);
  assert.equal(afterClear.awak1Sakit, 0);
});

test('applyFleetAssignment routes NOPOL to RAE Balikpapan, RAE Berau, and Maintenance accurately', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  let plan = buildDailyPlanFromRoster(roster, 15, '2026-12-16', false);

  // Pick 3 rows with distinct NOPOLs
  const seen = new Set<string>();
  const distinctRows = plan.rows.filter((r) => {
    if (seen.has(r.nopol)) return false;
    seen.add(r.nopol);
    return true;
  });

  // Choose a single-row NOPOL for Maintenance so unique operational count decrements by 1
  const singleRowForMaint = distinctRows.find(
    (r) => plan.rows.filter((x) => x.nopol === r.nopol).length === 1,
  )!;
  const others = distinctRows.filter((r) => r.nopol !== singleRowForMaint.nopol);

  const initialMetrics = computeDashboardMetrics(plan);
  const initialOp = initialMetrics.totalMobilOperasional;

  plan = applyFleetAssignment(plan, others[0].id, FleetAssignmentType.RAE_BALIKPAPAN);
  plan = applyFleetAssignment(plan, others[1].id, FleetAssignmentType.RAE_BERAU);
  plan = applyFleetAssignment(plan, singleRowForMaint.id, FleetAssignmentType.MAINTENANCE);

  const nextMetrics = computeDashboardMetrics(plan);
  assert.equal(nextMetrics.totalMobilRaeBalikpapan, 1);
  assert.ok(nextMetrics.raeBalikpapanNopols.includes(others[0].nopol));
  assert.equal(nextMetrics.totalMobilRaeBerau, 1);
  assert.ok(nextMetrics.raeBerauNopols.includes(others[1].nopol));
  assert.equal(nextMetrics.totalMobilMaintenance, 1);
  assert.equal(nextMetrics.totalMobilOperasional, initialOp - 1);
});

test('addManualScheduleRow appends a new vehicle and splitNameAndNipp parses [NIPP]', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  let plan = buildDailyPlanFromRoster(roster, 12, '2026-12-13', false);
  const countBefore = plan.rows.length;

  plan = addManualScheduleRow(plan, {
    nopol: 'B9650SFV',
    jam: '03:30',
    awak1Name: 'SANDY FAJARKASIH [73102220/99]',
    awak2Name: 'YUSRIYADI [73102231/1993]',
    fleetAssignment: FleetAssignmentType.RAE_BALIKPAPAN,
    keterangan: 'MT MELAK LANJUT RAE BPN',
  });

  assert.equal(plan.rows.length, countBefore + 1);
  const last = plan.rows[plan.rows.length - 1];
  assert.equal(last.nopol, 'B9650SFV');
  assert.equal(last.awak1.originalName, 'SANDY FAJARKASIH');
  assert.equal(last.awak1.nipp, '73102220/99');
  assert.equal(formatIndonesianDateUpper('2026-12-13'), '13 DESEMBER 2026');
  assert.deepEqual(splitNameAndNipp('IKHWAN [73102195/6653]'), {
    name: 'IKHWAN',
    nipp: '73102195/6653',
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_ROSTER_CSV } from './rosterSeed';
import {
  addManualScheduleRow,
  applyAbsenceAndReplacement,
  applyFleetAssignment,
  buildDailyPlanFromRoster,
  computeDashboardMetrics,
  formatIndonesianDateUpper,
  getAvailableReplacements,
  getEffectiveCrewName,
  parseRosterCsv,
} from './scheduleEngine';
import { AttendanceStatus, FleetAssignmentType } from './types';

test('parseRosterCsv parses all 56 FT Samarinda crews and normalizes shorthand plate typos', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  assert.equal(roster.crews.length, 56);
  assert.equal(roster.dayNumbers.length, 28);
  assert.equal(roster.dayNumbers[0], 2);
  assert.equal(roster.dayNumbers[27], 29);

  // Row 54 day 5 (index 3) had typo "03" -> must normalize to "B9703SFU"
  const row54 = roster.crews.find((c) => c.no === 54);
  assert.ok(row54);
  assert.equal(row54.dailyAssignments[3], 'B9703SFU');

  // Row 48 day 21 (index 19) had typo "89" -> must normalize to "B9489SFV"
  const row48 = roster.crews.find((c) => c.no === 48);
  assert.ok(row48);
  assert.equal(row48.dailyAssignments[19], 'B9489SFV');

  // Row 51 day 21 (index 19) had typo "04" -> must normalize to "B9704SFU"
  const row51 = roster.crews.find((c) => c.no === 51);
  assert.ok(row51);
  assert.equal(row51.dailyAssignments[19], 'B9704SFU');
});

test('buildDailyPlanFromRoster populates active trucks, standby pool, and demo overrides', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  const plan = buildDailyPlanFromRoster(roster, 0, '2026-12-16', true);

  assert.equal(plan.documentTitle, 'JADWAL PLAN KERJA AMT 16 DESEMBER 2026');
  assert.ok(plan.rows.length >= 30, 'Should have active trucks scheduled on day 2');
  assert.ok(plan.standbyPool.length >= 10, 'Should have standby/off pool for MT Pengganti');

  const metrics = computeDashboardMetrics(plan);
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

test('applyAbsenceAndReplacement updates Awak I/II Sakit & Izin counts and effective MT Pengganti', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  let plan = buildDailyPlanFromRoster(roster, 2, '2026-12-16', false);
  const firstRow = plan.rows[0];
  const secondRow = plan.rows[1];

  const candidates1 = getAvailableReplacements(plan, 'awak1');
  assert.ok(candidates1.length > 0);
  const replacement1 = candidates1[0].name;

  plan = applyAbsenceAndReplacement(
    plan,
    firstRow.id,
    'awak1',
    AttendanceStatus.SAKIT,
    replacement1,
    'Demam tinggi',
  );
  plan = applyAbsenceAndReplacement(
    plan,
    secondRow.id,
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

  const updatedRow1 = plan.rows.find((r) => r.id === firstRow.id)!;
  const eff1 = getEffectiveCrewName(updatedRow1.awak1);
  assert.equal(eff1.name, replacement1);
  assert.equal(eff1.isReplaced, true);

  // Marking back to HADIR clears replacement and decrements Sakit count
  plan = applyAbsenceAndReplacement(plan, firstRow.id, 'awak1', AttendanceStatus.HADIR, '');
  const afterClear = computeDashboardMetrics(plan);
  assert.equal(afterClear.awak1Sakit, 0);
});

test('applyFleetAssignment routes NOPOL to RAE Balikpapan, RAE Berau, and Maintenance accurately', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  let plan = buildDailyPlanFromRoster(roster, 1, '2026-12-16', false);

  const initialMetrics = computeDashboardMetrics(plan);
  const initialOp = initialMetrics.totalMobilOperasional;

  plan = applyFleetAssignment(plan, plan.rows[0].id, FleetAssignmentType.RAE_BALIKPAPAN);
  plan = applyFleetAssignment(plan, plan.rows[1].id, FleetAssignmentType.RAE_BERAU);
  plan = applyFleetAssignment(plan, plan.rows[2].id, FleetAssignmentType.MAINTENANCE);

  const nextMetrics = computeDashboardMetrics(plan);
  assert.equal(nextMetrics.totalMobilRaeBalikpapan, 1);
  assert.ok(nextMetrics.raeBalikpapanNopols.includes(plan.rows[0].nopol));
  assert.equal(nextMetrics.totalMobilRaeBerau, 1);
  assert.ok(nextMetrics.raeBerauNopols.includes(plan.rows[1].nopol));
  assert.equal(nextMetrics.totalMobilMaintenance, 1);
  assert.equal(nextMetrics.totalMobilOperasional, initialOp - 1);
  assert.equal(plan.rows[0].keterangan, 'RAE BALIKPAPAN');
  assert.equal(plan.rows[1].keterangan, 'RAE BERAU');
  assert.equal(plan.rows[2].keterangan, 'MT MAINTENANCE');
});

test('addManualScheduleRow appends a new vehicle and formatIndonesianDateUpper formats dates', () => {
  const roster = parseRosterCsv(DEFAULT_ROSTER_CSV);
  let plan = buildDailyPlanFromRoster(roster, 0, '2026-12-13', false);
  const countBefore = plan.rows.length;

  plan = addManualScheduleRow(plan, {
    nopol: 'B9650SFV',
    jam: '03:30',
    awak1Name: 'SANDY FAJARKASIH',
    awak2Name: 'YUSRIYADI',
    fleetAssignment: FleetAssignmentType.RAE_BALIKPAPAN,
    keterangan: 'MT MELAK LANJUT RAE BPN',
  });

  assert.equal(plan.rows.length, countBefore + 1);
  assert.equal(plan.rows[plan.rows.length - 1].nopol, 'B9650SFV');
  assert.equal(formatIndonesianDateUpper('2026-12-13'), '13 DESEMBER 2026');
});

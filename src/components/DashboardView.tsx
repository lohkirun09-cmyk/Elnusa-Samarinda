import {
  ArrowRight,
  Calendar,
  Database,
  FileImage,
  MapPin,
  Truck,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  formatIndonesianDateShort,
  formatIndonesianDateUpper,
} from '../utils/scheduleEngine';
import { AttendanceStatus, DailySchedulePlan, DashboardMetrics } from '../utils/types';

interface DashboardViewProps {
  plan: DailySchedulePlan;
  metrics: DashboardMetrics;
  savedSheetUrl: string;
  onDateChange: (newDate: string) => void;
  onGoToScheduling: (filter?: string, focusTool?: 'absence' | 'rae') => void;
  onGoToMaster: () => void;
  onGoToOutput: () => void;
}

export function DashboardView({
  plan,
  metrics,
  savedSheetUrl,
  onDateChange,
  onGoToScheduling,
  onGoToMaster,
  onGoToOutput,
}: DashboardViewProps) {
  const totalRae = metrics.totalMobilRaeBalikpapan + metrics.totalMobilRaeBerau;
  const totalUnresolved = metrics.awak1BelumDiganti + metrics.awak2BelumDiganti;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Context + Mobile Date Selector */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0B3D6B]">
            FT Samarinda · Monitoring H-1 Realtime
          </p>
          <h2 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Plan Kerja {formatIndonesianDateUpper(plan.targetDate)}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
            {plan.rows.length} jadwal aktif · Roster Tgl {plan.rosterDayNumber} ·{' '}
            {savedSheetUrl ? 'Sumber Google Spreadsheet' : 'Sumber Master Desember 2026'}
          </p>
        </div>

        {/* Mobile/Tablet H-1 Date Picker (desktop uses TopBar) */}
        <label className="lg:hidden flex items-center justify-between gap-2 h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700">
          <span className="flex items-center gap-2 font-semibold text-slate-600">
            <Calendar className="w-4 h-4 text-[#0B3D6B]" />
            <span>Tanggal H-1</span>
          </span>
          <input
            type="date"
            aria-label="Pilih Tanggal Penjadwalan H-1"
            value={plan.targetDate}
            onChange={(e) => {
              if (e.target.value) onDateChange(e.target.value);
            }}
            className="font-mono font-semibold text-slate-900 text-xs bg-transparent focus:outline-none"
          />
        </label>
      </section>

      {/* 5 Realtime KPI Cards */}
      <section aria-label="Ringkasan Metrik Realtime">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
          {/* KPI 1: Total Awak I */}
          <button
            type="button"
            onClick={() => onGoToScheduling('ABSENCE', 'absence')}
            className="text-left bg-white border border-slate-200 hover:border-[#0B3D6B]/40 rounded-xl p-3.5 sm:p-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-slate-600">Total Awak I</span>
              <Users className="w-4 h-4 text-slate-400 group-hover:text-[#0B3D6B] shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 tabular-nums">
                {metrics.totalAwak1}
              </span>
              <span className="text-xs text-slate-500">AMT</span>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
              <span className="font-semibold text-red-700">
                Sakit {metrics.awak1Sakit}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-semibold text-amber-700">
                Izin {metrics.awak1Izin}
              </span>
              <span className="text-slate-300 hidden sm:inline">·</span>
              <span className="text-slate-500 hidden sm:inline">
                Hadir {metrics.awak1Hadir}
              </span>
            </div>
          </button>

          {/* KPI 2: Total Awak II */}
          <button
            type="button"
            onClick={() => onGoToScheduling('ABSENCE', 'absence')}
            className="text-left bg-white border border-slate-200 hover:border-[#0B3D6B]/40 rounded-xl p-3.5 sm:p-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-slate-600">Total Awak II</span>
              <UserCheck className="w-4 h-4 text-slate-400 group-hover:text-[#0B3D6B] shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 tabular-nums">
                {metrics.totalAwak2}
              </span>
              <span className="text-xs text-slate-500">AMT</span>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
              <span className="font-semibold text-red-700">
                Sakit {metrics.awak2Sakit}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-semibold text-amber-700">
                Izin {metrics.awak2Izin}
              </span>
              <span className="text-slate-300 hidden sm:inline">·</span>
              <span className="text-slate-500 hidden sm:inline">
                Hadir {metrics.awak2Hadir}
              </span>
            </div>
          </button>

          {/* KPI 3: Mobil RAE Balikpapan */}
          <button
            type="button"
            onClick={() => onGoToScheduling('RAE_BALIKPAPAN', 'rae')}
            className="text-left bg-white border border-slate-200 hover:border-[#0B3D6B]/40 rounded-xl p-3.5 sm:p-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-slate-600 truncate">
                RAE Balikpapan
              </span>
              <MapPin className="w-4 h-4 text-sky-600 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold font-mono text-[#0B3D6B] tabular-nums">
                {metrics.totalMobilRaeBalikpapan}
              </span>
              <span className="text-xs text-slate-500">Unit</span>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs text-slate-600 font-mono truncate">
              {metrics.raeBalikpapanNopols.length > 0
                ? metrics.raeBalikpapanNopols.join(', ')
                : 'Belum ditugaskan'}
            </div>
          </button>

          {/* KPI 4: Mobil RAE Berau */}
          <button
            type="button"
            onClick={() => onGoToScheduling('RAE_BERAU', 'rae')}
            className="text-left bg-white border border-slate-200 hover:border-[#0B3D6B]/40 rounded-xl p-3.5 sm:p-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-slate-600 truncate">
                RAE Berau
              </span>
              <MapPin className="w-4 h-4 text-orange-600 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold font-mono text-orange-700 tabular-nums">
                {metrics.totalMobilRaeBerau}
              </span>
              <span className="text-xs text-slate-500">Unit</span>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs text-slate-600 font-mono truncate">
              {metrics.raeBerauNopols.length > 0
                ? metrics.raeBerauNopols.join(', ')
                : 'Belum ditugaskan'}
            </div>
          </button>

          {/* KPI 5: Total Mobil Operasional */}
          <button
            type="button"
            onClick={() => onGoToScheduling('OPERASIONAL')}
            className="col-span-2 md:col-span-1 text-left bg-white border border-slate-200 hover:border-[#0B3D6B]/40 rounded-xl p-3.5 sm:p-4 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-slate-600">
                Total Mobil Operasional
              </span>
              <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold font-mono text-emerald-700 tabular-nums">
                {metrics.totalMobilOperasional}
              </span>
              <span className="text-xs text-slate-500">NOPOL</span>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
              <span>Reg {metrics.totalMobilReguler}</span>
              <span className="text-slate-300">·</span>
              <span>RAE {totalRae}</span>
              <span className="text-slate-300">·</span>
              <span>Maint {metrics.totalMobilMaintenance}</span>
            </div>
          </button>
        </div>
      </section>

      {/* Quick Action Tools — Immediately Scannable for Desktop & Mobile */}
      <section aria-label="Akses Cepat Tools Penjadwalan">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Alat Kerja Cepat
          </h3>
          {totalUnresolved > 0 && (
            <span className="text-xs font-semibold text-red-700 tabular-nums">
              {totalUnresolved} absen menunggu AMT pengganti
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onGoToScheduling('ALL', 'absence')}
            className="min-h-[56px] bg-white border border-slate-200 hover:border-[#0B3D6B] rounded-xl p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center shrink-0">
              <UserMinus className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 group-hover:text-[#0B3D6B]">
                Input Sakit / Izin
              </div>
              <div className="text-xs text-slate-500 truncate">
                AMT Pengganti Awak I & II
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B3D6B] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onGoToScheduling('ALL', 'rae')}
            className="min-h-[56px] bg-white border border-slate-200 hover:border-[#0B3D6B] rounded-xl p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-lg bg-sky-50 text-[#0B3D6B] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 group-hover:text-[#0B3D6B]">
                Atur Mobil RAE
              </div>
              <div className="text-xs text-slate-500 truncate">
                NOPOL RAE BPN & Berau
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B3D6B] shrink-0" />
          </button>

          <button
            type="button"
            onClick={onGoToMaster}
            className="min-h-[56px] bg-white border border-slate-200 hover:border-[#0B3D6B] rounded-xl p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 group-hover:text-[#0B3D6B]">
                Master Spreadsheet
              </div>
              <div className="text-xs text-slate-500 truncate">
                Update link Google Sheet
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B3D6B] shrink-0" />
          </button>

          <button
            type="button"
            onClick={onGoToOutput}
            className="min-h-[56px] bg-white border border-slate-200 hover:border-[#0B3D6B] rounded-xl p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
              <FileImage className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 group-hover:text-[#0B3D6B]">
                Cetak Output.JPG
              </div>
              <div className="text-xs text-slate-500 truncate">
                Pratinjau & unduh JPG
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B3D6B] shrink-0" />
          </button>
        </div>
      </section>

      {/* Main Detail Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Absensi & Pengganti */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Awak Sakit / Izin & AMT Pengganti
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {metrics.absences.length} catatan pada {formatIndonesianDateShort(plan.targetDate)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onGoToScheduling('ALL', 'absence')}
              className="h-9 px-3 rounded-lg border border-slate-200 hover:border-[#0B3D6B] text-xs font-semibold text-[#0B3D6B] transition-colors shrink-0 cursor-pointer"
            >
              Kelola Absen
            </button>
          </div>

          {metrics.absences.length === 0 ? (
            <div className="p-6 sm:p-8 text-center flex-1 flex flex-col items-center justify-center">
              <p className="text-sm font-semibold text-slate-800">
                Semua Awak I & Awak II Berstatus Hadir
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Belum ada input Sakit atau Izin untuk jadwal ini. Gunakan tombol di bawah jika ada awak yang perlu diganti AMT Cadangan.
              </p>
              <button
                type="button"
                onClick={() => onGoToScheduling('ALL', 'absence')}
                className="mt-4 h-10 px-4 rounded-lg bg-[#0B3D6B] hover:bg-[#092F54] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Input Awak Sakit / Izin
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[11px] border-b border-slate-200">
                      <th className="py-2.5 px-4 font-semibold">NOPOL / Jam</th>
                      <th className="py-2.5 px-3 font-semibold">Peran</th>
                      <th className="py-2.5 px-3 font-semibold">Awak Asal</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold">AMT Pengganti</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {metrics.absences.map((item) => (
                      <tr key={`${item.rowId}-${item.role}`} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {item.nopol}
                          <span className="block text-[11px] font-normal text-slate-500">
                            {item.jam}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-700 whitespace-nowrap">
                          {item.role === 'awak1' ? 'Awak I' : 'Awak II'}
                        </td>
                        <td className="py-3 px-3 text-slate-800 font-medium">
                          {item.originalName}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              item.status === AttendanceStatus.SAKIT
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {item.status === AttendanceStatus.SAKIT ? 'Sakit' : 'Izin'}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          {item.replacementName ? (
                            <span className="text-emerald-700">{item.replacementName}</span>
                          ) : (
                            <span className="text-red-600">Belum dipilih</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {metrics.absences.map((item) => (
                  <div key={`${item.rowId}-${item.role}`} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {item.nopol} · {item.jam}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          item.status === AttendanceStatus.SAKIT
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {item.role === 'awak1' ? 'Awak I' : 'Awak II'} ·{' '}
                        {item.status === AttendanceStatus.SAKIT ? 'Sakit' : 'Izin'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Awak Asal: <span className="font-semibold text-slate-900">{item.originalName}</span>
                    </div>
                    <div className="text-xs text-slate-600">
                      AMT Pengganti:{' '}
                      {item.replacementName ? (
                        <span className="font-bold text-emerald-700">{item.replacementName}</span>
                      ) : (
                        <span className="font-bold text-red-600">Belum ditentukan</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Right: Ringkasan Armada RAE & Rekap Output.JPG */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Armada RAE & Rekap Output.JPG
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Otomatis masuk ke kotak ringkasan Output.JPG
              </p>
            </div>
            <button
              type="button"
              onClick={() => onGoToScheduling('ALL', 'rae')}
              className="h-9 px-3 rounded-lg border border-slate-200 hover:border-[#0B3D6B] text-xs font-semibold text-[#0B3D6B] transition-colors shrink-0 cursor-pointer"
            >
              Atur RAE
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* RAE Lists */}
            <div className="space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-slate-100">
                <div>
                  <div className="font-semibold text-slate-800">RAE Balikpapan</div>
                  <div className="font-mono text-slate-500 mt-0.5">
                    {metrics.raeBalikpapanNopols.length > 0
                      ? metrics.raeBalikpapanNopols.join(' · ')
                      : 'Belum ada NOPOL ditugaskan'}
                  </div>
                </div>
                <span className="font-mono text-base font-bold text-[#0B3D6B] tabular-nums shrink-0">
                  {metrics.totalMobilRaeBalikpapan}
                </span>
              </div>

              <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-slate-100">
                <div>
                  <div className="font-semibold text-slate-800">RAE Berau</div>
                  <div className="font-mono text-slate-500 mt-0.5">
                    {metrics.raeBerauNopols.length > 0
                      ? metrics.raeBerauNopols.join(' · ')
                      : 'Belum ada NOPOL ditugaskan'}
                  </div>
                </div>
                <span className="font-mono text-base font-bold text-orange-700 tabular-nums shrink-0">
                  {metrics.totalMobilRaeBerau}
                </span>
              </div>

              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-800">Mobil Operasional Aktif</div>
                  <div className="text-slate-500 mt-0.5 tabular-nums">
                    Reguler {metrics.totalMobilReguler} · RAE {totalRae} · Maintenance{' '}
                    {metrics.totalMobilMaintenance}
                  </div>
                </div>
                <span className="font-mono text-base font-bold text-emerald-700 tabular-nums shrink-0">
                  {metrics.totalMobilOperasional}
                </span>
              </div>
            </div>

            {/* Shift / Output Summary Grid */}
            <div className="pt-3 border-t border-slate-200">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                Rekap Personel Output.JPG
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">AMT 1</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {metrics.outputSummary.amt1}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">AMT 2</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {metrics.outputSummary.amt2}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">AMT Shift 1</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {metrics.outputSummary.amtShift1}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">AMT Shift 2</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {metrics.outputSummary.amtShift2}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">RAE Shift 1 / 2</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {metrics.outputSummary.amtRaeShift1} / {metrics.outputSummary.amtRaeShift2}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">AMT No Shift</dt>
                  <dd className="font-mono font-bold text-slate-900">
                    {metrics.outputSummary.amtNoShift}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

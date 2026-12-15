import { ArrowRight } from 'lucide-react';
import { formatIndonesianDateUpper } from '../utils/scheduleEngine';
import { AttendanceStatus, DailySchedulePlan, DashboardMetrics } from '../utils/types';

interface DashboardViewProps {
  plan: DailySchedulePlan;
  metrics: DashboardMetrics;
  onGoToScheduling: (focusFilter?: string) => void;
  onGoToOutput: () => void;
}

export function DashboardView({
  plan,
  metrics,
  onGoToScheduling,
  onGoToOutput,
}: DashboardViewProps) {
  const totalShiftRows =
    metrics.outputSummary.amtShift1 +
    metrics.outputSummary.amtShift2 +
    metrics.outputSummary.amtRaeShift1 +
    metrics.outputSummary.amtRaeShift2 +
    metrics.outputSummary.amtNoShift;

  const pct = (part: number) =>
    totalShiftRows > 0 ? Math.round((part / totalShiftRows) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header Context */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="text-xs text-slate-500">
            Fuel Terminal Samarinda · Plan Kerja {formatIndonesianDateUpper(plan.targetDate)} · Siklus Roster Hari ke-{plan.rosterDayNumber}
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            Ringkasan Operasional &amp; Armada Realtime
          </h2>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <button
            type="button"
            onClick={() => onGoToScheduling('ALL')}
            className="inline-flex items-center gap-1.5 text-[#0B3B66] hover:underline whitespace-nowrap cursor-pointer"
          >
            <span>Kelola Penjadwalan H-1</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            onClick={onGoToOutput}
            className="text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap cursor-pointer"
          >
            Lihat Preview Output.JPG
          </button>
        </div>
      </div>

      {/* 5 Core Realtime KPI Cards */}
      <section aria-label="Metrik Utama Realtime" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {/* 1. Total Awak I (Sakit) (Izin) */}
        <div
          data-testid="kpi-awak-1"
          className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-slate-500">Total Awak I</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">
              {metrics.totalAwak1}
            </span>
            <span className="text-xs text-slate-500">personel</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-1 text-[11px]">
            <span className="text-red-700 font-semibold font-mono tabular-nums whitespace-nowrap">
              Sakit {metrics.awak1Sakit}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-amber-700 font-semibold font-mono tabular-nums whitespace-nowrap">
              Izin {metrics.awak1Izin}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-emerald-700 font-mono tabular-nums whitespace-nowrap">
              Hadir {metrics.awak1Hadir}
            </span>
          </div>
        </div>

        {/* 2. Total Awak II (Sakit) (Izin) */}
        <div
          data-testid="kpi-awak-2"
          className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-slate-500">Total Awak II</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">
              {metrics.totalAwak2}
            </span>
            <span className="text-xs text-slate-500">personel</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-1 text-[11px]">
            <span className="text-red-700 font-semibold font-mono tabular-nums whitespace-nowrap">
              Sakit {metrics.awak2Sakit}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-amber-700 font-semibold font-mono tabular-nums whitespace-nowrap">
              Izin {metrics.awak2Izin}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-emerald-700 font-mono tabular-nums whitespace-nowrap">
              Hadir {metrics.awak2Hadir}
            </span>
          </div>
        </div>

        {/* 3. Total Mobil RAE Balikpapan */}
        <div
          data-testid="kpi-rae-bpn"
          className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-slate-500">Mobil RAE Balikpapan</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-[#0B3B66]">
              {metrics.totalMobilRaeBalikpapan}
            </span>
            <span className="text-xs text-slate-500">unit MT</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs font-mono text-slate-600 truncate">
            {metrics.raeBalikpapanNopols.length > 0
              ? metrics.raeBalikpapanNopols.join(', ')
              : 'Belum ada penugasan'}
          </div>
        </div>

        {/* 4. Total Mobil RAE Berau */}
        <div
          data-testid="kpi-rae-berau"
          className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-slate-500">Mobil RAE Berau</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-sky-700">
              {metrics.totalMobilRaeBerau}
            </span>
            <span className="text-xs text-slate-500">unit MT</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs font-mono text-slate-600 truncate">
            {metrics.raeBerauNopols.length > 0
              ? metrics.raeBerauNopols.join(', ')
              : 'Belum ada penugasan'}
          </div>
        </div>

        {/* 5. Total Mobil Operasional */}
        <div
          data-testid="kpi-operasional"
          className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-slate-500">Total Mobil Operasional</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-emerald-700">
              {metrics.totalMobilOperasional}
            </span>
            <span className="text-xs text-slate-500">unit aktif</span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
            <span>Reguler: {metrics.totalMobilReguler}</span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-500">Maint: {metrics.totalMobilMaintenance}</span>
          </div>
        </div>
      </section>

      {/* Main Two-Column Monitoring Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 Columns: Absensi Awak I & II + MT Pengganti */}
        <section
          aria-label="Monitoring Awak I dan II Sakit atau Izin"
          className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Daftar Awak I &amp; Awak II (Sakit &amp; Izin) → MT Pengganti
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Total {metrics.absences.length} ketidakhadiran ·{' '}
                {metrics.awak1PenggantiTerisi + metrics.awak2PenggantiTerisi} sudah diganti ·{' '}
                {metrics.awak1BelumDiganti + metrics.awak2BelumDiganti} belum diganti
              </p>
            </div>
            <button
              type="button"
              onClick={() => onGoToScheduling('ABSENCE')}
              className="px-3 py-1.5 text-xs font-medium text-[#0B3B66] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              Proses Pengganti H-1
            </button>
          </div>

          {metrics.absences.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="text-sm font-medium text-slate-900">
                Seluruh Awak I &amp; Awak II berstatus Hadir
              </div>
              <p className="text-xs text-slate-500">
                Belum ada catatan Sakit atau Izin untuk jadwal tanggal {formatIndonesianDateUpper(plan.targetDate)}.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-4">NOPOL</th>
                    <th className="py-2.5 px-3">Jam</th>
                    <th className="py-2.5 px-3">Posisi</th>
                    <th className="py-2.5 px-3">Nama Awak (Sakit / Izin)</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4">Nama MT Pengganti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {metrics.absences.map((item) => (
                    <tr key={`${item.rowId}-${item.role}`} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {item.nopol}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {item.jam || '-'}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {item.role === 'awak1' ? 'Awak I' : 'Awak II'}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900">{item.originalName}</div>
                        {item.note && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{item.note}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            item.status === AttendanceStatus.SAKIT
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {item.status === AttendanceStatus.SAKIT ? 'Sakit' : 'Izin'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {item.replacementName ? (
                          <span className="font-semibold text-emerald-800">
                            {item.replacementName}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onGoToScheduling('ABSENCE')}
                            className="text-red-700 font-medium underline hover:text-red-900 cursor-pointer"
                          >
                            Pilih MT Pengganti
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Alokasi RAE Balikpapan, RAE Berau & Ringkasan Shift */}
        <section
          aria-label="Alokasi Armada RAE dan Distribusi Shift"
          className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200"
        >
          {/* RAE Balikpapan */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Armada RAE Balikpapan</h3>
              <button
                type="button"
                onClick={() => onGoToScheduling('RAE_BALIKPAPAN')}
                className="text-xs font-medium text-[#0B3B66] hover:underline cursor-pointer"
              >
                Atur ({metrics.totalMobilRaeBalikpapan})
              </button>
            </div>
            {metrics.raeBalikpapanNopols.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada unit ditugaskan ke RAE Balikpapan.</p>
            ) : (
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-mono text-slate-800">
                {metrics.raeBalikpapanNopols.map((plate) => (
                  <span key={plate} className="font-semibold">
                    {plate}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* RAE Berau */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Armada RAE Berau</h3>
              <button
                type="button"
                onClick={() => onGoToScheduling('RAE_BERAU')}
                className="text-xs font-medium text-[#0B3B66] hover:underline cursor-pointer"
              >
                Atur ({metrics.totalMobilRaeBerau})
              </button>
            </div>
            {metrics.raeBerauNopols.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada unit ditugaskan ke RAE Berau.</p>
            ) : (
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-mono text-slate-800">
                {metrics.raeBerauNopols.map((plate) => (
                  <span key={plate} className="font-semibold">
                    {plate}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Maintenance */}
          <div className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Unit Maintenance</h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {metrics.totalMobilMaintenance} unit
              </span>
            </div>
            <div className="text-xs font-mono text-slate-600">
              {metrics.maintenanceNopols.length > 0
                ? metrics.maintenanceNopols.join(', ')
                : 'Tidak ada unit maintenance'}
            </div>
          </div>

          {/* Ringkasan Output AMT (matching Output.JPG summary box) */}
          <div className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Distribusi Personel AMT (Output.JPG)
            </h3>
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">AMT Shift 1 (03:30)</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900">
                  {metrics.outputSummary.amtShift1} ({pct(metrics.outputSummary.amtShift1)}%)
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">AMT Shift 2 (07:30)</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900">
                  {metrics.outputSummary.amtShift2} ({pct(metrics.outputSummary.amtShift2)}%)
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">AMT RAE Shift 1 / Shift 2</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900">
                  {metrics.outputSummary.amtRaeShift1} / {metrics.outputSummary.amtRaeShift2}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">AMT No Shift (05:00)</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900">
                  {metrics.outputSummary.amtNoShift}
                </dd>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <dt className="text-slate-600">Cadangan Standby / OFF Tersedia</dt>
                <dd className="font-mono tabular-nums font-semibold text-emerald-700">
                  {plan.standbyPool.length} personel
                </dd>
              </div>
            </dl>
          </div>
        </section>
      </div>
    </div>
  );
}

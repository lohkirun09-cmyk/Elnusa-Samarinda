import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import { parseRosterCsv } from '../utils/scheduleEngine';
import {
  fetchGoogleSheetCsvFromBrowser,
  normalizeGoogleSheetCsvUrl,
} from '../utils/spreadsheetImport';
import { ParsedRoster } from '../utils/types';

interface MasterDataViewProps {
  roster: ParsedRoster;
  activeRosterDayNumber: number;
  savedSheetUrl: string;
  sheetSyncing: boolean;
  onApplyRoster: (payload: {
    csvText: string;
    parsed: ParsedRoster;
    sourceUrl?: string;
    sourceLabel?: string;
  }) => void;
  onResyncSheetUrl: () => void;
  onResetDefault: () => void;
}

type RosterListFilter = 'ALL' | 'UNIT' | 'CADANGAN' | 'ON' | 'OFF';

export function MasterDataView({
  roster,
  activeRosterDayNumber,
  savedSheetUrl,
  sheetSyncing,
  onApplyRoster,
  onResyncSheetUrl,
  onResetDefault,
}: MasterDataViewProps) {
  const [sheetUrl, setSheetUrl] = useState(savedSheetUrl);
  const [loadingFetch, setLoadingFetch] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<{
    csvText: string;
    parsed: ParsedRoster;
    sourceUrl?: string;
    sourceLabel: string;
  } | null>(null);

  const [showCsvFallback, setShowCsvFallback] = useState(false);
  const [manualCsv, setManualCsv] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Master personnel directory search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [listFilter, setListFilter] = useState<RosterListFilter>('ALL');
  const [showAllPersonnel, setShowAllPersonnel] = useState(false);

  const parsedUrlInfo = useMemo(() => {
    if (!sheetUrl.trim()) return null;
    const res = normalizeGoogleSheetCsvUrl(sheetUrl);
    return res.ok ? res.target : null;
  }, [sheetUrl]);

  const activeDayIdx = useMemo(() => {
    const idx = roster.dayNumbers.indexOf(activeRosterDayNumber);
    return idx >= 0 ? idx : 0;
  }, [roster.dayNumbers, activeRosterDayNumber]);

  const handleFetchFromUrl = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setPreviewData(null);

    const parsedLink = normalizeGoogleSheetCsvUrl(sheetUrl);
    if (!parsedLink.ok) {
      setErrorMsg(parsedLink.error);
      return;
    }

    setLoadingFetch(true);
    try {
      const outcome = await fetchGoogleSheetCsvFromBrowser(sheetUrl.trim());
      if (!outcome.ok) {
        setErrorMsg(outcome.error);
        return;
      }

      const label = outcome.gid
        ? `Google Spreadsheet (Tab #${outcome.gid})`
        : 'Google Spreadsheet Roster';
      const parsed = parseRosterCsv(outcome.csvText, {
        sourceUrl: sheetUrl.trim(),
        sourceLabel: label,
      });

      if (parsed.personnel.length === 0 && parsed.crews.length === 0) {
        setErrorMsg(
          'Spreadsheet berhasil dibuka, tetapi kolom roster (Nopol, Nama AMT, Posisi, Tanggal) tidak ditemukan. Pastikan memilih tab bulan yang benar.',
        );
        return;
      }

      setPreviewData({
        csvText: outcome.csvText,
        parsed,
        sourceUrl: sheetUrl.trim(),
        sourceLabel: label,
      });
    } finally {
      setLoadingFetch(false);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setPreviewData(null);

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseRosterCsv(text, { sourceLabel: `File: ${file.name}` });
      if (parsed.personnel.length === 0 && parsed.crews.length === 0) {
        setErrorMsg(
          'File CSV tidak memiliki format kolom Nopol, Nama AMT, Posisi, dan Tanggal yang dikenali.',
        );
        return;
      }
      setManualCsv(text);
      setPreviewData({
        csvText: text,
        parsed,
        sourceLabel: `File: ${file.name}`,
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleParseManualCsv = () => {
    setErrorMsg(null);
    setPreviewData(null);
    if (!manualCsv.trim()) {
      setErrorMsg('Tempel isi CSV atau unggah file .csv terlebih dahulu.');
      return;
    }
    const parsed = parseRosterCsv(manualCsv, { sourceLabel: 'Tempel Data CSV' });
    if (parsed.personnel.length === 0 && parsed.crews.length === 0) {
      setErrorMsg(
        'Data CSV belum valid. Pastikan baris header memuat Nopol, Nama AMT, Posisi, dan tanggal.',
      );
      return;
    }
    setPreviewData({
      csvText: manualCsv,
      parsed,
      sourceLabel: 'Tempel Data CSV',
    });
  };

  const handleConfirmApply = () => {
    if (!previewData) return;
    onApplyRoster(previewData);
    setPreviewData(null);
    setShowCsvFallback(false);
  };

  const filteredPersonnel = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roster.personnel.filter((person) => {
      const statusToday = person.dailyStatus[activeDayIdx] || 'OFF';
      if (listFilter === 'UNIT' && person.isCadangan) return false;
      if (listFilter === 'CADANGAN' && !person.isCadangan) return false;
      if (listFilter === 'ON' && statusToday !== 'ON') return false;
      if (listFilter === 'OFF' && statusToday !== 'OFF') return false;

      if (!q) return true;
      return (
        person.name.toLowerCase().includes(q) ||
        person.nopol.toLowerCase().includes(q) ||
        person.nipp.toLowerCase().includes(q) ||
        person.posisi.toLowerCase().includes(q)
      );
    });
  }, [roster.personnel, activeDayIdx, listFilter, searchQuery]);

  const visiblePersonnel = showAllPersonnel
    ? filteredPersonnel
    : filteredPersonnel.slice(0, 25);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0B3D6B]">
            Database Master FT Samarinda
          </p>
          <h2 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Master Data & Link Spreadsheet
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Hubungkan Google Spreadsheet roster agar data AMT, NOPOL, dan jadwal ON/OFF selalu dapat diperbarui kapan saja.
          </p>
        </div>

        {savedSheetUrl && (
          <button
            type="button"
            onClick={onResyncSheetUrl}
            disabled={sheetSyncing}
            className="h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
          >
            {sheetSyncing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>{sheetSyncing ? 'Memperbarui...' : 'Perbarui dari Link Tersimpan'}</span>
          </button>
        )}
      </section>

      {/* Active Database Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-[#0B3D6B] shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              {roster.sourceLabel || roster.title}
            </span>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
            {savedSheetUrl ? 'Link Spreadsheet Terhubung' : 'Master Bawaan Desember 2026'}
          </span>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3.5 tabular-nums">
          <div>
            <dt className="text-xs text-slate-500">Total Personel AMT</dt>
            <dd className="text-xl sm:text-2xl font-bold font-mono text-slate-900 mt-0.5">
              {roster.personnel.length}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Total Unit NOPOL</dt>
            <dd className="text-xl sm:text-2xl font-bold font-mono text-[#0B3D6B] mt-0.5">
              {roster.allNopols.length}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Kru Cadangan</dt>
            <dd className="text-xl sm:text-2xl font-bold font-mono text-emerald-700 mt-0.5">
              {roster.cadanganCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Jumlah Hari Roster</dt>
            <dd className="text-xl sm:text-2xl font-bold font-mono text-slate-900 mt-0.5">
              {roster.dayNumbers.length}
            </dd>
          </div>
        </dl>
      </section>

      {/* Main Import & Update Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#0B3D6B]" />
              <span>Hubungkan atau Perbarui Link Google Spreadsheet</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tempel tautan tab roster Google Sheets (akses: Siapa saja yang memiliki link · Lihat saja).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCsvFallback((v) => !v)}
              className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{showCsvFallback ? 'Tutup Upload CSV' : 'Upload CSV'}</span>
            </button>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Master</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetDefault();
                    setSheetUrl('');
                    setPreviewData(null);
                    setErrorMsg(null);
                    setConfirmReset(false);
                  }}
                  className="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Ya, Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Google Sheets Link Form */}
        <form onSubmit={handleFetchFromUrl} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="url"
              aria-label="Tautan Google Spreadsheet Roster"
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=..."
              className="w-full sm:flex-1 h-11 min-h-[44px] shrink-0 px-3.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B3D6B]/20 focus:border-[#0B3D6B]"
            />
            <button
              type="submit"
              disabled={loadingFetch || !sheetUrl.trim()}
              className="h-11 px-5 rounded-xl bg-[#0B3D6B] hover:bg-[#092F54] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {loadingFetch ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>{loadingFetch ? 'Menarik Data...' : 'Tarik & Pratinjau'}</span>
            </button>
          </div>

          {parsedUrlInfo && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-600">
              <span className="truncate">
                ID Sheet: <strong className="text-slate-900">{parsedUrlInfo.spreadsheetId}</strong>
              </span>
              <span>
                Tab GID: <strong className="text-slate-900">{parsedUrlInfo.gid || 'Default (0)'}</strong>
              </span>
            </div>
          )}

          {/* Compact 3-Step Guide */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs text-slate-600">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <span className="font-bold text-slate-900">1. Buka Akses Share</span>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Di Google Sheets klik Bagikan → Siapa saja yang memiliki link (Lihat saja).
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <span className="font-bold text-slate-900">2. Salin URL Tab Bulan</span>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Buka tab bulan roster, salin link lengkap beserta <code className="font-mono">#gid=...</code> lalu tempel.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <span className="font-bold text-slate-900">3. Pratinjau & Simpan</span>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Cek jumlah AMT & NOPOL lalu klik Simpan. Selanjutnya cukup klik Perbarui.
              </p>
            </div>
          </div>
        </form>

        {/* Optional CSV Upload / Paste Drawer */}
        {showCsvFallback && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Alternatif Import File CSV / Tempel Data
              </span>
              <label className="h-10 px-4 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Pilih File .CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={4}
              aria-label="Tempel isi CSV roster"
              value={manualCsv}
              onChange={(e) => setManualCsv(e.target.value)}
              placeholder="Nopol,Nama AMT,Posisi,Roster,12-01-26,12-02-26,..."
              className="w-full p-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-800 focus:outline-none focus:border-[#0B3D6B]"
            />
            <button
              type="button"
              onClick={handleParseManualCsv}
              className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Validasi & Pratinjau CSV
            </button>
          </div>
        )}

        {/* Error Feedback */}
        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Preview Before Apply */}
        {previewData && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-emerald-950">
                    Data Roster Siap Diterapkan
                  </div>
                  <div className="text-xs text-emerald-800 mt-0.5 tabular-nums">
                    {previewData.parsed.personnel.length} AMT ·{' '}
                    {previewData.parsed.allNopols.length} NOPOL ·{' '}
                    {previewData.parsed.cadanganCount} Cadangan ·{' '}
                    {previewData.parsed.dayNumbers.length} Hari (
                    {previewData.parsed.dayLabels[0]} s/d{' '}
                    {previewData.parsed.dayLabels[previewData.parsed.dayLabels.length - 1]})
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewData(null)}
                  className="h-10 px-3.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmApply}
                  className="h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Simpan & Terapkan ke Database
                </button>
              </div>
            </div>

            <div className="overflow-x-auto bg-white rounded-lg border border-emerald-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <th className="py-2 px-3 font-semibold">NOPOL</th>
                    <th className="py-2 px-3 font-semibold">Nama AMT</th>
                    <th className="py-2 px-3 font-semibold">Posisi</th>
                    <th className="py-2 px-3 font-semibold">Roster</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewData.parsed.personnel.slice(0, 5).map((p) => (
                    <tr key={p.no}>
                      <td className="py-2 px-3 font-mono font-bold text-slate-900">
                        {p.nopol}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        {p.name}{' '}
                        {p.nipp && (
                          <span className="font-mono text-[11px] text-slate-400">
                            [{p.nipp}]
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{p.posisi}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">
                        {p.rosterPattern}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Searchable Master Roster Directory */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Personel Master Roster
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Menampilkan {filteredPersonnel.length} dari {roster.personnel.length} AMT · Status kolom tanggal {activeRosterDayNumber}
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Cari personel master roster"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama AMT, NOPOL, NIPP..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0B3D6B]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['ALL', 'Semua'],
                ['UNIT', 'Unit NOPOL'],
                ['CADANGAN', 'Cadangan'],
                ['ON', `ON Tgl ${activeRosterDayNumber}`],
                ['OFF', `OFF Tgl ${activeRosterDayNumber}`],
              ] as [RosterListFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setListFilter(key)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  listFilter === key
                    ? 'bg-[#0B3D6B] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredPersonnel.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tidak ada personel yang cocok dengan pencarian atau filter.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[11px] border-b border-slate-200">
                    <th className="py-2.5 px-4 font-semibold w-12">No</th>
                    <th className="py-2.5 px-3 font-semibold">NOPOL / Grup</th>
                    <th className="py-2.5 px-3 font-semibold">Nama AMT</th>
                    <th className="py-2.5 px-3 font-semibold">NIPP</th>
                    <th className="py-2.5 px-3 font-semibold">Posisi</th>
                    <th className="py-2.5 px-3 font-semibold">Pola</th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Status Tgl {activeRosterDayNumber}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visiblePersonnel.map((person) => {
                    const statusToday = person.dailyStatus[activeDayIdx] || 'OFF';
                    return (
                      <tr key={person.no} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono text-slate-400 tabular-nums">
                          {person.no}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                          {person.isCadangan ? 'CADANGAN' : person.nopol}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {person.name}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">
                          {person.nipp || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{person.posisi}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">
                          {person.rosterPattern}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold">
                          <span
                            className={
                              statusToday === 'ON'
                                ? 'text-emerald-700'
                                : 'text-slate-400'
                            }
                          >
                            {statusToday}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Compact Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {visiblePersonnel.map((person) => {
                const statusToday = person.dailyStatus[activeDayIdx] || 'OFF';
                return (
                  <div key={person.no} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {person.name}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                        {person.isCadangan ? 'CADANGAN' : person.nopol} · {person.posisi}
                        {person.nipp ? ` · ${person.nipp}` : ''}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-mono font-bold shrink-0 ${
                        statusToday === 'ON' ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {statusToday}
                    </span>
                  </div>
                );
              })}
            </div>

            {filteredPersonnel.length > 25 && (
              <div className="p-3 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllPersonnel((v) => !v)}
                  className="h-9 px-4 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {showAllPersonnel
                    ? 'Tampilkan Lebih Ringkas'
                    : `Tampilkan Semua (${filteredPersonnel.length} Personel)`}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

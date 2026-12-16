import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { parseRosterCsv } from '../utils/scheduleEngine';
import { normalizeGoogleSheetCsvUrl } from '../utils/spreadsheetImport';
import { ParsedRoster } from '../utils/types';

interface SpreadsheetImportModalProps {
  open: boolean;
  savedSheetUrl: string;
  onClose: () => void;
  onApplyRoster: (payload: {
    csvText: string;
    parsed: ParsedRoster;
    sourceUrl?: string;
    sourceLabel?: string;
  }) => void;
}

type ImportMode = 'link' | 'file';

interface PreviewState {
  csvText: string;
  parsed: ParsedRoster;
  sourceUrl?: string;
  sourceLabel?: string;
}

export function SpreadsheetImportModal({
  open,
  savedSheetUrl,
  onClose,
  onApplyRoster,
}: SpreadsheetImportModalProps) {
  const [mode, setMode] = useState<ImportMode>('link');
  const [sheetUrl, setSheetUrl] = useState(savedSheetUrl);
  const [pastedCsv, setPastedCsv] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setSheetUrl(savedSheetUrl);
      setErrorMsg('');
      setPreview(null);
    }
  }, [open, savedSheetUrl]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const liveUrlCheck = useMemo(() => {
    if (!sheetUrl.trim()) return null;
    return normalizeGoogleSheetCsvUrl(sheetUrl);
  }, [sheetUrl]);

  if (!open) return null;

  const validateParsedRoster = (
    csvText: string,
    meta?: { sourceUrl?: string; sourceLabel?: string },
  ): PreviewState | null => {
    const parsed = parseRosterCsv(csvText, meta);
    const totalCount =
      parsed.format === 'matrix_v2' ? parsed.personnel.length : parsed.crews.length;

    if (totalCount === 0 || parsed.dayNumbers.length === 0) {
      setErrorMsg(
        'Format spreadsheet tidak dikenali. Pastikan header memuat kolom "Nopol, Nama AMT, Posisi, Roster" diikuti tanggal (mis. 12-01-26) atau format CSV master FT Samarinda.',
      );
      setPreview(null);
      return null;
    }

    const nextPreview: PreviewState = {
      csvText,
      parsed,
      sourceUrl: meta?.sourceUrl,
      sourceLabel: meta?.sourceLabel,
    };
    setErrorMsg('');
    setPreview(nextPreview);
    return nextPreview;
  };

  const handleFetchFromLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setPreview(null);

    const check = normalizeGoogleSheetCsvUrl(sheetUrl);
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/import-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: sheetUrl.trim() }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        csvText?: string;
        error?: string;
        gid?: string | null;
      };

      if (!response.ok || !data.csvText) {
        setErrorMsg(
          data.error ||
            'Gagal mengambil data dari Google Spreadsheet. Pastikan akses berbagi sudah dibuka.',
        );
        return;
      }

      validateParsedRoster(data.csvText, {
        sourceUrl: sheetUrl.trim(),
        sourceLabel: data.gid
          ? `Google Spreadsheet (Sheet #${data.gid})`
          : 'Google Spreadsheet Roster',
      });
    } catch {
      setErrorMsg(
        'Tidak dapat terhubung ke layanan impor server. Periksa koneksi lalu coba lagi, atau gunakan tab Upload CSV.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPastedCsv(reader.result);
        validateParsedRoster(reader.result, {
          sourceLabel: file.name,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleParsePasted = () => {
    if (!pastedCsv.trim()) {
      setErrorMsg('Tempelkan isi CSV atau pilih file terlebih dahulu.');
      return;
    }
    validateParsedRoster(pastedCsv, {
      sourceLabel: 'Impor CSV Manual',
    });
  };

  const handleConfirmApply = () => {
    if (!preview) return;
    onApplyRoster(preview);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spreadsheet-import-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-md bg-slate-100 text-[#0B3B66] shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="spreadsheet-import-title"
                className="text-base font-bold text-slate-900 leading-tight"
              >
                Import Roster by Link Google Spreadsheet
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tarik langsung database roster format <span className="font-mono">Nopol · Nama AMT · Posisi · Roster · Tanggal</span> ke aplikasi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela impor spreadsheet"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('link');
                setErrorMsg('');
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'link'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Link Google Spreadsheet</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('file');
                setErrorMsg('');
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'file'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload File CSV / Tempel Data</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {mode === 'link' ? (
            <form onSubmit={handleFetchFromLink} className="space-y-3">
              <div>
                <label
                  htmlFor="google-sheet-url-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Tautan Google Spreadsheet (tab Roster aktif)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="google-sheet-url-input"
                    type="url"
                    value={sheetUrl}
                    onChange={(e) => {
                      setSheetUrl(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=0"
                    className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B66] hover:bg-[#082D4F] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Menarik Data...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Tarik &amp; Pratinjau</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Live detected Spreadsheet ID / GID indicator */}
                {liveUrlCheck?.ok && (
                  <div className="mt-2 text-[11px] text-slate-600 font-mono bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate">
                      ID: <strong className="text-slate-900">{liveUrlCheck.target.spreadsheetId}</strong>
                    </span>
                    <span className="text-slate-500">
                      Tab GID: <strong className="text-slate-900">{liveUrlCheck.target.gid ?? 'Default (0)'}</strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1">
                <div className="font-semibold text-slate-800">Panduan singkat agar link terbaca:</div>
                <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-600">
                  <li>
                    Di Google Sheets, klik <strong>Bagikan (Share)</strong> → pilih{' '}
                    <strong>Siapa saja yang memiliki link</strong> (Pengakses lihat saja / Viewer).
                  </li>
                  <li>
                    Buka tab bulan roster yang ingin diimpor (mis. Desember), salin URL lengkap termasuk{' '}
                    <span className="font-mono">#gid=...</span> lalu tempel di atas.
                  </li>
                  <li>
                    Mendukung tautan <span className="font-mono">/edit</span>,{' '}
                    <span className="font-mono">/view</span>, <span className="font-mono">/pubhtml</span>, maupun{' '}
                    <span className="font-mono">/export?format=csv</span>.
                  </li>
                </ol>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="paste-csv-textarea"
                  className="text-xs font-medium text-slate-700"
                >
                  Pilih file CSV dari komputer atau tempel langsung isi CSV roster
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Pilih file CSV jadwal roster"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Pilih File .CSV</span>
                </button>
              </div>
              <textarea
                id="paste-csv-textarea"
                rows={5}
                value={pastedCsv}
                onChange={(e) => setPastedCsv(e.target.value)}
                placeholder="Nopol,Nama AMT,Posisi,Roster,12-01-26,12-02-26,..."
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3B66]/30 focus:border-[#0B3B66]"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParsePasted}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B66] hover:bg-[#082D4F] rounded-md cursor-pointer"
                >
                  Validasi &amp; Pratinjau Data
                </button>
              </div>
            </div>
          )}

          {/* Error Alert */}
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Parsed Roster Preview */}
          {preview && (
            <div className="border border-emerald-200 bg-emerald-50/50 rounded-lg p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-emerald-950">
                      Data Roster Valid &amp; Siap Diterapkan
                    </div>
                    <div className="text-[11px] text-emerald-800 mt-0.5">
                      {preview.parsed.title}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-semibold text-emerald-900">
                  {preview.parsed.format === 'matrix_v2' ? 'Format Roster Matrix' : 'Format Roster Legacy'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white border border-emerald-200/80 rounded p-2.5">
                  <div className="text-[11px] text-slate-500">Total Personel AMT</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {preview.parsed.personnel.length}
                  </div>
                </div>
                <div className="bg-white border border-emerald-200/80 rounded p-2.5">
                  <div className="text-[11px] text-slate-500">Total Unit NOPOL</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {preview.parsed.allNopols.length}
                  </div>
                </div>
                <div className="bg-white border border-emerald-200/80 rounded p-2.5">
                  <div className="text-[11px] text-slate-500">Kru Cadangan</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {preview.parsed.cadanganCount}
                  </div>
                </div>
                <div className="bg-white border border-emerald-200/80 rounded p-2.5">
                  <div className="text-[11px] text-slate-500">Jumlah Hari</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {preview.parsed.dayNumbers.length}
                  </div>
                </div>
              </div>

              {/* Sample First 4 Rows */}
              {preview.parsed.personnel.length > 0 && (
                <div className="overflow-x-auto bg-white border border-slate-200 rounded">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-1.5 px-2.5">Nopol</th>
                        <th className="py-1.5 px-2.5">Nama AMT</th>
                        <th className="py-1.5 px-2.5">NIPP</th>
                        <th className="py-1.5 px-2.5">Posisi</th>
                        <th className="py-1.5 px-2.5">Hari 1</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.parsed.personnel.slice(0, 4).map((p) => (
                        <tr key={`${p.no}-${p.name}`}>
                          <td className="py-1.5 px-2.5 font-mono font-semibold text-slate-900">
                            {p.nopol}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-800">{p.name}</td>
                          <td className="py-1.5 px-2.5 font-mono text-slate-500">
                            {p.nipp || '-'}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-700">{p.posisi}</td>
                          <td className="py-1.5 px-2.5 font-mono text-slate-700">
                            {p.dailyStatus[0] || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!preview}
            onClick={handleConfirmApply}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B66] hover:bg-[#082D4F] disabled:opacity-40 rounded-md transition-colors cursor-pointer"
          >
            Terapkan ke Database Roster
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  OutputRenderOptions,
  renderScheduleToCanvas,
  triggerJpgDownload,
} from '../utils/outputJpgRenderer';
import { formatWhatsAppSummary } from '../utils/scheduleEngine';
import { DailySchedulePlan, DashboardMetrics } from '../utils/types';

interface OutputPreviewViewProps {
  plan: DailySchedulePlan;
  metrics: DashboardMetrics;
  onUpdateDocumentTitle: (newTitle: string) => void;
}

export function OutputPreviewView({
  plan,
  metrics,
  onUpdateDocumentTitle,
}: OutputPreviewViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showReplacementTag, setShowReplacementTag] = useState(false);
  const [includeExtendedSummary, setIncludeExtendedSummary] = useState(true);
  const [downloadMessage, setDownloadMessage] = useState('');
  const [copiedWa, setCopiedWa] = useState(false);

  const renderOptions: OutputRenderOptions = {
    showReplacementTag,
    includeExtendedSummary,
  };

  useEffect(() => {
    if (canvasRef.current) {
      renderScheduleToCanvas(canvasRef.current, plan, renderOptions);
    }
  }, [plan, showReplacementTag, includeExtendedSummary]);

  const handleDownload = () => {
    triggerJpgDownload(plan, renderOptions);
    setDownloadMessage(
      `File Output_Jadwal_AMT_FT_Samarinda_${plan.targetDate}.jpg berhasil dibuat dan diunduh.`,
    );
  };

  const handleCopyWhatsApp = async () => {
    const summary = formatWhatsAppSummary(plan, metrics);
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2500);
    } catch {
      setDownloadMessage('Gagal menyalin ke clipboard browser.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Export Toolbar */}
      <section
        aria-label="Pengaturan Ekspor Output.JPG"
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5">
          <div className="flex-1 max-w-xl">
            <label
              htmlFor="output-doc-title"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Judul Header Output.JPG
            </label>
            <input
              id="output-doc-title"
              type="text"
              value={plan.documentTitle}
              onChange={(e) => onUpdateDocumentTitle(e.target.value)}
              className="w-full h-11 px-3.5 text-xs sm:text-sm font-semibold bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B3D6B]/20 focus:border-[#0B3D6B]"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="h-11 px-3.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedWa ? (
                <>
                  <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" />
                  <span>Salin WA</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="h-11 px-4 text-xs sm:text-sm font-semibold text-white bg-[#0B3D6B] hover:bg-[#092F54] rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download Output.JPG</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-5">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer min-h-[32px]">
              <input
                type="checkbox"
                checked={showReplacementTag}
                onChange={(e) => setShowReplacementTag(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0B3D6B] focus:ring-[#0B3D6B]"
              />
              <span>Tampilkan label &ldquo;(PENGGANTI)&rdquo; pada AMT Pengganti</span>
            </label>

            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer min-h-[32px]">
              <input
                type="checkbox"
                checked={includeExtendedSummary}
                onChange={(e) => setIncludeExtendedSummary(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0B3D6B] focus:ring-[#0B3D6B]"
              />
              <span>Sertakan total RAE &amp; Absensi di kotak ringkasan</span>
            </label>
          </div>

          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
            Resolusi 2160px · JPEG 95% · {plan.rows.length} baris
          </div>
        </div>

        {downloadMessage && (
          <div
            role="status"
            className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5"
          >
            {downloadMessage}
          </div>
        )}
      </section>

      {/* High-Resolution Canvas Sheet Preview */}
      <section
        aria-label="Pratinjau Lembar Jadwal Plan Kerja Output.JPG"
        className="bg-slate-200/70 border border-slate-300 rounded-xl p-2 sm:p-5 overflow-x-auto"
      >
        <div className="bg-white shadow-sm border border-slate-300 mx-auto max-w-[1200px]">
          <canvas
            ref={canvasRef}
            data-testid="output-jpg-canvas"
            aria-label={`Pratinjau Output JPG ${plan.documentTitle}`}
            className="w-full h-auto block"
          />
        </div>
      </section>
    </div>
  );
}

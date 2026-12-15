import { computeDashboardMetrics, getEffectiveCrewName } from './scheduleEngine';
import {
  AttendanceStatus,
  DailySchedulePlan,
  FleetAssignmentType,
  ScheduleRow,
  ShiftCategory,
} from './types';

export interface OutputRenderOptions {
  showReplacementTag: boolean;
  includeExtendedSummary: boolean;
}

const CANVAS_WIDTH = 2160;
const HEADER_HEIGHT = 114;
const TABLE_HEADER_HEIGHT = 38;
const ROW_HEIGHT = 34;
const FOOTER_PADDING = 28;

const COLS = [
  { key: 'no', label: 'NO', width: 64 },
  { key: 'jam', label: 'JAM', width: 92 },
  { key: 'amt1', label: 'NAMA AMT 1', width: 676 },
  { key: 'amt2', label: 'NAMA AMT 2', width: 676 },
  { key: 'nopol', label: 'NOPOL', width: 186 },
  { key: 'ket', label: 'KETERANGAN', width: 466 },
] as const;

function drawElnusaPetrofinLogo(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);

  // Stylized olive-green "P" mark
  ctx.strokeStyle = '#9BB84A';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer stem & loop
  ctx.beginPath();
  ctx.moveTo(96, 60);
  ctx.lineTo(106, 16);
  ctx.lineTo(148, 16);
  ctx.bezierCurveTo(166, 16, 166, 46, 144, 46);
  ctx.lineTo(116, 46);
  ctx.stroke();

  // Inner accent line
  ctx.strokeStyle = '#B7CF6B';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(114, 58);
  ctx.lineTo(120, 30);
  ctx.lineTo(140, 30);
  ctx.stroke();

  // Red brand text "elnusa petrofin"
  ctx.fillStyle = '#D9232E';
  ctx.font = 'bold 28px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('elnusa petrofin', 130, 68);

  ctx.restore();
}

function drawPertaminaLogo(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);

  // Red top parallelogram
  ctx.fillStyle = '#E11B22';
  ctx.beginPath();
  ctx.moveTo(46, 14);
  ctx.lineTo(80, 14);
  ctx.lineTo(68, 38);
  ctx.lineTo(34, 38);
  ctx.closePath();
  ctx.fill();

  // Green middle-right parallelogram
  ctx.fillStyle = '#6DB33F';
  ctx.beginPath();
  ctx.moveTo(32, 43);
  ctx.lineTo(74, 43);
  ctx.lineTo(62, 67);
  ctx.lineTo(20, 67);
  ctx.closePath();
  ctx.fill();

  // Blue bottom-left parallelogram
  ctx.fillStyle = '#006CB7';
  ctx.beginPath();
  ctx.moveTo(16, 43);
  ctx.lineTo(36, 43);
  ctx.lineTo(18, 84);
  ctx.lineTo(-2, 84);
  ctx.closePath();
  ctx.fill();

  // Bold black PERTAMINA text
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('PERTAMINA', 88, 56);

  ctx.restore();
}

function getRowFillColor(row: ScheduleRow): {
  jamBg: string;
  crewBg: string;
  nopolBg: string;
} {
  if (row.fleetAssignment === FleetAssignmentType.MAINTENANCE) {
    return {
      jamBg: '#FFFFFF',
      crewBg: '#FFFFFF',
      nopolBg: '#D9D9D9',
    };
  }

  const ket = row.keterangan.toUpperCase();
  const isMelakOrPrioritasOnly =
    ket.startsWith('MT MELAK') ||
    ket.startsWith('MT TURBO') ||
    ket === 'MT PRIORITAS LUAR KOTA' ||
    ket === 'SAMBUT MT MELAK';

  if (row.shiftCategory === ShiftCategory.SHIFT_2 || row.jam === '07:30') {
    return {
      jamBg: '#FCE4D6',
      crewBg: '#FCE4D6',
      nopolBg: '#E2EFDA',
    };
  }

  if (row.shiftCategory === ShiftCategory.NO_SHIFT || row.jam === '05:00') {
    return {
      jamBg: '#FFF2CC',
      crewBg: '#FFFFFF',
      nopolBg: '#E2EFDA',
    };
  }

  if (isMelakOrPrioritasOnly) {
    return {
      jamBg: '#FFFFFF',
      crewBg: '#FFFFFF',
      nopolBg: '#E2EFDA',
    };
  }

  // Shift 1 (03:30)
  return {
    jamBg: '#DDEBF7',
    crewBg: '#DDEBF7',
    nopolBg: '#E2EFDA',
  };
}

function drawCrewCellText(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  maxWidth: number,
  name: string,
  nipp: string,
  isUnresolvedAbsence: boolean,
): void {
  if (isUnresolvedAbsence) {
    ctx.fillStyle = '#B91C1C';
    ctx.font = 'bold 17px "Times New Roman", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${name} [BELUM ADA PENGGANTI]`, centerX, centerY, maxWidth - 16);
    return;
  }

  if (!name) return;

  const nippSuffix = nipp ? ` [${nipp}]` : '';
  ctx.textBaseline = 'middle';

  // Measure combined width to center bold name + regular [NIPP] accurately
  ctx.font = 'bold 19px "Times New Roman", Georgia, serif';
  const nameWidth = ctx.measureText(name).width;
  ctx.font = '19px "Times New Roman", Georgia, serif';
  const nippWidth = nippSuffix ? ctx.measureText(nippSuffix).width : 0;

  const totalWidth = nameWidth + nippWidth;
  const available = maxWidth - 16;

  if (totalWidth <= available) {
    const startX = centerX - totalWidth / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 19px "Times New Roman", Georgia, serif';
    ctx.fillText(name, startX, centerY);

    if (nippSuffix) {
      ctx.font = '19px "Times New Roman", Georgia, serif';
      ctx.fillText(nippSuffix, startX + nameWidth, centerY);
    }
  } else {
    // Condensed fit if text is very long
    ctx.textAlign = 'center';
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 17px "Times New Roman", Georgia, serif';
    ctx.fillText(`${name}${nippSuffix}`, centerX, centerY, available);
  }
}

export function renderScheduleToCanvas(
  canvas: HTMLCanvasElement,
  plan: DailySchedulePlan,
  options: OutputRenderOptions = { showReplacementTag: false, includeExtendedSummary: true },
): void {
  const metrics = computeDashboardMetrics(plan);
  const summaryLines: string[] = [
    `AMT 1 : ${metrics.outputSummary.amt1}`,
    `AMT 2 : ${metrics.outputSummary.amt2}`,
    `AMT SHIFT 1 : ${metrics.outputSummary.amtShift1}`,
    `AMT SHIFT 2 : ${metrics.outputSummary.amtShift2}`,
    `AMT RAE SHIFT 1 : ${metrics.outputSummary.amtRaeShift1}`,
    `AMT RAE SHIFT 2 : ${metrics.outputSummary.amtRaeShift2}`,
    `AMT NO SHIFT : ${metrics.outputSummary.amtNoShift}`,
  ];

  const extendedLines: string[] = options.includeExtendedSummary
    ? [
        `RAE BALIKPAPAN : ${metrics.totalMobilRaeBalikpapan}`,
        `RAE BERAU : ${metrics.totalMobilRaeBerau}`,
        `MOBIL OPERASIONAL : ${metrics.totalMobilOperasional}`,
        `AWAK I SAKIT / IZIN : ${metrics.awak1Sakit} / ${metrics.awak1Izin}`,
        `AWAK II SAKIT / IZIN : ${metrics.awak2Sakit} / ${metrics.awak2Izin}`,
      ]
    : [];

  const summaryRowCount = summaryLines.length + (extendedLines.length > 0 ? extendedLines.length + 1 : 0);
  const summaryBoxHeight = summaryRowCount * 30 + 24;

  const totalHeight =
    HEADER_HEIGHT +
    TABLE_HEADER_HEIGHT +
    plan.rows.length * ROW_HEIGHT +
    summaryBoxHeight +
    FOOTER_PADDING;

  canvas.width = CANVAS_WIDTH;
  canvas.height = totalHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Pure white sheet background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalHeight);

  // Header Logos
  drawElnusaPetrofinLogo(ctx, 72, 10);
  drawPertaminaLogo(ctx, CANVAS_WIDTH - 392, 10);

  // Header Titles (Centered Bold Serif, identical to official FT Samarinda document)
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px "Times New Roman", Georgia, serif';
  ctx.fillText(plan.documentTitle.toUpperCase(), CANVAS_WIDTH / 2, 36);
  ctx.font = 'bold 32px "Times New Roman", Georgia, serif';
  ctx.fillText('PT. ELNUSA PETROFIN FT SAMARINDA', CANVAS_WIDTH / 2, 78);

  // Compute column X offsets
  const colX: number[] = [];
  let cursorX = 0;
  for (const col of COLS) {
    colX.push(cursorX);
    cursorX += col.width;
  }

  // Table Header
  const tableTop = HEADER_HEIGHT;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, tableTop, CANVAS_WIDTH, TABLE_HEADER_HEIGHT);

  ctx.strokeStyle = '#333333';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, tableTop);
  ctx.lineTo(CANVAS_WIDTH, tableTop);
  ctx.moveTo(0, tableTop + TABLE_HEADER_HEIGHT);
  ctx.lineTo(CANVAS_WIDTH, tableTop + TABLE_HEADER_HEIGHT);
  ctx.stroke();

  ctx.fillStyle = '#111111';
  ctx.font = 'bold 21px "Times New Roman", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  COLS.forEach((col, idx) => {
    const x = colX[idx];
    ctx.fillText(col.label, x + col.width / 2, tableTop + TABLE_HEADER_HEIGHT / 2 + 1);
  });

  // Order operational rows first and MT Maintenance rows at the bottom (matching official sheet)
  const orderedRows = [
    ...plan.rows.filter((r) => r.fleetAssignment !== FleetAssignmentType.MAINTENANCE),
    ...plan.rows.filter((r) => r.fleetAssignment === FleetAssignmentType.MAINTENANCE),
  ];

  // Table Data Rows
  orderedRows.forEach((row, rowIndex) => {
    const y = tableTop + TABLE_HEADER_HEIGHT + rowIndex * ROW_HEIGHT;
    const centerY = y + ROW_HEIGHT / 2 + 1;
    const fills = getRowFillColor(row);

    // Cell fills
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(colX[0], y, COLS[0].width, ROW_HEIGHT);

    ctx.fillStyle = fills.jamBg;
    ctx.fillRect(colX[1], y, COLS[1].width, ROW_HEIGHT);

    ctx.fillStyle = fills.crewBg;
    ctx.fillRect(colX[2], y, COLS[2].width, ROW_HEIGHT);
    ctx.fillRect(colX[3], y, COLS[3].width, ROW_HEIGHT);

    ctx.fillStyle = fills.nopolBg;
    ctx.fillRect(colX[4], y, COLS[4].width, ROW_HEIGHT);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(colX[5], y, COLS[5].width, ROW_HEIGHT);

    // Row horizontal hairline border
    ctx.strokeStyle = '#555555';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + ROW_HEIGHT);
    ctx.lineTo(CANVAS_WIDTH, y + ROW_HEIGHT);
    ctx.stroke();

    // NO (sequential in final rendered sheet)
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 19px "Times New Roman", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(rowIndex + 1), colX[0] + COLS[0].width / 2, centerY);

    // JAM
    if (row.jam) {
      ctx.fillStyle = '#111111';
      ctx.font = 'bold 19px "Times New Roman", Georgia, serif';
      ctx.fillText(row.jam, colX[1] + COLS[1].width / 2, centerY);
    }

    // NAMA AMT 1 & NAMA AMT 2
    if (row.fleetAssignment !== FleetAssignmentType.MAINTENANCE) {
      const eff1 = getEffectiveCrewName(row.awak1, options.showReplacementTag);
      const unresolved1 =
        (row.awak1.status === AttendanceStatus.SAKIT || row.awak1.status === AttendanceStatus.IZIN) &&
        !row.awak1.replacementName.trim();
      drawCrewCellText(
        ctx,
        colX[2] + COLS[2].width / 2,
        centerY,
        COLS[2].width,
        eff1.name,
        eff1.nipp,
        unresolved1,
      );

      const eff2 = getEffectiveCrewName(row.awak2, options.showReplacementTag);
      const unresolved2 =
        (row.awak2.status === AttendanceStatus.SAKIT || row.awak2.status === AttendanceStatus.IZIN) &&
        !row.awak2.replacementName.trim();
      drawCrewCellText(
        ctx,
        colX[3] + COLS[3].width / 2,
        centerY,
        COLS[3].width,
        eff2.name,
        eff2.nipp,
        unresolved2,
      );
    }

    // NOPOL
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 20px "Times New Roman", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.nopol, colX[4] + COLS[4].width / 2, centerY, COLS[4].width - 12);

    // KETERANGAN (Bold Red, matching reference)
    if (row.keterangan) {
      ctx.fillStyle = '#E00000';
      ctx.font = 'bold 20px "Times New Roman", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.keterangan, colX[5] + COLS[5].width / 2, centerY, COLS[5].width - 16);
    }
  });

  // Vertical column borders through full table
  const tableBottom = tableTop + TABLE_HEADER_HEIGHT + plan.rows.length * ROW_HEIGHT;
  ctx.strokeStyle = '#444444';
  ctx.lineWidth = 1;
  for (let i = 0; i <= COLS.length; i++) {
    const x = i === COLS.length ? CANVAS_WIDTH - 1 : colX[i];
    ctx.beginPath();
    ctx.moveTo(x, tableTop);
    ctx.lineTo(x, tableBottom);
    ctx.stroke();
  }

  // Light spreadsheet gridlines below the table on the left side (like Excel sheet reference)
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 1;
  for (let y = tableBottom + 30; y < totalHeight - 10; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(colX[5], y);
    ctx.stroke();
  }
  for (let i = 1; i < COLS.length; i++) {
    ctx.beginPath();
    ctx.moveTo(colX[i], tableBottom);
    ctx.lineTo(colX[i], totalHeight);
    ctx.stroke();
  }

  // Bottom-right bordered Summary Box (aligned with KETERANGAN column)
  const boxX = colX[5];
  const boxY = tableBottom;
  const boxW = COLS[5].width - 1;
  const boxH = summaryBoxHeight;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(boxX, boxY, boxW, boxH);

  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = '#111111';
  ctx.font = 'bold 21px "Times New Roman", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  let lineY = boxY + 24;
  for (const line of summaryLines) {
    ctx.fillText(line, boxX + 14, lineY);
    lineY += 30;
  }

  if (extendedLines.length > 0) {
    ctx.strokeStyle = '#999999';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(boxX + 10, lineY - 12);
    ctx.lineTo(boxX + boxW - 10, lineY - 12);
    ctx.stroke();

    lineY += 8;
    ctx.font = 'bold 19px "Times New Roman", Georgia, serif';
    ctx.fillStyle = '#0B3B66';
    for (const line of extendedLines) {
      ctx.fillText(line, boxX + 14, lineY);
      lineY += 30;
    }
  }
}

export function exportScheduleAsJpgDataUrl(
  plan: DailySchedulePlan,
  options: OutputRenderOptions = { showReplacementTag: false, includeExtendedSummary: true },
): string {
  const canvas = document.createElement('canvas');
  renderScheduleToCanvas(canvas, plan, options);
  return canvas.toDataURL('image/jpeg', 0.95);
}

export function triggerJpgDownload(
  plan: DailySchedulePlan,
  options: OutputRenderOptions = { showReplacementTag: false, includeExtendedSummary: true },
): string {
  const dataUrl = exportScheduleAsJpgDataUrl(plan, options);
  const link = document.createElement('a');
  const safeDate = plan.targetDate.replace(/[^0-9-]/g, '') || 'H-1';
  link.download = `Output_Jadwal_AMT_FT_Samarinda_${safeDate}.jpg`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}

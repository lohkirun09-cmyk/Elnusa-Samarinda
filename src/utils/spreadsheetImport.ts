/**
 * Pure URL validation & Google Sheets CSV export normalization utilities.
 * Shared between client UI (live link preview/validation) and Express server (/api/import-sheet)
 * to enforce strict hostname allowlists and SSRF protection.
 */

export interface NormalizedGoogleSheetTarget {
  spreadsheetId: string;
  gid: string | null;
  exportUrl: string;
  originalUrl: string;
  isPublishedLink: boolean;
}

export interface SheetUrlValidationResult {
  ok: true;
  target: NormalizedGoogleSheetTarget;
}

export interface SheetUrlValidationError {
  ok: false;
  error: string;
}

const ALLOWED_INPUT_HOST = 'docs.google.com';
const SPREADSHEET_ID_PATTERN = /^[a-zA-Z0-9_-]{16,120}$/;
const PUBLISHED_ID_PATTERN = /^2PACX-[a-zA-Z0-9_-]{20,160}$/;
const GID_PATTERN = /^\d{1,20}$/;

/**
 * Validates whether a redirect destination hostname is strictly an official
 * Google Sheets / Google User Content download host.
 */
export function isAllowedGoogleRedirectHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (host === 'docs.google.com') return true;
  if (host.endsWith('.googleusercontent.com') && host.length > '.googleusercontent.com'.length) {
    // Reject suspicious control characters or empty labels
    return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.googleusercontent\.com$/.test(host);
  }
  return false;
}

/**
 * Checks whether a redirect host indicates Google Sign-In (private spreadsheet).
 */
export function isGoogleLoginHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === 'accounts.google.com' || host.endsWith('.accounts.google.com');
}

function extractGid(url: URL): string | null {
  const fromQuery = url.searchParams.get('gid');
  if (fromQuery && GID_PATTERN.test(fromQuery.trim())) {
    return fromQuery.trim();
  }
  const hashMatch = url.hash.match(/gid=(\d{1,20})/i);
  if (hashMatch && GID_PATTERN.test(hashMatch[1])) {
    return hashMatch[1];
  }
  return null;
}

/**
 * Validates a user-supplied Google Sheets link and converts it into a direct CSV export URL.
 * Supports:
 * - https://docs.google.com/spreadsheets/d/{ID}/edit#gid={GID}
 * - https://docs.google.com/spreadsheets/d/{ID}/view?gid={GID}
 * - https://docs.google.com/spreadsheets/d/{ID}/export?format=csv&gid={GID}
 * - https://docs.google.com/spreadsheets/d/{ID}/gviz/tq?tqx=out:csv&gid={GID}
 * - https://docs.google.com/spreadsheets/d/e/{2PACX-ID}/pubhtml?gid={GID}
 * - https://docs.google.com/spreadsheets/d/e/{2PACX-ID}/pub?output=csv&gid={GID}
 */
export function normalizeGoogleSheetCsvUrl(
  rawUrl: string,
): SheetUrlValidationResult | SheetUrlValidationError {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Masukkan link Google Spreadsheet terlebih dahulu.',
    };
  }

  if (trimmed.length > 2048) {
    return {
      ok: false,
      error: 'Link terlalu panjang. Pastikan Anda menyalin tautan Google Spreadsheet yang valid.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Format tautan tidak valid. Pastikan diawali dengan https://docs.google.com/spreadsheets/...',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Tautan harus menggunakan protokol aman HTTPS (https://docs.google.com/...).',
    };
  }

  if (parsed.username || parsed.password || parsed.port) {
    return {
      ok: false,
      error: 'Format tautan Google Spreadsheet tidak diizinkan.',
    };
  }

  if (parsed.hostname.toLowerCase() !== ALLOWED_INPUT_HOST) {
    return {
      ok: false,
      error: 'Hanya tautan resmi Google Spreadsheet (docs.google.com) yang didukung.',
    };
  }

  const pathname = parsed.pathname;
  const gid = extractGid(parsed);

  // Case 1: Published web spreadsheet (/spreadsheets/d/e/2PACX-.../pubhtml or /pub)
  const pubMatch = pathname.match(/^\/spreadsheets\/d\/e\/([^/]+)(?:\/.*)?$/);
  if (pubMatch) {
    const pubId = pubMatch[1];
    if (!PUBLISHED_ID_PATTERN.test(pubId)) {
      return {
        ok: false,
        error: 'ID publikasi Google Spreadsheet tidak valid.',
      };
    }
    const params = new URLSearchParams();
    params.set('output', 'csv');
    if (gid) {
      params.set('gid', gid);
      params.set('single', 'true');
    }
    return {
      ok: true,
      target: {
        spreadsheetId: pubId,
        gid,
        exportUrl: `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?${params.toString()}`,
        originalUrl: trimmed,
        isPublishedLink: true,
      },
    };
  }

  // Case 2: Standard spreadsheet (/spreadsheets/d/{ID}/...)
  const stdMatch = pathname.match(/^\/spreadsheets\/d\/([^/]+)(?:\/.*)?$/);
  if (stdMatch) {
    const spreadsheetId = stdMatch[1];
    if (!SPREADSHEET_ID_PATTERN.test(spreadsheetId)) {
      return {
        ok: false,
        error: 'ID Google Spreadsheet tidak valid. Salin ulang tautan dari bilah alamat browser.',
      };
    }
    const params = new URLSearchParams();
    params.set('format', 'csv');
    if (gid) {
      params.set('gid', gid);
    }
    return {
      ok: true,
      target: {
        spreadsheetId,
        gid,
        exportUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?${params.toString()}`,
        originalUrl: trimmed,
        isPublishedLink: false,
      },
    };
  }

  return {
    ok: false,
    error: 'Tautan tidak mengarah ke dokumen Google Spreadsheet (/spreadsheets/d/...).',
  };
}

/**
 * Sanity-checks whether fetched text looks like an HTML error/login page rather than CSV roster data.
 */
export function looksLikeHtmlDocument(text: string): boolean {
  const sample = text.trimStart().slice(0, 300).toLowerCase();
  return (
    sample.startsWith('<!doctype html') ||
    sample.startsWith('<html') ||
    sample.includes('<head>') ||
    sample.includes('accounts.google.com/servicelogin')
  );
}

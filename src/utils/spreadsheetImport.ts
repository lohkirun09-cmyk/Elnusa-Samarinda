/**
 * Pure URL validation, Google Sheets CSV export normalization, and resilient
 * dual-path (server proxy + direct CORS gviz fallback) fetching utilities.
 * Shared between client UI and Express server (/api/import-sheet).
 */

export interface NormalizedGoogleSheetTarget {
  spreadsheetId: string;
  gid: string | null;
  exportUrl: string;
  gvizCsvUrl: string;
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

export interface ClientSheetFetchSuccess {
  ok: true;
  csvText: string;
  spreadsheetId: string;
  gid: string | null;
  sourceMethod: 'server-proxy' | 'browser-direct';
}

export interface ClientSheetFetchFailure {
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
 * Validates a user-supplied Google Sheets link and converts it into direct CSV export URLs.
 * Supports:
 * - https://docs.google.com/spreadsheets/d/{ID}/edit#gid={GID}
 * - https://docs.google.com/spreadsheets/u/0/d/{ID}/edit#gid={GID}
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

  // Case 1: Published web spreadsheet (/spreadsheets/(u/0/)?d/e/2PACX-.../pubhtml or /pub)
  const pubMatch = pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/e\/([^/]+)(?:\/.*)?$/);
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
    const pubCsvUrl = `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?${params.toString()}`;
    return {
      ok: true,
      target: {
        spreadsheetId: pubId,
        gid,
        exportUrl: pubCsvUrl,
        gvizCsvUrl: pubCsvUrl,
        originalUrl: trimmed,
        isPublishedLink: true,
      },
    };
  }

  // Case 2: Standard spreadsheet (/spreadsheets/(u/0/)?d/{ID}/...)
  const stdMatch = pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([^/]+)(?:\/.*)?$/);
  if (stdMatch) {
    const spreadsheetId = stdMatch[1];
    if (!SPREADSHEET_ID_PATTERN.test(spreadsheetId)) {
      return {
        ok: false,
        error: 'ID Google Spreadsheet tidak valid. Salin ulang tautan dari bilah alamat browser.',
      };
    }
    const exportParams = new URLSearchParams();
    exportParams.set('format', 'csv');
    if (gid) {
      exportParams.set('gid', gid);
    }

    const gvizParams = new URLSearchParams();
    gvizParams.set('tqx', 'out:csv');
    if (gid) {
      gvizParams.set('gid', gid);
    }

    return {
      ok: true,
      target: {
        spreadsheetId,
        gid,
        exportUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?${exportParams.toString()}`,
        gvizCsvUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?${gvizParams.toString()}`,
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

/**
 * Resilient browser-side Google Sheet CSV fetcher:
 * 1. Tries the server proxy POST /api/import-sheet (returns full /export?format=csv).
 * 2. If the proxy is unavailable, returns non-JSON HTML (e.g. static SPA hosting),
 *    or encounters a transient error, automatically falls back to Google Sheets'
 *    CORS-enabled /gviz/tq?tqx=out:csv endpoint directly from the browser.
 */
export async function fetchGoogleSheetCsvFromBrowser(
  rawUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ClientSheetFetchSuccess | ClientSheetFetchFailure> {
  const validation = normalizeGoogleSheetCsvUrl(rawUrl);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const { target } = validation;
  let serverErrorMessage = '';

  // Attempt 1: Server-side proxy (/api/import-sheet)
  try {
    const proxyRes = await fetchImpl('/api/import-sheet', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ url: target.originalUrl }),
    });

    const contentType = (proxyRes.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const data = (await proxyRes.json().catch(() => null)) as {
        csvText?: string;
        error?: string;
        spreadsheetId?: string;
        gid?: string | null;
      } | null;

      if (proxyRes.ok && data && typeof data.csvText === 'string' && data.csvText.trim()) {
        return {
          ok: true,
          csvText: data.csvText,
          spreadsheetId: data.spreadsheetId || target.spreadsheetId,
          gid: data.gid ?? target.gid,
          sourceMethod: 'server-proxy',
        };
      }

      if (data?.error) {
        serverErrorMessage = data.error;
        // Hard validation error (400) does not need direct retry
        if (proxyRes.status === 400) {
          return { ok: false, error: data.error };
        }
      }
    }
  } catch {
    // Server proxy unreachable (e.g. static/preview deployment) -> proceed to direct CORS fallback
  }

  // Attempt 2: Direct CORS fetch via Google Sheets Visualization CSV endpoint (/gviz/tq?tqx=out:csv)
  try {
    const directRes = await fetchImpl(target.gvizCsvUrl, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      headers: {
        Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.1',
      },
    });

    if (directRes.ok) {
      const csvText = await directRes.text();
      if (csvText.trim() && !looksLikeHtmlDocument(csvText)) {
        return {
          ok: true,
          csvText,
          spreadsheetId: target.spreadsheetId,
          gid: target.gid,
          sourceMethod: 'browser-direct',
        };
      }
      return {
        ok: false,
        error:
          serverErrorMessage ||
          'Spreadsheet masih bersifat privat. Ubah akses berbagi di Google Sheets menjadi "Siapa saja yang memiliki link" (Viewer) lalu coba lagi.',
      };
    }

    if (directRes.status === 401 || directRes.status === 403) {
      return {
        ok: false,
        error:
          'Akses ke Google Spreadsheet ditolak. Pastikan pengaturan berbagi disetel ke "Siapa saja yang memiliki link" (Viewer).',
      };
    }

    if (directRes.status === 404) {
      return {
        ok: false,
        error: 'Dokumen Google Spreadsheet tidak ditemukan. Periksa kembali tautan yang Anda salin.',
      };
    }
  } catch {
    // Direct CORS fetch blocked (often happens when a private sheet redirects to accounts.google.com)
  }

  return {
    ok: false,
    error:
      serverErrorMessage ||
      'Gagal mengambil data dari Google Spreadsheet. Pastikan pengaturan berbagi disetel ke "Siapa saja yang memiliki link" (Viewer), atau unduh sebagai .CSV lalu unggah di tab sebelah.',
  };
}

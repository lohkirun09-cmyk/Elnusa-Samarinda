import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isAllowedGoogleRedirectHost,
  isGoogleLoginHost,
  looksLikeHtmlDocument,
  normalizeGoogleSheetCsvUrl,
} from './src/utils/spreadsheetImport.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 12_000;
const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5 MB cap

interface FetchSheetOutcome {
  ok: true;
  csvText: string;
  byteLength: number;
}

interface FetchSheetFailure {
  ok: false;
  status: number;
  error: string;
}

async function readResponseWithLimit(
  response: Response,
  maxBytes: number,
): Promise<{ ok: true; text: string; byteLength: number } | { ok: false; error: string }> {
  const declaredLen = Number(response.headers.get('content-length') || '0');
  if (!Number.isNaN(declaredLen) && declaredLen > maxBytes) {
    return {
      ok: false,
      error: 'Ukuran file spreadsheet melebihi batas maksimum 5 MB.',
    };
  }

  if (!response.body) {
    const text = await response.text();
    const byteLength = Buffer.byteLength(text, 'utf8');
    if (byteLength > maxBytes) {
      return {
        ok: false,
        error: 'Ukuran file spreadsheet melebihi batas maksimum 5 MB.',
      };
    }
    return { ok: true, text, byteLength };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          return {
            ok: false,
            error: 'Ukuran file spreadsheet melebihi batas maksimum 5 MB.',
          };
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return {
    ok: true,
    text: combined.toString('utf8'),
    byteLength: totalBytes,
  };
}

async function fetchGoogleSheetCsvSafely(
  initialExportUrl: string,
): Promise<FetchSheetOutcome | FetchSheetFailure> {
  let currentUrl = initialExportUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response;
    try {
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          'User-Agent': 'FTSamarindaRosterSync/1.0',
          Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.1',
        },
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        error: isTimeout
          ? 'Permintaan ke Google Sheets melebihi batas waktu. Coba lagi beberapa saat.'
          : 'Gagal terhubung ke server Google Sheets. Periksa koneksi atau gunakan unggah file CSV.',
      };
    }

    // Handle 3xx redirects with strict hostname verification
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return {
          ok: false,
          status: 502,
          error: 'Google Sheets mengembalikan pengalihan tanpa tujuan.',
        };
      }

      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        return {
          ok: false,
          status: 403,
          error: 'Tujuan pengalihan tautan tidak valid.',
        };
      }

      if (isGoogleLoginHost(nextUrl.hostname)) {
        return {
          ok: false,
          status: 403,
          error:
            'Spreadsheet masih bersifat privat. Ubah izin berbagi di Google Sheets menjadi "Siapa saja yang memiliki link" (Pengakses lihat saja / Viewer) lalu coba lagi.',
        };
      }

      if (nextUrl.protocol !== 'https:' || !isAllowedGoogleRedirectHost(nextUrl.hostname)) {
        return {
          ok: false,
          status: 403,
          error: 'Pengalihan tautan diblokir karena bukan berasal dari domain resmi Google Sheets.',
        };
      }

      currentUrl = nextUrl.toString();
      continue;
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        status: 403,
        error:
          'Akses ke Google Spreadsheet ditolak. Pastikan pengaturan berbagi disetel ke "Siapa saja yang memiliki link" (Viewer).',
      };
    }

    if (response.status === 404) {
      return {
        ok: false,
        status: 404,
        error: 'Dokumen Google Spreadsheet tidak ditemukan. Periksa kembali tautan yang Anda salin.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 502,
        error: `Google Sheets mengembalikan status HTTP ${response.status}. Coba periksa tautan atau ekspor CSV secara manual.`,
      };
    }

    const bodyResult = await readResponseWithLimit(response, MAX_CSV_BYTES);
    if (!bodyResult.ok) {
      return { ok: false, status: 413, error: bodyResult.error };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || looksLikeHtmlDocument(bodyResult.text)) {
      return {
        ok: false,
        status: 403,
        error:
          'Tautan mengembalikan halaman HTML/login, bukan data CSV. Pastikan Google Sheets dibagikan publik ("Siapa saja yang memiliki link" → Viewer) atau gunakan "Publikasikan ke web" (CSV).',
      };
    }

    if (!bodyResult.text.trim()) {
      return {
        ok: false,
        status: 422,
        error: 'Sheet yang dipilih kosong atau tidak memiliki baris data.',
      };
    }

    return {
      ok: true,
      csvText: bodyResult.text,
      byteLength: bodyResult.byteLength,
    };
  }

  return {
    ok: false,
    status: 502,
    error: 'Terlalu banyak pengalihan saat mengambil data dari Google Sheets.',
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/import-sheet', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const validation = normalizeGoogleSheetCsvUrl(rawUrl);

    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    let outcome = await fetchGoogleSheetCsvSafely(validation.target.exportUrl);
    if (
      !outcome.ok &&
      validation.target.gvizCsvUrl !== validation.target.exportUrl &&
      outcome.status !== 404
    ) {
      const gvizOutcome = await fetchGoogleSheetCsvSafely(validation.target.gvizCsvUrl);
      if (gvizOutcome.ok) {
        outcome = gvizOutcome;
      }
    }
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json({
      csvText: outcome.csvText,
      spreadsheetId: validation.target.spreadsheetId,
      gid: validation.target.gid,
      exportUrl: validation.target.exportUrl,
      byteLength: outcome.byteLength,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`FT Samarinda server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

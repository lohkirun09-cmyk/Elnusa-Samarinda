import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fetchGoogleSheetCsvFromBrowser,
  isAllowedGoogleRedirectHost,
  isGoogleLoginHost,
  looksLikeHtmlDocument,
  normalizeGoogleSheetCsvUrl,
} from './spreadsheetImport';

test('normalizeGoogleSheetCsvUrl converts standard /edit, /u/0/d/, /view, /export, and /gviz links preserving gid', () => {
  const editUrl =
    'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit?usp=sharing#gid=18492011';
  const res1 = normalizeGoogleSheetCsvUrl(editUrl);
  assert.equal(res1.ok, true);
  if (res1.ok) {
    assert.equal(res1.target.spreadsheetId, '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789');
    assert.equal(res1.target.gid, '18492011');
    assert.equal(
      res1.target.exportUrl,
      'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/export?format=csv&gid=18492011',
    );
    assert.equal(
      res1.target.gvizCsvUrl,
      'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/gviz/tq?tqx=out%3Acsv&gid=18492011',
    );
    assert.equal(res1.target.isPublishedLink, false);
  }

  const multiAccountUrl =
    'https://docs.google.com/spreadsheets/u/0/d/1bFE6NsMiyUidp7NqEz945cfOYkmqDQOLQL8yM-2i0KA/edit#gid=1428878534';
  const res2 = normalizeGoogleSheetCsvUrl(multiAccountUrl);
  assert.equal(res2.ok, true);
  if (res2.ok) {
    assert.equal(res2.target.spreadsheetId, '1bFE6NsMiyUidp7NqEz945cfOYkmqDQOLQL8yM-2i0KA');
    assert.equal(res2.target.gid, '1428878534');
  }
});

test('normalizeGoogleSheetCsvUrl converts published /d/e/2PACX-.../pubhtml links to CSV output', () => {
  const pubUrl =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ0AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/pubhtml?gid=99812&single=true';
  const res = normalizeGoogleSheetCsvUrl(pubUrl);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.target.isPublishedLink, true);
    assert.equal(res.target.gid, '99812');
    assert.equal(
      res.target.exportUrl,
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ0AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/pub?output=csv&gid=99812&single=true',
    );
  }
});

test('normalizeGoogleSheetCsvUrl rejects non-HTTPS, localhost, private IPs, and non-Google domains', () => {
  const badUrls = [
    'http://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit',
    'https://169.254.169.254/latest/meta-data/',
    'https://localhost:3000/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit',
    'https://evil.example.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit',
    'https://docs.google.com.evil.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit',
    'https://docs.google.com:8443/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit',
    'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit',
  ];

  for (const url of badUrls) {
    const res = normalizeGoogleSheetCsvUrl(url);
    assert.equal(res.ok, false, `Expected rejection for ${url}`);
  }
});

test('fetchGoogleSheetCsvFromBrowser falls back to direct gviz CORS when /api/import-sheet returns static HTML', async () => {
  const sampleCsv =
    '"Nopol","Nama AMT","Posisi","Roster","12-01-26"\n"KB8846SG","YOSAFAT KUSUMA [73102160/2939]","AMT I","4:2","1"';

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/api/import-sheet') {
      // Simulate static SPA hosting returning index.html instead of JSON
      return new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }
    if (url.includes('/gviz/tq?')) {
      return new Response(sampleCsv, {
        status: 200,
        headers: { 'content-type': 'text/csv; charset=utf-8' },
      });
    }
    return new Response('Not found', { status: 404 });
  }) as typeof fetch;

  const result = await fetchGoogleSheetCsvFromBrowser(
    'https://docs.google.com/spreadsheets/d/1bFE6NsMiyUidp7NqEz945cfOYkmqDQOLQL8yM-2i0KA/edit#gid=1428878534',
    mockFetch,
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.sourceMethod, 'browser-direct');
    assert.equal(result.gid, '1428878534');
    assert.ok(result.csvText.includes('YOSAFAT KUSUMA'));
  }
});

test('redirect host allowlist and HTML detector behave strictly', () => {
  assert.equal(isAllowedGoogleRedirectHost('docs.google.com'), true);
  assert.equal(isAllowedGoogleRedirectHost('doc-04-8s-sheets.googleusercontent.com'), true);
  assert.equal(isAllowedGoogleRedirectHost('googleusercontent.com'), false);
  assert.equal(isAllowedGoogleRedirectHost('accounts.google.com'), false);
  assert.equal(isAllowedGoogleRedirectHost('evil-googleusercontent.com'), false);
  assert.equal(isGoogleLoginHost('accounts.google.com'), true);
  assert.equal(looksLikeHtmlDocument('<!DOCTYPE html><html><head></head></html>'), true);
  assert.equal(looksLikeHtmlDocument('Nopol,Nama AMT,Posisi,Roster,12-01-26\nKB8846SG,YOSAFAT,AMT I,4:2,1'), false);
});

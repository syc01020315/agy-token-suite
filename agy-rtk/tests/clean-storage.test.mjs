import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  stripAnsi,
  applyCarriageReturns,
  collapseRepeatedLines,
  cleanOutput,
} from '../src/clean.mjs';
import {
  getDataDir,
  isDisabled,
  setDisabled,
  writeJobFile,
  removeJobFile,
  writeSpillFile,
  appendStat,
  readStats,
  cleanupOldFiles,
  clearAllData,
} from '../src/storage.mjs';

test('stripAnsi and applyCarriageReturns collapse ANSI codes and progress bars', () => {
  const ansi = '\x1b[32mPASS\x1b[0m \x1b]0;WindowTitle\x07done';
  assert.equal(stripAnsi(ansi), 'PASS done');

  const prog = 'Downloading 10%\rDownloading 50%\rDownloading 100%\nDone\n';
  assert.equal(applyCarriageReturns(prog), 'Downloading 100%\nDone\n');
});

test('cleanOutput trims PowerShell table trailing spaces and collapses blank floods', () => {
  const raw = [
    'Name' + ' '.repeat(80),
    '----' + ' '.repeat(80),
    'app.py' + ' '.repeat(78),
    '',
    '',
    '',
    '',
    'end' + '   ',
  ].join('\r\n');
  const cleaned = cleanOutput(raw);
  assert.equal(cleaned, 'Name\n----\napp.py\n\nend');
});

test('collapseRepeatedLines collapses 3+ identical lines into count annotation', () => {
  const lines = [
    'start',
    'WARNING: deprecated API',
    'WARNING: deprecated API',
    'WARNING: deprecated API',
    'WARNING: deprecated API',
    'WARNING: deprecated API',
    'finish',
  ];
  assert.deepEqual(collapseRepeatedLines(lines), [
    'start',
    'WARNING: deprecated API (x5 repeated)',
    'finish',
  ]);
});

test('storage writes UTF-8 BOM job file, spills raw log, tracks stats, and toggles disabled', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-rtk-test-'));
  const prevDir = process.env.AGY_RTK_DATA_DIR;
  process.env.AGY_RTK_DATA_DIR = tmpDir;
  try {
    assert.equal(getDataDir(), tmpDir);
    assert.equal(isDisabled(), false);

    setDisabled(true);
    assert.equal(isDisabled(), true);
    setDisabled(false);
    assert.equal(isDisabled(), false);

    const { id, jobPath } = writeJobFile('Write-Output "你好中文"');
    assert.ok(id.length >= 6);
    const bytes = fs.readFileSync(jobPath);
    assert.equal(bytes[0], 0xef);
    assert.equal(bytes[1], 0xbb);
    assert.equal(bytes[2], 0xbf);
    assert.match(bytes.subarray(3).toString('utf8'), /你好中文/);

    removeJobFile(jobPath);
    assert.equal(fs.existsSync(jobPath), false);

    const spillPath = writeSpillFile('RAW 中文 LOG\nline2\n', id);
    assert.equal(fs.readFileSync(spillPath, 'utf8'), 'RAW 中文 LOG\nline2\n');

    appendStat({
      ts: new Date().toISOString(),
      mode: 'pip',
      cmdPreview: 'pip install torch',
      exitCode: 0,
      origChars: 2000,
      compChars: 400,
      estSavedTokens: 457,
      durationMs: 120,
      spillPath,
    });
    const rows = readStats(7);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].mode, 'pip');
    assert.equal(rows[0].estSavedTokens, 457);

    // Backdate spill file mtime to verify cleanupOldFiles removes old files
    const oldTime = new Date(Date.now() - 48 * 3600 * 1000);
    fs.utimesSync(spillPath, oldTime, oldTime);
    const res = cleanupOldFiles(24);
    assert.equal(res.spillsRemoved, 1);
    assert.equal(fs.existsSync(spillPath), false);

    clearAllData();
    assert.equal(readStats(7).length, 0);
  } finally {
    if (prevDir === undefined) delete process.env.AGY_RTK_DATA_DIR;
    else process.env.AGY_RTK_DATA_DIR = prevDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

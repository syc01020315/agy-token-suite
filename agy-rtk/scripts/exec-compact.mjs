#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

import { sanitizePreview } from '../src/classifier.mjs';
import { compressOutput } from '../src/compressors/index.mjs';
import {
  appendStat,
  cleanupOldFiles,
  removeJobFile,
  writeSpillFile,
} from '../src/storage.mjs';

function parseArgs(argv) {
  const opts = { mode: 'generic', sub: null, job: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mode' && i + 1 < argv.length) opts.mode = argv[++i];
    else if (a === '--sub' && i + 1 < argv.length) opts.sub = argv[++i];
    else if (a === '--job' && i + 1 < argv.length) opts.job = argv[++i];
  }
  return opts;
}

function extractCommandPreview(jobPath) {
  try {
    const text = fs.readFileSync(jobPath, 'utf8').replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/);
    // Job header is 3 lines, footer is 4 lines
    const userLines = lines.slice(3, Math.max(4, lines.length - 4));
    return sanitizePreview(userLines.join(' '), 80);
  } catch {
    return '(unknown)';
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.job || !fs.existsSync(opts.job)) {
    process.stderr.write(`[agy-rtk] job file missing: ${opts.job || '(none)'}\n`);
    process.exitCode = 1;
    return;
  }

  const cmdPreview = extractCommandPreview(opts.job);
  const t0 = Date.now();
  let child;
  try {
    child = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', opts.job],
      {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
      }
    );
  } finally {
    removeJobFile(opts.job);
  }

  const durationMs = Date.now() - t0;
  const exitCode = typeof child.status === 'number' ? child.status : 1;
  const stdout = child.stdout || '';
  const stderr = child.stderr || '';
  const combined =
    stdout && stderr
      ? `${stdout.replace(/\s+$/, '')}\n${stderr}`
      : stdout || stderr;

  const result = compressOutput(combined, {
    mode: opts.mode,
    subcommand: opts.sub,
    exitCode,
    writeSpill: (raw) => writeSpillFile(raw),
  });

  if (result.output) {
    process.stdout.write(
      result.output.endsWith('\n') ? result.output : `${result.output}\n`
    );
  }

  appendStat({
    ts: new Date().toISOString(),
    mode: opts.mode,
    subcommand: opts.sub,
    cmdPreview,
    exitCode,
    compressed: result.compressed,
    origChars: result.origChars,
    compChars: result.compChars,
    savedChars: result.savedChars,
    savedPct: result.savedPct,
    estSavedTokens: result.estSavedTokens,
    durationMs,
    spillPath: result.spillPath,
  });

  // Opportunistic low-cost cleanup of stale spill/job files (> 24h)
  try {
    cleanupOldFiles(24);
  } catch {
    // Ignore cleanup errors
  }

  process.exitCode = exitCode;
}

main();

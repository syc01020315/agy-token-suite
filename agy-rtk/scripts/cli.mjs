#!/usr/bin/env node
import { classifyCommand } from '../src/classifier.mjs';
import {
  clearAllData,
  getDataDir,
  isDisabled,
  readStats,
  setDisabled,
} from '../src/storage.mjs';

function printHelp() {
  console.log(`agy-rtk CLI — Antigravity Windows terminal output compressor

Usage:
  node scripts/cli.mjs stats [--days N]   Show token-saving statistics (default: 7 days)
  node scripts/cli.mjs test "<command>"   Dry-run classifier on a command
  node scripts/cli.mjs toggle on|off      Enable or pause PreToolUse compression
  node scripts/cli.mjs clean              Remove saved spill logs, jobs, and stats
`);
}

function cmdStats(args) {
  let days = 7;
  const idx = args.indexOf('--days');
  if (idx !== -1 && args[idx + 1]) {
    const parsed = Number(args[idx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) days = parsed;
  }

  const rows = readStats(days);
  const status = isDisabled() ? 'PAUSED (off)' : 'ACTIVE (on)';
  console.log(`=== agy-rtk Savings Report (last ${days}d | status: ${status}) ===`);
  console.log(`Data dir: ${getDataDir()}`);

  if (rows.length === 0) {
    console.log('No intercepted commands recorded yet.');
    return;
  }

  let totalOrig = 0;
  let totalComp = 0;
  let totalSavedTok = 0;
  let compressedCount = 0;
  const byMode = new Map();

  for (const r of rows) {
    const orig = Number(r.origChars || 0);
    const comp = Number(r.compChars || 0);
    const tok = Number(r.estSavedTokens || 0);
    totalOrig += orig;
    totalComp += comp;
    totalSavedTok += tok;
    if (r.compressed) compressedCount++;

    const m = r.mode || 'generic';
    const cur = byMode.get(m) || { count: 0, orig: 0, comp: 0, tok: 0 };
    cur.count++;
    cur.orig += orig;
    cur.comp += comp;
    cur.tok += tok;
    byMode.set(m, cur);
  }

  const savedChars = Math.max(0, totalOrig - totalComp);
  const avgPct = totalOrig > 0 ? Math.round((savedChars / totalOrig) * 100) : 0;

  console.log(
    `Intercepted: ${rows.length} runs (${compressedCount} compressed) | ` +
      `Chars: ${totalOrig} -> ${totalComp} (-${avgPct}%) | ` +
      `Est. saved: ~${totalSavedTok} tokens`
  );
  console.log('\nBy category:');
  for (const [mode, agg] of [...byMode.entries()].sort((a, b) => b[1].tok - a[1].tok)) {
    const pct = agg.orig > 0 ? Math.round((Math.max(0, agg.orig - agg.comp) / agg.orig) * 100) : 0;
    console.log(
      `  ${mode.padEnd(8)} runs=${String(agg.count).padEnd(4)} ` +
        `saved=~${agg.tok} tok (-${pct}%)`
    );
  }

  const top = [...rows]
    .filter((r) => r.compressed)
    .sort((a, b) => Number(b.estSavedTokens || 0) - Number(a.estSavedTokens || 0))
    .slice(0, 5);
  if (top.length > 0) {
    console.log('\nTop 5 savings:');
    for (const r of top) {
      console.log(
        `  -${r.savedPct}% (~${r.estSavedTokens} tok) [${r.mode}] ${r.cmdPreview}`
      );
    }
  }
}

function cmdTest(args) {
  const cmd = args.join(' ');
  if (!cmd) {
    console.error('Usage: node scripts/cli.mjs test "<command>"');
    process.exitCode = 1;
    return;
  }
  const res = classifyCommand(cmd, { disabled: isDisabled() });
  console.log(`action:     ${res.action}`);
  console.log(`mode:       ${res.mode ?? '(none)'}`);
  console.log(`subcommand: ${res.subcommand ?? '(none)'}`);
  console.log(`reason:     ${res.reason}`);
  console.log(`preview:    ${res.preview}`);
}

function cmdToggle(args) {
  const val = (args[0] || '').toLowerCase();
  if (val === 'off' || val === 'disable' || val === '0') {
    setDisabled(true);
    console.log('agy-rtk: PAUSED (PreToolUse hook will allow all commands untouched).');
  } else if (val === 'on' || val === 'enable' || val === '1') {
    setDisabled(false);
    console.log('agy-rtk: ACTIVE (PreToolUse compression enabled).');
  } else {
    console.log(`agy-rtk status: ${isDisabled() ? 'PAUSED (off)' : 'ACTIVE (on)'}`);
  }
}

function cmdClean() {
  clearAllData();
  console.log(`Cleaned agy-rtk runtime data in: ${getDataDir()}`);
}

const [sub, ...rest] = process.argv.slice(2);
switch (sub) {
  case 'stats':
    cmdStats(rest);
    break;
  case 'test':
    cmdTest(rest);
    break;
  case 'toggle':
    cmdToggle(rest);
    break;
  case 'clean':
    cmdClean();
    break;
  default:
    printHelp();
    break;
}

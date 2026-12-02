#!/usr/bin/env node
import { compareMetrics, measureTranscript, resolveTranscript } from '../src/output-metrics.mjs';

function printHelp() {
  console.log(`agy-terse CLI — Measure & compare Output Token consumption

Usage:
  node scripts/cli.mjs measure [id|latest|prev]
  node scripts/cli.mjs compare <before-id> <after-id>
`);
}

const [sub, a, b] = process.argv.slice(2);

switch (sub) {
  case 'measure': {
    const info = resolveTranscript(a || 'latest');
    const m = measureTranscript(info.transcriptPath);
    console.log(`Conversation: ${info.id}`);
    console.log(
      `Output tokens: total=${m.totalOutputTokens} | turns=${m.turns} | avg=${m.avgOutputTokens} | median=${m.medianOutputTokens} | p90=${m.p90OutputTokens} | max=${m.maxOutputTokens}`
    );
    break;
  }
  case 'compare': {
    if (!a || !b) {
      printHelp();
      process.exitCode = 1;
      break;
    }
    const r1 = resolveTranscript(a);
    const r2 = resolveTranscript(b);
    const m1 = measureTranscript(r1.transcriptPath);
    const m2 = measureTranscript(r2.transcriptPath);
    const diff = compareMetrics(m1, m2);
    const sign = diff.avgSavedPct >= 0 ? `-${diff.avgSavedPct}%` : `+${Math.abs(diff.avgSavedPct)}%`;
    console.log(`Before (${r1.id.slice(0, 8)}): avg=${m1.avgOutputTokens} tok/turn (total=${m1.totalOutputTokens}, turns=${m1.turns})`);
    console.log(`After  (${r2.id.slice(0, 8)}): avg=${m2.avgOutputTokens} tok/turn (total=${m2.totalOutputTokens}, turns=${m2.turns})`);
    console.log(`Change: ${diff.avgDelta} tok/turn (${sign} output tokens per turn)`);
    break;
  }
  default:
    printHelp();
    break;
}

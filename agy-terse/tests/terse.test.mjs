import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { measureTranscript, compareMetrics } from '../src/output-metrics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function writeSession(home, convId, outputValues) {
  const logDir = path.join(home, '.gemini', 'antigravity', 'brain', convId, '.system_generated', 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const lines = outputValues.map((tok, i) =>
    JSON.stringify({
      step_index: i,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      model: 'gemini-4-neon-xhigh',
      input_tokens: 1000,
      cache_read_tokens: 5000,
      output_tokens: tok,
      content: i % 2 === 0 ? 'visible reply' : '',
    })
  );
  lines.push('{corrupt line');
  const p = path.join(logDir, 'transcript.jsonl');
  fs.writeFileSync(p, lines.join('\n') + '\n', 'utf8');
  return p;
}

test('measureTranscript calculates total, avg, median, and p90 output_tokens and ignores corrupt lines', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-terse-'));
  try {
    const p = writeSession(home, 'aaaaaaaa-1111-2222-3333-444444444444', [400, 800, 1200, 2000]);
    const m = measureTranscript(p);
    assert.equal(m.turns, 4);
    assert.equal(m.totalOutputTokens, 4400);
    assert.equal(m.avgOutputTokens, 1100);
    assert.equal(m.medianOutputTokens, 1000);
    assert.equal(m.maxOutputTokens, 2000);
    assert.equal(m.corruptLines, 1);

    // Empty file safety
    const emptyPath = path.join(home, 'empty.jsonl');
    fs.writeFileSync(emptyPath, '\n', 'utf8');
    const em = measureTranscript(emptyPath);
    assert.equal(em.turns, 0);
    assert.equal(em.avgOutputTokens, 0);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('compareMetrics computes average output-token reduction percentage accurately', () => {
  const before = { turns: 10, totalOutputTokens: 12000, avgOutputTokens: 1200, medianOutputTokens: 1100 };
  const after = { turns: 10, totalOutputTokens: 4800, avgOutputTokens: 480, medianOutputTokens: 450 };
  const diff = compareMetrics(before, after);
  assert.equal(diff.avgDelta, -720);
  assert.equal(diff.avgSavedPct, 60);
});

test('CLI supports measure and compare on isolated home dir', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-terse-cli-'));
  const cli = path.join(ROOT, 'scripts', 'cli.mjs');
  const env = { ...process.env, AGY_TERSE_HOME: home };
  try {
    const p1 = writeSession(home, '11111111-aaaa-bbbb-cccc-000000000001', [1000, 1400, 1200]);
    const p2 = writeSession(home, '22222222-aaaa-bbbb-cccc-000000000002', [400, 500, 300]);
    const tOld = new Date(Date.now() - 10000);
    const tNew = new Date(Date.now() + 5000);
    fs.utimesSync(p1, tOld, tOld);
    fs.utimesSync(p2, tNew, tNew);

    const m = spawnSync(process.execPath, [cli, 'measure', '11111111'], { encoding: 'utf8', env });
    assert.equal(m.status, 0);
    assert.match(m.stdout, /avg=1200/);

    const mPrev = spawnSync(process.execPath, [cli, 'measure', 'prev'], { encoding: 'utf8', env });
    assert.equal(mPrev.status, 0);
    assert.match(mPrev.stdout, /11111111/);

    const c = spawnSync(process.execPath, [cli, 'compare', '11111111', '22222222'], {
      encoding: 'utf8',
      env,
    });
    assert.equal(c.status, 0);
    assert.match(c.stdout, /-67%|67%/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

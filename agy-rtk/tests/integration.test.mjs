import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const HOOK_SCRIPT = path.join(ROOT, 'scripts', 'pre-tool-hook.mjs');
const CLI_SCRIPT = path.join(ROOT, 'scripts', 'cli.mjs');

function withTempDataDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-rtk-e2e-'));
  const env = { ...process.env, AGY_RTK_DATA_DIR: dir };
  try {
    return fn(dir, env);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function runHook(stdinText, env) {
  return spawnSync(process.execPath, [HOOK_SCRIPT], {
    input: stdinText,
    encoding: 'utf8',
    env,
    timeout: 10000,
  });
}

function runPowerShell(commandLine, env) {
  return spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', commandLine],
    { encoding: 'utf8', env, timeout: 15000 }
  );
}

test('hook fails open on malformed JSON and missing toolCall', () => {
  withTempDataDir((_dir, env) => {
    const r1 = runHook('{not valid json', env);
    assert.equal(r1.status, 0);
    assert.deepEqual(JSON.parse(r1.stdout), { decision: 'allow' });

    const r2 = runHook('{}', env);
    assert.equal(r2.status, 0);
    assert.deepEqual(JSON.parse(r2.stdout), { decision: 'allow' });
  });
});

test('hook rewrites noisy commands and bypasses # raw opt-out', () => {
  withTempDataDir((_dir, env) => {
    const noisyPayload = JSON.stringify({
      toolCall: { name: 'run_command', args: { CommandLine: 'git diff HEAD~1' } },
    });
    const r1 = runHook(noisyPayload, env);
    assert.equal(r1.status, 0);
    const out1 = JSON.parse(r1.stdout);
    assert.equal(out1.decision, 'allow');
    assert.ok(out1.overwrite && typeof out1.overwrite.CommandLine === 'string');
    assert.match(out1.overwrite.CommandLine, /exec-compact\.mjs/);
    assert.match(out1.overwrite.CommandLine, /--mode git/);
    assert.match(out1.overwrite.CommandLine, /# git diff HEAD~1/);

    const rawPayload = JSON.stringify({
      toolCall: { name: 'run_command', args: { CommandLine: 'git diff HEAD~1 # raw' } },
    });
    const r2 = runHook(rawPayload, env);
    assert.equal(r2.status, 0);
    assert.deepEqual(JSON.parse(r2.stdout), { decision: 'allow' });
  });
});

test('e2e PowerShell execution preserves UTF-8 Chinese, compresses flood, spills raw log, and cleans job', () => {
  withTempDataDir((dataDir, env) => {
    const noisyPs = [
      'Write-Output "开始中文测试：苏州美食"',
      '1..120 | ForEach-Object { Write-Output ("第 $_ 行冗余日志输出 - padding chatter text for compression test") }',
      'Write-Output "结束中文测试：完成"',
      '# rtk',
    ].join('\n');

    const hookRes = runHook(
      JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: noisyPs } } }),
      env
    );
    assert.equal(hookRes.status, 0);
    const verdict = JSON.parse(hookRes.stdout);
    assert.ok(verdict.overwrite?.CommandLine);

    const execRes = runPowerShell(verdict.overwrite.CommandLine, env);
    assert.equal(execRes.status, 0, `stderr=${execRes.stderr}`);
    assert.match(execRes.stdout, /开始中文测试：苏州美食/);
    assert.match(execRes.stdout, /结束中文测试：完成/);
    assert.match(execRes.stdout, /\[agy-rtk: mode=generic \| .*raw: ([^\]]+)\]/);

    // Raw spill file must exist and contain all 120 lines intact
    const spillMatch = execRes.stdout.match(/raw: ([^\]]+)\]/);
    assert.ok(spillMatch);
    const spillPath = spillMatch[1].trim();
    assert.equal(fs.existsSync(spillPath), true);
    const rawContent = fs.readFileSync(spillPath, 'utf8');
    assert.match(rawContent, /第 60 行冗余日志输出/);

    // Job file must be cleaned up after execution
    const jobsDir = path.join(dataDir, 'jobs');
    const remainingJobs = fs.existsSync(jobsDir) ? fs.readdirSync(jobsDir) : [];
    assert.equal(remainingJobs.length, 0);

    // Stats must record this run
    const statsPath = path.join(dataDir, 'stats.jsonl');
    assert.equal(fs.existsSync(statsPath), true);
    const statLines = fs.readFileSync(statsPath, 'utf8').trim().split('\n');
    assert.equal(statLines.length, 1);
    const rec = JSON.parse(statLines[0]);
    assert.equal(rec.mode, 'generic');
    assert.ok(rec.estSavedTokens > 100);
  });
});

test('e2e exit code propagation matches native PowerShell for 0, 1, and 42', () => {
  withTempDataDir((_dir, env) => {
    const cases = [
      ['Write-Output "ok" # rtk', 0],
      ['cmd /c "echo boom && exit 1" # rtk', 1],
      ['Write-Output "custom exit"; exit 42 # rtk', 42],
    ];
    for (const [cmd, expectedCode] of cases) {
      const h = runHook(
        JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: cmd } } }),
        env
      );
      const verdict = JSON.parse(h.stdout);
      assert.ok(verdict.overwrite?.CommandLine, `expected rewrite for: ${cmd}`);
      const r = runPowerShell(verdict.overwrite.CommandLine, env);
      assert.equal(r.status, expectedCode, `expected exit ${expectedCode} for ${cmd}, got ${r.status}`);
    }
  });
});

test('CLI supports test, toggle off/on, stats, and clean subcommands', () => {
  withTempDataDir((_dir, env) => {
    const t = spawnSync(process.execPath, [CLI_SCRIPT, 'test', 'pip install torch'], {
      encoding: 'utf8',
      env,
    });
    assert.equal(t.status, 0);
    assert.match(t.stdout, /action:\s*rewrite/i);
    assert.match(t.stdout, /mode:\s*pip/i);

    const off = spawnSync(process.execPath, [CLI_SCRIPT, 'toggle', 'off'], { encoding: 'utf8', env });
    assert.equal(off.status, 0);
    const bypassed = JSON.parse(
      runHook(
        JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: 'git diff' } } }),
        env
      ).stdout
    );
    assert.deepEqual(bypassed, { decision: 'allow' });

    const on = spawnSync(process.execPath, [CLI_SCRIPT, 'toggle', 'on'], { encoding: 'utf8', env });
    assert.equal(on.status, 0);

    const stats = spawnSync(process.execPath, [CLI_SCRIPT, 'stats'], { encoding: 'utf8', env });
    assert.equal(stats.status, 0);
    assert.match(stats.stdout, /agy-rtk/i);

    const clean = spawnSync(process.execPath, [CLI_SCRIPT, 'clean'], { encoding: 'utf8', env });
    assert.equal(clean.status, 0);
  });
});

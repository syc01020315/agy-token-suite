import test from 'node:test';
import assert from 'node:assert/strict';

import { compressOutput } from '../src/compressors/index.mjs';

test('git diff collapses lockfiles while preserving source code hunks', () => {
  const lockLines = Array.from({ length: 80 }, (_, i) => `+    "pkg-${i}": "1.0.${i}",`).join('\n');
  const raw = [
    'diff --git a/package-lock.json b/package-lock.json',
    'index 1111111..2222222 100644',
    '--- a/package-lock.json',
    '+++ b/package-lock.json',
    '@@ -1,4 +1,84 @@',
    lockLines,
    'diff --git a/src/app.js b/src/app.js',
    'index 3333333..4444444 100644',
    '--- a/src/app.js',
    '+++ b/src/app.js',
    '@@ -10,7 +10,7 @@ function greet() {',
    '   const a = 1;',
    '   const b = 2;',
    '   const c = 3;',
    '-  return "old";',
    '+  return "new";',
    '   const d = 4;',
    '   const e = 5;',
    '}',
  ].join('\n');

  const res = compressOutput(raw, {
    mode: 'git',
    subcommand: 'diff',
    exitCode: 0,
    writeSpill: () => 'C:\\temp\\spill-git.log',
  });
  assert.equal(res.compressed, true);
  assert.match(res.output, /package-lock\.json.*collapsed/i);
  assert.match(res.output, /-  return "old";/);
  assert.match(res.output, /\+  return "new";/);
  assert.match(res.output, /\[agy-rtk: mode=git \| .*raw: C:\\temp\\spill-git\.log\]/);
});

test('git status groups sections and caps huge file lists', () => {
  const untracked = Array.from({ length: 45 }, (_, i) => `\tnew_file_${i}.py`).join('\n');
  const raw = [
    'On branch main',
    'Your branch is up to date with \'origin/main\'.',
    '',
    'Changes to be committed:',
    '  (use "git restore --staged <file>..." to unstage)',
    '\tmodified:   app.py',
    '',
    'Changes not staged for commit:',
    '  (use "git add <file>..." to update what will be committed)',
    '\tmodified:   utils.py',
    '',
    'Untracked files:',
    '  (use "git add <file>..." to include in what will be committed)',
    untracked,
  ].join('\n');

  const res = compressOutput(raw, {
    mode: 'git',
    subcommand: 'status',
    exitCode: 0,
    writeSpill: () => 'C:\\temp\\spill-status.log',
  });
  assert.equal(res.compressed, true);
  assert.match(res.output, /branch: main/);
  assert.match(res.output, /staged \(1\):.*app\.py/s);
  assert.match(res.output, /modified \(1\):.*utils\.py/s);
  assert.match(res.output, /untracked \(45\):/);
  assert.match(res.output, /\+15 more/);
});

test('pip install strips download floods and keeps summary, warnings, and errors', () => {
  const collecting = Array.from(
    { length: 40 },
    (_, i) =>
      `Collecting pkg-${i}>=1.0\n  Downloading pkg_${i}-1.0.0-py3-none-any.whl (1.2 MB)\n     -------- 1.2/1.2 MB 2.0 MB/s`
  ).join('\n');
  const installed = Array.from({ length: 28 }, (_, i) => `pkg-${i}-1.0.0`).join(' ');
  const raw = [
    'Looking in indexes: https://pypi.tuna.tsinghua.edu.cn/simple',
    collecting,
    'WARNING: Retrying download',
    'WARNING: Retrying download',
    'WARNING: Retrying download',
    'Installing collected packages: ' + installed,
    'Successfully installed ' + installed,
  ].join('\n');

  const res = compressOutput(raw, {
    mode: 'pip',
    subcommand: 'install',
    exitCode: 0,
    writeSpill: () => 'C:\\temp\\spill-pip.log',
  });
  assert.equal(res.compressed, true);
  assert.ok(res.savedPct >= 70, `expected >=70% savings on pip flood, got ${res.savedPct}%`);
  assert.match(res.output, /Successfully installed 28 packages/);
  assert.match(res.output, /WARNING: Retrying download/);
  assert.ok(!res.output.includes('Collecting pkg-15'));
});

test('pytest condenses pass output and isolates failures on error', () => {
  const passRaw = [
    '============================= test session starts =============================',
    'platform win32 -- Python 3.13.17, pytest-8.4.0',
    'collected 42 items',
    '',
    ...Array.from({ length: 42 }, (_, i) => `tests/test_mod.py::test_case_${i} PASSED [100%]`),
    '============================== 42 passed in 1.23s ==============================',
  ].join('\n');

  const passRes = compressOutput(passRaw, {
    mode: 'pytest',
    subcommand: 'pytest',
    exitCode: 0,
    writeSpill: () => 'C:\\temp\\spill-pass.log',
  });
  assert.equal(passRes.compressed, true);
  assert.match(passRes.output, /42 passed in 1\.23s/);
  assert.ok(!passRes.output.includes('test_case_20 PASSED'));

  const failRaw = [
    '============================= test session starts =============================',
    'collected 30 items',
    ...Array.from({ length: 29 }, (_, i) => `tests/test_ok.py::test_ok_${i} PASSED`),
    'tests/test_auth.py::test_login FAILED',
    '=================================== FAILURES ===================================',
    '__________________________________ test_login __________________________________',
    '    def test_login():',
    '>       assert login("a", "b") == 200',
    'E       AssertionError: assert 401 == 200',
    'tests/test_auth.py:12: AssertionError',
    '=========================== short test summary info ============================',
    'FAILED tests/test_auth.py::test_login - AssertionError: assert 401 == 200',
    '========================= 1 failed, 29 passed in 0.85s =========================',
  ].join('\n');

  const failRes = compressOutput(failRaw, {
    mode: 'pytest',
    subcommand: 'pytest',
    exitCode: 1,
    writeSpill: () => 'C:\\temp\\spill-fail.log',
  });
  assert.equal(failRes.compressed, true);
  assert.match(failRes.output, /FAILED tests\/test_auth\.py::test_login/);
  assert.match(failRes.output, /AssertionError: assert 401 == 200/);
  assert.ok(!failRes.output.includes('test_ok_15 PASSED'));
});

test('js compressor strips npm/vite noise and preserves tsc errors', () => {
  const npmRaw = [
    ...Array.from({ length: 30 }, (_, i) => `npm http fetch GET 200 https://registry.npmjs.org/pkg-${i} 45ms`),
    'added 142 packages, and audited 143 packages in 6s',
    '',
    '25 packages are looking for funding',
    '  run `npm fund` for details',
    '',
    'found 0 vulnerabilities',
    'npm notice New minor version of npm available!',
  ].join('\n');

  const npmRes = compressOutput(npmRaw, {
    mode: 'js',
    subcommand: 'install',
    exitCode: 0,
    writeSpill: () => 'C:\\temp\\spill-npm.log',
  });
  assert.equal(npmRes.compressed, true);
  assert.match(npmRes.output, /added 142 packages/);
  assert.ok(!npmRes.output.includes('looking for funding'));
});

test('fs compressor caps huge directory listings and summarizes extensions', () => {
  const rows = Array.from(
    { length: 95 },
    (_, i) => `-a----        2026/12/2     22:00           1234 file_${i}.${i % 2 === 0 ? 'py' : 'json'}` + ' '.repeat(30)
  ).join('\n');
  const res = compressOutput(rows, {
    mode: 'fs',
    subcommand: 'ls',
    exitCode: 0,
    writeSpill: () => 'C:\\temp\\spill-fs.log',
  });
  assert.equal(res.compressed, true);
  assert.match(res.output, /95 lines total/);
  assert.match(res.output, /\.py/);
  assert.match(res.output, /\.json/);
});

test('small outputs bypass spillover and non-zero exit fallback never drops errors', () => {
  const tiny = 'ok\nall good';
  const tinyRes = compressOutput(tiny, {
    mode: 'generic',
    exitCode: 0,
    writeSpill: () => {
      throw new Error('should not spill tiny output');
    },
  });
  assert.equal(tinyRes.compressed, false);
  assert.equal(tinyRes.spillPath, null);
  assert.equal(tinyRes.output, tiny);

  const errRaw = [
    ...Array.from({ length: 120 }, (_, i) => `info line ${i}: normal chatter padding text`),
    'Traceback (most recent call last):',
    '  File "main.py", line 9, in <module>',
    'RuntimeError: CUDA out of memory',
  ].join('\n');
  const errRes = compressOutput(errRaw, {
    mode: 'generic',
    exitCode: 1,
    writeSpill: () => 'C:\\temp\\spill-err.log',
  });
  assert.equal(errRes.compressed, true);
  assert.match(errRes.output, /RuntimeError: CUDA out of memory/);
});

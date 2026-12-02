import test from 'node:test';
import assert from 'node:assert/strict';

import { classifyCommand, sanitizePreview } from '../src/classifier.mjs';

test('bypass rules allow daemon, disabled, empty, recursive, opt-out, interactive, and trivial commands', () => {
  assert.equal(classifyCommand('git diff', { isDaemon: true }).action, 'allow');
  assert.equal(classifyCommand('git diff', { disabled: true }).action, 'allow');
  assert.equal(classifyCommand('   ').action, 'allow');

  // Recursive self-interception guard
  assert.equal(
    classifyCommand('node "C:\\Users\\alice\\.gemini\\config\\plugins\\agy-rtk\\scripts\\exec-compact.mjs" --mode git --job x.ps1').action,
    'allow'
  );
  assert.equal(
    classifyCommand('node "C:\\Users\\alice\\.gemini\\config\\plugins\\agy-rtk\\scripts\\cli.mjs" stats').action,
    'allow'
  );

  // Explicit opt-out markers
  assert.equal(classifyCommand('git diff # raw').action, 'allow');
  assert.equal(classifyCommand('AGY_RTK=0 pip install requests').action, 'allow');
  assert.equal(classifyCommand('$env:AGY_RTK="0"; pytest').action, 'allow');

  // Interactive programs
  assert.equal(classifyCommand('vim README.md').action, 'allow');
  assert.equal(classifyCommand('ssh user@host').action, 'allow');
  assert.equal(classifyCommand('docker exec -it web bash').action, 'allow');
  assert.equal(classifyCommand('python').action, 'allow');

  // Trivial / already bounded commands
  assert.equal(classifyCommand('node --version').action, 'allow');
  assert.equal(classifyCommand('git branch --show-current').action, 'allow');
  assert.equal(classifyCommand('git rev-parse HEAD').action, 'allow');
  assert.equal(classifyCommand('where.exe node').action, 'allow');
  assert.equal(classifyCommand('Get-ChildItem | Select-Object -First 5').action, 'allow');
});

test('classifies git, pip, pytest, js, fs, and generic commands accurately', () => {
  const cases = [
    ['git status', 'git', 'status'],
    ['git diff HEAD~1', 'git', 'diff'],
    ['git log -n 50', 'git', 'log'],
    ['git push origin main', 'git', 'push'],
    ['pip install -U heretic-llm', 'pip', 'install'],
    ['& "$env:USERPROFILE\\.heretic-venv\\Scripts\\python.exe" -m pip list', 'pip', 'list'],
    ['conda install numpy', 'pip', 'install'],
    ['pytest -vv tests/', 'pytest', 'pytest'],
    ['python -m unittest discover', 'pytest', 'unittest'],
    ['npm test', 'js', 'test'],
    ['pnpm install', 'js', 'install'],
    ['npx tsc --noEmit', 'js', 'tsc'],
    ['Get-ChildItem -Recurse', 'fs', 'ls'],
    ['rg "TODO" src/', 'fs', 'search'],
    ['Write-Output "hello" # rtk', 'generic', 'script'],
    [
      'Write-Output "step 1"\n' +
        'Write-Output "step 2 with lots of work to exceed the 140 character threshold cleanly"\n' +
        'Write-Output "step 3 doing even more work so multi-line scripts trigger generic compression"',
      'generic',
      'script',
    ],
  ];

  for (const [cmd, expectedMode, expectedSub] of cases) {
    const res = classifyCommand(cmd);
    assert.equal(res.action, 'rewrite', `expected rewrite for: ${cmd} (got ${JSON.stringify(res)})`);
    assert.equal(res.mode, expectedMode, `wrong mode for: ${cmd}`);
    assert.equal(res.subcommand, expectedSub, `wrong subcommand for: ${cmd}`);
  }
});

test('sanitizePreview flattens newlines, strips control chars, and caps length', () => {
  const raw = 'git diff\r\n--stat   # comment\t' + 'a'.repeat(120);
  const preview = sanitizePreview(raw, 60);
  assert.ok(!preview.includes('\n'));
  assert.ok(!preview.includes('\r'));
  assert.ok(preview.length <= 60);
});

test('classifies noisy commands preceded by cd / Set-Location / Push-Location', () => {
  assert.equal(classifyCommand('cd anti-fraud; pytest -v').mode, 'pytest');
  assert.equal(classifyCommand('Set-Location "C:\\repo"; git diff').mode, 'git');
  assert.equal(classifyCommand('Push-Location app && npm test').mode, 'js');
});

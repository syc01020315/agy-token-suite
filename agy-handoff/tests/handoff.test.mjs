import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { listConversations, resolveTranscript } from '../src/locator.mjs';
import { parseTranscript } from '../src/parser.mjs';
import { renderHandoff, MAX_HANDOFF_CHARS } from '../src/renderer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function buildMockHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-handoff-home-'));
  const convId = '11111111-2222-3333-4444-555555555555';
  const logDir = path.join(home, '.gemini', 'antigravity', 'brain', convId, '.system_generated', 'logs');
  fs.mkdirSync(logDir, { recursive: true });

  const lines = [
    JSON.stringify({
      step_index: 0,
      source: 'USER_EXPLICIT',
      type: 'USER_INPUT',
      created_at: '2026-12-02T12:00:00Z',
      content: '<USER_REQUEST>\n实现 agy-rtk 终端压缩插件并跑通全部测试\n</USER_REQUEST>',
    }),
    JSON.stringify({
      step_index: 1,
      source: 'SYSTEM_SDK',
      type: 'SYSTEM_MESSAGE',
      created_at: '2026-12-02T12:00:01Z',
      content: '[agy-fast startup snapshot] Workspace: C:\\Users\\alice\\workspace\\demo-app',
    }),
    JSON.stringify({
      step_index: 2,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-02T12:00:05Z',
      model: 'gemini-4-neon-xhigh',
      input_tokens: 22000,
      cache_read_tokens: 0,
      output_tokens: 800,
      tool_calls: [
        {
          name: 'update_steps',
          args: {
            steps: JSON.stringify([
              { title: 'Build cleaner', status: 'done' },
              { title: 'Build runner', status: 'in_progress' },
              { title: 'Publish docs', status: 'pending' },
            ]),
          },
        },
        {
          name: 'write_file',
          args: { Path: JSON.stringify('C:\\Users\\alice\\proj\\src\\clean.mjs') },
        },
        {
          name: 'mcp_agy-fast_fast_apply_edits',
          args: {
            cwd: JSON.stringify('C:\\Users\\alice\\proj'),
            edits: JSON.stringify([
              { path: 'src/classifier.mjs', create: '...' },
              { path: 'scripts/cli.mjs', create: '...' },
            ]),
          },
        },
      ],
    }),
    '{corrupt truncated line that must not crash parser',
    JSON.stringify({
      step_index: 3,
      source: 'MODEL',
      type: 'GENERIC',
      created_at: '2026-12-02T12:00:10Z',
      content: 'Command exited with code 1.\nAssertionError: expected exit 42, got 1',
    }),
    JSON.stringify({
      step_index: 4,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      created_at: '2026-12-02T12:00:15Z',
      model: 'gemini-4-neon-xhigh',
      input_tokens: 5000,
      cache_read_tokens: 165000,
      output_tokens: 650,
      content: '已修复 PowerShell 5.1 退出码透传问题，20/20 测试通过。下一步准备发布文档。',
      tool_calls: [
        {
          name: 'run_command',
          args: { CommandLine: JSON.stringify('node --test tests/*.test.mjs') },
        },
      ],
    }),
    JSON.stringify({
      step_index: 5,
      source: 'MODEL',
      type: 'GENERIC',
      created_at: '2026-12-02T12:00:20Z',
      content: 'Command exited with code 0.\nℹ tests 20\nℹ pass 20\nℹ fail 0',
    }),
  ];

  fs.writeFileSync(path.join(logDir, 'transcript.jsonl'), lines.join('\n') + '\n', 'utf8');
  return { home, convId, transcriptPath: path.join(logDir, 'transcript.jsonl') };
}

test('locator lists conversations and resolves latest or explicit ID', () => {
  const { home, convId, transcriptPath } = buildMockHome();
  try {
    const list = listConversations({ homeDir: home });
    assert.equal(list.length, 1);
    assert.equal(list[0].id, convId);

    const resolvedLatest = resolveTranscript('latest', { homeDir: home });
    assert.equal(resolvedLatest.transcriptPath, transcriptPath);

    const resolvedById = resolveTranscript(convId, { homeDir: home });
    assert.equal(resolvedById.id, convId);

    // Add a newer empty conversation and verify `prev` resolves the previous session
    const newerId = '99999999-2222-3333-4444-555555555555';
    const newerDir = path.join(home, '.gemini', 'antigravity', 'brain', newerId, '.system_generated', 'logs');
    fs.mkdirSync(newerDir, { recursive: true });
    const newerPath = path.join(newerDir, 'transcript.jsonl');
    fs.writeFileSync(newerPath, '\n', 'utf8');
    const future = new Date(Date.now() + 5000);
    fs.utimesSync(newerPath, future, future);

    assert.equal(resolveTranscript('latest', { homeDir: home }).id, newerId);
    assert.equal(resolveTranscript('prev', { homeDir: home }).id, convId);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('parser extracts user goals, steps, edited files, tokens, watermark, and survives corrupt lines', () => {
  const { home, convId, transcriptPath } = buildMockHome();
  try {
    const parsed = parseTranscript(transcriptPath, { conversationId: convId });
    assert.equal(parsed.conversationId, convId);
    assert.equal(parsed.model, 'gemini-4-neon-xhigh');
    assert.equal(parsed.workspace, 'C:\\Users\\alice\\workspace\\demo-app');
    assert.equal(parsed.corruptLines, 1);
    assert.equal(parsed.turns, 2);
    assert.equal(parsed.peakContextTokens, 170000);
    assert.equal(parsed.totalOutputTokens, 1450);

    assert.ok(parsed.userRequests.some((r) => r.includes('实现 agy-rtk')));
    assert.equal(parsed.steps.length, 3);
    assert.equal(parsed.steps[0].status, 'done');
    assert.equal(parsed.steps[1].status, 'in_progress');

    assert.ok(parsed.touchedFiles.some((f) => f.endsWith('clean.mjs')));
    assert.ok(parsed.touchedFiles.some((f) => f.endsWith('classifier.mjs')));
    assert.ok(parsed.touchedFiles.some((f) => f.endsWith('cli.mjs')));
    assert.ok(parsed.errors.some((e) => e.includes('AssertionError')));
    assert.match(parsed.lastAssistantSummary, /20\/20/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('renderer formats compact md and prompt handoffs strictly within MAX_HANDOFF_CHARS', () => {
  const { home, convId, transcriptPath } = buildMockHome();
  try {
    const parsed = parseTranscript(transcriptPath, { conversationId: convId });
    const md = renderHandoff(parsed, { format: 'md' });
    assert.ok(md.length <= MAX_HANDOFF_CHARS);
    assert.match(md, /# Session Handoff/);
    assert.match(md, /Build cleaner/);
    assert.match(md, /clean\.mjs/);
    assert.match(md, /170,000|170k/i);

    const prompt = renderHandoff(parsed, { format: 'prompt' });
    assert.ok(prompt.length <= MAX_HANDOFF_CHARS);
    assert.match(prompt, /请接续以下会话上下文/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('CLI supports list, check, and generate --out on isolated home dir', () => {
  const { home, convId } = buildMockHome();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-handoff-data-'));
  const outFile = path.join(dataDir, 'HANDOFF.md');
  const cli = path.join(ROOT, 'scripts', 'cli.mjs');
  const env = { ...process.env, AGY_HANDOFF_HOME: home, AGY_HANDOFF_DATA_DIR: dataDir };
  try {
    const l = spawnSync(process.execPath, [cli, 'list'], { encoding: 'utf8', env });
    assert.equal(l.status, 0);
    assert.match(l.stdout, new RegExp(convId.slice(0, 8)));

    const c = spawnSync(process.execPath, [cli, 'check', 'latest'], { encoding: 'utf8', env });
    assert.equal(c.status, 0);
    assert.match(c.stdout, /170\.0k|170k|WARN/i);

    const g = spawnSync(process.execPath, [cli, 'generate', 'latest', '--out', outFile], {
      encoding: 'utf8',
      env,
    });
    assert.equal(g.status, 0);
    assert.equal(fs.existsSync(outFile), true);
    assert.match(fs.readFileSync(outFile, 'utf8'), /# Session Handoff/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

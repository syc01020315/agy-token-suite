import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { scanWorkspace } from '../src/scanner.mjs';
import { formatCodemap, MAX_MAP_BYTES } from '../src/formatter.mjs';
import { loadOrBuildMap, refreshMap, clearMaps } from '../src/storage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function makeFixtureWorkspace() {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-codemap-ws-'));
  // Project A: Python Flask + SQLite
  const appDir = path.join(ws, 'anti-fraud');
  fs.mkdirSync(appDir, { recursive: true });
  fs.writeFileSync(
    path.join(appDir, 'requirements.txt'),
    'flask==3.0.0\nsqlalchemy==2.0\npytest\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(appDir, 'app.py'),
    [
      'from flask import Flask',
      'app = Flask(__name__)',
      '',
      'class FraudCase(db.Model):',
      '    __tablename__ = "fraud_cases"',
      '    id = db.Column(db.Integer, primary_key=True)',
      '',
      '@app.route("/api/check", methods=["POST"])',
      'def check_fraud():',
      '    return {"ok": True}',
      '',
      '@app.route("/dashboard")',
      'def dashboard():',
      '    return "ok"',
      '',
      'if __name__ == "__main__":',
      '    app.run(port=5000)',
    ].join('\n'),
    'utf8'
  );
  fs.writeFileSync(
    path.join(appDir, 'schema.sql'),
    'CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY, msg TEXT);\n',
    'utf8'
  );

  // Project B: Node / Express API
  const webDir = path.join(ws, 'web-api');
  fs.mkdirSync(path.join(webDir, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(webDir, 'package.json'),
    JSON.stringify({
      name: 'web-api',
      scripts: { dev: 'node src/server.js', test: 'node --test' },
      dependencies: { express: '^4.19.0' },
    }),
    'utf8'
  );
  fs.writeFileSync(
    path.join(webDir, 'src', 'server.js'),
    [
      'import express from "express";',
      'const app = express();',
      'app.get("/health", (req, res) => res.send("ok"));',
      'app.post("/api/items", createItem);',
      'export function createItem() {}',
    ].join('\n'),
    'utf8'
  );

  // Ignored directory must be skipped
  fs.mkdirSync(path.join(webDir, 'node_modules', 'fake'), { recursive: true });
  fs.writeFileSync(
    path.join(webDir, 'node_modules', 'fake', 'index.js'),
    'app.get("/should-not-appear", () => {});\n',
    'utf8'
  );

  return ws;
}

test('scanWorkspace extracts routes, tables, entrypoints, stack, and skips ignored dirs', () => {
  const ws = makeFixtureWorkspace();
  try {
    const map = scanWorkspace(ws);
    assert.ok(map.projects.length >= 2);

    const flatRoutes = map.projects.flatMap((p) => p.routes);
    assert.ok(flatRoutes.some((r) => r.includes('/api/check')));
    assert.ok(flatRoutes.some((r) => r.includes('/dashboard')));
    assert.ok(flatRoutes.some((r) => r.includes('/health')));
    assert.ok(flatRoutes.some((r) => r.includes('/api/items')));
    assert.ok(!flatRoutes.some((r) => r.includes('/should-not-appear')));

    const flatTables = map.projects.flatMap((p) => p.tables);
    assert.ok(flatTables.includes('fraud_cases'));
    assert.ok(flatTables.includes('alerts'));

    const flatEntries = map.projects.flatMap((p) => p.entrypoints);
    assert.ok(flatEntries.some((e) => e.endsWith('app.py')));

    const flatCmds = map.projects.flatMap((p) => p.commands);
    assert.ok(flatCmds.some((c) => c.includes('dev:') && c.includes('node src/server.js')));
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('formatCodemap stays strictly within MAX_MAP_BYTES even on large multi-project workspaces', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-codemap-big-'));
  try {
    for (let i = 0; i < 18; i++) {
      const d = path.join(ws, `service-${i}`);
      fs.mkdirSync(d, { recursive: true });
      fs.writeFileSync(
        path.join(d, 'app.py'),
        Array.from(
          { length: 20 },
          (_, j) => `@app.route("/svc${i}/endpoint_${j}")\ndef handler_${j}(): pass\n`
        ).join('\n'),
        'utf8'
      );
    }
    const map = scanWorkspace(ws);
    const text = formatCodemap(map);
    assert.ok(text.startsWith('[agy-codemap]'));
    assert.ok(
      Buffer.byteLength(text, 'utf8') <= MAX_MAP_BYTES,
      `expected <= ${MAX_MAP_BYTES} bytes, got ${Buffer.byteLength(text, 'utf8')}`
    );
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('storage caches by fingerprint and refreshes when source files change', () => {
  const ws = makeFixtureWorkspace();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-codemap-data-'));
  const prev = process.env.AGY_CODEMAP_DATA_DIR;
  process.env.AGY_CODEMAP_DATA_DIR = dataDir;
  try {
    const first = loadOrBuildMap(ws);
    assert.equal(first.fromCache, false);

    const second = loadOrBuildMap(ws);
    assert.equal(second.fromCache, true);

    // Mutate a source file and refresh
    fs.appendFileSync(
      path.join(ws, 'anti-fraud', 'app.py'),
      '\n@app.route("/api/new-route")\ndef new_route(): return "ok"\n',
      'utf8'
    );
    const updated = refreshMap(ws);
    const routes = updated.map.projects.flatMap((p) => p.routes);
    assert.ok(routes.some((r) => r.includes('/api/new-route')));

    clearMaps();
    const rebuilt = loadOrBuildMap(ws);
    assert.equal(rebuilt.fromCache, false);
  } finally {
    if (prev === undefined) delete process.env.AGY_CODEMAP_DATA_DIR;
    else process.env.AGY_CODEMAP_DATA_DIR = prev;
    fs.rmSync(ws, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('SessionStart and PostToolUse hooks inject map at start, refresh silently, and fail open', () => {
  const ws = makeFixtureWorkspace();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-codemap-hook-'));
  const env = { ...process.env, AGY_CODEMAP_DATA_DIR: dataDir };
  const startScript = path.join(ROOT, 'scripts', 'session-start-hook.mjs');
  const postScript = path.join(ROOT, 'scripts', 'post-tool-hook.mjs');
  try {
    const sRes = spawnSync(process.execPath, [startScript], {
      input: JSON.stringify({ workspacePaths: [ws], cwd: ws }),
      encoding: 'utf8',
      env,
    });
    assert.equal(sRes.status, 0);
    const sOut = JSON.parse(sRes.stdout);
    const msg = sOut.injectSteps?.[0]?.systemMessage?.systemMessage || '';
    assert.match(msg, /\[agy-codemap\]/);
    assert.match(msg, /\/api\/check/);

    // Malformed stdin -> fail-open {}
    const badRes = spawnSync(process.execPath, [startScript], {
      input: '{bad',
      encoding: 'utf8',
      env,
    });
    assert.equal(badRes.status, 0);
    assert.deepEqual(JSON.parse(badRes.stdout), {});

    // PostToolUse silently refreshes cache and returns {}
    fs.appendFileSync(
      path.join(ws, 'anti-fraud', 'app.py'),
      '\n@app.route("/api/after-edit")\ndef after_edit(): return "ok"\n',
      'utf8'
    );
    const pRes = spawnSync(process.execPath, [postScript], {
      input: JSON.stringify({
        workspacePaths: [ws],
        cwd: ws,
        toolCall: { name: 'edit_file', args: { Path: path.join(ws, 'anti-fraud', 'app.py') } },
      }),
      encoding: 'utf8',
      env,
    });
    assert.equal(pRes.status, 0);
    assert.deepEqual(JSON.parse(pRes.stdout), {});

    // Next SessionStart immediately sees refreshed route from cache
    const sRes2 = spawnSync(process.execPath, [startScript], {
      input: JSON.stringify({ workspacePaths: [ws], cwd: ws }),
      encoding: 'utf8',
      env,
    });
    const msg2 = JSON.parse(sRes2.stdout).injectSteps?.[0]?.systemMessage?.systemMessage || '';
    assert.match(msg2, /\/api\/after-edit/);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

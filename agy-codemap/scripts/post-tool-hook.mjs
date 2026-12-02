#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { refreshMap } from '../src/storage.mjs';

export function handlePostToolUse(rawStdin) {
  try {
    if (!rawStdin || !rawStdin.trim()) return {};
    const payload = JSON.parse(rawStdin);
    const workspace =
      (Array.isArray(payload.workspacePaths) && payload.workspacePaths[0]) ||
      payload.cwd;
    if (workspace && fs.existsSync(workspace)) {
      refreshMap(workspace);
    }
  } catch {
    // Fail-open silently
  }
  // PostToolUse MUST return {} so zero mid-session context is injected (preserves Prefix Cache)
  return {};
}

export function runMain() {
  let input = '';
  try {
    input = fs.readFileSync(0, 'utf8');
  } catch {
    input = '';
  }
  process.stdout.write(JSON.stringify(handlePostToolUse(input)));
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
}

if (isMainModule()) {
  runMain();
}

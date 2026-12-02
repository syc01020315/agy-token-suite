#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { formatCodemap } from '../src/formatter.mjs';
import { loadOrBuildMap } from '../src/storage.mjs';

export function handleSessionStart(rawStdin) {
  try {
    if (!rawStdin || !rawStdin.trim()) return {};
    const payload = JSON.parse(rawStdin);
    const workspace =
      (Array.isArray(payload.workspacePaths) && payload.workspacePaths[0]) ||
      payload.cwd;
    if (!workspace || !fs.existsSync(workspace)) return {};

    const { map } = loadOrBuildMap(workspace);
    const formatted = formatCodemap(map);
    if (!formatted) return {};

    return {
      injectSteps: [
        {
          systemMessage: {
            systemMessage: formatted,
          },
        },
      ],
    };
  } catch {
    return {};
  }
}

export function runMain() {
  let input = '';
  try {
    input = fs.readFileSync(0, 'utf8');
  } catch {
    input = '';
  }
  process.stdout.write(JSON.stringify(handleSessionStart(input)));
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
}

if (isMainModule()) {
  runMain();
}

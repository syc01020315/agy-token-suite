#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { classifyCommand } from '../src/classifier.mjs';
import { isDisabled, writeJobFile } from '../src/storage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RUNNER_PATH = path.resolve(__dirname, 'exec-compact.mjs');

function buildPowerShellJob(originalCommand) {
  return [
    '$OutputEncoding = [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
    '$env:PYTHONUTF8 = "1"',
    '$global:LASTEXITCODE = 0',
    String(originalCommand),
    '$__agy_rtk_ok = $?',
    'if ($null -ne $LASTEXITCODE -and $LASTEXITCODE -ne 0) { exit $LASTEXITCODE }',
    'if (-not $__agy_rtk_ok) { exit 1 }',
    '',
  ].join('\r\n');
}

export function handleHookPayload(rawStdin) {
  try {
    if (!rawStdin || !rawStdin.trim()) {
      return { decision: 'allow' };
    }
    const payload = JSON.parse(rawStdin);
    if (!payload || typeof payload !== 'object') {
      return { decision: 'allow' };
    }

    const toolCall = payload.toolCall || payload;
    const toolName = toolCall?.name || toolCall?.tool_name;
    if (toolName !== 'run_command') {
      return { decision: 'allow' };
    }

    const args = toolCall.args || toolCall.tool_input || {};
    const commandLine = args.CommandLine ?? args.commandLine ?? args.command;
    if (typeof commandLine !== 'string' || !commandLine.trim()) {
      return { decision: 'allow' };
    }

    const isDaemon = Boolean(args.IsDaemon ?? args.isDaemon);
    const cls = classifyCommand(commandLine, {
      isDaemon,
      disabled: isDisabled(),
    });

    if (cls.action !== 'rewrite') {
      return { decision: 'allow' };
    }

    const { jobPath } = writeJobFile(buildPowerShellJob(commandLine));
    const subArg = cls.subcommand ? ` --sub ${cls.subcommand}` : '';
    const wrapped = `node "${RUNNER_PATH}" --mode ${cls.mode}${subArg} --job "${jobPath}"; if ($LASTEXITCODE) { exit $LASTEXITCODE } # ${cls.preview}`;

    return {
      decision: 'allow',
      overwrite: {
        CommandLine: wrapped,
      },
    };
  } catch {
    // Fail-open invariant: never block user commands on hook error
    return { decision: 'allow' };
  }
}

export function runMain() {
  let input = '';
  try {
    input = fs.readFileSync(0, 'utf8');
  } catch {
    input = '';
  }
  const verdict = handleHookPayload(input);
  process.stdout.write(JSON.stringify(verdict));
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
}

if (isMainModule()) {
  runMain();
}

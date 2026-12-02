#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { getDataDir, listConversations, resolveTranscript } from '../src/locator.mjs';
import { parseTranscript } from '../src/parser.mjs';
import { renderHandoff, watermarkLevel } from '../src/renderer.mjs';

function printHelp() {
  console.log(`agy-handoff CLI — Zero-API session handoff & context watermark tool

Usage:
  node scripts/cli.mjs list [--limit N]
  node scripts/cli.mjs check [id|latest|prev]
  node scripts/cli.mjs generate [id|latest|prev] [--format md|prompt] [--out path] [--copy]
`);
}

function copyToClipboard(text) {
  if (process.platform === 'win32') {
    // Use PowerShell UTF-8 stdin -> Set-Clipboard so CJK text never corrupts under CP936/GBK consoles.
    const ps = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false); Set-Clipboard -Value ([Console]::In.ReadToEnd())',
      ],
      { input: text, encoding: 'utf8', windowsHide: true }
    );
    if (ps.status === 0) return true;
    return spawnSync('clip.exe', [], { input: text, encoding: 'utf8', windowsHide: true }).status === 0;
  }
  if (process.platform === 'darwin') {
    return spawnSync('pbcopy', [], { input: text, encoding: 'utf8' }).status === 0;
  }
  const xclip = spawnSync('xclip', ['-selection', 'clipboard'], { input: text, encoding: 'utf8' });
  if (xclip.status === 0) return true;
  return spawnSync('xsel', ['--clipboard', '--input'], { input: text, encoding: 'utf8' }).status === 0;
}

function getFlag(args, name) {
  const idx = args.indexOf(name);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null;
}

const [sub, ...rest] = process.argv.slice(2);

switch (sub) {
  case 'list': {
    const limit = Number(getFlag(rest, '--limit') || 10);
    const convs = listConversations({ limit });
    if (convs.length === 0) {
      console.log('No conversations found.');
      break;
    }
    for (const c of convs) {
      const kb = (c.sizeBytes / 1024).toFixed(1);
      const dt = new Date(c.mtimeMs).toISOString().replace('T', ' ').slice(0, 19);
      console.log(`${c.id}  [${c.source}]  ${kb} KB  ${dt}`);
    }
    break;
  }
  case 'check': {
    const target = rest[0] && !rest[0].startsWith('--') ? rest[0] : 'latest';
    const info = resolveTranscript(target);
    const parsed = parseTranscript(info.transcriptPath, { conversationId: info.id });
    const ctxK = (parsed.peakContextTokens / 1000).toFixed(1);
    const lastK = (parsed.lastContextTokens / 1000).toFixed(1);
    console.log(`Conversation: ${info.id} (${info.source})`);
    console.log(`Model:        ${parsed.model || '(unknown)'}`);
    console.log(`Turns:        ${parsed.turns} | Modified files: ${parsed.touchedFiles.length}`);
    console.log(
      `Context:      last=${lastK}k | peak=${ctxK}k | status=${watermarkLevel(parsed.peakContextTokens)}`
    );
    console.log(
      `Tokens:       input=${parsed.totalInputTokens} | cache_read=${parsed.totalCacheReadTokens} | output=${parsed.totalOutputTokens}`
    );
    break;
  }
  case 'generate': {
    const target = rest[0] && !rest[0].startsWith('--') ? rest[0] : 'latest';
    const format = getFlag(rest, '--format') || 'md';
    const outArg = getFlag(rest, '--out');
    const copy = rest.includes('--copy');

    const info = resolveTranscript(target);
    const parsed = parseTranscript(info.transcriptPath, { conversationId: info.id });
    const content = renderHandoff(parsed, { format });

    let outPath = outArg;
    if (!outPath) {
      const dir = path.join(getDataDir(), 'handoffs');
      fs.mkdirSync(dir, { recursive: true });
      outPath = path.join(dir, `handoff-${info.id.slice(0, 8)}-${format}.md`);
    }
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, `${content}\n`, 'utf8');

    const copied = copy ? copyToClipboard(content) : false;

    console.log(content);
    console.log(`\n[saved: ${outPath}${copied ? ' | copied to clipboard' : ''}]`);
    break;
  }
  default:
    printHelp();
    break;
}

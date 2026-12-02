#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

import { formatCodemap } from '../src/formatter.mjs';
import { clearMaps, getDataDir, loadOrBuildMap, refreshMap } from '../src/storage.mjs';

function printHelp() {
  console.log(`agy-codemap CLI — Incremental project architecture map

Usage:
  node scripts/cli.mjs show [dir]     Show cached or freshly scanned codemap
  node scripts/cli.mjs scan [dir]     Force rescan and update cache
  node scripts/cli.mjs export [dir]   Write CODEMAP.md into target directory
  node scripts/cli.mjs clear          Clear all cached maps
`);
}

const [sub, targetArg] = process.argv.slice(2);
const targetDir = path.resolve(targetArg || process.cwd());

switch (sub) {
  case 'show': {
    const { map, fromCache, cachePath } = loadOrBuildMap(targetDir);
    const txt = formatCodemap(map);
    console.log(txt || '(No recognized source modules found)');
    console.log(`\n[cache: ${fromCache ? 'hit' : 'rebuilt'} | ${cachePath}]`);
    break;
  }
  case 'scan': {
    const { map, cachePath } = refreshMap(targetDir);
    const txt = formatCodemap(map);
    console.log(txt || '(No recognized source modules found)');
    console.log(`\n[rescanned | ${cachePath}]`);
    break;
  }
  case 'export': {
    const { map } = refreshMap(targetDir);
    const txt = formatCodemap(map);
    const outPath = path.join(targetDir, 'CODEMAP.md');
    fs.writeFileSync(outPath, `${txt}\n`, 'utf8');
    console.log(`Exported codemap to: ${outPath}`);
    break;
  }
  case 'clear': {
    clearMaps();
    console.log(`Cleared codemap cache in: ${getDataDir()}`);
    break;
  }
  default:
    printHelp();
    break;
}

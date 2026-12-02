import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { computeWorkspaceFingerprint, scanWorkspace } from './scanner.mjs';

export function getDataDir() {
  if (process.env.AGY_CODEMAP_DATA_DIR && process.env.AGY_CODEMAP_DATA_DIR.trim()) {
    return path.resolve(process.env.AGY_CODEMAP_DATA_DIR.trim());
  }
  const base =
    process.env.LOCALAPPDATA ||
    process.env.XDG_CACHE_HOME ||
    path.join(os.homedir(), '.cache');
  return path.join(base, 'agy-codemap');
}

function mapFilePath(workspaceDir) {
  const norm = path.resolve(workspaceDir).toLowerCase();
  const hash = crypto.createHash('sha1').update(norm).digest('hex').slice(0, 12);
  const dir = path.join(getDataDir(), 'maps');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${hash}.json`);
}

export function loadOrBuildMap(workspaceDir) {
  const absDir = path.resolve(workspaceDir);
  const cachePath = mapFilePath(absDir);
  const currentFp = computeWorkspaceFingerprint(absDir);

  if (fs.existsSync(cachePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (cached && cached.fingerprint === currentFp && Array.isArray(cached.projects)) {
        return { map: cached, fromCache: true, cachePath };
      }
    } catch {
      // Rebuild on corrupt cache
    }
  }

  const map = scanWorkspace(absDir);
  try {
    fs.writeFileSync(cachePath, JSON.stringify(map, null, 2), 'utf8');
  } catch {
    // Ignore write failure
  }
  return { map, fromCache: false, cachePath };
}

export function refreshMap(workspaceDir) {
  const absDir = path.resolve(workspaceDir);
  const cachePath = mapFilePath(absDir);
  const map = scanWorkspace(absDir);
  try {
    fs.writeFileSync(cachePath, JSON.stringify(map, null, 2), 'utf8');
  } catch {
    // Ignore write failure
  }
  return { map, fromCache: false, cachePath };
}

export function clearMaps() {
  const mapsDir = path.join(getDataDir(), 'maps');
  if (fs.existsSync(mapsDir)) {
    fs.rmSync(mapsDir, { recursive: true, force: true });
  }
}

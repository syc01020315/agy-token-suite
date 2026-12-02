import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getDataDir() {
  if (process.env.AGY_RTK_DATA_DIR && process.env.AGY_RTK_DATA_DIR.trim()) {
    return path.resolve(process.env.AGY_RTK_DATA_DIR.trim());
  }
  const base =
    process.env.LOCALAPPDATA ||
    process.env.XDG_CACHE_HOME ||
    path.join(os.homedir(), '.cache');
  return path.join(base, 'agy-rtk');
}

function ensureSubdir(...parts) {
  const dir = path.join(getDataDir(), ...parts);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function makeShortId() {
  return crypto.randomBytes(4).toString('hex');
}

export function isDisabled() {
  try {
    return fs.existsSync(path.join(getDataDir(), 'disabled'));
  } catch {
    return false;
  }
}

export function setDisabled(disabled) {
  const dir = ensureSubdir();
  const flagPath = path.join(dir, 'disabled');
  if (disabled) {
    fs.writeFileSync(flagPath, `${new Date().toISOString()}\n`, 'utf8');
  } else if (fs.existsSync(flagPath)) {
    fs.unlinkSync(flagPath);
  }
}

export function writeJobFile(psScriptContent) {
  const jobsDir = ensureSubdir('jobs');
  const id = makeShortId();
  const jobPath = path.join(jobsDir, `${Date.now()}-${id}.ps1`);
  // UTF-8 with BOM ensures Windows PowerShell 5.1 parses UTF-8 Chinese characters accurately.
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  const body = Buffer.from(String(psScriptContent), 'utf8');
  fs.writeFileSync(jobPath, Buffer.concat([bom, body]));
  return { id, jobPath };
}

export function removeJobFile(jobPath) {
  if (!jobPath) return;
  try {
    if (fs.existsSync(jobPath)) fs.unlinkSync(jobPath);
  } catch {
    // Best-effort cleanup
  }
}

export function writeSpillFile(rawText, id = makeShortId()) {
  const spillDir = ensureSubdir('spill');
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const spillPath = path.join(spillDir, `${ts}-${id}.log`);
  fs.writeFileSync(spillPath, String(rawText ?? ''), 'utf8');
  return spillPath;
}

export function appendStat(record) {
  try {
    const dir = ensureSubdir();
    const statsPath = path.join(dir, 'stats.jsonl');
    fs.appendFileSync(statsPath, `${JSON.stringify(record)}\n`, 'utf8');
  } catch {
    // Never fail command execution because of stats IO
  }
}

export function readStats(days = null) {
  const statsPath = path.join(getDataDir(), 'stats.jsonl');
  if (!fs.existsSync(statsPath)) return [];
  const cutoff =
    typeof days === 'number' && Number.isFinite(days) && days > 0
      ? Date.now() - days * 24 * 3600 * 1000
      : null;

  const lines = fs.readFileSync(statsPath, 'utf8').split(/\r?\n/);
  const rows = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (cutoff !== null && obj.ts) {
        const t = Date.parse(obj.ts);
        if (Number.isFinite(t) && t < cutoff) continue;
      }
      rows.push(obj);
    } catch {
      // Skip corrupt lines
    }
  }
  return rows;
}

function pruneDir(dirPath, cutoffMs) {
  if (!fs.existsSync(dirPath)) return 0;
  let removed = 0;
  for (const entry of fs.readdirSync(dirPath)) {
    const full = path.join(dirPath, entry);
    try {
      const st = fs.statSync(full);
      if (st.isFile() && st.mtimeMs < cutoffMs) {
        fs.unlinkSync(full);
        removed++;
      }
    } catch {
      // Ignore locked/vanished files
    }
  }
  return removed;
}

export function cleanupOldFiles(maxAgeHours = 24) {
  const cutoffMs = Date.now() - maxAgeHours * 3600 * 1000;
  const jobsRemoved = pruneDir(path.join(getDataDir(), 'jobs'), cutoffMs);
  const spillsRemoved = pruneDir(path.join(getDataDir(), 'spill'), cutoffMs);
  return { jobsRemoved, spillsRemoved };
}

export function clearAllData() {
  const dir = getDataDir();
  for (const sub of ['jobs', 'spill']) {
    const p = path.join(dir, sub);
    if (fs.existsSync(p)) {
      fs.rmSync(p, { recursive: true, force: true });
    }
  }
  const statsPath = path.join(dir, 'stats.jsonl');
  if (fs.existsSync(statsPath)) fs.unlinkSync(statsPath);
}

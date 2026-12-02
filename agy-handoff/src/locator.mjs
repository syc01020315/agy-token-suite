import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PRODUCT_DIRS = [
  { key: 'app', dirName: 'antigravity' },
  { key: 'cli', dirName: 'antigravity-cli' },
  { key: 'ide', dirName: 'antigravity-ide' },
];

export function getDataDir() {
  if (process.env.AGY_HANDOFF_DATA_DIR && process.env.AGY_HANDOFF_DATA_DIR.trim()) {
    return path.resolve(process.env.AGY_HANDOFF_DATA_DIR.trim());
  }
  const base =
    process.env.LOCALAPPDATA ||
    process.env.XDG_CACHE_HOME ||
    path.join(os.homedir(), '.cache');
  return path.join(base, 'agy-handoff');
}

function getBrainRoots(options = {}) {
  const home = options.homeDir || process.env.AGY_HANDOFF_HOME || os.homedir();
  const roots = [];
  for (const prod of PRODUCT_DIRS) {
    const brainDir = path.join(home, '.gemini', prod.dirName, 'brain');
    if (fs.existsSync(brainDir)) {
      roots.push({ source: prod.key, brainDir });
    }
  }
  return roots;
}

export function listConversations(options = {}) {
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 20;
  const items = [];

  for (const { source, brainDir } of getBrainRoots(options)) {
    let entries = [];
    try {
      entries = fs.readdirSync(brainDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const transcriptPath = path.join(
        brainDir,
        ent.name,
        '.system_generated',
        'logs',
        'transcript.jsonl'
      );
      if (!fs.existsSync(transcriptPath)) continue;
      try {
        const st = fs.statSync(transcriptPath);
        items.push({
          id: ent.name,
          source,
          transcriptPath,
          mtimeMs: st.mtimeMs,
          sizeBytes: st.size,
        });
      } catch {
        // Skip unreadable
      }
    }
  }

  items.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return items.slice(0, limit);
}

export function resolveTranscript(target = 'latest', options = {}) {
  const t = String(target || 'latest').trim();
  if (fs.existsSync(t) && fs.statSync(t).isFile()) {
    return {
      id: path.basename(path.resolve(t, '..', '..', '..')),
      source: 'file',
      transcriptPath: path.resolve(t),
    };
  }

  const all = listConversations({ ...options, limit: 200 });
  if (all.length === 0) {
    throw new Error('No Antigravity transcript.jsonl conversations found.');
  }
  if (t.toLowerCase() === 'latest') {
    return all[0];
  }
  if (t.toLowerCase() === 'prev' || t.toLowerCase() === 'previous') {
    return all[1] || all[0];
  }
  const exact = all.find((c) => c.id === t || c.id.startsWith(t));
  if (!exact) {
    throw new Error(`Conversation not found: ${t}`);
  }
  return exact;
}

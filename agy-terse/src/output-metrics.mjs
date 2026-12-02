import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PRODUCT_DIRS = ['antigravity', 'antigravity-cli', 'antigravity-ide'];

export function resolveTranscript(target = 'latest', options = {}) {
  const t = String(target || 'latest').trim();
  if (fs.existsSync(t) && fs.statSync(t).isFile()) {
    return { id: path.basename(path.resolve(t, '..', '..', '..')), transcriptPath: path.resolve(t) };
  }

  const home = options.homeDir || process.env.AGY_TERSE_HOME || os.homedir();
  const candidates = [];
  for (const prod of PRODUCT_DIRS) {
    const brain = path.join(home, '.gemini', prod, 'brain');
    if (!fs.existsSync(brain)) continue;
    for (const ent of fs.readdirSync(brain, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const p = path.join(brain, ent.name, '.system_generated', 'logs', 'transcript.jsonl');
      if (!fs.existsSync(p)) continue;
      try {
        candidates.push({ id: ent.name, transcriptPath: p, mtimeMs: fs.statSync(p).mtimeMs });
      } catch {
        // Skip unreadable
      }
    }
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (candidates.length === 0) throw new Error('No transcript.jsonl found.');
  if (t.toLowerCase() === 'latest') return candidates[0];
  if (t.toLowerCase() === 'prev' || t.toLowerCase() === 'previous') {
    return candidates[1] || candidates[0];
  }
  const found = candidates.find((c) => c.id === t || c.id.startsWith(t));
  if (!found) throw new Error(`Conversation not found: ${t}`);
  return found;
}

export function measureTranscript(transcriptPath) {
  const lines = fs.readFileSync(transcriptPath, 'utf8').split(/\r?\n/);
  const outputs = [];
  let corruptLines = 0;
  let visibleReplies = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      corruptLines++;
      continue;
    }
    if (obj && obj.type === 'PLANNER_RESPONSE') {
      const tok = Number(obj.output_tokens || 0);
      outputs.push(tok);
      if (typeof obj.content === 'string' && obj.content.trim()) visibleReplies++;
    }
  }

  if (outputs.length === 0) {
    return {
      turns: 0,
      visibleReplies: 0,
      totalOutputTokens: 0,
      avgOutputTokens: 0,
      medianOutputTokens: 0,
      p90OutputTokens: 0,
      maxOutputTokens: 0,
      corruptLines,
    };
  }

  const sorted = [...outputs].sort((a, b) => a - b);
  const total = outputs.reduce((a, b) => a + b, 0);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? sorted[mid]
      : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  const p90Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9));

  return {
    turns: outputs.length,
    visibleReplies,
    totalOutputTokens: total,
    avgOutputTokens: Math.round(total / outputs.length),
    medianOutputTokens: median,
    p90OutputTokens: sorted[p90Idx],
    maxOutputTokens: sorted[sorted.length - 1],
    corruptLines,
  };
}

export function compareMetrics(before, after) {
  const avgDelta = (after.avgOutputTokens || 0) - (before.avgOutputTokens || 0);
  const avgSavedPct =
    before.avgOutputTokens > 0
      ? Math.round(((before.avgOutputTokens - after.avgOutputTokens) / before.avgOutputTokens) * 100)
      : 0;
  return {
    avgDelta,
    avgSavedPct,
    totalDelta: (after.totalOutputTokens || 0) - (before.totalOutputTokens || 0),
  };
}

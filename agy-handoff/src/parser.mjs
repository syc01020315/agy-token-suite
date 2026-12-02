import fs from 'node:fs';
import path from 'node:path';

function safeJsonParse(raw) {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    return JSON.parse(trimmed);
  } catch {
    return raw;
  }
}

function unquoteString(val) {
  const parsed = safeJsonParse(val);
  return typeof parsed === 'string' ? parsed : String(val ?? '');
}

function addUnique(arr, val, max = 30) {
  if (!val || arr.length >= max) return;
  const clean = String(val).trim();
  if (clean && !arr.includes(clean)) arr.push(clean);
}

function extractUserRequest(content) {
  const txt = String(content || '');
  const m = txt.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
  const body = (m ? m[1] : txt).trim();
  if (!body) return '';
  const flat = body.replace(/\s+/g, ' ');
  return flat.length > 140 ? flat.slice(0, 137) + '...' : flat;
}

function extractWorkspaceFromSystem(content) {
  const txt = String(content || '');
  const m = txt.match(/Workspace:\s*([^\r\n]+)/);
  return m ? m[1].trim() : '';
}

export function parseTranscript(transcriptPath, options = {}) {
  const raw = fs.readFileSync(transcriptPath, 'utf8');
  const lines = raw.split(/\r?\n/);

  let conversationId = options.conversationId || '';
  let workspace = '';
  let model = '';
  let turns = 0;
  let totalInputTokens = 0;
  let totalCacheReadTokens = 0;
  let totalOutputTokens = 0;
  let peakContextTokens = 0;
  let lastContextTokens = 0;
  let corruptLines = 0;

  const userRequests = [];
  let steps = [];
  const touchedFiles = [];
  const artifacts = [];
  const recentCommands = [];
  const errors = [];
  let lastAssistantSummary = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let entry;
    try {
      entry = JSON.parse(trimmed);
    } catch {
      corruptLines++;
      continue;
    }

    if (!entry || typeof entry !== 'object') continue;

    if (entry.type === 'USER_INPUT' && entry.source === 'USER_EXPLICIT') {
      const req = extractUserRequest(entry.content);
      if (req) userRequests.push(req);
      continue;
    }

    if (entry.type === 'SYSTEM_MESSAGE' && !workspace) {
      const ws = extractWorkspaceFromSystem(entry.content);
      if (ws) workspace = ws;
      continue;
    }

    if (entry.type === 'PLANNER_RESPONSE') {
      turns++;
      if (entry.model) model = entry.model;
      const inTok = Number(entry.input_tokens || 0);
      const cacheTok = Number(entry.cache_read_tokens || 0);
      const outTok = Number(entry.output_tokens || 0);
      totalInputTokens += inTok;
      totalCacheReadTokens += cacheTok;
      totalOutputTokens += outTok;
      const ctx = inTok + cacheTok;
      lastContextTokens = ctx;
      if (ctx > peakContextTokens) peakContextTokens = ctx;

      if (typeof entry.content === 'string' && entry.content.trim()) {
        const clean = entry.content.replace(/\s+/g, ' ').trim();
        lastAssistantSummary = clean.length > 320 ? clean.slice(0, 317) + '...' : clean;
      }

      if (Array.isArray(entry.tool_calls)) {
        for (const tc of entry.tool_calls) {
          const name = tc?.name || '';
          const args = tc?.args || {};

          if (name === 'update_steps' && args.steps) {
            const parsedSteps = safeJsonParse(args.steps);
            if (Array.isArray(parsedSteps)) {
              steps = parsedSteps
                .filter((s) => s && s.title)
                .map((s) => ({ title: String(s.title), status: String(s.status || 'pending') }));
            }
          } else if (name === 'write_file' || name === 'edit_file') {
            const p = unquoteString(args.Path || args.path);
            if (p) {
              if (args.ArtifactMetadata) addUnique(artifacts, p, 10);
              else addUnique(touchedFiles, p, 30);
            }
          } else if (name === 'mcp_agy-fast_fast_apply_edits') {
            const cwd = unquoteString(args.cwd || '');
            const edits = safeJsonParse(args.edits);
            if (Array.isArray(edits)) {
              for (const ed of edits) {
                if (ed && ed.path) {
                  const full = cwd ? path.join(cwd, String(ed.path)) : String(ed.path);
                  addUnique(touchedFiles, full, 30);
                }
              }
            }
          } else if (name === 'run_command') {
            const summary = unquoteString(args.toolSummary || '');
            const cmd = unquoteString(args.CommandLine || '');
            const label = summary || cmd.replace(/\s+/g, ' ').slice(0, 70);
            if (label) {
              recentCommands.push(label);
              if (recentCommands.length > 8) recentCommands.shift();
            }
          }
        }
      }
      continue;
    }

    if (entry.type === 'GENERIC' && typeof entry.content === 'string') {
      const text = entry.content;
      const specificErr = text.match(
        /^(?:.*(?:AssertionError|SyntaxError|TypeError|ValueError|RuntimeError|ModuleNotFoundError|Error \[ERR_|ReferenceError|PermissionError).*)$/m
      );
      if (specificErr) {
        addUnique(errors, specificErr[0].trim().slice(0, 140), 6);
      } else {
        const genericErr = text.match(
          /^(?:.*(?:Command exited with code [1-9]|FAIL \(exit [1-9]).*)$/m
        );
        if (genericErr) {
          addUnique(errors, genericErr[0].trim().slice(0, 140), 6);
        }
      }
    }
  }

  return {
    conversationId,
    transcriptPath,
    workspace,
    model,
    turns,
    totalInputTokens,
    totalCacheReadTokens,
    totalOutputTokens,
    peakContextTokens,
    lastContextTokens,
    corruptLines,
    userRequests,
    steps,
    touchedFiles,
    artifacts,
    recentCommands,
    errors,
    lastAssistantSummary,
  };
}

// Compact handoff renderer strictly bounded to <= 2500 characters.

export const MAX_HANDOFF_CHARS = 2500;

function fmtTok(n) {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1000) {
    const k = (n / 1000).toFixed(1);
    return `${k.endsWith('.0') ? k.slice(0, -2) : k}k`;
  }
  return String(n);
}

export function watermarkLevel(ctxTokens) {
  if (ctxTokens >= 220000) return 'HIGH (建议立即交接新会话)';
  if (ctxTokens >= 140000) return 'WARN (建议尽快交接或 /compact)';
  return 'OK';
}

function capLength(text, maxChars) {
  if (text.length <= maxChars) return text;
  const suffix = '\n... (handoff truncated to stay compact)';
  return text.slice(0, maxChars - suffix.length) + suffix;
}

export function renderHandoff(parsed, options = {}) {
  const format = options.format === 'prompt' ? 'prompt' : 'md';
  const lines = [];

  if (format === 'prompt') {
    lines.push('请接续以下会话上下文继续推进，无需重复探索已完成部分：');
    lines.push('');
  } else {
    lines.push(`# Session Handoff (${parsed.conversationId || 'unknown'})`);
    lines.push('');
  }

  const meta = [
    parsed.workspace ? `Workspace: \`${parsed.workspace}\`` : null,
    parsed.model ? `Model: \`${parsed.model}\`` : null,
    `Turns: ${parsed.turns}`,
    `Peak Context: ${fmtTok(parsed.peakContextTokens)} (${watermarkLevel(parsed.peakContextTokens)})`,
    `Output: ${fmtTok(parsed.totalOutputTokens)}`,
  ].filter(Boolean);
  lines.push(`- ${meta.join(' | ')}`);

  if (parsed.userRequests.length > 0) {
    lines.push('', '## Goals & Requests');
    for (const req of parsed.userRequests.slice(-5)) {
      lines.push(`- ${req}`);
    }
  }

  if (parsed.steps.length > 0) {
    lines.push('', '## Checklist State');
    for (const st of parsed.steps) {
      const icon =
        st.status === 'done'
          ? '[x]'
          : st.status === 'in_progress'
            ? '[~]'
            : st.status === 'failed'
              ? '[!]'
              : '[ ]';
      lines.push(`- ${icon} ${st.title} (${st.status})`);
    }
  }

  if (parsed.touchedFiles.length > 0) {
    lines.push('', `## Modified / Created Files (${parsed.touchedFiles.length})`);
    const shown = parsed.touchedFiles.slice(-14);
    for (const f of shown) lines.push(`- \`${f}\``);
    if (parsed.touchedFiles.length > shown.length) {
      lines.push(`- ... (+${parsed.touchedFiles.length - shown.length} earlier files)`);
    }
  }

  if (parsed.artifacts.length > 0) {
    lines.push('', '## Key Artifacts');
    for (const a of parsed.artifacts.slice(-4)) lines.push(`- \`${a}\``);
  }

  if (parsed.errors.length > 0) {
    lines.push('', '## Pitfalls / Errors Seen');
    for (const e of parsed.errors.slice(-4)) lines.push(`- ${e}`);
  }

  if (parsed.lastAssistantSummary) {
    lines.push('', '## Latest Status');
    lines.push(parsed.lastAssistantSummary);
  }

  return capLength(lines.join('\n'), MAX_HANDOFF_CHARS);
}

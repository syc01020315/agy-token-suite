// Compact architecture map formatter strictly bounded to <= 1800 UTF-8 bytes.

export const MAX_MAP_BYTES = 1800;

function trimToBytes(text, maxBytes) {
  if (Buffer.byteLength(text, 'utf8') <= maxBytes) return text;
  const suffix = '\n... (codemap truncated)';
  const budget = Math.max(32, maxBytes - Buffer.byteLength(suffix, 'utf8'));
  let end = text.length;
  while (end > 0 && Buffer.byteLength(text.slice(0, end), 'utf8') > budget) {
    end = Math.floor(end * 0.9);
  }
  while (
    end < text.length &&
    Buffer.byteLength(text.slice(0, end + 1), 'utf8') <= budget
  ) {
    end++;
  }
  const cut = text.slice(0, end);
  const lastNl = cut.lastIndexOf('\n');
  const clean = lastNl > cut.length * 0.5 ? cut.slice(0, lastNl) : cut;
  return clean + suffix;
}

function summarizeList(items, limit) {
  if (!items || items.length === 0) return '';
  const shown = items.slice(0, limit);
  const extra = items.length - shown.length;
  return extra > 0 ? `${shown.join(', ')} (+${extra})` : shown.join(', ');
}

export function formatCodemap(map) {
  if (!map || !Array.isArray(map.projects) || map.projects.length === 0) {
    return '';
  }

  const lines = [`[agy-codemap] Workspace: ${map.workspace}`];
  for (const p of map.projects) {
    const stackTag = p.stack.length > 0 ? ` [${p.stack.slice(0, 4).join(', ')}]` : '';
    lines.push(`• ${p.name}${stackTag}`);
    if (p.entrypoints.length > 0) {
      lines.push(`  entry: ${summarizeList(p.entrypoints, 3)}`);
    }
    if (p.commands.length > 0) {
      lines.push(`  cmds: ${summarizeList(p.commands, 3)}`);
    }
    if (p.routes.length > 0) {
      lines.push(`  routes: ${summarizeList(p.routes, 5)}`);
    }
    if (p.tables.length > 0) {
      lines.push(`  tables: ${summarizeList(p.tables, 6)}`);
    }
    if (p.modules.length > 0 && p.routes.length === 0) {
      lines.push(`  modules: ${summarizeList(p.modules, 3)}`);
    }
  }

  return trimToBytes(lines.join('\n'), MAX_MAP_BYTES);
}

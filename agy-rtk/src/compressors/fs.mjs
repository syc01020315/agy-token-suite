// Filesystem listing & search output compressor.

const MAX_FS_LINES = 60;

export function compress(cleanedText) {
  if (!cleanedText) return '';
  const lines = cleanedText
    .split('\n')
    .map((l) => l.replace(/[ \t]{3,}/g, '  '));

  if (lines.length <= MAX_FS_LINES) {
    return lines.join('\n');
  }

  // Count extensions across all lines for a compact breakdown
  const extCounts = new Map();
  let dirCount = 0;
  for (const line of lines) {
    const t = line.trim();
    if (/^d[-a-z]{4,5}\s/i.test(t) || t.endsWith('/') || t.endsWith('\\')) {
      dirCount++;
      continue;
    }
    const m = t.match(/(\.[A-Za-z0-9]{1,8})(?::\d+|$|\s)/);
    if (m) {
      const ext = m[1].toLowerCase();
      extCounts.set(ext, (extCounts.get(ext) || 0) + 1);
    }
  }

  const topExts = [...extCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([ext, n]) => `${ext}:${n}`);
  const summaryParts = [`${lines.length} lines total`];
  if (dirCount > 0) summaryParts.push(`dirs:${dirCount}`);
  if (topExts.length > 0) summaryParts.push(`top: ${topExts.join(', ')}`);

  return [
    ...lines.slice(0, MAX_FS_LINES),
    `... (+${lines.length - MAX_FS_LINES} omitted | ${summaryParts.join(' | ')})`,
  ].join('\n');
}

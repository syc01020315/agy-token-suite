// JavaScript / TypeScript tooling compressor: npm, pnpm, yarn, tsc, eslint, vitest, jest, vite.

const NPM_NOISE_RE =
  /^(?:npm (?:http|timing|verb|sill|notice)\b|\d+\s+packages?\s+are looking for funding|run `npm fund`|Progress:|Resolving:|Fetching:|Packages:\s*\+|Downloading\s+|WARN\s+deprecated\s+)/i;

export function compress(cleanedText, { exitCode = 0, subcommand } = {}) {
  if (!cleanedText) return '';
  const lines = cleanedText.split('\n');

  if (['install', 'i', 'ci', 'add', 'update'].includes(subcommand)) {
    const kept = [];
    for (const line of lines) {
      const t = line.trim();
      if (!t) continue;
      if (NPM_NOISE_RE.test(t)) continue;
      kept.push(line);
    }
    if (kept.length > 40) {
      return [
        ...kept.slice(0, 20),
        `... (+${kept.length - 30} lines omitted)`,
        ...kept.slice(-10),
      ].join('\n');
    }
    return kept.join('\n') || cleanedText;
  }

  // Test / build / typecheck
  const kept = [];
  let assetRows = 0;
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (NPM_NOISE_RE.test(t)) continue;
    // Drop passing individual test lines when failing
    if (exitCode !== 0 && /^(?:✓|√|PASS\b|ok\s+\d+)/.test(t)) continue;
    // Cap Vite/webpack bundle asset tables after 12 entries
    if (/\.(?:js|css|woff2?|png|svg)\s+\d+(?:\.\d+)?\s*(?:kB|MB)\b/.test(t)) {
      assetRows++;
      if (assetRows > 12) continue;
    }
    kept.push(line);
  }
  if (assetRows > 12) {
    kept.push(`... (+${assetRows - 12} more bundle assets)`);
  }

  if (kept.length > 70) {
    return [
      ...kept.slice(0, 40),
      `... (+${kept.length - 60} lines omitted)`,
      ...kept.slice(-20),
    ].join('\n');
  }
  return kept.join('\n') || cleanedText;
}

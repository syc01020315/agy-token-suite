// Python pip / uv pip / conda output compressor.

const NOISE_LINE_RE =
  /^(?:Looking in indexes:|Collecting |Downloading |Using cached |Requirement already satisfied:|Installing build dependencies:|Getting requirements to build wheel:|Preparing metadata|Created wheel for |Stored in directory:|Building wheels for collected packages:|Building wheel for |Installing collected packages:|Uninstalling |Successfully uninstalled .*|[-━─]+\s+\d|^\s*\d+(\.\d+)?\/\d+(\.\d+)?\s*(?:kB|MB|GB))/i;

export function compress(cleanedText, { exitCode = 0 } = {}) {
  if (!cleanedText) return '';
  const lines = cleanedText.split('\n');

  const kept = [];
  const seenWarnings = new Map();
  let collectedCount = 0;
  let downloadedCount = 0;
  let satisfiedCount = 0;
  let inErrorBlock = false;

  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      if (inErrorBlock) kept.push('');
      continue;
    }

    // Always capture errors and Python tracebacks completely
    if (
      /^(?:ERROR:|Traceback \(most recent call last\):|error:|× |╰─>|PipError|ResolutionImpossible)/i.test(
        t
      )
    ) {
      inErrorBlock = true;
      kept.push(line);
      continue;
    }
    if (inErrorBlock) {
      kept.push(line);
      continue;
    }

    if (/^WARNING:/i.test(t)) {
      seenWarnings.set(t, (seenWarnings.get(t) || 0) + 1);
      continue;
    }

    if (/^Successfully installed\s+(.+)$/i.test(t)) {
      const pkgs = t.replace(/^Successfully installed\s+/i, '').trim().split(/\s+/);
      if (pkgs.length > 20) {
        kept.push(
          `Successfully installed ${pkgs.length} packages: ${pkgs.slice(0, 8).join(', ')}, ... (+${pkgs.length - 8} more)`
        );
      } else {
        kept.push(t);
      }
      continue;
    }

    if (/^Successfully uninstalled\s+/i.test(t)) {
      kept.push(t);
      continue;
    }

    if (/^Collecting /i.test(t)) {
      collectedCount++;
      continue;
    }
    if (/^Downloading /i.test(t)) {
      downloadedCount++;
      continue;
    }
    if (/^Requirement already satisfied:/i.test(t)) {
      satisfiedCount++;
      continue;
    }

    if (NOISE_LINE_RE.test(t)) continue;

    // Keep version tables / pip list / conda summaries (capped below)
    kept.push(line);
  }

  const out = [];
  if (collectedCount > 0 || downloadedCount > 0 || satisfiedCount > 0) {
    const parts = [];
    if (collectedCount) parts.push(`collected ${collectedCount}`);
    if (downloadedCount) parts.push(`downloaded ${downloadedCount}`);
    if (satisfiedCount) parts.push(`already satisfied ${satisfiedCount}`);
    out.push(`pip activity: ${parts.join(', ')}`);
  }

  for (const [warn, count] of seenWarnings.entries()) {
    out.push(count > 1 ? `${warn} (x${count})` : warn);
  }

  if (kept.length > 60 && exitCode === 0) {
    out.push(...kept.slice(0, 40));
    out.push(`... (+${kept.length - 50} more lines)`);
    out.push(...kept.slice(-10));
  } else {
    out.push(...kept);
  }

  return out.join('\n').trim();
}

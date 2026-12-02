// Python pytest / unittest output compressor.

export function compress(cleanedText, { exitCode = 0 } = {}) {
  if (!cleanedText) return '';
  const lines = cleanedText.split('\n');

  // Identify summary line (e.g., "=== 42 passed in 1.23s ===" or "Ran 15 tests in 0.2s")
  const summaryRe =
    /^=+\s.*\b(?:passed|failed|error|errors|skipped|xfailed)\b.*=+$/i;
  const unittestEndRe = /^(?:Ran \d+ tests? in |OK\b|FAILED \()/;

  if (exitCode === 0) {
    const kept = [];
    let inWarnings = false;
    const warnSet = new Set();
    for (const line of lines) {
      const t = line.trim();
      if (/^=+\s*warnings summary\s*=+$/i.test(t)) {
        inWarnings = true;
        continue;
      }
      if (summaryRe.test(t) || unittestEndRe.test(t)) {
        inWarnings = false;
        kept.push(t);
        continue;
      }
      if (inWarnings && t && !t.startsWith('-- Docs:')) {
        warnSet.add(t);
      }
    }
    if (kept.length > 0) {
      const out = [];
      if (warnSet.size > 0) {
        out.push(`warnings (${warnSet.size} unique):`);
        out.push(...[...warnSet].slice(0, 5));
      }
      out.push(...kept);
      return out.join('\n');
    }
    return cleanedText;
  }

  // Non-zero exit code: drop passed lines & verbose header noise, preserve failures + traceback + summary
  const out = [];
  let inFailureSection = false;
  let inShortSummary = false;

  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (/^=+\s*(?:FAILURES|ERRORS)\s*=+$/i.test(t)) {
      inFailureSection = true;
      inShortSummary = false;
      out.push(t);
      continue;
    }
    if (/^=+\s*short test summary info\s*=+$/i.test(t)) {
      inShortSummary = true;
      inFailureSection = false;
      out.push(t);
      continue;
    }
    if (/^=+\s*warnings summary\s*=+$/i.test(t)) {
      inFailureSection = false;
      inShortSummary = false;
      continue;
    }
    if (summaryRe.test(t) || unittestEndRe.test(t)) {
      inFailureSection = false;
      inShortSummary = false;
      out.push(t);
      continue;
    }
    if (inShortSummary || /^(?:FAILED|ERROR)\s+/.test(t)) {
      out.push(line);
      continue;
    }
    if (inFailureSection) {
      // Skip noisy internal site-packages frames while keeping user code & assertion lines
      if (
        /[\\/]site-packages[\\/]/.test(line) &&
        !/^(?:E\s+|>\s+|FAILED|AssertionError|Error)/.test(t)
      ) {
        continue;
      }
      out.push(line);
      continue;
    }
    // Keep standalone unittest failure / traceback lines
    if (/^(?:FAIL:|ERROR:|Traceback|AssertionError|E\s+)/.test(t)) {
      out.push(line);
    }
  }

  return out.length > 0 ? out.join('\n') : cleanedText;
}

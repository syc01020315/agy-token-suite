// Stage 0 universal terminal output cleaning: ANSI, \r progress bars, trailing spaces, blank & duplicate floods.

// Covers CSI (\x1b[...), OSC (\x1b]...\x07 or \x1b\\), and 2-byte ESC sequences.
const ANSI_RE =
  /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-Z\\-_]/g;

export function stripAnsi(text) {
  if (!text) return '';
  return String(text).replace(ANSI_RE, '');
}

export function applyCarriageReturns(text) {
  if (!text) return '';
  // Normalize CRLF -> LF first, then collapse bare \r progress overwrites per line.
  const normalized = String(text).replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const out = [];
  for (const line of lines) {
    if (!line.includes('\r')) {
      out.push(line);
      continue;
    }
    const segments = line.split('\r');
    let finalSeg = '';
    for (let i = segments.length - 1; i >= 0; i--) {
      if (segments[i].length > 0) {
        finalSeg = segments[i];
        break;
      }
    }
    out.push(finalSeg);
  }
  return out.join('\n');
}

export function collapseRepeatedLines(lines, minRepeat = 3) {
  if (!Array.isArray(lines) || lines.length === 0) return [];
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const cur = lines[i];
    let j = i + 1;
    // Do not collapse empty lines here (blank-line collapsing handles them separately).
    if (cur.trim().length > 0) {
      while (j < lines.length && lines[j] === cur) {
        j++;
      }
    }
    const count = j - i;
    if (count >= minRepeat) {
      out.push(`${cur} (x${count} repeated)`);
    } else {
      for (let k = i; k < j; k++) out.push(lines[k]);
    }
    i = j;
  }
  return out;
}

export function cleanOutput(rawText) {
  if (!rawText) return '';
  let text = stripAnsi(rawText);
  text = applyCarriageReturns(text);

  const trimmed = text.split('\n').map((line) => line.replace(/[ \t]+$/g, ''));

  // Collapse >= 2 consecutive blank lines down to a single blank line (spec: >=3 newlines -> 1 blank line).
  const collapsedBlanks = [];
  let blankRun = 0;
  for (const line of trimmed) {
    if (line.length === 0) {
      blankRun++;
      if (blankRun <= 1) collapsedBlanks.push('');
    } else {
      blankRun = 0;
      collapsedBlanks.push(line);
    }
  }

  // Trim leading/trailing empty lines
  while (collapsedBlanks.length > 0 && collapsedBlanks[0] === '') {
    collapsedBlanks.shift();
  }
  while (
    collapsedBlanks.length > 0 &&
    collapsedBlanks[collapsedBlanks.length - 1] === ''
  ) {
    collapsedBlanks.pop();
  }

  return collapseRepeatedLines(collapsedBlanks).join('\n');
}

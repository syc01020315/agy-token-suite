// Generic bounded output compressor: preserves head, error excerpts, and tail.

const MAX_LINES = 80;
const MAX_CHARS = 4500;
const HEAD_LINES = 35;
const TAIL_LINES = 30;
const ERROR_LINE_RE =
  /\b(?:error|exception|traceback|fatal|failed|panic|errno|syntaxerror|typeerror|valueerror|runtimeerror|modulenotfounderror)\b/i;

export function compress(cleanedText) {
  if (!cleanedText) return '';
  const lines = cleanedText.split('\n');

  if (lines.length <= MAX_LINES && cleanedText.length <= MAX_CHARS) {
    return cleanedText;
  }

  if (lines.length > MAX_LINES) {
    const head = lines.slice(0, HEAD_LINES);
    const tail = lines.slice(-TAIL_LINES);
    const middle = lines.slice(HEAD_LINES, -TAIL_LINES);

    // Preserve up to 12 error/traceback lines from the omitted middle section
    const midErrors = [];
    for (const line of middle) {
      if (ERROR_LINE_RE.test(line)) {
        midErrors.push(line);
        if (midErrors.length >= 12) break;
      }
    }

    const omittedCount = middle.length - midErrors.length;
    const out = [...head];
    if (midErrors.length > 0) {
      out.push(`... (${omittedCount} middle lines omitted; key error excerpts kept) ...`);
      out.push(...midErrors);
      out.push('... (tail) ...');
    } else {
      out.push(`... (${middle.length} middle lines omitted) ...`);
    }
    out.push(...tail);
    const joined = out.join('\n');
    return joined.length <= MAX_CHARS
      ? joined
      : `${joined.slice(0, 2200)}\n... (${joined.length - 4000} chars omitted) ...\n${joined.slice(-1800)}`;
  }

  // Fewer than MAX_LINES but very long lines (> MAX_CHARS)
  return `${cleanedText.slice(0, 2200)}\n... (${cleanedText.length - 4000} chars omitted) ...\n${cleanedText.slice(-1800)}`;
}

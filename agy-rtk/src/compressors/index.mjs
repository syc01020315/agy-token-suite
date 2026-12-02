import { cleanOutput } from '../clean.mjs';
import { compress as compressGit } from './git.mjs';
import { compress as compressPip } from './pip.mjs';
import { compress as compressPytest } from './pytest.mjs';
import { compress as compressJs } from './js.mjs';
import { compress as compressFs } from './fs.mjs';
import { compress as compressGeneric } from './generic.mjs';

const MIN_SAVED_CHARS = 300;
const MIN_SAVED_PCT = 15;

const DISPATCH = {
  git: compressGit,
  pip: compressPip,
  pytest: compressPytest,
  js: compressJs,
  fs: compressFs,
  generic: compressGeneric,
};

function tailLines(text, count = 25) {
  const lines = text.split('\n');
  return lines.slice(-count).join('\n');
}

export function compressOutput(rawText, options = {}) {
  const raw = String(rawText ?? '');
  const mode = options.mode && DISPATCH[options.mode] ? options.mode : 'generic';
  const exitCode = Number.isInteger(options.exitCode) ? options.exitCode : 0;
  const subcommand = options.subcommand ?? null;
  const origChars = raw.length;

  const cleaned = cleanOutput(raw);
  const domainFn = DISPATCH[mode];
  let body = domainFn(cleaned, { exitCode, subcommand });

  // Secondary safety cap if a domain compressor left a huge wall of text
  if (mode !== 'generic' && body.length > 6000) {
    body = compressGeneric(body);
  }

  // Non-zero exit guard: never return blank output when the command failed with output
  if (exitCode !== 0 && !body.trim() && cleaned.trim()) {
    body = tailLines(cleaned, 30);
  }

  const savedChars = Math.max(0, origChars - body.length);
  const savedPct = origChars > 0 ? Math.round((savedChars / origChars) * 100) : 0;

  if (savedChars < MIN_SAVED_CHARS || savedPct < MIN_SAVED_PCT) {
    // Output was already small or not meaningfully compressed: return cleaned/verbatim without spillover
    const passthrough = cleaned.length < origChars ? cleaned : raw;
    return {
      output: passthrough,
      compressed: false,
      origChars,
      compChars: passthrough.length,
      savedChars: Math.max(0, origChars - passthrough.length),
      savedPct:
        origChars > 0
          ? Math.round((Math.max(0, origChars - passthrough.length) / origChars) * 100)
          : 0,
      estSavedTokens: Math.round(Math.max(0, origChars - passthrough.length) / 3.5),
      spillPath: null,
    };
  }

  let spillPath = null;
  if (typeof options.writeSpill === 'function') {
    try {
      spillPath = options.writeSpill(raw);
    } catch {
      spillPath = null;
    }
  }

  const estSavedTokens = Math.round(savedChars / 3.5);
  const footerParts = [
    `mode=${mode}`,
    `${origChars}→${body.length} chars (~${estSavedTokens} tok saved, -${savedPct}%)`,
  ];
  if (spillPath) footerParts.push(`raw: ${spillPath}`);
  const footer = `[agy-rtk: ${footerParts.join(' | ')}]`;
  const finalOutput = body ? `${body}\n${footer}` : footer;

  return {
    output: finalOutput,
    compressed: true,
    origChars,
    compChars: finalOutput.length,
    savedChars: Math.max(0, origChars - finalOutput.length),
    savedPct,
    estSavedTokens,
    spillPath,
  };
}

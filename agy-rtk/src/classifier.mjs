// Command classifier & safe bypass engine for Antigravity PreToolUse hook.

const SELF_GUARD_RE =
  /exec-compact\.mjs|pre-tool-hook\.mjs|agy-rtk[\\/]+scripts[\\/]+cli\.mjs/i;

const OPT_OUT_RE = /(?:^|\s)#\s*raw\b|\bAGY_RTK\s*=\s*["']?0["']?|\bRTK_OFF\s*=\s*["']?1["']?/i;
const OPT_IN_RE = /(?:^|\s)#\s*rtk\b/i;

const INTERACTIVE_RE =
  /^(?:vim|nvim|vi|nano|emacs|ssh|scp|sftp|less|more|top|htop|irb|psql|mysql|sqlite3)\b|^docker\s+exec\s+[^\n]*-[a-z]*i[a-z]*t|^docker\s+run\s+[^\n]*-[a-z]*i[a-z]*t/i;

const BARE_REPL_RE = /^(?:python|python3|py|node|pwsh|powershell|cmd)(?:\.exe)?\s*$/i;

const TRIVIAL_RE =
  /^(?:pwd|hostname|whoami|where(?:\.exe)?|which|echo|type)\b|^(?:node|python|python3|py|git|npm|pnpm|yarn|pip|cargo|go|rustc)\s+(?:-v|-V|--version)\s*$|^git\s+(?:rev-parse|branch\s+--show-current|config\s+--get)\b/i;

const BOUNDED_PIPE_RE = /\|\s*(?:Select-Object\s+-First|head\s+-n|tail\s+-n|Measure-Object)\b/i;

const GIT_NOISY_SUBS = new Set([
  'status',
  'diff',
  'log',
  'show',
  'push',
  'pull',
  'fetch',
  'clone',
  'add',
  'commit',
  'checkout',
  'rebase',
]);

export function sanitizePreview(commandLine, maxLen = 80) {
  const flat = String(commandLine ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim();
  if (flat.length <= maxLen) return flat;
  return flat.slice(0, Math.max(1, maxLen - 3)) + '...';
}

function stripLeadingInvokers(cmd) {
  let s = cmd.trim();
  // Strip leading PowerShell env assignments or directory changes (cd / Set-Location / Push-Location)
  let changed = true;
  while (changed) {
    changed = false;
    const envNext = s.replace(/^\$env:[A-Za-z0-9_]+\s*=\s*[^;\n]+;\s*/i, '');
    if (envNext !== s) {
      s = envNext;
      changed = true;
      continue;
    }
    const cdNext = s.replace(
      /^(?:cd|Set-Location|Push-Location)\s+[^;&\n]+(?:;|&&)\s*/i,
      ''
    );
    if (cdNext !== s) {
      s = cdNext;
      changed = true;
    }
  }
  // Strip leading PowerShell call operator `& ` and quote-wrapped exe paths
  if (s.startsWith('& ')) {
    s = s.slice(2).trim();
  }
  const quotedExe = s.match(/^["']([^"']+)["'](?:\s+(.*))?$/s);
  if (quotedExe) {
    const exeName = quotedExe[1].split(/[\\/]/).pop() || quotedExe[1];
    const rest = quotedExe[2] || '';
    s = `${exeName}${rest ? ' ' + rest : ''}`;
  }
  return s.trim();
}

function allow(reason, preview) {
  return { action: 'allow', mode: null, subcommand: null, reason, preview };
}

function rewrite(mode, subcommand, reason, preview) {
  return { action: 'rewrite', mode, subcommand, reason, preview };
}

export function classifyCommand(commandLine, options = {}) {
  const raw = String(commandLine ?? '');
  const trimmed = raw.trim();
  const preview = sanitizePreview(trimmed);

  if (options.disabled) return allow('disabled', preview);
  if (options.isDaemon) return allow('daemon', preview);
  if (!trimmed) return allow('empty', preview);
  if (SELF_GUARD_RE.test(trimmed)) return allow('self-guard', preview);
  if (OPT_OUT_RE.test(trimmed)) return allow('opt-out', preview);

  const isMultiLine = /\r?\n/.test(trimmed);
  const normalized = stripLeadingInvokers(trimmed);

  if (!isMultiLine) {
    if (INTERACTIVE_RE.test(normalized) || BARE_REPL_RE.test(normalized)) {
      return allow('interactive', preview);
    }
    if (TRIVIAL_RE.test(normalized)) {
      return allow('trivial', preview);
    }
    if (BOUNDED_PIPE_RE.test(trimmed) && !OPT_IN_RE.test(trimmed)) {
      return allow('already-bounded', preview);
    }
  }

  // Explicit opt-in always wraps unless matched to a more specific domain below
  const forceWrap = OPT_IN_RE.test(trimmed);

  // 1. Git
  const gitMatch = normalized.match(/^git(?:\.exe)?\s+(?:-[A-Za-z]\s+\S+\s+)*([a-z-]+)\b/i);
  if (gitMatch) {
    const sub = gitMatch[1].toLowerCase();
    if (GIT_NOISY_SUBS.has(sub)) {
      return rewrite('git', sub, `git ${sub}`, preview);
    }
    if (sub === 'branch' && /-(?:a|vv|r)\b/.test(normalized)) {
      return rewrite('git', 'branch', 'git branch verbose', preview);
    }
  }

  // 2. Python pip / uv pip / conda
  const pipDirect = normalized.match(/^(?:pip|pip3)(?:\.exe)?\s+([a-z-]+)/i);
  if (pipDirect) {
    const sub = pipDirect[1].toLowerCase();
    if (['install', 'uninstall', 'list', 'freeze', 'check', 'download'].includes(sub)) {
      return rewrite('pip', sub, `pip ${sub}`, preview);
    }
  }
  const pyPip = normalized.match(
    /^(?:python|python3|py)(?:\.exe)?\s+-m\s+pip\s+([a-z-]+)/i
  );
  if (pyPip) {
    const sub = pyPip[1].toLowerCase();
    if (['install', 'uninstall', 'list', 'freeze', 'check', 'download'].includes(sub)) {
      return rewrite('pip', sub, `python -m pip ${sub}`, preview);
    }
  }
  const uvPip = normalized.match(/^uv(?:\.exe)?\s+pip\s+([a-z-]+)/i);
  if (uvPip) {
    return rewrite('pip', uvPip[1].toLowerCase(), `uv pip ${uvPip[1]}`, preview);
  }
  const condaMatch = normalized.match(/^conda(?:\.bat|\.exe)?\s+(install|update|create|list)\b/i);
  if (condaMatch) {
    return rewrite('pip', condaMatch[1].toLowerCase(), `conda ${condaMatch[1]}`, preview);
  }

  // 3. Python pytest / unittest
  if (/^pytest(?:\.exe)?\b/i.test(normalized) || /^(?:python|python3|py)(?:\.exe)?\s+-m\s+pytest\b/i.test(normalized)) {
    return rewrite('pytest', 'pytest', 'pytest', preview);
  }
  if (/^(?:python|python3|py)(?:\.exe)?\s+-m\s+unittest\b/i.test(normalized) || /^unittest\b/i.test(normalized)) {
    return rewrite('pytest', 'unittest', 'unittest', preview);
  }

  // 4. JS / TS tooling
  const jsMgr = normalized.match(/^(npm|pnpm|yarn)(?:\.cmd|\.exe)?\s+([a-z:-]+)/i);
  if (jsMgr) {
    const sub = jsMgr[2].toLowerCase();
    if (['install', 'i', 'ci', 'add', 'update', 'test', 'run', 'build', 'audit', 'ls', 'list'].includes(sub)) {
      return rewrite('js', sub, `${jsMgr[1]} ${sub}`, preview);
    }
  }
  const npxTool = normalized.match(/^npx(?:\.cmd|\.exe)?\s+(?:--yes\s+)?(tsc|vitest|jest|eslint|vite|next|playwright)\b/i);
  if (npxTool) {
    return rewrite('js', npxTool[1].toLowerCase(), `npx ${npxTool[1]}`, preview);
  }
  const directJs = normalized.match(/^(vitest|jest|tsc|eslint|vite)(?:\.cmd|\.exe)?\b/i);
  if (directJs) {
    return rewrite('js', directJs[1].toLowerCase(), directJs[1], preview);
  }

  // 5. Filesystem & search listings
  if (/^(?:Get-ChildItem|gci|ls|dir|tree)(?:\.exe)?\b/i.test(normalized)) {
    return rewrite('fs', 'ls', 'filesystem listing', preview);
  }
  if (/^(?:rg|grep|Select-String|findstr)(?:\.exe)?\b/i.test(normalized)) {
    return rewrite('fs', 'search', 'search output', preview);
  }

  // 6. Rust / Go / Build / Docker -> generic
  if (/^(?:cargo|go|make|cmake|dotnet|mvn|gradle|docker)(?:\.exe)?\s+(?:build|test|check|clippy|logs|ps|images|compose|run)\b/i.test(normalized)) {
    return rewrite('generic', 'build', 'build/container command', preview);
  }

  // 7. Generic multi-line / long script or explicit `# rtk` opt-in
  if (forceWrap || (isMultiLine && trimmed.length > 140) || trimmed.length > 220) {
    return rewrite('generic', 'script', forceWrap ? 'explicit opt-in' : 'long/multiline script', preview);
  }

  return allow('not-noisy', preview);
}

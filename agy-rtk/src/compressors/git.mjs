// Git output compressor: status, diff, log, push/pull/fetch/clone.

const LOCKFILE_RE =
  /(?:^|\/)(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|Cargo\.lock|composer\.lock|Gemfile\.lock|uv\.lock)$|\.(?:min\.js|min\.css|map|svg|lock)$/i;

const MAX_STATUS_ITEMS = 30;
const MAX_LOG_COMMITS = 30;

function compressStatus(text) {
  const lines = text.split('\n');
  let branch = '';
  let tracking = '';
  const staged = [];
  const modified = [];
  const untracked = [];
  const extra = [];
  let section = '';

  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (/^\(use "git /.test(t)) continue;

    if (t.startsWith('On branch ')) {
      branch = t.slice('On branch '.length).trim();
      continue;
    }
    if (t.startsWith('HEAD detached ')) {
      branch = t;
      continue;
    }
    if (t.startsWith('Your branch ')) {
      tracking = t;
      continue;
    }
    if (t.startsWith('Changes to be committed:')) {
      section = 'staged';
      continue;
    }
    if (t.startsWith('Changes not staged for commit:')) {
      section = 'modified';
      continue;
    }
    if (t.startsWith('Untracked files:')) {
      section = 'untracked';
      continue;
    }
    if (t.startsWith('Unmerged paths:')) {
      section = 'modified';
      continue;
    }
    if (/^nothing to commit|^no changes added to commit|^nothing added to commit/.test(t)) {
      if (staged.length === 0 && modified.length === 0 && untracked.length === 0) {
        extra.push(t);
      }
      continue;
    }

    if (section === 'staged') staged.push(t);
    else if (section === 'modified') modified.push(t);
    else if (section === 'untracked') untracked.push(t);
    else extra.push(t);
  }

  // Fallback for `--short` / porcelain or non-standard status formats
  if (!branch && staged.length === 0 && modified.length === 0 && untracked.length === 0) {
    return lines.length > 60
      ? [...lines.slice(0, 50), `... (+${lines.length - 50} more lines)`].join('\n')
      : text;
  }

  const out = [];
  if (branch) out.push(`branch: ${branch}${tracking ? ` (${tracking})` : ''}`);

  const emitGroup = (label, arr) => {
    if (arr.length === 0) return;
    out.push(`${label} (${arr.length}):`);
    const shown = arr.slice(0, MAX_STATUS_ITEMS);
    for (const item of shown) out.push(`  ${item}`);
    if (arr.length > MAX_STATUS_ITEMS) {
      out.push(`  ... (+${arr.length - MAX_STATUS_ITEMS} more)`);
    }
  };

  emitGroup('staged', staged);
  emitGroup('modified', modified);
  emitGroup('untracked', untracked);
  for (const e of extra) out.push(e);
  return out.join('\n');
}

function compressDiff(text) {
  const lines = text.split('\n');
  const out = [];
  let inCollapsedFile = false;
  let collapsedAdds = 0;
  let collapsedDels = 0;
  let collapsedFile = '';
  let contextStreak = 0;

  const flushCollapsed = () => {
    if (!inCollapsedFile) return;
    out.push(`diff --git ${collapsedFile} [collapsed generated/lockfile: +${collapsedAdds}/-${collapsedDels} lines]`);
    inCollapsedFile = false;
    collapsedAdds = 0;
    collapsedDels = 0;
    collapsedFile = '';
  };

  for (const line of lines) {
    if (line.startsWith('diff --git ')) {
      flushCollapsed();
      contextStreak = 0;
      const m = line.match(/diff --git a\/(.+?) b\/(.+)$/);
      const filePath = m ? m[2] : line;
      if (LOCKFILE_RE.test(filePath)) {
        inCollapsedFile = true;
        collapsedFile = filePath;
      } else {
        out.push(line);
      }
      continue;
    }

    if (inCollapsedFile) {
      if (line.startsWith('+') && !line.startsWith('+++')) collapsedAdds++;
      else if (line.startsWith('-') && !line.startsWith('---')) collapsedDels++;
      continue;
    }

    if (
      line.startsWith('@@ ') ||
      line.startsWith('--- ') ||
      line.startsWith('+++ ') ||
      line.startsWith('new file mode') ||
      line.startsWith('deleted file mode') ||
      line.startsWith('rename ') ||
      line.startsWith('Binary files ')
    ) {
      contextStreak = 0;
      out.push(line);
      continue;
    }

    if (line.startsWith('index ')) continue;

    if (line.startsWith('+') || line.startsWith('-')) {
      contextStreak = 0;
      out.push(line);
      continue;
    }

    // Keep at most 1 unchanged context line around changes
    if (line.startsWith(' ')) {
      contextStreak++;
      if (contextStreak <= 1) out.push(line);
      continue;
    }

    out.push(line);
  }
  flushCollapsed();
  return out.join('\n');
}

function compressLog(text) {
  const lines = text.split('\n');
  // Detect multi-line standard `commit <hash>` format
  if (!/^commit [0-9a-f]{7,40}/i.test(lines[0] || '')) {
    if (lines.length <= MAX_LOG_COMMITS) return text;
    return [
      ...lines.slice(0, MAX_LOG_COMMITS),
      `... (+${lines.length - MAX_LOG_COMMITS} more commits)`,
    ].join('\n');
  }

  const commits = [];
  let cur = null;
  for (const line of lines) {
    if (/^commit [0-9a-f]{7,40}/i.test(line)) {
      if (cur) commits.push(cur);
      cur = { hash: line.split(/\s+/)[1].slice(0, 8), author: '', date: '', subject: '' };
    } else if (cur) {
      if (line.startsWith('Author:')) {
        cur.author = line.slice(7).replace(/<[^>]+>/g, '').trim();
      } else if (line.startsWith('Date:')) {
        cur.date = line.slice(5).trim().split(/\s+/).slice(0, 4).join(' ');
      } else if (line.trim() && !cur.subject && !line.startsWith('Merge:')) {
        cur.subject = line.trim();
      }
    }
  }
  if (cur) commits.push(cur);

  const shown = commits
    .slice(0, MAX_LOG_COMMITS)
    .map((c) => `${c.hash} | ${c.date} | ${c.author} | ${c.subject}`);
  if (commits.length > MAX_LOG_COMMITS) {
    shown.push(`... (+${commits.length - MAX_LOG_COMMITS} more commits)`);
  }
  return shown.join('\n');
}

function compressTransfer(text) {
  const lines = text.split('\n');
  const kept = lines.filter(
    (l) =>
      !/^(?:remote:\s*)?(?:Enumerating|Counting|Compressing|Writing|Receiving|Resolving)\s+(?:objects|deltas):/i.test(
        l.trim()
      )
  );
  return kept.join('\n') || text;
}

export function compress(cleanedText, { subcommand } = {}) {
  if (!cleanedText) return '';
  if (subcommand === 'status') return compressStatus(cleanedText);
  if (subcommand === 'diff' || subcommand === 'show') return compressDiff(cleanedText);
  if (subcommand === 'log') return compressLog(cleanedText);
  if (['push', 'pull', 'fetch', 'clone'].includes(subcommand)) {
    return compressTransfer(cleanedText);
  }
  return cleanedText;
}

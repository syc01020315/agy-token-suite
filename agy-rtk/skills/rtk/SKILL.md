---
name: rtk
description: Use when the user asks about agy-rtk terminal output compression, wants to view token-saving statistics, test how a command is classified, inspect a raw spilled command log, pause/resume agy-rtk compression, clean spill logs, or bypass compression for a single command.
---

# AGY RTK — Windows Terminal Output Compression Guide

`agy-rtk` transparently compresses verbose `run_command` outputs via an Antigravity `PreToolUse` hook (`hooks.json`) with **zero MCP tool-schema overhead** and **zero always-on rule tax**.

## 1. Management CLI

Plugin root: `%USERPROFILE%\.gemini\config\plugins\agy-rtk`
Runtime state & spill logs: `%LOCALAPPDATA%\agy-rtk\`

```powershell
# View token-saving report (default last 7 days)
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" stats --days 7

# Dry-run test whether a command is rewritten or bypassed
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" test "pip install -U heretic-llm"

# Pause or resume PreToolUse compression (without modifying config.json)
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" toggle off
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" toggle on

# Clean up old spill logs, temp jobs, and stats
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" clean
```

## 2. Bypassing Compression for a Single Command

Append `# raw` or set `AGY_RTK=0` to let a command run completely untouched:

```powershell
git diff HEAD~1 # raw
```

Daemon commands (`IsDaemon: true`), interactive tools (`vim`, `ssh`, `docker exec -it`), trivial checks (`--version`, `git rev-parse`, `git branch --show-current`), and already-bounded pipes (`Select-Object -First`) are automatically bypassed.

## 3. Recovering Full Raw Output

Whenever compression saves at least 300 characters and 15%, `agy-rtk` appends a 1-line footer containing the full raw log path:

```text
[agy-rtk: mode=pip | 42800→620 chars (~12051 tok saved, -99%) | raw: %LOCALAPPDATA%\agy-rtk\spill\....log]
```

Use built-in `read_file(Path, StartLine, EndLine)` or `batch_search` on that spill path if you need any omitted lines. Spill logs older than 24 hours are pruned automatically.

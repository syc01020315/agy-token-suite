---
name: codemap
description: Use when the user asks to inspect, refresh, export, or clear the agy-codemap project architecture map (entrypoints, routes, database tables, stack, and run commands) for a workspace.
---

# AGY Codemap — Incremental Project Architecture Map

`agy-codemap` injects a compact `<= 1.8 KB` architecture summary once at `SessionStart` and silently refreshes its cache under `%LOCALAPPDATA%\agy-codemap\maps\` on `PostToolUse` after file edits — zero MCP schema overhead and zero Prefix Cache invalidation.

## CLI Commands

```powershell
# Show cached or freshly scanned codemap for current workspace
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" show "c:\path\to\workspace"

# Force rescan & refresh cache
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" scan "c:\path\to\workspace"

# Export CODEMAP.md into target directory
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" export "c:\path\to\workspace"

# Clear all cached maps
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" clear
```

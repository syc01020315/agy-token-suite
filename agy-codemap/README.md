# agy-codemap — Zero-Exploration Project Architecture Map Plugin

Pure Node.js, zero-dependency Antigravity plugin that scans workspaces into a compact `<= 1.8 KB` architecture summary (stack, entrypoints, web routes, database tables, core modules, runnable commands), injects it once at `SessionStart`, and silently refreshes the cache on `PostToolUse` edits.

## Highlights

- **0 MCP tax / 0 always-on rules / 0 Prefix Cache breaks:** `SessionStart` injects once; `PostToolUse` refreshes the local cache and returns `{}` without injecting mid-session context.
- **Multi-project aware:** Automatically detects both single-project roots and multi-project workspaces (Python/Flask/FastAPI/Django, Node/Express/Next/Vue/Prisma, SQL, Go, Rust).
- **Clean cache storage:** Stores fingerprint-indexed maps under `%LOCALAPPDATA%\agy-codemap\maps\` (macOS/Linux: `~/.cache/agy-codemap/maps/`), never polluting your repository.

## Install

Clone or copy this folder to `~/.gemini/config/plugins/agy-codemap` (Windows: `%USERPROFILE%\.gemini\config\plugins\agy-codemap`), then enable **agy-codemap** in Antigravity Customizations.

## CLI Commands

```powershell
# Show cached or freshly scanned codemap
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" show .

# Force rescan & refresh cache
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" scan .

# Export CODEMAP.md into target directory
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" export .

# Clear cached maps
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" clear
```

## Tests

```powershell
cd "$env:USERPROFILE\.gemini\config\plugins\agy-codemap"
node --test tests/*.test.mjs
```

## License

MIT

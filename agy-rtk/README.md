# agy-rtk — Antigravity Windows Terminal Output Compressor

Zero-dependency pure Node.js Antigravity plugin that transparently compresses verbose Windows PowerShell `run_command` outputs via `PreToolUse` `overwrite` hooks — saving 60%–95% of terminal log tokens with **0 MCP tool-schema tax** and **0 Prefix Cache invalidation**.

## Features

- **Zero always-on token tax:** No MCP server (`mcp_config.json`) and no always-on `rules/AGENTS.md` — runs purely via `hooks.json` + on-demand `skills/rtk/SKILL.md`.
- **Windows PowerShell native:** Writes UTF-8-with-BOM ephemeral `.ps1` job scripts under `%LOCALAPPDATA%\agy-rtk\jobs\` so multi-line PowerShell, nested quotes, `$env:` variables, Chinese paths/output, and exact exit codes (`0`, `1`, `42`, ...) work cleanly.
- **Stage 0 + 6 Domain Compressors:**
  - Stage 0: strips ANSI codes, simulates `\r` progress overwrites, trims PowerShell `Format-Table` trailing space floods, collapses blank & repeated lines.
  - Domains: `git` (`status`/`diff` with lockfile collapsing/`log`/`push`/`pull`), `pip` (`pip`/`uv pip`/`conda`), `pytest`/`unittest`, `js` (`npm`/`pnpm`/`yarn`/`tsc`/`vitest`/`vite`), `fs` (`Get-ChildItem`/`ls`/`rg`), and `generic` (head + error excerpts + tail).
- **Lossless spillover:** When compression saves `>= 300` chars and `>= 15%`, full raw output is saved to `%LOCALAPPDATA%\agy-rtk\spill\` with a 1-line footer pointing to the file.
- **Fail-open safety:** Any hook error or malformed stdin automatically returns `{"decision":"allow"}`. Always bypasses daemons, interactive programs, trivial checks, and commands containing `# raw`.

## Install

Clone or copy this folder to `~/.gemini/config/plugins/agy-rtk` (Windows: `%USERPROFILE%\.gemini\config\plugins\agy-rtk`), then enable **agy-rtk** in Antigravity Customizations.

## CLI Commands

```powershell
# View token-saving stats
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" stats --days 7

# Dry-run classify a command
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" test "git diff"

# Pause / resume compression
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" toggle off
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" toggle on

# Clean saved spill logs & stats
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" clean
```

## Tests

```powershell
cd "$env:USERPROFILE\.gemini\config\plugins\agy-rtk"
node --test tests/*.test.mjs
```

## Uninstall

Disable or uninstall **agy-rtk** in Antigravity Customizations (or remove `%USERPROFILE%\.gemini\config\plugins\agy-rtk`), and optionally delete `%LOCALAPPDATA%\agy-rtk`.

## License

MIT

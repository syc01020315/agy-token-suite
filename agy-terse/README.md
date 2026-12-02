# agy-terse — Bilingual Output-Token Minimizer Plugin

Zero-MCP, zero-Hook, zero-always-on-rule Antigravity plugin that provides an on-demand `terse` Skill (`lite` / `terse` / `ultra`) to cut expensive Output Tokens by 50%–75% while keeping code, commands, paths, and warnings 100% intact — plus an offline CLI to measure and compare real `output_tokens` per turn from `transcript.jsonl`.

## Highlights

- **Zero always-on overhead:** Loads only when you ask to enable terse/concise mode (`开启极简模式` / `terse` / `ultra`).
- **3 intensity tiers:** `lite` (~30%–45% saved), `terse` (~50%–65% saved, default), `ultra` (~70%+ saved).
- **Strict safety boundaries:** Never abbreviates code blocks, file paths, clickable links, CLI commands, exact errors, or security warnings. Say `正常模式` / `normal mode` to exit anytime.
- **Measurable ROI:** Offline CLI computes total, average, median, P90, and max `output_tokens` per turn and compares before/after sessions.

## Install

Clone or copy this folder to `~/.gemini/config/plugins/agy-terse` (Windows: `%USERPROFILE%\.gemini\config\plugins\agy-terse`), then enable **agy-terse** in Antigravity Customizations.

## CLI Commands

```powershell
# Measure latest (or previous) session output tokens per turn
node "$env:USERPROFILE\.gemini\config\plugins\agy-terse\scripts\cli.mjs" measure latest
node "$env:USERPROFILE\.gemini\config\plugins\agy-terse\scripts\cli.mjs" measure prev

# Compare two sessions
node "$env:USERPROFILE\.gemini\config\plugins\agy-terse\scripts\cli.mjs" compare <before-id> <after-id>
```

## Tests

```powershell
cd "$env:USERPROFILE\.gemini\config\plugins\agy-terse"
node --test tests/*.test.mjs
```

## License

MIT

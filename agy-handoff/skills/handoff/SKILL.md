---
name: handoff
description: Use when the user wants to check current session context watermark, list recent Antigravity sessions, or generate a zero-API-cost session handoff document or continuation prompt from local transcript.jsonl before starting a fresh session.
---

# AGY Handoff — Zero-API Session Continuation Guide

`agy-handoff` reads local Antigravity `transcript.jsonl` logs offline (**0 extra LLM API tokens**) to inspect context watermark and generate a compact `<= 2.5 KB` handoff document or copy-paste continuation prompt.

## CLI Commands

```powershell
# Check current session context watermark & token totals
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" check latest

# Generate compact HANDOFF.md for latest session (saved to %LOCALAPPDATA%\agy-handoff\handoffs\)
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" generate latest

# Generate a ready-to-paste continuation prompt and copy directly to clipboard
# (Use `prev` instead of `latest` if you already opened a brand-new empty session)
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" generate latest --format prompt --copy
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" generate prev --format prompt --copy

# List recent sessions
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" list --limit 10
```

## When to Hand Off
- **Peak context `>= 140k` (WARN)** or **`>= 220k` (HIGH)**: hand off to a fresh session so `Cache Read` stops snowballing and responses stay fast.

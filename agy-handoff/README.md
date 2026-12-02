# agy-handoff — Zero-API Session Handoff Plugin for Antigravity

Offline, zero-dependency Node.js plugin that reads Antigravity's local `transcript.jsonl` logs at **0 LLM API cost** to inspect context watermarks and generate compact (`<= 2.5 KB`) handoff briefs and ready-to-paste continuation prompts.

## Highlights

- **0 extra LLM tokens:** Parses local `transcript.jsonl` across Antigravity App / CLI / IDE completely offline.
- **Context watermark check:** Flags `WARN` (`>= 140k`) and `HIGH` (`>= 220k`) before `Cache Read` costs snowball.
- **Structured `<= 2.5 KB` summary:** Extracts user goals, checklist progress (`update_steps`), modified files, key artifacts, recent errors, and latest status.
- **UTF-8 safe clipboard copy:** `--copy` preserves CJK/Unicode cleanly on Windows (even under CP936/GBK consoles), macOS (`pbcopy`), and Linux (`xclip`/`xsel`).
- **Supports `latest` and `prev`:** Use `prev` when you already opened a fresh session and want to hand off the previous conversation.

## Install

Clone or copy this folder to `~/.gemini/config/plugins/agy-handoff` (Windows: `%USERPROFILE%\.gemini\config\plugins\agy-handoff`), then enable **agy-handoff** in Antigravity Customizations.

## CLI Commands

```powershell
# List recent sessions
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" list --limit 10

# Check context watermark for latest (or previous) session
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" check latest
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" check prev

# Generate continuation prompt and copy to clipboard
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" generate latest --format prompt --copy
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" generate prev --format prompt --copy
```

## Tests

```powershell
cd "$env:USERPROFILE\.gemini\config\plugins\agy-handoff"
node --test tests/*.test.mjs
```

## License

MIT

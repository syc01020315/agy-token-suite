# AGY Token Suite

Zero-dependency, pure Node.js plugin suite for **Google Antigravity** designed to dramatically cut **Input Tokens**, **Cache Read snowballing**, and expensive **Output Tokens** — with **0 MCP tool-schema tax**, **0 always-on `AGENTS.md` rule bloat**, and **0 Prefix Cache invalidation**.

> **中文简介**：专为 Antigravity 打造的零依赖纯 Node.js 省流提效四件套插件（终端压缩 + 增量架构地图 + 零 API 会话交接 + 极简输出模式），坚持 1x 原生默认 Agent、0 MCP 底座税、0 常驻规则膨胀、不破坏 Prefix Cache。

---

## Included Plugins

| Plugin | Purpose | Mechanism | Platform | Overhead |
| :--- | :--- | :--- | :--- | :--- |
| **[`agy-rtk`](./agy-rtk)** | Transparently compresses verbose terminal outputs (`git`, `pip`, `pytest`, `npm`/`tsc`, `fs`, long scripts) with lossless raw spillover | `PreToolUse` Hook + on-demand Skill | Windows PowerShell | 0 MCP / 0 rules |
| **[`agy-codemap`](./agy-codemap)** | Injects a `<= 1.8 KB` semantic architecture map (stack, routes, tables, entrypoints, modules) at `SessionStart` and refreshes silently on edits | `SessionStart` + `PostToolUse` Hooks + Skill | Windows / macOS / Linux | 0 MCP / 0 rules |
| **[`agy-handoff`](./agy-handoff)** | Offline `transcript.jsonl` context watermark checker & `<= 2.5 KB` handoff / continuation prompt generator (`--copy` UTF-8 clipboard) | Offline CLI + on-demand Skill | Windows / macOS / Linux | **0 LLM API tokens** |
| **[`agy-terse`](./agy-terse)** | Bilingual Output-Token minimizer (`lite` / `terse` / `ultra`) with strict code/path/warning safety rules + offline `output_tokens` measurement CLI | On-demand Skill + Offline CLI | Windows / macOS / Linux | 0 MCP / 0 Hooks / 0 rules |

---

## Design Principles

1. **Zero MCP Base Tax:** None of the four plugins ship an MCP server (`mcp_config.json`), avoiding thousands of tokens of idle tool schemas on every turn.
2. **Prefix Cache Friendly:** `agy-codemap` injects once at `SessionStart` and returns `{}` on `PostToolUse`; `agy-rtk` compresses noisy stdout before it enters context; `agy-handoff` helps you rotate sessions cleanly before `Cache Read` costs snowball past 140k–220k tokens.
3. **Pure Node.js (Node >= 20), Zero `npm install`:** No build step, no native binaries, no third-party dependencies.
4. **Fail-Open Safety:** Every hook catches malformed payloads/errors and fails open (`{}` or `{"decision":"allow"}`) so your workflow is never blocked.
5. **Clean Storage:** Runtime caches, temp jobs, and spill logs are written strictly under `%LOCALAPPDATA%\<plugin>\` (or `~/.cache/<plugin>/` on macOS/Linux) — never inside your repositories.

---

## Quick Install

### Windows (PowerShell)

```powershell
git clone https://github.com/syc01020315/agy-token-suite.git
cd agy-token-suite

# Install all 4 plugins into %USERPROFILE%\.gemini\config\plugins\
powershell -ExecutionPolicy Bypass -File .\install.ps1

# Or install specific plugins only
powershell -ExecutionPolicy Bypass -File .\install.ps1 agy-rtk agy-codemap
```

### macOS / Linux

```bash
git clone https://github.com/syc01020315/agy-token-suite.git
cd agy-token-suite

# Installs cross-platform plugins (agy-codemap, agy-handoff, agy-terse) into ~/.gemini/config/plugins/
bash ./install.sh
```

After copying, enable the plugins in **Antigravity Customizations** (no restart required).

---

## Quick CLI Cheat Sheet

```powershell
# 1. agy-rtk: inspect terminal savings, test classifier, pause/resume
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" stats --days 7
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" test "git diff"
node "$env:USERPROFILE\.gemini\config\plugins\agy-rtk\scripts\cli.mjs" toggle off

# 2. agy-codemap: inspect or export workspace architecture map
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" show .
node "$env:USERPROFILE\.gemini\config\plugins\agy-codemap\scripts\cli.mjs" export .

# 3. agy-handoff: check context watermark & copy continuation prompt (0 API tokens)
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" check latest
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" generate latest --format prompt --copy
# Tip: use `prev` if you already opened a brand-new empty session
node "$env:USERPROFILE\.gemini\config\plugins\agy-handoff\scripts\cli.mjs" generate prev --format prompt --copy

# 4. agy-terse: measure & compare output tokens per turn
node "$env:USERPROFILE\.gemini\config\plugins\agy-terse\scripts\cli.mjs" measure latest
node "$env:USERPROFILE\.gemini\config\plugins\agy-terse\scripts\cli.mjs" compare <before-id> <after-id>
```

---

## Running Tests

```powershell
# Run all 4 plugin test suites
npm test

# Or run an individual plugin suite
node --test agy-rtk/tests/*.test.mjs
node --test agy-codemap/tests/*.test.mjs
node --test agy-handoff/tests/*.test.mjs
node --test agy-terse/tests/*.test.mjs
```

## License

[MIT](./LICENSE)

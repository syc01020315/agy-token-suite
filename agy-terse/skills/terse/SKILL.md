---
name: terse
description: Use when the user asks to enable terse/concise/caveman mode, save output tokens ("省输出", "极简模式", "简洁回复", "terse", "ultra"), or measure/compare per-turn output token consumption across Antigravity sessions.
---

# AGY Terse — Bilingual Output-Token Minimizer

Output tokens typically cost **3–5x** more than input tokens. Activate this skill on demand during coding, debugging, refactoring, or batch execution to cut output verbosity by **50%–75%** while keeping 100% technical precision.

## Intensity Levels

Default to **`terse`** unless the user specifies `lite` or `ultra`:

| Level | Target Savings | Rules |
| :--- | :--- | :--- |
| **`lite`** | ~30%–45% | Drop pleasantries ("好的，我来帮你…", "太棒了！"), restating the prompt, and closing recaps. Keep normal full sentences for technical explanations. |
| **`terse`** *(default)* | ~50%–65% | Conclusion first. Short bullet fragments (`变更 / 原因 / 验证`). No transitions, no repeating tool output verbatim, no redundant summaries after creating artifacts. |
| **`ultra`** | ~70%+ | Telegraph bullets for pure execution/refactoring: `文件:改动`, `命令 -> 通过/失败`, `下一步`. |

## Strict Non-Negotiable Safety Boundaries

**NEVER** abbreviate, omit, or paraphrase any of these:
1. Code blocks, exact identifiers, file paths, clickable `file:///` links, CLI commands, and exact error messages.
2. Security warnings, destructive operation confirmations, or irreversible side effects (temporarily exit terse mode and explain clearly).
3. Genuine requirement ambiguity — ask clearly in plain language rather than guessing silently.

## Exit Trigger

Return to normal prose immediately when the user says `"正常模式"`, `"详细解释"`, `"normal mode"`, or asks for a report/essay/tutorial.

## Measure Real Output Savings

```powershell
# Measure current/latest session output tokens per turn
node "$env:USERPROFILE\.gemini\config\plugins\agy-terse\scripts\cli.mjs" measure latest

# Compare average output tokens/turn between a normal session and a terse session
node "$env:USERPROFILE\.gemini\config\plugins\agy-terse\scripts\cli.mjs" compare <before-id> <after-id>
```

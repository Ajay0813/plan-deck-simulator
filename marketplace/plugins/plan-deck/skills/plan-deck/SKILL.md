---
name: plan-deck
description: Use when the user asks for Plan Deck or a live visual card timeline of Codex work.
---
Call deck_start with a concise goal before work. Share the returned local URL only with the current user. Use deck_update at meaningful transitions (inspect, plan, edit, test, review) and give factual results after each. Use deck_decide when user input is needed. Wait for the selected option using deck_wait; if pending, call again while active. Never infer approval, never auto-select or override system permissions. On cancellation stop dependent work. Call deck_complete with the verified result and any limitations. Keep raw prompts, paths, command output, credentials and code off the board. Use the user's language. Do not start nested Codex processes.

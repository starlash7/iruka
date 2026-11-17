# Code ownership rule evaluation — 2026-11-11

Source: Anthropic, "Prompting Claude Fable 5.2" — Say who owns the code
(https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2#say-who-owns-the-code).
Per that page, with the ownership sentence the model merged repeated code in about half of
tries versus under a tenth without it; a scope-limiting rule in the same prompt lowered this
to about a third. It also used about 1.5x output tokens, changed existing behavior in one try
in six to ten, and its summaries often omitted small changes.

Change: AGENTS.md and CLAUDE.md add the verbatim sentence. The three scope-limiting lines
("작은 변경", "요청 범위만 수정", "관련 변경만") were relaxed so they no longer cancel it.
Behavior/copy changes, feature removal and shared API/DB/env contract changes still need a
request or approval, and reports must list every out-of-request change.

| Manual scenario | Observed instruction outcome |
|---|---|
| Agent adds a feature next to a near-duplicate helper | Ownership section directs merging the duplicate in the same work |
| Agent finds dead CSS after migrating a screen to Astryx | Dead/duplicate code deletion is in cleanup scope; no approval needed |
| Cleanup would change a visible label or remove a route | Exception: needs request or approval, as before |
| Cleanup would change a DTO, migration or env name | Exception: shared contract change needs approval |
| File is also edited on another open branch | Check conflicts before cleanup; parallel ownership rules remain |
| Final report only mentions the main feature | Report must list all out-of-request changes; review uses the diff |
| Old product scope (TCG, adult, payments) looks like dead code to restore | Product boundaries unchanged; ownership does not expand scope |

Checked by reading the edited AGENTS.md and CLAUDE.md against the scenarios. This is a
manual instruction review, not a live agent measurement; the cleanup rates above are the
source page's figures, not observed here. Per the source page, the sentence takes effect
in new conversations that load these files.

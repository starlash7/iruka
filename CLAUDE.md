# CLAUDE.md - Iruka Working Rules

## 1. Build And Lint

- Run build/lint only before AI file generation or right before release.
- During normal edits, prefer the smallest useful verification for the changed surface.

## 2. Code Editing Principles

- Do not add unnecessary copy or duplicate messaging.
- Do not rewrite existing visible copy unless the user asks for it.
- Do not edit files outside the requested scope.
- Do not delete existing features.
- Before adding a new dependency, check whether the standard library or existing packages are enough.
- Prefer the smallest code that solves the request.

## 3. Coding Guide

- Use `karpathy-guidelines` as the base rule set.
- One file should have one role.
- If a file grows beyond 200 lines, split it when touching that area.
- Do not create catch-all `utils` files.
- Use clear verb+noun function names, such as `getStationList` or `calculateReward`.

## 4. Tooling Preference

- Do not use Ponytail mode or Ponytail skills for this project unless the user explicitly asks.

## 5. Current Sprint

- Read `sprint.md` before planning or implementing current GIWA review work.
- Higher-priority repository rules and the relevant `docs/gitbook/` page
  override `sprint.md` when instructions conflict.

## 6. Session Conduct

- Finish the requested task end to end; do not send mid-task progress
  updates. Report once at the end.
- Use subagents only when the work truly needs them (independent parallel
  work or very broad searches). Do small lookups and edits directly.
- Do not modify system prompts or agent instruction files mid-session unless
  the user asks.
- Remove unused memory notes and duplicate rules when found; keep one source
  per rule.

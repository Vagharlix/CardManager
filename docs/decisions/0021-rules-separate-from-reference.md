# 0021: Working rules separate from the reference documentation

Status: accepted (18 Dec 2026)

## Context

`CLAUDE.md` had grown to 131 KB, loaded in full every session, mixing working rules, technical reference, decisions, history and a roadmap that went stale.

## Decision

- `AGENTS.md` holds only the working rules; `CLAUDE.md` imports it.
- `CONTRIBUTING.md` holds setup, checks, pull requests and bug reports.
- `docs/` is flat: `architecture.md`, one document per feature and per game, `decisions/` (one file per decision) and `history/` (incident analyses).
- `app/test/README.md` and `e2e/README.md` say what each test proves.
- Planned work lives in GitHub issues instead of a roadmap file.

## Options rejected

- **A single large `CLAUDE.md`.** Every session paid for the whole reference to read a few rules.
- **A roadmap file.** It duplicated what issues track and went stale.

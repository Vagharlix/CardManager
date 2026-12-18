# 0021: Workflow and documentation aligned on hachidori

Status: accepted (18 Dec 2026)

## Context

An audit of the architecture and the workflow (report *Audit CardManager et workflow Claude*) compared the project with bee-san/hachidori. The owner asked to align everything exactly on it, except what is unique to CardManager.

## Decision

- `AGENTS.md` holds only the working rules, with hachidori's sections; `CLAUDE.md` imports it.
- `CONTRIBUTING.md` holds setup, checks, pull requests and bug reports.
- `docs/` is flat: `architecture.md`, one document per feature and per game, `decisions/` (one file per decision) and `history/` (incident analyses).
- `app/test/README.md` and `e2e/README.md` say what each test proves.
- Planned work lives in GitHub issues instead of a roadmap file.

Unique to CardManager and kept: the five games and their documents, Tauri / Rust / Android, the `Added` / `Changed` / `Fixed` notes shown in the app, `vX.Y.Z` tags, the `dev` and `claude/*` branches, the `add-game` skill, replies to the owner in French.

## Options rejected

- **A single large `CLAUDE.md`.** It was 131 KB, loaded in full every session, and mixed rules with reference and history.
- **A roadmap file.** It duplicated what issues track and went stale.

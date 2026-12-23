---
name: release
description: Prepare a published CardManager version (number, release notes, pull request to dev, following the Release workflow). Use when the owner asks to publish, ship or prepare a version ("fais une v1.2.0", "publie", "release").
---

# Publish a version

The `.github/workflows/release.yml` workflow publishes when a pull request that adds `docs/releases/X.Y.Z.md` is merged into `dev` (version read from `src-tauri/tauri.conf.json`; nothing if the tag already exists), then moves `main` to the released commit. See [docs/architecture.md](../../../docs/architecture.md#release-pipeline).

## 1. Choose the number

- `MAJOR.MINOR.PATCH`: fixes only → `x.y.Z+1`; a new feature → `x.Y+1.0`; a break (data format, an older version that can no longer sync) → decide with the owner.
- A `user/` migration stops devices left on the old version from syncing: say so in the notes (*Update all your devices*).
- Pre-release: `x.y.z-beta.N`, published from the Actions tab (*Run workflow*, tag), never through the notes.

## 2. Write the notes (`docs/releases/X.Y.Z.md`)

- `git mv docs/releases/unreleased.md docs/releases/X.Y.Z.md`, complete it, then create an empty `docs/releases/unreleased.md` for the next changes. Never edit the file of a published version.
- **English**, no title, sections `### Added`, `### Changed`, `### Fixed`, only those that apply, in that order.
- One line per change, no final period, from the user's point of view: Added *Card scanning in Japanese*; Changed *X now does Y*; Fixed = the defect (*Japanese Pokémon cards not recognized by the scanner*). No technical detail, no model name.
- Check it against `git log --oneline <last tag>..origin/dev` and the merged pull requests; list only what shows in the app.
- The same text is shown in the app (*What's new*, Settings → About): check its rendering (`ChangelogView`, `about.test.ts`).

## 3. Bump the version

`src-tauri/tauri.conf.json` → `version` (the only place; the Android versionCode derives from it).

## 4. Pull request and publication

- A `claude/*` branch, one commit `chore(release): vX.Y.Z`, a draft pull request to `dev` with the notes in its body.
- Checks: `typecheck`, `knip`, `test:unit` (the app reads the notes), green CI, the merge gate of [AGENTS.md](../../../AGENTS.md#reviewable-pull-requests).
- The owner merges (or says "fusionne"). Then follow the *Release* run: `gh api "repos/Vagharlix/CardManager/actions/runs?branch=dev&event=push&per_page=5"`.
- Check that `main` moved: `gh api repos/Vagharlix/CardManager/branches/main --jq .commit.sha` = `git rev-parse 'vX.Y.Z^{commit}'` after `git fetch --tags` (not for a pre-release).
- Check the release: `gh api repos/Vagharlix/CardManager/releases/tags/vX.Y.Z --jq '.assets[].name'` → 8 files (Linux executable, `.deb`, `.rpm`, `.AppImage`, `.exe`, `.msi` except for a pre-release, `.dmg`, `.apk`) and a body = the notes + `---` + `.github/release-install.md`.

## Known failures

- Publishing without the Android signing secrets → the job fails on purpose (never an APK that could not update the installed app).
- *account locked due to billing issue* → Settings → Billing → Budgets (the owner's call).
- WiX refuses `-beta`: no `.msi` for a pre-release.

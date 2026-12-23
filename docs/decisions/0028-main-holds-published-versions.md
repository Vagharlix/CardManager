# 0028: `main` holds the published versions

Status: accepted (22 Dec 2026)

## Decision

`dev` receives every pull request. `main` is the last published version: the last job of the *Release* workflow fast-forwards it to the released commit once the release is published (not for a pre-release). Nobody pushes to `main` or opens a pull request against it. It was created at v1.2.0. It becomes GitHub's default branch after the next release, so visitors see the code they can download; Dependabot targets `dev`.

## Options rejected

- **A release pull request from `dev` to `main`**: its merge commit, absent from `dev`, would block the next fast-forwards.
- **Only `dev`, as before**: nothing on GitHub shows the code of the published version without opening a tag.

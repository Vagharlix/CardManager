# 0028: `main` holds the published versions

Status: accepted (22 Dec 2026)

## Decision

`dev` receives every pull request. `main` is the last published version: the *Release* workflow fast-forwards it to the released commit once the release is published (not for a pre-release), and creates it if it is missing. Nobody pushes to `main` or opens a pull request against it. It was created at v1.2.0.

## Options rejected

- **A release pull request from `dev` to `main`**: a second pull request and a merge commit for every version, for the same result.
- **Only `dev`, as before**: nothing on GitHub shows the code of the published version without opening a tag.

# 0005: The desktop Google client secret ships in released builds

Status: accepted (9 Nov 2026)

## Context

The desktop sign-in uses Google's installed-app flow, which needs a client id and secret at build time.

## Decision

`release.yml` passes `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` to the build. The secret is readable in the executable, which Google accepts for an installed app: it gives access to nothing without the user's own sign-in.

## Consequences

- On abuse: regenerate the secret in Google Cloud, then update the GitHub secret.
- Development and end-to-end builds have no secret and show *Not available in this version* on desktop.

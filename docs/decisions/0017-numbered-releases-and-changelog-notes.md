# 0017: Numbered releases with changelog notes

Status: accepted (23 Nov 2026)

## Decision

- `vX.Y.Z` tags, like CardStudio and Mango.
- English notes with `Added` / `Changed` / `Fixed` sections (model: Chimahon's v2.5.5 release); the same text is used on GitHub and in the app's *What's new*.
- The Android signing key lives only in the repository secrets (6 Nov 2026); without it a publication fails, so an APK that could not update the installed app is never published.

# 0016: Stay on Tauri 2.11

Status: accepted (Nov 2026)

## Context

The Tauri CLI refuses a major or minor gap between a plugin's crate and its npm package; dialog 2.7+ and fs 2.6+ require Tauri 2.12.

## Decision

Plugins dialog ~2.6 and fs ~2.5. Tauri and its plugins are updated together, by hand; Dependabot ignores them.

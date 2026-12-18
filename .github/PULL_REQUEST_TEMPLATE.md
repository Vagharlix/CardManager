## Why
<!-- The problem or the goal, in one or two sentences. -->

## Changes
-

## Unchanged on purpose
<!-- Optional: what a reviewer could expect here but is left out, and why. -->

## Checks
<!-- Tick only what actually ran. -->
- [ ] `pnpm --ignore-workspace typecheck`, `knip` and `test:unit` (in `app/`)
- [ ] Rust: `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` (when `src-tauri/` changes)
- [ ] E2E (`cd e2e && npm test`), or left to the CI (when the UI changes)
- [ ] Screenshots of visible changes

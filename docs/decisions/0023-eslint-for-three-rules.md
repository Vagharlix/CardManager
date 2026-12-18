# 0023: ESLint for three rules

Status: accepted (Dec 2026); supersedes the ESLint part of [0020](0020-quality-guards-without-eslint.md)

## Context

The typecheck only sees `app/`. The unit tests' helpers, the end-to-end specs, the scripts and the GitHub scripts had no check for unused bindings or undeclared names; running ESLint once found four unused bindings there.

## Decision

ESLint at the repository root (`eslint.config.mjs`, `pnpm --ignore-workspace lint`, run in the `checks` job) with three rules: undeclared names (`no-undef`, JavaScript only: vue-tsc covers TypeScript, Nuxt auto-imports included), unused bindings, and redeclarations. The unused-binding rule follows the typecheck's exceptions (`_` prefix, siblings of a rest element). No style rules.

## Options rejected

- **A recommended preset.** Hundreds of style findings with no bug among them.
- **Prettier checked in CI.** Still rejected, for the reason given in 0020.

## Consequences

Node and pnpm are pinned (`.node-version`, `packageManager`) so that local runs and CI use the same versions.

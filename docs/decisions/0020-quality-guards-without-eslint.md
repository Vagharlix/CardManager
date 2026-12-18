# 0020: Quality guards without ESLint or enforced Prettier

Status: accepted (Dec 2026); the ESLint part is superseded by [0023](0023-eslint-for-three-rules.md)

## Decision

`noUnusedLocals` / `noUnusedParameters` in the typecheck, knip for unused code, rustfmt and clippy with `-D warnings`. `.prettierrc` stays for editors.

## Options rejected

- **ESLint.** A duplicate of the typecheck for this project.
- **Prettier checked in CI.** It would reformat 76 files without fixing anything.

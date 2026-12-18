# 0002: The app's interface is in English

Status: accepted (9 Nov 2026); the documentation language is revised by [0022](0022-documentation-in-english.md)

## Context

The owner speaks French and the cards exist in many languages. The interface needed one language.

## Decision

Every visible text of the app is in English (labels, notifications, errors shown), with a fixed vocabulary: *storage*, *unsorted*, *store*, *for trade*, *copy*, *binder*, *bulk box*, *1st edition*. Replies to the owner are in French. Code comments stay in French.

## Consequences

- End-to-end tests never assert interface text; they target `id`s, `data-*` attributes and ARIA roles.

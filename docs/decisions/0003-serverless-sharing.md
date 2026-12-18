# 0003: Collection sharing without a server

Status: accepted (Nov 2026)

## Context

The owner wants to show another player their collection and what they offer for trade, and see it crossed with the other player's.

## Decision

A text code (`CMSHARE1` / `CMSHARE2`) copied and pasted through any messenger, or an animated QR code face to face (see [sharing.md](../sharing.md)).

## Options rejected

- **An online relay.** It needs hosting.
- **Local Wi-Fi.** Both devices are rarely on the same network.
- **Bluetooth.** A native plugin that cannot be tested here.

## Consequences

- No account, server or network is needed to share.
- Large collections need a few seconds of animated QR (5,000 Yu-Gi-Oh! cards ≈ 9 s).

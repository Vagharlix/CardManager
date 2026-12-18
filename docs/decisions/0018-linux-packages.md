# 0018: Linux ships a standalone executable, .deb and .rpm

Status: accepted (Nov 2026)

## Context

The AppImage crashes on CachyOS (EGL): its bundled graphics libraries disagree with the system's. DMABUF is clearly smoother on a real GPU.

## Decision

The owner uses the standalone executable. The AppImage stays in the release, and `WEBKIT_DISABLE_DMABUF_RENDERER=1` is set only inside it.

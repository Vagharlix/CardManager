// ============================================================
// Ouvre une adresse web dans le navigateur du système (plugin opener de
// Tauri) ; hors de Tauri (tests), un nouvel onglet.
// ============================================================

export async function openExternal(url: string): Promise<void> {
  if (!/^https?:\/\//.test(url)) return
  try {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    await openUrl(url)
  } catch {
    window.open(url, '_blank', 'noopener')
  }
}

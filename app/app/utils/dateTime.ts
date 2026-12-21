// date et heure courtes, comme dans tous les réglages (« 21/12/2026, 14:05 »)
export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })
}

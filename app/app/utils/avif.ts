// ============================================================
// Le moteur d'affichage sait-il décoder l'AVIF ? (images Lorcana de
// Lorcast). WebKitGTK sans libavif (certaines distributions Linux) : non →
// images de repli (TCGplayer, JPEG). Android, Windows, macOS récents : oui.
// ============================================================

// image AVIF 1 × 1 (détection usuelle)
const AVIF_1PX =
  'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A='

let cached: Promise<boolean> | null = null

export function supportsAvif(): Promise<boolean> {
  if (cached) return cached
  cached = new Promise<boolean>((resolve) => {
    if (typeof Image === 'undefined') return resolve(false)
    const img = new Image()
    const timer = setTimeout(() => resolve(false), 2000)
    img.onload = () => {
      clearTimeout(timer)
      resolve(img.width > 0)
    }
    img.onerror = () => {
      clearTimeout(timer)
      resolve(false)
    }
    img.src = AVIF_1PX
  })
  return cached
}

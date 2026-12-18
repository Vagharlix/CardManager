// Ordre par unités de code UTF-16, celui de sort() sans comparateur :
// indépendant de la langue de l'appareil, donc stable pour ce qui est
// stocké ou partagé (codes de partage, colonnes en base).
export function byCodeUnit(a: string, b: string): number {
  if (a < b) return -1
  return a > b ? 1 : 0
}

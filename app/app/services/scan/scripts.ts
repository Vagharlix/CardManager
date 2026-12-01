// ============================================================
// ÉCRITURES LUES PAR L'OCR (scan) — ML Kit lit une écriture par modèle :
// latin (numéros, codes d'impression, cartes occidentales), japonais,
// coréen, chinois ; les trois derniers lisent aussi le latin. ML Kit ne lit
// ni le thaï ni le cyrillique : ces cartes ne sont reconnues que par ce
// qu'elles impriment en latin (numéro, code d'impression).
// Une image = un modèle : les écritures du jeu tournent d'une image à
// l'autre tant que rien n'est reconnu ; celle qui a reconnu une carte est
// gardée (une pile de cartes est souvent dans une seule langue).
// ============================================================

export type OcrScript = 'latin' | 'japanese' | 'korean' | 'chinese'

const SCRIPT_OF_LANGUAGE: Record<string, OcrScript> = {
  ja: 'japanese',
  ko: 'korean',
  zh: 'chinese',
  'zh-tw': 'chinese',
  'zh-cn': 'chinese',
}

// écritures utiles pour un jeu, d'après les langues de ses cartes ; le latin
// d'abord, toujours
export function scriptsFor(languages: readonly string[]): OcrScript[] {
  const out: OcrScript[] = ['latin']
  for (const l of languages) {
    const s = SCRIPT_OF_LANGUAGE[l]
    if (s && !out.includes(s)) out.push(s)
  }
  return out
}

// Choix de l'écriture de chaque image. `patience` : images ratées de suite
// avant de passer aux autres écritures.
export class ScriptRotation {
  private preferred: OcrScript
  private misses = 0
  private turn = 0

  constructor(
    private readonly scripts: readonly OcrScript[],
    private readonly patience = 2
  ) {
    this.preferred = scripts[0] ?? 'latin'
  }

  next(): OcrScript {
    if (this.scripts.length < 2 || this.misses < this.patience) return this.preferred
    // rien depuis un moment : chacune son tour
    return this.scripts[this.turn++ % this.scripts.length]!
  }

  // résultat de l'image lue avec `script`
  result(script: OcrScript, recognized: boolean): void {
    if (recognized) {
      this.preferred = script
      this.misses = 0
      this.turn = Math.max(0, this.scripts.indexOf(script))
    } else this.misses++
  }

  // écriture qui a reconnu la dernière carte
  current(): OcrScript {
    return this.preferred
  }
}

// écriture lue dans un texte (caractères japonais, coréens, chinois)
export function scriptOfText(text: string): OcrScript | null {
  if (/[\u3040-\u30ff\u31f0-\u31ff]/.test(text)) return 'japanese' // kana
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(text)) return 'korean' // hangul
  if (/[\u4e00-\u9fff]/.test(text)) return 'chinese' // idéogrammes sans kana
  return null
}

import { describe, it, expect } from 'vitest'
import { ScriptRotation, scriptsFor, scriptOfText } from '~/services/scan/scripts'
import { guessLanguage, chineseVariant } from '~/services/scan/language'
import { nameCandidates, latinNameCandidates, nameSimilarity, normalizeName } from '~/services/scan/text'
import { gameDef } from '~/services/game'

// ============================================================
// Scan multilingue : écritures lues par l'OCR (rotation), noms dans toutes
// les écritures, langue devinée d'après le texte.
// ============================================================

describe('écritures par jeu', () => {
  it('latin toujours, plus celles des langues du jeu que ML Kit sait lire', () => {
    expect(scriptsFor(['en', 'fr'])).toEqual(['latin'])
    expect(scriptsFor(['en', 'ja', 'ko', 'zh', 'zh-tw', 'th', 'ru'])).toEqual([
      'latin',
      'japanese',
      'korean',
      'chinese',
    ])
    // chaque jeu dont des cartes existent en japonais / coréen / chinois
    for (const game of ['ygo', 'mtg', 'pokemon']) {
      const scripts = scriptsFor(gameDef(game).languages.map((l) => l.id))
      expect(scripts, game).toEqual(['latin', 'japanese', 'korean', 'chinese'])
    }
    expect(scriptsFor(gameDef('lorcana').languages.map((l) => l.id))).toEqual([
      'latin',
      'japanese',
      'chinese',
    ])
    expect(scriptsFor(gameDef('riftbound').languages.map((l) => l.id))).toContain('chinese')
  })

  it('écriture reconnue dans un texte', () => {
    expect(scriptOfText('エモンガ HP70')).toBe('japanese')
    expect(scriptOfText('에몽가')).toBe('korean')
    expect(scriptOfText('電飛鼠')).toBe('chinese')
    expect(scriptOfText('Emolga HP 70')).toBeNull()
  })
})

describe('rotation des écritures', () => {
  it('une seule écriture : toujours elle', () => {
    const r = new ScriptRotation(['latin'])
    for (let i = 0; i < 5; i++) {
      expect(r.next()).toBe('latin')
      r.result('latin', false)
    }
  })

  it('rien de reconnu : chacune son tour ; une écriture qui reconnaît est gardée', () => {
    const r = new ScriptRotation(['latin', 'japanese', 'korean', 'chinese'])
    // patience : deux images ratées avec le latin d'abord
    expect(r.next()).toBe('latin')
    r.result('latin', false)
    expect(r.next()).toBe('latin')
    r.result('latin', false)
    const seen: string[] = []
    for (let i = 0; i < 4; i++) {
      const s = r.next()
      seen.push(s)
      r.result(s, false)
    }
    expect(new Set(seen)).toEqual(new Set(['latin', 'japanese', 'korean', 'chinese']))
    // le japonais reconnaît une carte : il est gardé tant qu'il reconnaît
    r.result('japanese', true)
    for (let i = 0; i < 5; i++) {
      expect(r.next()).toBe('japanese')
      r.result('japanese', true)
    }
    expect(r.current()).toBe('japanese')
    // une carte anglaise arrive : le japonais rate deux fois, la rotation reprend
    r.result('japanese', false)
    r.result('japanese', false)
    const next = new Set([r.next(), r.next(), r.next(), r.next()])
    expect(next.has('latin')).toBe(true)
  })
})

describe('noms dans toutes les écritures', () => {
  it('normalisation : accents latins retirés, kana et idéogrammes gardés, pleine chasse', () => {
    expect(normalizeName('Pokémon ex')).toBe('pokemon ex')
    expect(normalizeName('エモンガ')).toBe('エモンガ')
    // ガ = カ + son voisé : recomposé après la décomposition
    expect(normalizeName('ガ')).toBe('ガ')
    expect(normalizeName('ＨＰ７０')).toBe('hp70')
    expect(normalizeName('メガルカリオex')).toBe('メガルカリオex')
    expect(nameSimilarity('エモンガ', 'エモンガ')).toBe(1)
    expect(nameSimilarity('エモンカ', 'エモンガ')).toBeGreaterThanOrEqual(0.75)
    expect(nameSimilarity('Bulbizarre', 'Bulbasaur')).toBeLessThan(0.8)
  })

  it('candidats : un nom japonais de deux caractères compte, les lignes chiffrées non', () => {
    const lines = [
      { text: 'たね', y: 5 },
      { text: 'ピィ', y: 20 },
      { text: 'HP30', y: 22 },
      { text: 'J M4 030/083 C', y: 900 },
    ]
    expect(nameCandidates(lines, 4)).toEqual(['たね', 'ピィ'])
    // moteurs aux noms anglais : les lignes japonaises n'y passent pas
    expect(latinNameCandidates(lines, 4)).toEqual([])
    expect(latinNameCandidates([{ text: 'Dark Magician', y: 1 }, { text: 'ブラック', y: 2 }])).toEqual([
      'Dark Magician',
    ])
  })
})

describe('langue devinée d’après le texte', () => {
  it('japonais, coréen, chinois simplifié / traditionnel', () => {
    expect(guessLanguage('ちいさなおつかい 自分の山札から基本エネルギーを2枚まで選び')).toBe('ja')
    expect(guessLanguage('작은 심부름 자신의 덱에서 기본 에너지를')).toBe('ko')
    expect(chineseVariant('对手的宝可梦受到伤害')).toBe('zh')
    expect(chineseVariant('對手的寶可夢受到傷害')).toBe('zh-tw')
    expect(guessLanguage('对手的宝可梦受到伤害，选择1张', ['en', 'zh', 'zh-tw'])).toBe('zh')
    expect(guessLanguage('對手的寶可夢受到傷害，選擇1張', ['en', 'zh', 'zh-tw'])).toBe('zh-tw')
    // un jeu qui n'a qu'un chinois : celui-là
    expect(guessLanguage('對手的寶可夢受到傷害，選擇1張', ['en', 'zh'])).toBe('zh')
  })

  it('indonésien (cartes Pokémon d’Indonésie)', () => {
    const text = 'Pilih 1 kartu dari dek dan tambahkan ke tangan. Serangan ini memberikan kerusakan ke lawan'
    expect(guessLanguage(text, gameDef('pokemon').languages.map((l) => l.id))).toBe('id')
  })
})

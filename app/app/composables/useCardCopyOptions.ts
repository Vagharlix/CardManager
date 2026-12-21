import { gameDef } from '~/services/game'
import type { CardPrinting } from '~/services/card/detail'

// choix proposés pour un exemplaire d'une carte (ajout détaillé, modification) :
// état, langue, impression, rareté de l'impression, cases du jeu
export function useCardCopyOptions(game: () => string, printings: () => CardPrinting[]) {
  const conditionItems = computed(() =>
    gameDef(game()).conditions.map((c) => ({ label: c.label, value: c.id }))
  )
  const languageItems = computed(() =>
    gameDef(game()).languages.map((l) => ({ label: l.label, value: l.id }))
  )
  // Magic : une impression est une carte (CardPrinting.cardId) → le choix de
  // l'impression change la carte affichée, ajoutée et comptée
  const printingIsCard = computed(() => printings().some((p) => p.cardId))
  const firstEditionOn = computed(() => !!gameDef(game()).firstEdition)
  // case « foil » : libellé du jeu (Pokémon : « Reverse holo »)
  const foilLabel = computed(() => gameDef(game()).foilLabel ?? 'Foil')
  const printingItems = computed(() =>
    printings().map((p) => ({ label: `${p.setCode} · ${p.setName}`, value: p.id }))
  )

  // raretés possibles de l'impression choisie (un code peut en avoir plusieurs)
  function rarityItems(printingId: string | undefined) {
    const p = printings().find((x) => x.id === printingId)
    return (p?.rarities ?? []).map((r) => ({ label: r, value: r }))
  }

  // changement d'impression : rareté remise d'accord (seule possible, sinon vide)
  function syncRarity(f: { printingId?: string; rarity?: string }) {
    const items = rarityItems(f.printingId).map((i) => i.value)
    if (f.rarity && items.includes(f.rarity)) return
    f.rarity = items.length === 1 ? items[0] : undefined
  }

  return {
    conditionItems,
    languageItems,
    printingIsCard,
    firstEditionOn,
    foilLabel,
    printingItems,
    rarityItems,
    syncRarity,
  }
}

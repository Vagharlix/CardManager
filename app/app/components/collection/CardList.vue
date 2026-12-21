<template>
  <div
    v-if="!loading && !cards.length"
    class="flex flex-col items-center justify-center text-center py-20 text-muted"
  >
    <UIcon name="i-lucide-inbox" class="text-4xl mb-3" />
    <p>{{ emptyMessage }}</p>
  </div>

  <VirtualGrid
    v-else-if="view === 'grid'"
    :key="`grid:${listKey}`"
    class="h-full"
    :items="cards"
    :item-key="cardKey"
    :columns="GRID_COLUMNS"
    :gap="12"
  >
    <template #default="{ item: c }">
      <CollectionCard
        view="grid"
        :game="c.game"
        :display-id="c.displayId"
        :name="c.name"
        :total-qty="c.totalQty"
        :trade-qty="c.tradeQty"
        :value="priceLabel(c.value)"
        :select-mode="selectMode"
        :selected="selectedCards.has(c.displayId)"
        :removable="removable"
        :always-show-actions="isMobile"
        @open="emit('open', c)"
        @toggle="emit('toggle', c)"
        @unassign="emit('unassign', c)"
      />
    </template>
  </VirtualGrid>

  <VirtualGrid
    v-else
    :key="`list:${listKey}`"
    class="h-full"
    :items="cards"
    :item-key="cardKey"
    :gap="4"
    :estimate="() => 64"
  >
    <template #default="{ item: c }">
      <CollectionCard
        view="list"
        :game="c.game"
        :display-id="c.displayId"
        :name="c.name"
        :total-qty="c.totalQty"
        :trade-qty="c.tradeQty"
        :value="priceLabel(c.value)"
        :select-mode="false"
        :selected="false"
        :removable="removable"
        :always-show-actions="isMobile"
        @open="emit('open', c)"
        @unassign="emit('unassign', c)"
      />
    </template>
  </VirtualGrid>
</template>

<script setup lang="ts">
import type { ContainerCard } from '~/services/containers'

// ============================================================
// Collection : cartes de la vue ouverte (non rangées, deck box, bulk box,
// toute la collection), en grille ou en liste. Seules les lignes visibles sont
// dessinées (VirtualGrid). Clé = ce qui est affiché : changer de rangement ou de
// filtre repart du haut, un rechargement (ajout, retrait) garde la position.
// ============================================================

type ListedCard = ContainerCard & { tradeQty?: number }

defineProps<{
  cards: ListedCard[]
  view: 'grid' | 'list'
  listKey: string
  loading: boolean
  emptyMessage: string
  selectMode: boolean
  selectedCards: Set<string>
  removable: boolean
  priceLabel: (v: number | null | undefined) => string | null
}>()
const emit = defineEmits<{ open: [ListedCard]; toggle: [ListedCard]; unassign: [ListedCard] }>()

const { isMobile } = useResponsive()

// colonnes de la grille selon la largeur de la fenêtre (anciennes classes
// grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8)
const GRID_COLUMNS = { base: 3, sm: 4, md: 5, lg: 6, xl: 8 }
const cardKey = (c: ContainerCard) => c.rootId
</script>

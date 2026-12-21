<template>
  <div class="flex flex-col h-full">
    <div class="flex gap-2 mb-3 shrink-0">
      <UInput
        id="deck-search-input"
        v-model="query"
        placeholder="Card name…"
        icon="i-lucide-search"
        class="flex-1"
        size="sm"
      />
    </div>
    <div class="flex-1 min-h-0 overflow-y-auto">
      <CardDataPending v-if="!results.length" :game="game" />
      <div v-if="searching" class="text-center text-xs text-muted py-4">Searching…</div>
      <div v-else-if="!results.length && query" class="text-center text-xs text-dimmed py-4">
        No results
      </div>
      <div v-else class="grid grid-cols-3 gap-2">
        <div v-for="r in results" :key="r.id" class="relative group">
          <button
            :data-search-card-id="r.id"
            class="deck-search-result block w-full"
            @click="emit('add', r)"
            @contextmenu.prevent="emit('info', r.id)"
          >
            <div
              class="aspect-card rounded overflow-hidden border border-transparent group-hover:border-primary transition-colors"
            >
              <ArtThumb :passcode="r.id" class="w-full h-full object-cover" />
            </div>
          </button>
          <div
            v-if="ownedIds.has(r.id)"
            class="absolute top-0.5 left-0.5 size-4 rounded-full bg-success text-inverted flex items-center justify-center"
            title="You own this card"
          >
            <UIcon name="i-lucide-check" class="text-[10px]" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CardSearchResult } from '~/services/search'

// ============================================================
// Deck : recherche de cartes à ajouter (panneau latéral, panneau du bas sur
// mobile). Clic : ajout ; clic droit : fiche de la carte. L'état de la
// recherche vit dans la page (useDeckCardSearch).
// ============================================================

defineProps<{
  game: string
  results: CardSearchResult[]
  searching: boolean
  ownedIds: Set<string>
}>()
const emit = defineEmits<{ add: [CardSearchResult]; info: [string] }>()
const query = defineModel<string>('query', { required: true })
</script>

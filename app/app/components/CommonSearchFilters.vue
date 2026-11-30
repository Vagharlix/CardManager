<template>
  <!-- filtres communs à tous les jeux : tri, extension, rareté, format -->
  <div class="space-y-3" data-common-filters>
    <div>
      <p class="text-sm text-muted mb-1">Sort by</p>
      <USelect
        id="search-sort"
        :model-value="sort"
        :items="sortItems"
        size="sm"
        class="w-full"
        @update:model-value="onSort"
      >
        <template #item="{ item }">
          <span :data-select-value="item.value">{{ item.label }}</span>
        </template>
      </USelect>
    </div>
    <div>
      <p class="text-sm text-muted mb-1">Set</p>
      <USelectMenu
        id="search-set-filter"
        :model-value="model.set"
        :items="setItems"
        value-key="value"
        placeholder="Any set"
        :search-input="{ placeholder: 'Find a set…' }"
        :virtualize="setItems.length > 60"
        size="sm"
        class="w-full"
        @update:model-value="(v: string | undefined) => patch({ set: v || undefined })"
      >
        <template #item="{ item }">
          <span :data-select-value="item.value">{{ item.label }}</span>
        </template>
      </USelectMenu>
    </div>
    <div v-if="rarityItems.length">
      <p class="text-sm text-muted mb-1">Rarity</p>
      <USelect
        id="search-rarity-filter"
        :model-value="model.rarity ?? ANY"
        :items="rarityItems"
        size="sm"
        class="w-full"
        @update:model-value="(v: string) => patch({ rarity: v === ANY ? undefined : v })"
      >
        <template #item="{ item }">
          <span :data-select-value="item.value">{{ item.label }}</span>
        </template>
      </USelect>
    </div>
    <div v-if="formatItems.length > 1">
      <p class="text-sm text-muted mb-1">Legal in</p>
      <USelect
        id="search-format-filter"
        :model-value="model.format ?? ANY"
        :items="formatItems"
        size="sm"
        class="w-full"
        @update:model-value="(v: string) => patch({ format: v === ANY ? undefined : v })"
      >
        <template #item="{ item }">
          <span :data-select-value="item.value">{{ item.label }}</span>
        </template>
      </USelect>
    </div>
    <UButton
      v-if="model.set || model.rarity || model.format"
      label="Clear set, rarity and format"
      color="neutral"
      variant="ghost"
      size="xs"
      @click="patch({ set: undefined, rarity: undefined, format: undefined })"
    />
  </div>
</template>

<script setup lang="ts">
import { searchOptions, type CommonFilters, type SearchOptions, type SearchSort } from '~/services/search'

// ============================================================
// Panneau commun de la recherche (tous les jeux) : tri, extension, rareté
// et légalité, valeurs fournies par le moteur du jeu (options()).
// ============================================================

const props = defineProps<{ game: string; modelValue: CommonFilters; sort: SearchSort }>()
const emit = defineEmits<{
  'update:modelValue': [value: CommonFilters]
  'update:sort': [value: SearchSort]
}>()

// Reka UI refuse un item de valeur '' : sentinelle pour « tous »
const ANY = '__any__'
const model = computed(() => props.modelValue)
const options = shallowRef<SearchOptions>({ sets: [], rarities: [], formats: [] })
onMounted(async () => {
  options.value = await searchOptions(props.game).catch(() => options.value)
})

const sortItems = [
  { label: 'Relevance', value: 'relevance' },
  { label: 'Name', value: 'name' },
  { label: 'Newest first', value: 'newest' },
  { label: 'Oldest first', value: 'oldest' },
]
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const setItems = computed(() => options.value.sets.map((s) => ({ label: s.name, value: s.code })))
const rarityItems = computed(() =>
  options.value.rarities.length
    ? [
        { label: 'Any rarity', value: ANY },
        ...options.value.rarities.map((r) => ({ label: capitalize(r), value: r })),
      ]
    : []
)
const formatItems = computed(() => [
  { label: 'Any format', value: ANY },
  ...options.value.formats.map((f) => ({ label: f.label, value: f.id })),
])

function patch(p: Partial<CommonFilters>) {
  const next: CommonFilters = { ...props.modelValue, ...p }
  for (const k of Object.keys(next) as (keyof CommonFilters)[]) if (!next[k]) delete next[k]
  emit('update:modelValue', next)
}
function onSort(v: string) {
  emit('update:sort', v as SearchSort)
}
</script>

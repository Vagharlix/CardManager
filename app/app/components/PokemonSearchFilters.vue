<template>
  <div class="space-y-2" data-pk-filters>
    <div class="flex items-center justify-between">
      <p class="text-xs text-muted uppercase tracking-wide">Filters</p>
      <UButton
        v-if="hasActiveFilters"
        label="Reset"
        color="neutral"
        variant="ghost"
        size="xs"
        @click="reset"
      />
    </div>

    <UAccordion :items="sections" type="multiple" :default-value="['kind', 'types']">
      <template #kind-body>
        <div class="space-y-3 pb-2">
          <!-- cartes asiatiques installées : internationales / asiatiques -->
          <div v-if="hasAsian" class="flex flex-wrap gap-1.5" id="pk-edition-filter">
            <UButton
              v-for="e in EDITION_ITEMS"
              :key="e.value"
              :data-pk-edition="e.value"
              :label="e.label"
              size="xs"
              class="rounded-full"
              color="neutral"
              :variant="local.edition === e.value ? 'solid' : 'outline'"
              @click="toggleEdition(e.value)"
            />
          </div>
          <div class="flex flex-wrap gap-1.5">
            <UButton
              v-for="c in CATEGORY_ITEMS"
              :key="c.value"
              :data-pk-category="c.value"
              :label="c.label"
              size="xs"
              class="rounded-full"
              color="neutral"
              :variant="local.category === c.value ? 'solid' : 'outline'"
              @click="toggleCategory(c.value)"
            />
          </div>
          <div v-if="local.category !== 'Trainer' && local.category !== 'Energy'">
            <p class="text-sm text-muted mb-1">Stage</p>
            <USelect
              id="pk-stage-filter"
              :model-value="local.stage ?? ANY"
              :items="stageItems"
              size="sm"
              class="w-full"
              @update:model-value="(v: string) => (local.stage = v === ANY ? undefined : v)"
            >
              <template #item="{ item }">
                <span :data-select-value="item.value">{{ item.label }}</span>
              </template>
            </USelect>
          </div>
          <div v-if="local.category === 'Trainer'">
            <p class="text-sm text-muted mb-1">Trainer type</p>
            <USelect
              id="pk-trainer-filter"
              :model-value="local.trainerType ?? ANY"
              :items="trainerItems"
              size="sm"
              class="w-full"
              @update:model-value="(v: string) => (local.trainerType = v === ANY ? undefined : v)"
            >
              <template #item="{ item }">
                <span :data-select-value="item.value">{{ item.label }}</span>
              </template>
            </USelect>
          </div>
          <div v-if="regulationItems.length > 1">
            <p class="text-sm text-muted mb-1">Regulation mark</p>
            <USelect
              id="pk-regulation-filter"
              :model-value="local.regulation ?? ANY"
              :items="regulationItems"
              size="sm"
              class="w-full"
              @update:model-value="(v: string) => (local.regulation = v === ANY ? undefined : v)"
            >
              <template #item="{ item }">
                <span :data-select-value="item.value">{{ item.label }}</span>
              </template>
            </USelect>
          </div>
          <NumericFilterInput v-model="local.hp" label="HP" />
          <NumericFilterInput v-model="local.retreat" label="Retreat" />
        </div>
      </template>

      <template #types-body>
        <div class="flex flex-wrap gap-1.5 pb-2">
          <UButton
            v-for="t in PK_TYPES"
            :key="t"
            :data-pk-type="t"
            :label="t"
            size="xs"
            class="rounded-full"
            color="neutral"
            :variant="local.types?.includes(t) ? 'solid' : 'outline'"
            @click="toggleType(t)"
          />
        </div>
      </template>
    </UAccordion>
  </div>
</template>

<script setup lang="ts">
import {
  PK_STAGES,
  PK_TRAINER_TYPES,
  pokemonHasAsianCards,
  pokemonRegulationMarks,
  type PokemonFilters,
} from '~/services/search/pokemon'
import { PK_TYPES } from '~/services/pokemonData/import'

// ============================================================
// Filtres de recherche Pokémon (panneau branché par utils/gameUi.ts) ;
// extension, rareté, format et tri : panneau commun (CommonSearchFilters).
// ============================================================

const props = defineProps<{ modelValue: PokemonFilters }>()
const emit = defineEmits<{ 'update:modelValue': [value: PokemonFilters] }>()

const local = reactive<PokemonFilters>({ ...props.modelValue })
watch(local, () => emit('update:modelValue', { ...local }), { deep: true })

const ANY = '__any__'
const sections = [
  { label: 'Card kind', value: 'kind', slot: 'kind' },
  { label: 'Types', value: 'types', slot: 'types' },
]
const CATEGORY_ITEMS = [
  { label: 'Pokémon', value: 'Pokemon' },
  { label: 'Trainer', value: 'Trainer' },
  { label: 'Energy', value: 'Energy' },
]
const STAGE_LABELS: Record<string, string> = { Stage1: 'Stage 1', Stage2: 'Stage 2' }
const stageItems = [
  { label: 'Any', value: ANY },
  ...PK_STAGES.map((s) => ({ label: STAGE_LABELS[s] ?? s, value: s })),
]
const trainerItems = [{ label: 'Any', value: ANY }, ...PK_TRAINER_TYPES.map((t) => ({ label: t, value: t }))]
const EDITION_ITEMS = [
  { label: 'International', value: 'intl' as const },
  { label: 'Asian', value: 'asia' as const },
]
const hasAsian = ref(false)
function toggleEdition(e: 'intl' | 'asia') {
  local.edition = local.edition === e ? undefined : e
}
const marks = ref<string[]>([])
const regulationItems = computed(() => [
  { label: 'Any', value: ANY },
  ...marks.value.map((m) => ({ label: m, value: m })),
])
onMounted(async () => {
  marks.value = await pokemonRegulationMarks().catch(() => [])
  hasAsian.value = await pokemonHasAsianCards().catch(() => false)
})

function toggleCategory(c: string) {
  local.category = local.category === c ? undefined : c
  if (local.category !== 'Trainer') local.trainerType = undefined
  if (local.category === 'Trainer' || local.category === 'Energy') local.stage = undefined
}

function toggleType(t: string) {
  const list = new Set(local.types ?? [])
  if (list.has(t)) list.delete(t)
  else list.add(t)
  local.types = list.size ? [...list] : undefined
}

const hasActiveFilters = computed(() =>
  Object.values(local).some((v) => (Array.isArray(v) ? v.length > 0 : v != null))
)

function reset() {
  for (const key of Object.keys(local) as (keyof PokemonFilters)[]) delete local[key]
}
</script>

<template>
  <div class="space-y-2" data-lor-filters>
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

    <UAccordion :items="sections" type="multiple" :default-value="['inks', 'type']">
      <template #inks-body>
        <div class="space-y-1.5 pb-2">
          <p class="text-xs text-muted">Cards you can play with these inks</p>
          <div class="flex flex-wrap gap-1.5">
            <UButton
              v-for="ink in LOR_INKS"
              :key="ink"
              :data-lor-ink="ink"
              :label="ink"
              size="xs"
              class="rounded-full"
              color="neutral"
              :variant="local.inks?.includes(ink) ? 'solid' : 'outline'"
              @click="toggleInk(ink)"
            />
          </div>
        </div>
      </template>

      <template #type-body>
        <div class="space-y-3 pb-2">
          <div class="flex flex-wrap gap-1.5">
            <UCheckbox
              v-for="t in LOR_TYPES"
              :key="t"
              :model-value="local.types?.includes(t)"
              :label="t"
              size="sm"
              :data-lor-type="t"
              @update:model-value="toggleType(t)"
            />
          </div>
          <div>
            <p class="text-sm text-muted mb-1">Inkable</p>
            <USelect
              id="lor-inkable-filter"
              :model-value="inkableValue"
              :items="inkableItems"
              size="sm"
              class="w-full"
              @update:model-value="onInkable"
            >
              <template #item="{ item }">
                <span :data-select-value="item.value">{{ item.label }}</span>
              </template>
            </USelect>
          </div>
          <div v-if="classItems.length">
            <p class="text-sm text-muted mb-1">Classification</p>
            <USelectMenu
              id="lor-classification-filter"
              v-model="local.classification"
              :items="classItems"
              placeholder="Any"
              size="sm"
              class="w-full"
            />
          </div>
          <NumericFilterInput v-model="local.cost" label="Cost" />
          <NumericFilterInput v-model="local.strength" label="Strength" />
          <NumericFilterInput v-model="local.willpower" label="Willpower" />
          <NumericFilterInput v-model="local.lore" label="Lore" />
        </div>
      </template>
    </UAccordion>
  </div>
</template>

<script setup lang="ts">
import { lorcanaClassifications, type LorcanaFilters } from '~/services/search/lorcana'
import { LOR_INKS, LOR_TYPES } from '~/services/lorcanaData/import'

// ============================================================
// Filtres de recherche Lorcana (panneau branché par utils/gameUi.ts) ;
// extension, rareté, format et tri : panneau commun (CommonSearchFilters).
// ============================================================

const props = defineProps<{ modelValue: LorcanaFilters }>()
const emit = defineEmits<{ 'update:modelValue': [value: LorcanaFilters] }>()

const local = reactive<LorcanaFilters>({ ...props.modelValue })
watch(local, () => emit('update:modelValue', { ...local }), { deep: true })

const sections = [
  { label: 'Inks', value: 'inks', slot: 'inks' },
  { label: 'Type & stats', value: 'type', slot: 'type' },
]
const ANY = '__any__'
const inkableItems = [
  { label: 'Any', value: ANY },
  { label: 'Inkable', value: 'yes' },
  { label: 'Not inkable', value: 'no' },
]
const inkableValue = computed(() =>
  local.inkable === true ? 'yes' : local.inkable === false ? 'no' : ANY
)
function onInkable(v: string) {
  local.inkable = v === 'yes' ? true : v === 'no' ? false : undefined
}
const classItems = ref<string[]>([])
onMounted(async () => {
  classItems.value = await lorcanaClassifications().catch(() => [])
})

function toggleInk(ink: string) {
  const list = new Set(local.inks ?? [])
  if (list.has(ink)) list.delete(ink)
  else list.add(ink)
  local.inks = list.size ? [...list] : undefined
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
  for (const key of Object.keys(local) as (keyof LorcanaFilters)[]) delete local[key]
}
</script>

<template>
  <div
    :data-scan-entry="item.cardId"
    :data-scan-language="item.language ?? ''"
    :data-scan-rarity="item.rarity ?? ''"
    :data-scan-first-edition="item.firstEdition ? 'true' : 'false'"
    class="p-2 bg-elevated"
    :class="large ? 'rounded-xl' : 'rounded-lg'"
  >
    <div class="flex items-center gap-3">
      <div class="shrink-0 rounded overflow-hidden" :class="large ? 'w-9' : 'w-8'">
        <ArtThumb :passcode="item.cardId" />
      </div>
      <div class="flex-1 min-w-0">
        <p class="text-sm truncate" :class="large && 'font-semibold'">{{ item.name }}</p>
        <p class="text-xs text-muted">
          {{ item.printingLabel ?? item.printingId ?? 'printing not detected'
          }}<template v-if="item.language && !(languages && languages.length > 1)">
            · {{ languageLabel }}</template
          >
        </p>
      </div>
      <UButton
        :data-scan-undo="item.entryId"
        icon="i-lucide-undo-2"
        color="neutral"
        variant="ghost"
        :size="large ? 'lg' : 'xs'"
        aria-label="Undo"
        @click="$emit('undo')"
      />
    </div>

    <!-- précisions que la caméra ne peut pas toujours lire : modifiables d'un geste -->
    <div class="flex flex-wrap items-center gap-2 mt-2" :class="large ? 'pl-12' : 'pl-11'">
      <UButton
        v-if="firstEditionOn"
        data-scan-first-edition-toggle
        :variant="item.firstEdition ? 'solid' : 'outline'"
        color="neutral"
        size="xs"
        class="rounded-full"
        label="1st edition"
        :icon="item.firstEdition ? 'i-lucide-check' : undefined"
        @click="$emit('first-edition', !item.firstEdition)"
      />
      <USelect
        v-if="item.rarities.length > 1"
        :model-value="item.rarity ?? undefined"
        :items="rarityItems"
        placeholder="Rarity?"
        size="xs"
        class="min-w-32"
        :color="item.rarity ? 'neutral' : 'warning'"
        data-scan-rarity-select
        @update:model-value="onRarity"
      >
        <template #item="{ item: opt }">
          <span :data-select-value="(opt as any).value">{{ (opt as any).label }}</span>
        </template>
      </USelect>
      <UBadge
        v-else-if="item.rarity"
        :label="item.rarity"
        color="neutral"
        variant="outline"
        size="sm"
      />
      <!-- langue : lue sur la carte ou devinée d'après son texte ; à corriger
           si besoin (cartes sans code de langue, écriture illisible) -->
      <USelect
        v-if="languages && languages.length > 1"
        :model-value="item.language ?? undefined"
        :items="languageItems"
        placeholder="Language?"
        size="xs"
        class="min-w-28"
        data-scan-language-select
        @update:model-value="onLanguage"
      >
        <template #item="{ item: opt }">
          <span :data-select-value="(opt as any).value">{{ (opt as any).label }}</span>
        </template>
      </USelect>
    </div>
  </div>
</template>

<script lang="ts">
export interface ScanSessionEntry {
  entryId: string
  cardId: string
  printingId: string | null
  printingLabel?: string | null
  name: string
  language: string | null
  firstEdition: boolean
  rarity: string | null
  rarities: string[] // raretés possibles de l'impression lue
}
</script>

<script setup lang="ts">
const props = defineProps<{
  item: ScanSessionEntry
  languageLabel?: string
  // langues du jeu (choix de la langue de l'exemplaire)
  languages?: readonly { id: string; label: string }[]
  large?: boolean
  firstEditionOn?: boolean // le jeu a une mention « 1re édition »
}>()

const emit = defineEmits<{
  undo: []
  rarity: [value: string]
  'first-edition': [value: boolean]
  language: [value: string]
}>()

const languageItems = computed(() =>
  (props.languages ?? []).map((l) => ({ label: l.label, value: l.id }))
)

function onLanguage(v: unknown) {
  if (typeof v === 'string') emit('language', v)
}

const rarityItems = computed(() => props.item.rarities.map((r) => ({ label: r, value: r })))

function onRarity(v: unknown) {
  if (typeof v === 'string') emit('rarity', v)
}
</script>

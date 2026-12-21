<template>
  <div
    v-if="rulings.length"
    id="card-rulings"
    :data-rulings-count="rulings.length"
    class="border-t border-default pt-4"
  >
    <button
      type="button"
      id="card-rulings-toggle"
      class="w-full flex items-center justify-between text-muted text-xs"
      @click="toggleRulings"
    >
      <span>RULINGS ({{ rulings.length }})</span>
      <UIcon :name="showRulings ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" />
    </button>
    <div v-if="showRulings" class="mt-3 space-y-3 text-sm">
      <div v-for="(r, i) in rulings" :key="i" data-ruling class="space-y-1">
        <p v-if="r.question" class="font-medium">{{ r.question }}</p>
        <p class="whitespace-pre-line text-default">{{ r.text }}</p>
        <p v-if="r.source || r.published" class="text-xs text-dimmed">
          {{ [r.source, r.published].filter(Boolean).join(' · ') }}
        </p>
      </div>
      <p v-if="rulingsSource" class="text-xs text-dimmed">Source: {{ rulingsSource }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { cardRulings, rulingsCredit, type CardRuling } from '~/services/rulings'

// ============================================================
// Fiche carte : clarifications de règles (Magic : Scryfall ; Riftbound :
// Riftbound FAQ), lues pour la carte ouverte, repliées par défaut
// ============================================================

const props = defineProps<{ game: string; cardId: string }>()

const rulings = ref<CardRuling[]>([])
const showRulings = ref(false)
const rulingsSource = computed(() => rulingsCredit(props.game))
function toggleRulings() {
  showRulings.value = !showRulings.value
}

// peut être lu en ligne (Magic) : une réponse arrivée après un changement de
// carte est ignorée
watch(
  () => props.cardId,
  async (cardId) => {
    rulings.value = []
    showRulings.value = false
    const list = await cardRulings(props.game, cardId)
    if (props.cardId === cardId) rulings.value = list
  },
  { immediate: true }
)
</script>

<template>
  <!-- bandeau récapitulatif des infractions banlist -->
  <UAlert
    v-if="!validation.valid"
    color="error"
    variant="soft"
    icon="i-lucide-ban"
    data-banlist-alert
    :title="`${validation.violations.length} card(s) over the ${format.toUpperCase()} limits`"
  >
    <template #description>
      <ul class="text-xs mt-1 space-y-0.5">
        <li v-for="v in validation.violations" :key="v.rootId">
          {{ v.name }} — {{ v.quantity }} in deck, {{ engine.limitLabel(v.limit, v.formatStatus) }}
        </li>
      </ul>
    </template>
  </UAlert>

  <!-- règles du deck entier (moteur du jeu : identité, zones…) -->
  <UAlert
    v-if="issues.length"
    color="warning"
    variant="soft"
    icon="i-lucide-triangle-alert"
    data-deck-issues
    :data-issue-count="issues.length"
    :title="
      issues.length === 1 ? 'This deck is not legal yet' : `${issues.length} deck rules not met`
    "
  >
    <template #description>
      <ul class="text-xs mt-1 space-y-0.5">
        <li v-for="i in issues" :key="i.code + i.message" :data-deck-issue="i.code">
          {{ i.message }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>

<script setup lang="ts">
import { deckEngine, type DeckValidation } from '~/services/decks'
import type { DeckIssue } from '~/services/deck/types'

// ============================================================
// Deck : ce qui empêche le deck d'être légal (limites du format, règles du
// deck entier fournies par le moteur du jeu)
// ============================================================

const props = defineProps<{
  game: string
  format: string
  validation: DeckValidation
  issues: DeckIssue[]
}>()

const engine = deckEngine(props.game)
</script>

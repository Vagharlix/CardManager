<template>
  <div v-if="detail.facts.length" class="space-y-1 text-sm border-t border-default pt-4">
    <div
      v-for="f in detail.facts"
      :key="f.label"
      class="flex justify-between gap-4"
      :data-card-fact="f.label"
    >
      <span class="text-muted">{{ f.label }}</span
      ><span class="text-right">{{ f.value }}</span>
    </div>
  </div>

  <!-- texte d'effet -->
  <div v-if="detail.legalText" class="text-sm border-t border-default pt-4 whitespace-pre-line">
    {{ detail.legalText }}
  </div>

  <!-- mentions (ex. banlist) -->
  <div v-if="detail.badges.length" class="flex flex-wrap items-center gap-2 text-sm">
    <UBadge v-for="b in detail.badges" :key="b.label" :color="b.color" variant="soft">
      {{ b.label }}
    </UBadge>
  </div>
</template>

<script setup lang="ts">
import type { CardDetail } from '~/services/card/detail'

// ============================================================
// Fiche carte : caractéristiques fournies par le module du jeu, texte d'effet
// et mentions (ex. banlist)
// ============================================================

defineProps<{ detail: CardDetail }>()
</script>

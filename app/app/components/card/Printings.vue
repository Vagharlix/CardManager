<template>
  <div v-if="printings.length" class="border-t border-default pt-4">
    <p class="text-muted text-xs mb-2">PRINTINGS ({{ printings.length }})</p>
    <div class="space-y-1 text-sm max-h-48 overflow-y-auto">
      <div
        v-for="p in printings"
        :key="p.id"
        class="flex justify-between gap-2"
        :data-printing-price="printingPrice(p) ?? undefined"
      >
        <span class="truncate">{{ p.setName }}</span>
        <span class="text-muted shrink-0"
          >{{ p.setCode }} · {{ p.rarity
          }}<template v-if="printingPrice(p)"> · {{ printingPrice(p) }}</template></span
        >
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CardPrinting } from '~/services/card/detail'

// ============================================================
// Fiche carte : impressions de la carte, avec leur prix quand il est connu
// ============================================================

defineProps<{
  printings: CardPrinting[]
  printingPrice: (p: CardPrinting) => string | null
}>()
</script>

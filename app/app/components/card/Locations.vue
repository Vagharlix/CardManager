<template>
  <div v-if="locations.length" class="border-t border-default pt-4">
    <p class="text-muted text-xs mb-2">STORAGE</p>
    <div class="space-y-1.5">
      <div
        v-for="(loc, i) in locations"
        :key="i"
        class="flex items-center gap-2 text-sm rounded-lg border border-default p-2"
      >
        <UIcon :name="locationIcon(loc.locationType)" class="text-muted shrink-0" />
        <span class="flex-1 truncate">{{ loc.locationName }}</span>
        <span v-if="loc.locationType === 'binder' && loc.page !== null" class="text-xs text-muted">
          p.{{ loc.page + 1 }} · L{{ (loc.row ?? 0) + 1 }}C{{ (loc.col ?? 0) + 1 }}
        </span>
        <span v-else-if="loc.locationType === 'deck' && loc.extraInfo" class="text-xs text-muted">
          {{ loc.extraInfo }}
        </span>
        <UBadge v-if="loc.locationType !== 'binder'" color="neutral" variant="soft" size="xs"
          >×{{ loc.quantity }}</UBadge
        >
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CardLocation } from '~/services/containers'

// ============================================================
// Fiche carte : où sont rangés les exemplaires (deck box, classeur, bulk box, deck)
// ============================================================

defineProps<{ locations: CardLocation[] }>()

function locationIcon(type: string): string {
  return type === 'deckbox'
    ? 'i-lucide-box'
    : type === 'binder'
      ? 'i-lucide-notebook'
      : type === 'bulk_box'
        ? 'i-lucide-archive'
        : 'i-lucide-layers' // deck
}
</script>

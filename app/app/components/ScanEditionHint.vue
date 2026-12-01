<template>
  <!-- carte d'une édition non installée (Pokémon : cartes asiatiques) : le
       scan propose de la télécharger -->
  <UAlert
    data-scan-edition-hint
    :data-edition="hint.edition"
    color="info"
    variant="soft"
    icon="i-lucide-languages"
    :title="`${hint.label} are not downloaded`"
    :description="hint.description"
    class="mb-2 shrink-0"
  >
    <template #actions>
      <UButton
        id="scan-edition-download"
        label="Download"
        icon="i-lucide-download"
        size="sm"
        @click="$emit('download')"
      />
      <UButton
        id="scan-edition-dismiss"
        label="Not now"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="$emit('dismiss')"
      />
    </template>
  </UAlert>
</template>

<script setup lang="ts">
defineProps<{ hint: { edition: string; label: string; description: string } }>()
defineEmits<{ download: []; dismiss: [] }>()
</script>

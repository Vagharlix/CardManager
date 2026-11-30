<template>
  <!-- journal des changements : nouvelle version installée (« What's new »)
       ou version disponible au téléchargement (updateUrl) -->
  <UModal
    :open="open"
    :title="updateUrl ? 'Update available' : `What's new in ${version}`"
    :description="
      updateUrl ? `Version ${version} is available (you have ${current}).` : `Card Manager ${version}`
    "
    :ui="{ content: 'sm:max-w-xl' }"
    @update:open="(v: boolean) => emit('update:open', v)"
  >
    <template #body>
      <div id="whats-new" :data-update="updateUrl ? 'true' : undefined">
        <ChangelogView :notes="notes" :version="version" />
      </div>
    </template>
    <template #footer="{ close }">
      <div class="flex gap-2 justify-end w-full">
        <UButton
          id="whats-new-close"
          :label="updateUrl ? 'Later' : 'Got it'"
          :color="updateUrl ? 'neutral' : 'primary'"
          :variant="updateUrl ? 'ghost' : 'solid'"
          @click="close"
        />
        <UButton
          v-if="updateUrl"
          id="whats-new-download"
          label="Download"
          icon="i-lucide-download"
          @click="download"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { APP_VERSION } from '~/services/appInfo'
import { openExternal } from '~/utils/external'

const props = defineProps<{
  open: boolean
  version: string
  notes: string
  // page de téléchargement d'une version plus récente (sinon : notes de la
  // version installée)
  updateUrl?: string | null
}>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const current = APP_VERSION

function download() {
  if (props.updateUrl) void openExternal(props.updateUrl)
  emit('update:open', false)
}
</script>

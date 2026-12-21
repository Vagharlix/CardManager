<template>
  <div class="space-y-1">
    <p class="text-sm font-medium">{{ gameLabel }} card database</p>
    <p class="text-xs text-muted" :data-sync-version="localVersion ?? ''">
      {{ versionLabel }}
    </p>
  </div>

  <div class="flex flex-wrap gap-2" :class="isMobile && 'flex-col'">
    <UButton
      id="sync-check-btn"
      label="Check for updates"
      icon="i-lucide-refresh-cw"
      :size="fieldSize"
      :block="isMobile"
      :loading="isSyncing"
      @click="checkUpdates"
    />
    <UButton
      id="sync-force-btn"
      label="Download everything again"
      icon="i-lucide-download"
      color="neutral"
      variant="soft"
      :size="fieldSize"
      :block="isMobile"
      :disabled="isSyncing"
      @click="forceResync"
    />
  </div>
  <p v-if="isSyncing" class="text-xs text-muted" data-sync-status>
    {{ syncStatus }} · {{ syncProgress }}%
  </p>
  <!-- éditions facultatives (Pokémon : cartes asiatiques) -->
  <div
    v-for="e in editions"
    :key="e.id"
    class="flex items-start justify-between gap-3"
    :data-card-edition="e.id"
    :data-enabled="enabledEditions.includes(e.id) || undefined"
  >
    <div class="space-y-0.5 min-w-0">
      <p class="text-sm font-medium">{{ e.label }}</p>
      <p class="text-xs text-muted">{{ e.description }}</p>
    </div>
    <USwitch
      :id="`card-edition-${e.id}`"
      :model-value="enabledEditions.includes(e.id)"
      :disabled="isSyncing"
      @update:model-value="(v: boolean) => toggleEdition(e.id, v)"
    />
  </div>
  <p class="text-xs text-muted">
    Updates only download and write what changed, in the background. “Download everything
    again” rebuilds the whole card database (needs a connection, a few minutes). Your
    collection and decks are never touched.
  </p>
</template>

<script setup lang="ts">
import { gameDef } from '~/services/game'
import {
  syncCardData,
  localCardDataVersion,
  isSyncing,
  syncStatus,
  syncProgress,
  cardEditions,
  setEditionEnabled,
} from '~/services/cardData'
import { getGameEditions } from '~/services/settings'
import { useSettingsLayout } from '~/composables/useSettingsLayout'
import { formatDateTime } from '~/utils/dateTime'

// ============================================================
// Réglages › Card database : base de cartes du jeu affiché (version, mise à
// jour, éditions facultatives) ; la progression s'affiche dans l'overlay
// global d'app.vue
// ============================================================

const GAME = useCurrentGame().game.value
const gameLabel = gameDef(GAME).label
const { isMobile, fieldSize } = useSettingsLayout()
const toast = useToast()

const localVersion = ref<string | null>(null)

async function refreshVersion() {
  try {
    localVersion.value = await localCardDataVersion(GAME)
  } catch {
    localVersion.value = null
  }
}

// éditions facultatives de la base du jeu affiché
const editions = cardEditions(GAME)
const enabledEditions = ref<string[]>([])
async function toggleEdition(id: string, on: boolean) {
  enabledEditions.value = on
    ? [...new Set([...enabledEditions.value, id])]
    : enabledEditions.value.filter((e) => e !== id)
  await runSync(false, () => setEditionEnabled(GAME, id, on))
}

// mise à jour en arrière-plan (indicateur d'app.vue) : bilan en notification
async function runSync(force: boolean, start?: () => ReturnType<typeof syncCardData>) {
  try {
    const r = await (start ? start() : syncCardData(GAME, { force }))
    if (!r) return // une mise à jour était déjà en cours
    const changes = r.changed + r.removed
    toast.add({
      title: changes
        ? `Card database updated: ${r.changed.toLocaleString('en')} new or changed${r.removed ? `, ${r.removed} removed` : ''}`
        : 'Card database up to date',
      icon: 'i-lucide-check',
      color: 'success',
    })
  } catch (e) {
    toast.add({
      title: 'Card update failed',
      description: e instanceof Error ? e.message : String(e),
      color: 'error',
    })
  } finally {
    await refreshVersion()
  }
}

// version : numéro de la source (YGO) ou date de la dernière mise à jour (Magic)
const versionLabel = computed(() => {
  const v = localVersion.value
  if (!v) return 'Never downloaded'
  return /^\d{4}-\d{2}-\d{2}T/.test(v) ? `Updated ${formatDateTime(v)}` : `Version ${v}`
})
const checkUpdates = () => runSync(false)
const forceResync = () => runSync(true)

onMounted(async () => {
  void refreshVersion()
  enabledEditions.value = await getGameEditions(GAME)
})
</script>

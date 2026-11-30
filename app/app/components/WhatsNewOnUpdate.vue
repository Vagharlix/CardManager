<template>
  <WhatsNewModal v-model:open="open" :version="APP_VERSION" :notes="RELEASE_NOTES" />
</template>

<script setup lang="ts">
import { APP_VERSION, RELEASE_NOTES, shouldShowWhatsNew } from '~/services/appInfo'
import { getLastSeenVersion, hasUserData, setLastSeenVersion } from '~/services/settings'

// ============================================================
// Au 1er lancement d'une nouvelle version : le journal de ses changements
// (pas à la 1re installation). Attend que la fenêtre « Which game? » soit
// fermée, pour ne pas empiler deux fenêtres. Jamais en E2E.
// ============================================================

const open = ref(false)
const pending = ref(false)
const { askAtLaunch } = useCurrentGame()

watchEffect(() => {
  if (pending.value && !askAtLaunch.value) {
    pending.value = false
    open.value = true
  }
})

onMounted(async () => {
  if (import.meta.env.VITE_TEST_MODE === 'true') return
  try {
    const seen = await getLastSeenVersion()
    if (seen === APP_VERSION) return
    const show = shouldShowWhatsNew(seen, APP_VERSION, seen === null ? await hasUserData() : true)
    await setLastSeenVersion(APP_VERSION)
    if (show) pending.value = true
  } catch {
    // base pas encore prête : au prochain lancement
  }
})
</script>

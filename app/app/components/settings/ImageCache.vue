<template>
  <div class="space-y-1">
    <p class="text-sm font-medium">Image cache</p>
    <p id="image-cache-size" class="text-xs text-muted" :data-cache-bytes="cacheBytes ?? ''">
      {{ cacheBytes === null ? '…' : `${formatBytes(cacheBytes)} used` }}
    </p>
  </div>

  <div class="space-y-1">
    <p class="text-sm font-medium">Image cache limit (MB)</p>
    <p class="text-xs text-muted">
      Above this, the least recently shown images are deleted (applied when saved and at every
      launch).
    </p>
    <UInput
      v-model.number="cacheLimit"
      type="number"
      min="0"
      :size="fieldSize"
      :class="isMobile ? 'w-full' : 'w-32'"
      @blur="saveCacheLimit"
    />
  </div>

  <div>
    <UButton
      id="image-cache-clear"
      label="Clear image cache"
      icon="i-lucide-trash-2"
      color="error"
      variant="soft"
      :size="fieldSize"
      :block="isMobile"
      :loading="clearing"
      @click="clearCache"
    />
  </div>
</template>

<script setup lang="ts">
import {
  imageCacheSize,
  clearImageCache,
  pruneImageCache,
  formatBytes,
} from '~/services/imageCache'
import { useSettingsLayout } from '~/composables/useSettingsLayout'

// ============================================================
// Réglages › Storage : taille, limite et vidage du cache d'images
// ============================================================

const { global, setImageCacheLimitMb } = useSettings()
const { isMobile, fieldSize } = useSettingsLayout()
const toast = useToast()

const cacheBytes = ref<number | null>(null)
const clearing = ref(false)

async function refreshCacheSize() {
  try {
    cacheBytes.value = await imageCacheSize()
  } catch {
    cacheBytes.value = null
  }
}

// limite persistée au blur (pas à chaque frappe), puis appliquée tout de suite
const cacheLimit = ref(global.imageCacheLimitMb)
async function saveCacheLimit() {
  await setImageCacheLimitMb(cacheLimit.value)
  try {
    await pruneImageCache(global.imageCacheLimitMb)
  } finally {
    await refreshCacheSize()
  }
}

async function clearCache() {
  clearing.value = true
  try {
    await clearImageCache()
    toast.add({ title: 'Image cache cleared', icon: 'i-lucide-check', color: 'success' })
  } catch {
    toast.add({ title: 'Could not clear the cache', color: 'error' })
  } finally {
    clearing.value = false
    await refreshCacheSize()
  }
}

onMounted(() => void refreshCacheSize())
</script>

<template>
  <p class="text-xs text-muted">
    Keep your collection, storage and decks the same on your computer and phone, through your
    Google account (a hidden app folder in your Drive, separate from your files).
  </p>

  <p v-if="!gAvailable" class="text-sm text-muted">
    Not available in this version of the app.
  </p>

  <template v-else-if="!gAccount">
    <UButton
      id="gsync-connect"
      label="Sign in with Google"
      icon="i-lucide-log-in"
      :size="fieldSize"
      :block="isMobile"
      :loading="gBusy"
      @click="onGoogleConnect"
    />
    <p v-if="gBusy && !isAndroidDevice" class="text-xs text-muted">
      Finish signing in in the browser that just opened.
    </p>
  </template>

  <template v-else>
    <div class="space-y-1">
      <p class="text-sm font-medium" data-gsync-email>
        {{ gAccount.email ?? 'Google account connected' }}
      </p>
      <p class="text-xs text-muted" :data-gsync-last="gLast?.at ?? ''">
        {{ gLast ? `Last sync: ${formatDateTime(gLast.at)}` : 'Never synced' }}
      </p>
    </div>
    <div class="flex flex-wrap gap-2" :class="isMobile && 'flex-col'">
      <UButton
        id="gsync-now"
        label="Sync now"
        icon="i-lucide-refresh-cw"
        :size="fieldSize"
        :block="isMobile"
        :loading="deviceSync.syncing.value"
        @click="onGoogleSync"
      />
      <UButton
        id="gsync-disconnect"
        label="Sign out"
        icon="i-lucide-log-out"
        color="neutral"
        variant="soft"
        :size="fieldSize"
        :block="isMobile"
        :disabled="deviceSync.syncing.value"
        @click="onGoogleDisconnect"
      />
    </div>
    <p class="text-xs text-muted">
      Sync also runs at every launch. If the same item was changed on both devices, the most
      recent change wins.
    </p>
  </template>
</template>

<script setup lang="ts">
import {
  googleAvailable,
  googleAccount,
  connectGoogle,
  disconnectGoogle,
  GoogleError,
} from '~/services/userSync/google'
import { lastSync, type LastSync } from '~/services/userSync/cloud'
import { forgetSyncBase } from '~/services/userSync'
import { useSettingsLayout } from '~/composables/useSettingsLayout'
import { formatDateTime } from '~/utils/dateTime'

// ============================================================
// Réglages › Sync : synchronisation entre appareils (compte Google, Drive)
// ============================================================

const { isMobile, fieldSize } = useSettingsLayout()
const toast = useToast()

const deviceSync = useDeviceSync()
const gAvailable = googleAvailable()
const isAndroidDevice = isAndroid()
const gAccount = ref<{ email: string | null } | null>(null)
const gLast = ref<LastSync | null>(null)
const gBusy = ref(false)

async function refreshGoogle() {
  gAccount.value = await googleAccount()
  gLast.value = await lastSync()
}

async function onGoogleSync() {
  try {
    const r = await deviceSync.run()
    if (!r) return
    const changes = r.applied.inserted + r.applied.updated + r.applied.deleted
    toast.add({
      title: changes ? `Synced: ${changes} change(s) received` : 'Already up to date',
      description: r.conflicts.length
        ? `${r.conflicts.length} item(s) changed on both devices: the most recent change was kept.`
        : undefined,
      icon: 'i-lucide-check',
      color: 'success',
    })
  } catch (e) {
    toast.add({ title: syncErrorMessage(e), color: 'error' })
  } finally {
    await refreshGoogle()
  }
}

async function onGoogleConnect() {
  gBusy.value = true
  try {
    await connectGoogle()
    await refreshGoogle()
    await onGoogleSync()
  } catch (e) {
    if (!(e instanceof GoogleError && e.code === 'CANCELLED'))
      toast.add({ title: syncErrorMessage(e), color: 'error' })
  } finally {
    gBusy.value = false
  }
}

async function onGoogleDisconnect() {
  await disconnectGoogle()
  await forgetSyncBase() // reconnecté plus tard : on repart d'une union, rien n'est supprimé
  await refreshGoogle()
  toast.add({ title: 'Google account signed out', icon: 'i-lucide-check', color: 'success' })
}

onMounted(() => void refreshGoogle())
</script>

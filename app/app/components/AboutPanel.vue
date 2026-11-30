<template>
  <!-- Réglages → About : version, mises à jour, journal, licences,
       confidentialité, lien vers le code source -->
  <div id="about" class="space-y-2">
    <div class="flex flex-col items-center gap-2 pt-2 pb-5">
      <img :src="appIcon" alt="" class="size-20 rounded-2xl" />
      <p class="font-semibold text-highlighted">Card Manager</p>
    </div>
    <USeparator />

    <div class="py-1">
      <div id="about-version" class="px-2 py-3" :data-version="APP_VERSION" :data-channel="channel">
        <p class="text-base text-highlighted">Version</p>
        <p class="text-sm text-muted">
          {{ channel }} {{ APP_VERSION }}<template v-if="builtAt"> ({{ builtAt }})</template>
        </p>
      </div>

      <button id="about-check-updates" type="button" :class="rowClass" :disabled="checking" @click="onCheck">
        <span class="flex-1">
          <span class="block text-base text-highlighted">Check for updates</span>
        </span>
        <UIcon v-if="checking" name="i-lucide-loader-circle" class="animate-spin text-muted" />
      </button>

      <button id="about-whats-new" type="button" :class="rowClass" @click="whatsNewOpen = true">
        <span class="block text-base text-highlighted">What's new</span>
      </button>

      <button id="about-licenses" type="button" :class="rowClass" @click="licensesOpen = true">
        <span class="block text-base text-highlighted">Open source licenses</span>
      </button>

      <button id="about-privacy" type="button" :class="rowClass" @click="privacyOpen = true">
        <span class="block text-base text-highlighted">Privacy policy</span>
      </button>
    </div>

    <div class="flex justify-center pt-2">
      <UButton
        id="about-github"
        :data-href="REPO_URL"
        icon="i-lucide-github"
        color="neutral"
        variant="ghost"
        size="xl"
        aria-label="Source code on GitHub"
        @click="openGithub"
      />
    </div>

    <!-- notes de la version installée -->
    <WhatsNewModal v-model:open="whatsNewOpen" :version="APP_VERSION" :notes="RELEASE_NOTES" />
    <!-- version plus récente disponible -->
    <WhatsNewModal
      v-if="update"
      v-model:open="updateOpen"
      :version="update.version"
      :notes="update.notes"
      :update-url="update.url"
    />

    <!-- licences -->
    <UModal
      v-model:open="licensesOpen"
      title="Open source licenses"
      description="Card Manager is built with these open source projects."
      :ui="{ content: 'sm:max-w-xl' }"
    >
      <template #body>
        <div id="licenses" class="space-y-5 text-sm">
          <div class="space-y-1">
            <button
              v-for="p in LICENSES.packages"
              :key="`${p.kind}:${p.name}`"
              type="button"
              class="w-full text-left flex items-baseline gap-2 rounded-lg px-2 py-1.5 hover:bg-elevated"
              :data-license-item="p.name"
              @click="openLink(p.url)"
            >
              <span class="font-medium truncate">{{ p.name }}</span>
              <span class="text-xs text-dimmed shrink-0">{{ p.version }}</span>
              <span class="flex-1" />
              <span class="text-xs text-muted shrink-0">{{ p.license }}</span>
            </button>
          </div>
          <div class="space-y-2" data-card-data-credits>
            <p class="text-xs font-semibold text-muted uppercase tracking-wide">Card data &amp; trademarks</p>
            <p v-for="g in credits" :key="g.id" class="text-muted" :data-credits-game="g.id">
              <span class="font-medium text-default">{{ g.label }}</span> — {{ g.credits }}
            </p>
            <p class="text-muted">
              Prices come from Cardmarket and TCGplayer. Text recognition on Android uses Google ML Kit
              (on the device). Card Manager is an unofficial fan project, not endorsed by the
              publishers of these games.
            </p>
          </div>
        </div>
      </template>
      <template #footer="{ close }">
        <div class="flex justify-end w-full">
          <UButton id="licenses-close" label="Close" color="neutral" variant="ghost" @click="close" />
        </div>
      </template>
    </UModal>

    <!-- confidentialité -->
    <UModal v-model:open="privacyOpen" title="Privacy policy" :ui="{ content: 'sm:max-w-xl' }">
      <template #body>
        <div id="privacy-policy" class="space-y-3 text-sm text-muted">
          <p v-for="(para, i) in PRIVACY" :key="i">
            <span class="font-medium text-default">{{ para.title }}</span> {{ para.text }}
          </p>
        </div>
      </template>
      <template #footer="{ close }">
        <div class="flex justify-end w-full">
          <UButton id="privacy-close" label="Close" color="neutral" variant="ghost" @click="close" />
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import appIcon from '../../../src-tauri/icons/128x128@2x.png'
import LICENSES from '~/data/licenses.json'
import {
  APP_VERSION,
  BUILD_TIME,
  RELEASE_NOTES,
  REPO_URL,
  channelOf,
  checkForUpdate,
  formatBuildTime,
  type ReleaseInfo,
} from '~/services/appInfo'
import { openExternal } from '~/utils/external'
import { allGames } from '~/services/game'

// ============================================================
// Panneau « About » des réglages (cf. services/appInfo).
// ============================================================

const toast = useToast()
const channel = channelOf(APP_VERSION)
const builtAt = formatBuildTime(BUILD_TIME)
const rowClass =
  'w-full text-left flex items-center gap-3 px-2 py-3 rounded-lg hover:bg-elevated disabled:opacity-60'

const whatsNewOpen = ref(false)
const licensesOpen = ref(false)
const privacyOpen = ref(false)
const updateOpen = ref(false)
const update = shallowRef<ReleaseInfo | null>(null)
const checking = ref(false)

async function onCheck() {
  checking.value = true
  try {
    const result = await checkForUpdate()
    if (result.available && result.latest) {
      update.value = result.latest
      updateOpen.value = true
    } else {
      toast.add({ title: 'No new updates available', icon: 'i-lucide-check' })
    }
  } catch (e) {
    toast.add({
      title: 'Could not check for updates',
      description: e instanceof Error ? e.message : String(e),
      color: 'warning',
    })
  } finally {
    checking.value = false
  }
}

const openGithub = () => void openExternal(REPO_URL)
const openLink = (url: string) => void openExternal(url)

// provenance des données de chaque jeu (définition du jeu)
const credits = allGames().filter((g) => g.credits)

const PRIVACY = [
  {
    title: 'Your data stays on your device.',
    text: 'Your collection, storage, decks and settings are kept in a database on this device. There is no account, no advertising and no analytics.',
  },
  {
    title: 'Card data.',
    text: 'The app downloads card data, images and prices from the sources listed in Open source licenses. These requests only ask for card information; nothing about your collection is sent, except the identifiers of your cards when their prices are refreshed.',
  },
  {
    title: 'Sync between devices.',
    text: 'Only if you connect a Google account: your data is stored in a hidden folder of your own Google Drive that only this app can read. Disconnecting stops it at any time.',
  },
  {
    title: 'Camera.',
    text: 'Used only while scanning cards or share codes. Text is recognized on the device and no image is kept or sent.',
  },
  {
    title: 'Sharing.',
    text: 'A share code contains only what you choose to share (your name, and the cards you show). It is sent by you, not by the app.',
  },
  {
    title: 'Updates.',
    text: 'Check for updates asks GitHub for the latest release of Card Manager.',
  },
]
</script>

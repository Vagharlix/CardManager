<template>
  <AppPage sidebar-label="Sections" title="Settings" :mobile-sidebar="false">
    <template #leading>
      <UButton
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        size="lg"
        to="/collection"
        aria-label="Back"
      />
    </template>
    <template #sidebar>
      <nav class="flex flex-col gap-1">
        <button
          v-for="section in sections"
          :key="section.id"
          :data-section="section.id"
          class="text-left px-3 py-2 rounded-md text-sm"
          :class="active === section.id ? 'bg-elevated text-primary' : 'hover:bg-elevated'"
          @click="active = section.id"
        >
          {{ section.label }}
        </button>
      </nav>
    </template>

    <!-- desktop : une section à la fois ; mobile : toutes à la suite, en cartes -->
    <div class="h-full overflow-y-auto" :class="isMobile && 'space-y-4 pb-6'">
      <!-- ── Synchronisation entre appareils (compte Google, Drive) ── -->
      <section v-if="show('devices')" :class="sectionClass" data-section-body="devices">
        <h2 :class="titleClass">Sync between devices</h2>
        <SettingsDeviceSync />
      </section>

      <!-- ── Sauvegarde (fichier, indépendante de Google) ── -->
      <section v-if="show('backup')" :class="sectionClass" data-section-body="backup">
        <h2 :class="titleClass">Backup</h2>
        <SettingsBackup />
      </section>

      <!-- ── Collection ── -->
      <section v-if="show('collection')" :class="sectionClass" data-section-body="collection">
        <h2 :class="titleClass">Adding cards</h2>
        <p class="text-xs text-muted">Values used when you quickly add a card ({{ gameLabel }}).</p>

        <div class="space-y-1">
          <p class="text-sm font-medium">Default condition</p>
          <USelect
            :model-value="games[GAME]?.defaultCondition"
            :items="conditionItems"
            :size="fieldSize"
            :class="fieldClass"
            @update:model-value="onDefaultCondition"
          />
        </div>

        <div class="space-y-1">
          <p class="text-sm font-medium">Default language</p>
          <USelect
            :model-value="games[GAME]?.defaultLanguage"
            :items="languageItems"
            :size="fieldSize"
            :class="fieldClass"
            @update:model-value="onDefaultLanguage"
          />
        </div>
      </section>

      <!-- ── Prix ── -->
      <section v-if="show('prices')" :class="sectionClass" data-section-body="prices">
        <h2 :class="titleClass">Prices</h2>
        <div class="space-y-1">
          <p class="text-sm font-medium">Currency</p>
          <p class="text-xs text-muted">
            Euro prices come from Cardmarket, dollar prices from TCGplayer. A game that only has one
            of them shows that one. Prices are never converted.
          </p>
          <USelect
            id="settings-price-currency"
            :model-value="global.priceCurrency"
            :items="currencyItems"
            :size="fieldSize"
            :class="fieldClass"
            @update:model-value="onPriceCurrency"
          >
            <template #item="{ item }">
              <span :data-select-value="item.value">{{ item.label }}</span>
            </template>
          </USelect>
        </div>
        <div v-if="gamePrices" class="space-y-1">
          <p class="text-sm font-medium">{{ gameLabel }} prices</p>
          <p class="text-xs text-muted" :data-prices-updated="pricesAt ?? ''">
            {{ pricesAt ? `Updated ${formatDateTime(pricesAt)}` : 'Not downloaded yet' }} · refreshed
            every {{ gamePrices.maxAgeDays === 1 ? 'day' : `${gamePrices.maxAgeDays} days` }}
          </p>
        </div>
        <div v-if="gamePrices">
          <UButton
            id="prices-update-btn"
            label="Update prices now"
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="soft"
            :size="fieldSize"
            :block="isMobile"
            :loading="updatingPrices"
            @click="updatePrices"
          />
        </div>
      </section>

      <!-- ── Partage ── -->
      <section v-if="show('share')" :class="sectionClass" data-section-body="share">
        <h2 :class="titleClass">Sharing</h2>
        <div class="space-y-1">
          <p class="text-sm font-medium">My name</p>
          <p class="text-xs text-muted">Shown to people who receive my collection.</p>
          <UInput
            id="settings-owner-name"
            v-model="ownerName"
            placeholder="Your name"
            :size="fieldSize"
            :class="fieldClass"
            @blur="saveOwnerName"
          />
        </div>
      </section>

      <!-- ── Apparence ── -->
      <section v-if="show('appearance')" :class="sectionClass" data-section-body="appearance">
        <h2 :class="titleClass">Appearance</h2>
        <div class="space-y-1">
          <p class="text-sm font-medium">Theme</p>
          <USelect
            id="settings-color-mode"
            v-model="colorMode.preference"
            :items="colorModeItems"
            :size="fieldSize"
            :class="fieldClass"
          />
        </div>
      </section>

      <!-- ── Synchronisation ── -->
      <section v-if="show('sync')" :class="sectionClass" data-section-body="sync">
        <h2 :class="titleClass">Card database</h2>
        <SettingsCardDatabase />
      </section>

      <!-- ── Stockage ── -->
      <section v-if="show('storage')" :class="sectionClass" data-section-body="storage">
        <h2 :class="titleClass">Storage</h2>
        <SettingsImageCache />
      </section>

      <!-- ── Jeux ── -->
      <section v-if="show('games')" :class="sectionClass" data-section-body="games">
        <h2 :class="titleClass">Games</h2>

        <div class="space-y-1">
          <p class="text-sm font-medium">Favorite game</p>
          <p class="text-xs text-muted">Opens this game at launch without asking.</p>
          <USelect
            :model-value="global.favoriteGame || NONE"
            :items="favoriteGameItems"
            :size="fieldSize"
            :class="fieldClass"
            @update:model-value="onFavoriteGame"
          />
        </div>

        <div class="space-y-2">
          <p class="text-sm font-medium">Games shown</p>
          <p class="text-xs text-muted">
            A hidden game keeps its cards and decks on this device; it is just no longer offered.
          </p>
          <div class="flex flex-col gap-2">
            <UCheckbox
              v-for="g in allGameDefs"
              :key="g.id"
              :data-enabled-game="g.id"
              :data-checked="isGameShown(g.id) || undefined"
              :model-value="isGameShown(g.id)"
              :disabled="isGameShown(g.id) && shownCount === 1"
              :label="g.label"
              @update:model-value="(v) => onGameShown(g.id, v === true)"
            />
          </div>
        </div>

        <div class="flex items-center justify-between gap-4">
          <div>
            <p class="text-sm font-medium">Show the game picker</p>
            <p class="text-xs text-muted">Ask which game to open at launch.</p>
          </div>
          <USwitch :model-value="global.showGamePicker" @update:model-value="onShowGamePicker" />
        </div>
      </section>

      <!-- ── À propos ── -->
      <section v-if="show('about')" :class="sectionClass" data-section-body="about">
        <h2 :class="titleClass">About</h2>
        <AboutPanel />
      </section>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import { useSettingsLayout } from '~/composables/useSettingsLayout'
import { gameDef, allGames } from '~/services/game'
import { getShareOwnerName, setShareOwnerName } from '~/services/settings'
import { gameModuleOrNull } from '~/services/game/modules'
import {
  CURRENCIES,
  CURRENCY_LABELS,
  pricesUpdatedAt,
  refreshPrices,
  type Currency,
} from '~/services/prices'

// réglages par jeu (ajout de cartes, base de cartes) : ceux du jeu affiché ;
// le sélecteur de jeu (en-tête / collection) remonte la page
const GAME = useCurrentGame().game.value

const sections = [
  { id: 'devices', label: 'Sync' },
  { id: 'backup', label: 'Backup' },
  { id: 'collection', label: 'Adding cards' },
  { id: 'prices', label: 'Prices' },
  { id: 'share', label: 'Sharing' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'sync', label: 'Card database' },
  { id: 'storage', label: 'Storage' },
  { id: 'games', label: 'Games' },
  { id: 'about', label: 'About' },
]
const active = ref('devices')

const { isMobile, sectionClass, titleClass, fieldSize, fieldClass } = useSettingsLayout()
const show = (id: string) => isMobile.value || active.value === id

// ── apparence ──
const colorMode = useColorMode()
const colorModeItems = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
]

// ── partage : nom affiché chez les autres (même réglage que la page Partage) ──
const ownerName = ref('')
async function saveOwnerName() {
  await setShareOwnerName(ownerName.value.trim())
}

const {
  global,
  games,
  ensureLoaded,
  ensureGame,
  setFavoriteGame,
  setShowGamePicker,
  setGameDefault,
  setPriceCurrency,
  setEnabledGames,
} = useSettings()

// chargement avant rendu (page = Suspense Nuxt, top-level await OK)
await ensureLoaded()
await ensureGame(GAME)

const toast = useToast()

// ── items dérivés du REGISTRE (source unique de vérité) ──
// NONE : Reka UI interdit un item avec value='' (réservé au clear/placeholder),
// donc on utilise une sentinelle qu'on retraduit en '' au stockage.
const NONE = '__none__'
const favoriteGameItems = computed(() => [
  { label: 'None', value: NONE },
  ...shownGames.value.map((g) => ({ label: g.label, value: g.id })),
])

// ── jeux proposés ──
const allGameDefs = allGames()
const shownGames = computed(() => useCurrentGame().games.value)
const shownCount = computed(() => shownGames.value.length)
const isGameShown = (id: string) => shownGames.value.some((g) => g.id === id)
function onGameShown(id: string, on: boolean) {
  const next = new Set(shownGames.value.map((g) => g.id))
  if (on) next.add(id)
  else next.delete(id)
  if (!next.size) return // au moins un jeu
  // tous cochés = réglage vide (un jeu ajouté plus tard sera proposé aussi)
  const list = allGameDefs.filter((g) => next.has(g.id)).map((g) => g.id)
  void setEnabledGames(list.length === allGameDefs.length ? [] : list)
  if (!on && global.favoriteGame === id) void setFavoriteGame('')
}

// ── prix ──
const currencyItems = CURRENCIES.map((c) => ({ label: CURRENCY_LABELS[c], value: c }))
const gamePrices = gameModuleOrNull(GAME)?.prices ?? null
const pricesAt = ref<string | null>(null)
const updatingPrices = ref(false)
const onPriceCurrency = (v: string) => setPriceCurrency(v as Currency)
async function refreshPricesAt() {
  pricesAt.value = await pricesUpdatedAt(GAME)
}
async function updatePrices() {
  updatingPrices.value = true
  try {
    const n = await refreshPrices(GAME, { force: true })
    toast.add({
      title: `Prices updated (${(n ?? 0).toLocaleString('en')})`,
      icon: 'i-lucide-check',
      color: 'success',
    })
  } catch (e) {
    toast.add({
      title: 'Could not update the prices',
      description: e instanceof Error ? e.message : String(e),
      color: 'error',
    })
  } finally {
    updatingPrices.value = false
    await refreshPricesAt()
  }
}
const def = gameDef(GAME)
const gameLabel = def.label
const conditionItems = def.conditions.map((c) => ({ label: c.label, value: c.id }))
const languageItems = def.languages.map((l) => ({ label: l.label, value: l.id }))

// ── handlers write-through (typés string/bool comme onFormatChange) ──
const onFavoriteGame = (v: string) => setFavoriteGame(v === NONE ? '' : v)
const onShowGamePicker = (v: boolean) => setShowGamePicker(v)
const onDefaultCondition = (v: string) => setGameDefault(GAME, 'default_condition', v)
const onDefaultLanguage = (v: string) => setGameDefault(GAME, 'default_language', v)

onMounted(async () => {
  ownerName.value = await getShareOwnerName()
  void refreshPricesAt()
})
</script>

<template>
  <!-- journal des changements d'une version (sections Added / Changed / Fixed…) -->
  <div class="space-y-5 text-sm" data-changelog :data-changelog-version="version">
    <p v-for="(para, i) in changelog.intro" :key="`intro-${i}`" class="text-muted">
      <ChangelogInline :parts="para" />
    </p>
    <section
      v-for="section in changelog.sections"
      :key="section.key"
      :data-changelog-section="section.key"
      class="space-y-2"
    >
      <h3 class="text-base font-semibold text-highlighted flex items-center gap-2">
        <UIcon :name="iconOf(section.key)" class="shrink-0" :class="colorOf(section.key)" />
        {{ section.title }}
      </h3>
      <ul class="space-y-1.5 pl-1">
        <li v-for="(item, j) in section.items" :key="j" class="flex gap-2" data-changelog-item>
          <span class="text-dimmed select-none">•</span>
          <span class="min-w-0"><ChangelogInline :parts="item" /></span>
        </li>
      </ul>
    </section>
    <p v-if="!changelog.sections.length && !changelog.intro.length" class="text-muted">
      No notes for this version.
    </p>
  </div>
</template>

<script setup lang="ts">
import { parseChangelog } from '~/utils/changelog'

// ============================================================
// Rendu d'un journal des changements (texte de la release GitHub).
// ============================================================

const props = defineProps<{ notes: string; version?: string }>()
const changelog = computed(() => parseChangelog(props.notes))

const ICONS: Record<string, string> = {
  added: 'i-lucide-sparkles',
  changed: 'i-lucide-refresh-cw',
  fixed: 'i-lucide-wrench',
  removed: 'i-lucide-trash-2',
  security: 'i-lucide-shield-check',
}
const COLORS: Record<string, string> = {
  added: 'text-success',
  changed: 'text-info',
  fixed: 'text-warning',
  removed: 'text-error',
  security: 'text-primary',
}
const iconOf = (key: string) => ICONS[key] ?? 'i-lucide-list'
const colorOf = (key: string) => COLORS[key] ?? 'text-muted'
</script>

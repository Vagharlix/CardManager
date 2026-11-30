<template>
  <template v-for="(part, i) in parts" :key="i">
    <a
      v-if="part.href"
      :href="part.href"
      class="text-primary underline underline-offset-2"
      @click.prevent="open(part.href)"
      >{{ part.text }}</a
    >
    <code v-else-if="part.code" class="px-1 rounded bg-elevated text-xs">{{ part.text }}</code>
    <strong v-else-if="part.bold" class="font-semibold">{{ part.text }}</strong>
    <template v-else>{{ part.text }}</template>
  </template>
</template>

<script setup lang="ts">
import type { InlinePart } from '~/utils/changelog'
import { openExternal } from '~/utils/external'

defineProps<{ parts: InlinePart[] }>()
const open = (url: string) => void openExternal(url)
</script>

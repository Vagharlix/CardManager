<template>
  <!-- MOBILE : recherche + filtres en puces -->
  <div v-if="isMobile" class="space-y-2 mb-3 shrink-0">
    <UInput
      v-model="search"
      icon="i-lucide-search"
      placeholder="Search my collection"
      size="lg"
      class="w-full"
      data-mobile-collection-search
    />
    <div class="flex gap-2 overflow-x-auto no-scrollbar">
      <UButton
        :variant="onlyTrade ? 'solid' : 'outline'"
        color="neutral"
        icon="i-lucide-repeat"
        label="For trade"
        class="rounded-full shrink-0"
        data-mobile-only-trade
        @click="onlyTrade = !onlyTrade"
      />
      <UButton
        variant="outline"
        color="neutral"
        icon="i-lucide-inbox"
        :label="`Unsorted · ${unsortedCount}`"
        class="rounded-full shrink-0"
        @click="emit('unsorted')"
      />
      <USelect
        v-model="sort"
        :items="SORT_ITEMS"
        icon="i-lucide-arrow-up-down"
        variant="outline"
        class="rounded-full shrink-0 w-40"
      />
    </div>
  </div>

  <div v-else class="flex flex-wrap items-center gap-2 mb-4 shrink-0">
    <UInput
      id="collection-search"
      v-model="search"
      icon="i-lucide-search"
      placeholder="Search by name"
      size="sm"
      class="w-56"
    />
    <USelect id="collection-sort" v-model="sort" :items="SORT_ITEMS" size="sm" class="w-44">
      <template #item="{ item }">
        <span :data-select-value="item.value">{{ item.label }}</span>
      </template>
    </USelect>
    <USwitch id="collection-only-trade" v-model="onlyTrade" size="sm" label="For trade only" />
  </div>
</template>

<script setup lang="ts">
import type { CollectionSort } from '~/services/collection'

// ============================================================
// Collection : filtres de « toute ma collection » (recherche, tri, à échanger)
// ============================================================

defineProps<{ unsortedCount: number }>()
const emit = defineEmits<{ unsorted: [] }>()
const search = defineModel<string>('search', { required: true })
const sort = defineModel<CollectionSort>('sort', { required: true })
const onlyTrade = defineModel<boolean>('onlyTrade', { required: true })

const { isMobile } = useResponsive()

const SORT_ITEMS = [
  { label: 'Name', value: 'name' },
  { label: 'Quantity', value: 'quantity' },
  { label: 'Recently added', value: 'recent' },
  { label: 'Value', value: 'value' },
]
</script>

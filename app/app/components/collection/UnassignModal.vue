<template>
  <UModal v-model:open="open" title="Remove from this storage?">
    <template #body>
      <div class="space-y-3">
        <p class="text-sm text-muted">
          Remove “{{ card?.name }}” from this storage. The card(s) will become unsorted again.
        </p>
        <div v-if="(card?.totalQty ?? 0) > 1">
          <p class="text-sm text-muted mb-1">Quantity to remove</p>
          <UInput
            v-model.number="quantity"
            type="number"
            min="1"
            :max="card?.totalQty"
            size="sm"
            class="w-32"
          />
        </div>
      </div>
    </template>
    <template #footer="{ close }">
      <div class="flex gap-2 justify-end w-full">
        <UButton label="Cancel" color="neutral" variant="ghost" @click="close" />
        <UButton
          id="unassign-confirm"
          label="Remove"
          color="error"
          icon="i-lucide-folder-minus"
          :loading="busy"
          @click="confirm"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import {
  unassignCardFromContainer,
  type ContainerCard,
  type ContainerType,
} from '~/services/containers'

// ============================================================
// Collection : retirer une carte d'une deck box ou d'une bulk box (elle
// redevient non rangée), avec la quantité à retirer
// ============================================================

const props = defineProps<{
  game: string
  card: ContainerCard | null
  containerId: string
  containerType: ContainerType | null
}>()
const emit = defineEmits<{ removed: [] }>()
const open = defineModel<boolean>('open', { required: true })

const toast = useToast()
const quantity = ref(1)
const busy = ref(false)

// toute la quantité par défaut, à chaque ouverture
watch(open, (isOpen) => {
  if (isOpen && props.card) quantity.value = props.card.totalQty
})

async function confirm() {
  const c = props.card
  if (!c || !props.containerType) return
  busy.value = true
  try {
    const removed = await unassignCardFromContainer(
      props.game,
      c.displayId,
      props.containerId,
      props.containerType,
      quantity.value
    )
    open.value = false
    toast.add({
      title: removed > 0 ? `${removed} card(s) removed` : 'Nothing to remove',
      icon: 'i-lucide-check',
      color: removed > 0 ? 'success' : 'warning',
    })
    emit('removed')
  } catch {
    toast.add({ title: 'Could not remove the card', color: 'error' })
  } finally {
    busy.value = false
  }
}
</script>

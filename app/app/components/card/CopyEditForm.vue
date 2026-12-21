<template>
  <div class="border-t border-default p-2 space-y-2">
    <div class="grid grid-cols-2 gap-2">
      <div>
        <p class="text-xs text-muted mb-1">Quantity</p>
        <UInput v-model.number="editForm.quantity" type="number" min="1" size="sm" />
      </div>
      <div>
        <p class="text-xs text-muted mb-1">Condition</p>
        <USelect v-model="editForm.condition" :items="conditionItems" size="sm" />
      </div>
      <div>
        <p class="text-xs text-muted mb-1">Language</p>
        <USelect v-model="editForm.language" :items="languageItems" size="sm" />
      </div>
      <div v-if="!printingIsCard">
        <p class="text-xs text-muted mb-1">Printing</p>
        <USelect
          v-model="editForm.printingId"
          :items="printingItems"
          placeholder="None"
          size="sm"
        />
      </div>
      <div>
        <p class="text-xs text-muted mb-1">Rarity</p>
        <USelect
          id="entry-rarity-select"
          v-model="editForm.rarity"
          :items="rarityItems(editForm.printingId)"
          :disabled="!rarityItems(editForm.printingId).length"
          placeholder="Not set"
          size="sm"
        />
      </div>
      <div>
        <p class="text-xs text-muted mb-1">For trade</p>
        <UInput
          id="entry-trade-qty-input"
          v-model.number="editForm.tradeQty"
          type="number"
          min="0"
          :max="editForm.quantity"
          size="sm"
        />
      </div>
    </div>
    <div class="flex gap-4">
      <UCheckbox
        v-if="firstEditionOn"
        id="entry-first-edition"
        v-model="editForm.firstEdition"
        label="1st edition"
        size="sm"
      />
      <UCheckbox v-model="editForm.foil" :label="foilLabel" size="sm" />
      <UCheckbox v-model="editForm.altered" label="Altered" size="sm" />
      <UCheckbox v-model="editForm.signed" label="Signed" size="sm" />
    </div>
    <div class="flex gap-2">
      <UButton
        id="entry-save-btn"
        size="sm"
        label="Save"
        icon="i-lucide-check"
        :loading="savingEdit"
        @click="save"
      />
      <UButton size="sm" label="Cancel" color="neutral" variant="ghost" @click="emit('cancel')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { updateCard, type CardCondition, type CollectionEntry } from '~/services/collection'
import type { CardPrinting } from '~/services/card/detail'
import { useCardCopyOptions } from '~/composables/useCardCopyOptions'

// ============================================================
// Fiche carte : modification d'un exemplaire (quantité, état, langue,
// impression, rareté, échange, cases du jeu)
// ============================================================

const props = defineProps<{ entry: CollectionEntry; game: string; printings: CardPrinting[] }>()
const emit = defineEmits<{ saved: []; cancel: [] }>()

const toast = useToast()
const {
  conditionItems,
  languageItems,
  printingIsCard,
  firstEditionOn,
  foilLabel,
  printingItems,
  rarityItems,
  syncRarity,
} = useCardCopyOptions(
  () => props.game,
  () => props.printings
)

const e = props.entry
const editForm = reactive({
  quantity: e.quantity,
  condition: e.condition as CardCondition,
  language: e.language,
  printingId: e.printingId ?? undefined,
  rarity: e.rarity ?? undefined,
  firstEdition: e.firstEdition,
  foil: e.foil,
  altered: e.altered,
  signed: e.signed,
  tradeQty: e.tradeQty,
})
watch(
  () => editForm.printingId,
  () => syncRarity(editForm)
)

const savingEdit = ref(false)
async function save() {
  savingEdit.value = true
  try {
    await updateCard(props.entry.id, {
      quantity: editForm.quantity,
      condition: editForm.condition,
      language: editForm.language,
      printingId: editForm.printingId ?? null,
      foil: editForm.foil,
      altered: editForm.altered,
      signed: editForm.signed,
      tradeQty: Math.min(editForm.tradeQty || 0, editForm.quantity),
      rarity: editForm.rarity ?? null,
      firstEdition: editForm.firstEdition,
    })
    toast.add({ title: 'Copy updated', icon: 'i-lucide-check', color: 'success' })
    emit('saved')
  } catch (err) {
    const belowAssigned = err instanceof Error && err.message === 'QUANTITY_BELOW_ASSIGNED'
    toast.add({
      title: belowAssigned ? 'Some copies are still stored' : 'Could not save the changes',
      description: belowAssigned ? 'Remove the extra copies from their storage first.' : undefined,
      color: 'error',
    })
  } finally {
    savingEdit.value = false
  }
}
</script>

import { computed, reactive, watch } from 'vue'

// clés d'un jeu de filtres dont la valeur est une liste de chaînes
type ListKey<F> = { [K in keyof F]-?: NonNullable<F[K]> extends string[] ? K : never }[keyof F]

// état d'un panneau de filtres d'un jeu : copie locale modifiable, renvoyée
// au parent à chaque changement ; un filtre vide vaut undefined
export function useFilterPanel<F extends object>(initial: F, update: (value: F) => void) {
  const local = reactive({ ...initial }) as F
  watch(local, () => update({ ...local }), { deep: true })
  const lists = local as Record<ListKey<F>, string[] | undefined>

  // coche / décoche une valeur dans un filtre liste
  function toggle(key: ListKey<F>, value: string) {
    const list = new Set(lists[key] ?? [])
    if (list.has(value)) list.delete(value)
    else list.add(value)
    lists[key] = list.size ? [...list] : undefined
  }

  const hasActiveFilters = computed(() =>
    Object.values(local).some((v) => (Array.isArray(v) ? v.length > 0 : v != null))
  )

  function reset() {
    for (const key of Object.keys(local)) delete (local as Record<string, unknown>)[key]
  }

  return { local, toggle, hasActiveFilters, reset }
}

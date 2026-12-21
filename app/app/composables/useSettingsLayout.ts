// mise en page de la page Réglages et de ses sections : une section à la fois
// sur ordinateur, toutes à la suite en cartes sur téléphone
export function useSettingsLayout() {
  const { isMobile } = useResponsive()
  return {
    isMobile,
    sectionClass: computed(() =>
      isMobile.value
        ? 'space-y-4 rounded-2xl border border-default bg-elevated p-4'
        : 'space-y-6 max-w-md'
    ),
    titleClass: computed(() =>
      isMobile.value
        ? 'text-xs font-semibold text-muted uppercase tracking-wide'
        : 'text-lg font-medium'
    ),
    fieldSize: computed(() => (isMobile.value ? 'lg' : 'sm')),
    fieldClass: computed(() => (isMobile.value ? 'w-full' : 'w-56')),
  }
}

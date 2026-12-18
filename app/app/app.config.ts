// Nuxt UI : le libellé d'un interrupteur (prop label, relié au bouton) garde
// le style du texte voisin : centré, taille courante, sans gras, même couleur
export default defineAppConfig({
  ui: {
    switch: {
      slots: { root: 'items-center', label: 'font-normal text-inherit' },
      variants: { size: { sm: { wrapper: 'text-sm' } } },
    },
  },
})

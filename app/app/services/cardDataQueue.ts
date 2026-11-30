// ============================================================
// File des écritures lourdes dans les bases de cartes : mises à jour des
// cartes (services/cardData.ts) et des prix (services/prices.ts). Une à la
// fois, quel que soit le jeu : deux transactions ne doivent jamais se
// croiser sur une même base (les requêtes passent l'une après l'autre,
// cf. useDatabase), et les demandes suivantes attendent leur tour (changer
// de jeu pendant une mise à jour télécharge quand même la base du nouveau
// jeu ensuite).
// ============================================================

let queue: Promise<unknown> = Promise.resolve()

export function runCardDataTask<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task)
  queue = next.catch(() => {})
  return next
}

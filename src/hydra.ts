/**
 * Helpers Hydra : API Platform renvoie `hydra:member` / `hydra:totalItems`
 * ou `member` / `totalItems` selon sa version et sa configuration.
 */

export interface HydraCollectionPrefixed<T = unknown> {
  "hydra:member": T[]
  "hydra:totalItems"?: number
}

export interface HydraCollectionPlain<T = unknown> {
  member: T[]
  totalItems?: number
}

export type HydraCollection<T = unknown> =
  HydraCollectionPrefixed<T> | HydraCollectionPlain<T>

/** Type des membres d'une collection Hydra. */
export type HydraMember<C> = C extends {
  "hydra:member": (infer M)[]
}
  ? M
  : C extends { member: (infer M)[] }
    ? M
    : never

/** Renvoie les membres de la collection, avec ou sans le préfixe `hydra:`. */
export function getMembers<C extends HydraCollection<any>>(
  collection: C
): HydraMember<C>[] {
  const c = collection as Partial<
    HydraCollectionPrefixed<HydraMember<C>> & HydraCollectionPlain<HydraMember<C>>
  >
  return c["hydra:member"] ?? c.member ?? []
}

/**
 * Renvoie le nombre total d'éléments, avec ou sans le préfixe `hydra:`.
 * À défaut de `totalItems`, retombe sur le nombre de membres reçus.
 */
export function getTotalItems(collection: HydraCollection<any>): number {
  const c = collection as Partial<
    HydraCollectionPrefixed<unknown> & HydraCollectionPlain<unknown>
  >
  return c["hydra:totalItems"] ?? c.totalItems ?? getMembers(collection).length
}

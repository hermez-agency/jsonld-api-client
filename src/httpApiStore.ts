import { BaseJsonLdItemInterface } from "jsonld-item"
import genericClient from "@/client"
import { ApiError } from "@/ApiError"
import { ApiJsonLdError } from "@/apiPlatform"

const store = {} as Record<string, BaseJsonLdItemInterface>
const queue = {} as Record<string, Promise<BaseJsonLdItemInterface>>

export async function fetchDataFromApiPlatform(
  iri: string
): Promise<BaseJsonLdItemInterface> {
  if (Object.hasOwn(queue, iri)) {
    return queue[iri]
  }

  if (Object.hasOwn(store, iri)) {
    return store[iri]
  }

  const promise = genericClient
    .GET(iri as any, {})
    .then(({ data, error, response }) => {
      if (error !== undefined) {
        throw new ApiError({
          status: response.status,
          statusText: response.statusText,
          url: response.url,
          data: error as ApiJsonLdError,
        })
      }
      store[iri] = data as BaseJsonLdItemInterface
      return data as BaseJsonLdItemInterface
    })
    .finally(() => {
      delete queue[iri]
    })

  queue[iri] = promise

  return promise
}

export function getDataFromApiPlatform(
  iri: string
): BaseJsonLdItemInterface | undefined {
  return store[iri]
}

export function removeDataFromApiPlatform(iri: string): void {
  delete store[iri]
}

/**
 * Applies a document pushed by Mercure to the IRI cache.
 *
 * - a document carrying only its `@id` means the resource was deleted: the
 *   entry is removed;
 * - a full document replaces the entry, but only when the IRI is already
 *   cached, so the cache never fills with resources nobody asked for.
 *
 * Collections are left untouched. Returns `true` when the cache changed.
 */
export function updateDataFromMercure(message: unknown): boolean {
  if (typeof message !== "object" || message === null) return false
  const document = message as BaseJsonLdItemInterface
  const iri = document["@id"]
  if (typeof iri !== "string" || !Object.hasOwn(store, iri)) return false

  if (Object.keys(document).length === 1) {
    delete store[iri]
  } else {
    store[iri] = document
  }
  return true
}

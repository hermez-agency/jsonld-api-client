import { BaseJsonLdItemInterface } from "jsonld-item"
import genericClient from "@/client"
import { ApiError } from "@/ApiError"
import { ApiJsonLdError } from "@/apiPlatform"

export interface IterateCollectionOptions {
  /** Query parameters of the first page (filters, `itemsPerPage`…). */
  query?: Record<string, unknown>
  /** Stops the iteration: the request in flight is aborted and the loop throws. */
  signal?: AbortSignal
}

type HydraPage = Record<string, unknown>

/** Reads a Hydra key whether API Platform prefixes it (`hydra:member`) or not. */
function hydra<T>(page: HydraPage | undefined, key: string): T | undefined {
  return (page?.[key] ?? page?.["hydra:" + key]) as T | undefined
}

/**
 * Walks every member of a Hydra collection, page after page, following
 * `view.next` until the last page.
 *
 * ```ts
 * for await (const article of iterateCollection<Article>("/api/articles")) {
 *   console.log(article.title)
 * }
 * ```
 *
 * Pages are fetched lazily, one at a time, when the loop reaches their first
 * member: leaving the loop early stops the requests. An error response throws
 * an {@link ApiError}; an aborted `signal` throws its reason.
 */
export async function* iterateCollection<T = BaseJsonLdItemInterface>(
  path: string,
  { query, signal }: IterateCollectionOptions = {}
): AsyncGenerator<T, void, undefined> {
  let next: string | undefined = path
  let params: { query?: Record<string, unknown> } = query ? { query } : {}
  const visited = new Set<string>()

  while (next !== undefined && !visited.has(next)) {
    signal?.throwIfAborted()
    visited.add(next)

    const { data, error, response } = await genericClient.GET(next as any, {
      params,
      signal,
    })
    if (error !== undefined) {
      throw new ApiError({
        status: response.status,
        statusText: response.statusText,
        url: response.url,
        data: error as ApiJsonLdError,
      })
    }

    const page = data as HydraPage
    for (const member of hydra<T[]>(page, "member") ?? []) {
      signal?.throwIfAborted()
      yield member
    }

    // `next` already carries the query string of the following page.
    next = hydra<string>(hydra<HydraPage>(page, "view"), "next")
    params = {}
  }
}

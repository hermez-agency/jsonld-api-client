import { Middleware } from "openapi-fetch"
import { getClientConfig } from "@/config"

/** Copy of each outgoing request, kept so it can be replayed after a 401. */
const replayable = new WeakMap<Request, Request>()

/** The `onUnauthorized` call in flight, shared by all simultaneous 401s. */
let pendingUnauthorized: Promise<boolean> | undefined

function notifyUnauthorized(response: Response): Promise<boolean> {
  if (!pendingUnauthorized) {
    const { onUnauthorized } = getClientConfig()
    pendingUnauthorized = Promise.resolve()
      .then(() => onUnauthorized?.(response))
      .then((retry) => retry === true)
      .finally(() => {
        pendingUnauthorized = undefined
      })
  }
  return pendingUnauthorized
}

/**
 * Attaches what a JSON-LD API expects to every request: the bearer token when
 * a session is open, the scope header when the application uses one, the language header when
 * a locale is known, and the
 * content type matching the method — `merge-patch+json` for PATCH, which
 * API Platform requires.
 *
 * On a 401 response it calls `onUnauthorized` (once for simultaneous 401s) and,
 * when the callback resolves to `true`, replays the request once with the
 * current token.
 */
export const apiMiddleWare: Middleware = {
  async onRequest({ request }) {
    const { getAuthToken, getScope, getLocale } = getClientConfig()

    const token = getAuthToken()
    if (token) {
      request.headers.set("Authorization", "Bearer " + token)
    }

    if (request.method !== "DELETE") {
      request.headers.set("Content-Type", "application/ld+json")
    }

    if (request.method === "PATCH") {
      request.headers.set("Content-Type", "application/merge-patch+json")
    }

    const scope = getScope()
    if (scope) {
      request.headers.set("X-Scope", scope)
    }

    const locale = getLocale()
    if (locale) {
      request.headers.set("Accept-Language", locale)
    }

    if (getClientConfig().onUnauthorized) {
      replayable.set(request, request.clone())
    }

    return request
  },

  async onResponse({ request, response, options }) {
    if (response.status !== 401 || !getClientConfig().onUnauthorized) return

    const retry = replayable.get(request)
    replayable.delete(request)

    const shouldRetry = await notifyUnauthorized(response.clone())
    if (!shouldRetry || !retry) return

    // Replayed outside the middleware: a second 401 is returned as is.
    const { getAuthToken } = getClientConfig()
    const token = getAuthToken()
    if (token) {
      retry.headers.set("Authorization", "Bearer " + token)
    }
    return options.fetch(retry)
  },
}

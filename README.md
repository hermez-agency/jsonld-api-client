# jsonld-api-client

[![CI](https://github.com/hermez-agency/jsonld-api-client/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hermez-agency/jsonld-api-client/actions/workflows/ci.yml)

A typed client for JSON-LD / Hydra APIs, as served by
[API Platform](https://api-platform.com).

It wraps [openapi-fetch](https://openapi-ts.dev/openapi-fetch/) with what such
an API expects on every call — the bearer token, the scope header, the right
content type — and adds two things you end up writing anyway: a cache that
resolves an IRI to its document, and Mercure subscriptions for live updates.

```ts
import { configureClient, createGenericClient } from "jsonld-api-client"
import type { paths } from "./api-schema"

configureClient({
  baseUrl: "https://api.example.com",
  getAuthToken: () => (isLogged() ? getUserToken() : undefined),
})

const client = createGenericClient<paths>()

const { data } = await client.GET("/api/articles/{id}", {
  params: { path: { id: "42" } },
})
```

## Installation

```bash
pnpm add jsonld-api-client
```

`react` is a peer dependency, needed only by the `useMercure` hook.

## Configuration

The package knows how to talk to a JSON-LD API, not which one, nor who is
signed in. Both come from `configureClient`, called once at startup. Every
setting has a default, so an API served from the same origin needs no
configuration at all.

```ts
configureClient({
  // Root URL of the API. Defaults to the current origin.
  baseUrl: "https://api.example.com",

  // Bearer token for each request, or undefined when nobody is signed in.
  // Read on every call, so a refreshed token takes effect immediately.
  getAuthToken: () => (isLogged() ? getUserToken() : undefined),

  // Value of the X-Scope header, when the API segments responses by scope.
  getScope: () => getCurrentScope(),

  // Value of the Accept-Language header, read on every request.
  getLocale: () => getCurrentLocale(),

  // Path of the Mercure hub, appended to baseUrl.
  mercurePath: "/.well-known/mercure",

  // Version of the Mercure protocol spoken by the hub: "1.0" (default) or "0.x".
  mercureProtocol: "1.0",

  // Mercure messages update the httpApiStore cache (replace, or remove on a
  // message holding only an @id). Set to false to leave the cache alone.
  mercureUpdatesStore: true,

  // Called when the API answers 401: sign the user out or refresh the token.
  // Simultaneous 401s trigger a single call. Resolve to true once the token is
  // refreshed and the request is replayed once; otherwise the 401 is returned.
  onUnauthorized: async (response) => {
    return await refreshToken() // true => replay
  },

  // Writes made through the client update the httpApiStore cache: a successful
  // PUT or PATCH replaces the cached document, a successful DELETE drops it.
  // Set to false to leave the cache alone.
  mutationsUpdateStore: true,
})
```

Keeping the token behind a function rather than a value is deliberate: the
client never holds a copy that could go stale, and it stays unaware of how the
session is stored.

## What it does on every request

| Situation                | Header                                       |
| ------------------------ | -------------------------------------------- |
| A session is open        | `Authorization: Bearer …`                    |
| A scope is configured    | `X-Scope: …`                                 |
| A locale is configured   | `Accept-Language: …`                         |
| Any method except DELETE | `Content-Type: application/ld+json`          |
| PATCH                    | `Content-Type: application/merge-patch+json` |

The PATCH case matters: API Platform rejects a merge patch sent as plain
JSON-LD.

## Resolving IRIs

A JSON-LD API returns relations as IRIs. `httpApiStore` fetches the document
behind one and keeps it, so rendering a list of relations doesn't refetch the
same resource for every row.

```ts
import {
  fetchDataFromApiPlatform,
  getDataFromApiPlatform,
  removeDataFromApiPlatform,
} from "jsonld-api-client"

const author = await fetchDataFromApiPlatform("/api/users/7")
getDataFromApiPlatform("/api/users/7") // cached, no request
removeDataFromApiPlatform("/api/users/7") // drop it by hand, if needed
```

The cache follows the writes made through the client: after a successful PUT
or PATCH, the cached document is replaced by the one the API returns; after a
successful DELETE, it is dropped. A failed request leaves the cache untouched.
Collections that contain the resource are not updated.

## Walking a collection

`iterateCollection` reads every member of a Hydra collection, page after page,
following `view.next` until the last one. Pages are fetched only when the loop
reaches them, so leaving it early stops the requests.

```ts
import { iterateCollection } from "jsonld-api-client"

const controller = new AbortController()

for await (const article of iterateCollection<Article>("/api/articles", {
  query: { itemsPerPage: 100, author: "/api/users/7" }, // first page only
  signal: controller.signal, // controller.abort() stops the loop
})) {
  console.log(article.title)
}
```

The `query` applies to the first page; the following ones come with theirs in
`view.next`. An error response throws an `ApiError`, an aborted signal throws
its reason (an `AbortError`).

## Live updates

`useMercure` subscribes to a topic and re-renders on each message pushed by the
API. `buildTopic` turns a resource path into the topic the hub expects.

```tsx
import { buildTopic, useMercure } from "jsonld-api-client"

function ArticleList() {
  // Every article: https://api.example.com/api/articles/{id}
  const { data, isConnected } = useMercure(buildTopic("/api/articles"))
  // …
}

function Article({ iri }: { iri: string }) {
  // One article: https://api.example.com/api/articles/42
  const { data } = useMercure(buildTopic(iri, true))
  // …
}
```

`useMercure(topic, disabled)` subscribes only while `disabled` is `true` — the
name is historical, it reads as "enabled". `onChange(handler)` reacts to each
event without waiting for a render. For a subscription outside React,
`clientMercure(topic)` returns the `EventSource` itself.

### Mercure protocol

The hub's protocol is chosen with `mercureProtocol`:

|               | `"1.0"` (default)               | `"0.x"`         |
| ------------- | ------------------------------- | --------------- |
| Hub           | Mercure v1.0+, FrankenPHP 1.13+ | Mercure 0.x     |
| Exact topic   | `?match=…`                      | `?topic=…`      |
| Pattern       | `?match_urlpattern=…/:id`       | `?topic=…/{id}` |
| `EventSource` | `withCredentials: true`         | default         |

In 1.0, a topic holding `{id}` (what `buildTopic()` returns) or `/:id` is a
pattern; its URI Template variables become URL Pattern groups. Any other topic
is matched exactly.

Mercure 1.0 no longer accepts the token in the URL: the browser presents it
through the cookie set by the API (named `__Secure-mercure_access_token` by
default, chosen server side). `withCredentials` sends it even when the hub is on
another origin; the hub must then allow that origin in its CORS settings
(`cors_origins`) — a wildcard is refused with credentials.

To keep talking to a 0.x hub:

```ts
configureClient({ mercureProtocol: "0.x" })
```

## Errors

`ApiError` wraps the `application/problem+json` body returned by API Platform
in a `response`, so the status and the validation violations stay readable:

```ts
import { ApiError } from "jsonld-api-client"

try {
  await client.POST("/api/articles", { body })
} catch (error) {
  if (error instanceof ApiError) {
    error.response.status // 422
    error.response.data.violations?.forEach((v) =>
      console.log(v.propertyPath, v.message)
    )
  }
}
```

The `ApiJsonLdError` type describes that body, and `react-data-form` consumes
it directly to place each violation under its field.

## Development

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

## Author

A Hermez product — [hermez.dev](https://hermez.dev).

## License

MIT

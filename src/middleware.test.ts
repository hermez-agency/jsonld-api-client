import { beforeEach, describe, expect, it, vi } from "vitest"
import createClient from "openapi-fetch"
import { apiMiddleWare, httpApiStoreMiddleware } from "@/middleware"
import { configureClient } from "@/config"
import { store } from "@/iriCache"

/** Runs the middleware over a request and hands back the headers it set. */
const headersFor = async (method: string): Promise<Headers> => {
  const request = new Request("https://api.example.com/articles", { method })
  const result = await apiMiddleWare.onRequest!({
    request,
    schemaPath: "/articles",
    params: {},
    id: "test",
    options: {} as never,
  })
  return (result as Request).headers
}

describe("apiMiddleWare", () => {
  beforeEach(() => {
    configureClient({
      getAuthToken: () => undefined,
      getScope: () => undefined,
      getLocale: () => undefined,
    })
  })

  it("sends no Authorization header when nobody is signed in", async () => {
    expect((await headersFor("GET")).get("Authorization")).toBeNull()
  })

  it("carries the bearer token once a session is open", async () => {
    configureClient({ getAuthToken: () => "a-token" })
    expect((await headersFor("GET")).get("Authorization")).toBe("Bearer a-token")
  })

  it("omits the scope header when the application defines none", async () => {
    expect((await headersFor("GET")).get("X-Scope")).toBeNull()
  })

  it("sends the scope header when one is configured", async () => {
    configureClient({ getScope: () => "admin" })
    expect((await headersFor("GET")).get("X-Scope")).toBe("admin")
  })

  it("omits Accept-Language when no locale is known", async () => {
    expect((await headersFor("GET")).get("Accept-Language")).toBeNull()
  })

  it("follows a language change between two requests", async () => {
    let locale: string | undefined = "fr"
    configureClient({ getLocale: () => locale })
    expect((await headersFor("GET")).get("Accept-Language")).toBe("fr")
    locale = "en"
    expect((await headersFor("GET")).get("Accept-Language")).toBe("en")
    locale = undefined
    expect((await headersFor("GET")).get("Accept-Language")).toBeNull()
  })

  it("uses the JSON-LD content type by default", async () => {
    expect((await headersFor("POST")).get("Content-Type")).toBe(
      "application/ld+json"
    )
  })

  it("switches to merge-patch on PATCH, as API Platform requires", async () => {
    expect((await headersFor("PATCH")).get("Content-Type")).toBe(
      "application/merge-patch+json"
    )
  })

  it("sets no content type on DELETE, which carries no body", async () => {
    expect((await headersFor("DELETE")).get("Content-Type")).toBeNull()
  })

  it("reads the token on every request rather than capturing it once", async () => {
    // A token refreshed mid-session must reach the next request; caching the
    // value at configuration time would keep sending the stale one.
    let token = "first"
    configureClient({ getAuthToken: () => token })
    expect((await headersFor("GET")).get("Authorization")).toBe("Bearer first")

    token = "second"
    expect((await headersFor("GET")).get("Authorization")).toBe("Bearer second")
  })
})

describe("apiMiddleWare — onUnauthorized", () => {
  const unauthorized = () => new Response("{}", { status: 401 })
  const ok = () => new Response("{}", { status: 200 })

  const send = async (fetchMock: ReturnType<typeof vi.fn>, body?: string) => {
    const client = createClient<Record<string, any>>({
      baseUrl: "https://api.example.com",
      fetch: fetchMock as any,
    })
    client.use(apiMiddleWare)
    return client.POST("/articles" as any, { body: body as any })
  }

  beforeEach(() => {
    configureClient({
      getAuthToken: () => "old",
      getScope: () => undefined,
      onUnauthorized: undefined,
    })
  })

  it("replays the request once, with the new token and body, when the callback returns true", async () => {
    let token = "old"
    const onUnauthorized = vi.fn(async () => {
      token = "new"
      return true
    })
    configureClient({ getAuthToken: () => token, onUnauthorized })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(ok())

    const { response } = await send(fetchMock, "hello")

    expect(response.status).toBe(200)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const replayed = fetchMock.mock.calls[1][0] as Request
    expect(replayed.headers.get("Authorization")).toBe("Bearer new")
    expect(await replayed.text()).toContain("hello")
  })

  it("replays at most once when the replay is a 401 again", async () => {
    const onUnauthorized = vi.fn(async () => true)
    configureClient({ onUnauthorized })
    const fetchMock = vi.fn().mockImplementation(async () => unauthorized())

    const { response } = await send(fetchMock)

    expect(response.status).toBe(401)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it("does not replay when the callback returns false or nothing", async () => {
    for (const result of [false, undefined]) {
      const onUnauthorized = vi.fn(async () => result)
      configureClient({ onUnauthorized })
      const fetchMock = vi.fn().mockImplementation(async () => unauthorized())

      const { response } = await send(fetchMock)

      expect(response.status).toBe(401)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(onUnauthorized).toHaveBeenCalledTimes(1)
    }
  })

  it("calls the callback once for simultaneous 401s, and replays each request", async () => {
    let release!: (value: boolean) => void
    const onUnauthorized = vi.fn(
      () => new Promise<boolean>((resolve) => (release = resolve))
    )
    configureClient({ onUnauthorized })
    const fetchMock = vi
      .fn()
      .mockImplementation(async () =>
        fetchMock.mock.calls.length <= 3 ? unauthorized() : ok()
      )

    const calls = Promise.all([send(fetchMock), send(fetchMock), send(fetchMock)])
    await vi.waitFor(() => expect(onUnauthorized).toHaveBeenCalled())
    release(true)
    const results = await calls

    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(results.map((r) => r.response.status)).toEqual([200, 200, 200])
    expect(fetchMock).toHaveBeenCalledTimes(6)
  })

  it("leaves 401 untouched when no callback is configured", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => unauthorized())
    const { response } = await send(fetchMock)
    expect(response.status).toBe(401)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe("httpApiStoreMiddleware", () => {
  const IRI = "/api/books/1"
  const cached = { "@id": IRI, "@type": "Book", title: "old" }

  /** A client whose transport answers every request with `respond`. */
  function clientAnswering(respond: () => Response) {
    const fetch = vi.fn(async () => respond())
    const client = createClient<any>({ baseUrl: "https://api.example.com", fetch })
    client.use(httpApiStoreMiddleware)
    return client
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/ld+json" },
    })

  beforeEach(() => {
    delete store[IRI]
    configureClient({ mutationsUpdateStore: true, onUnauthorized: undefined })
  })

  it("replaces the cached document with the body of a PUT replayed after a 401", async () => {
    store[IRI] = { ...cached }
    configureClient({ onUnauthorized: vi.fn(async () => true) })
    const updated = { "@id": IRI, "@type": "Book", title: "replayed" }
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(json(updated))
    const client = createClient<any>({ baseUrl: "https://api.example.com", fetch })
    client.use(httpApiStoreMiddleware)
    client.use(apiMiddleWare)
    await client.PUT(IRI, { body: updated })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(store[IRI]).toEqual(updated)
  })

  it("replaces the cached document with the body of a successful PUT", async () => {
    store[IRI] = { ...cached }
    const updated = { "@id": IRI, "@type": "Book", title: "new" }
    await clientAnswering(() => json(updated)).PUT(IRI, { body: updated })
    expect(store[IRI]).toEqual(updated)
  })

  it("replaces the cached document with the body of a successful PATCH", async () => {
    store[IRI] = { ...cached }
    const patched = { "@id": IRI, "@type": "Book", title: "patched" }
    await clientAnswering(() => json(patched)).PATCH(IRI, {
      body: { title: "patched" },
    })
    expect(store[IRI]).toEqual(patched)
  })

  it("drops the cached document after a successful DELETE", async () => {
    store[IRI] = { ...cached }
    await clientAnswering(() => new Response(null, { status: 204 })).DELETE(IRI, {})
    expect(Object.hasOwn(store, IRI)).toBe(false)
  })

  it("drops the cached document when a PUT answers without a JSON body", async () => {
    store[IRI] = { ...cached }
    await clientAnswering(() => new Response(null, { status: 204 })).PUT(IRI, {
      body: { title: "new" },
    })
    expect(Object.hasOwn(store, IRI)).toBe(false)
  })

  it("leaves the cache alone when the write fails", async () => {
    store[IRI] = { ...cached }
    const problem = { "@type": "ConstraintViolation", title: "invalid" }
    const client = clientAnswering(() => json(problem, 422))
    await client.PUT(IRI, { body: { title: "" } })
    await client.DELETE(IRI, {})
    expect(store[IRI]).toEqual(cached)
  })

  it("does not fill the cache with an IRI nobody has cached", async () => {
    await clientAnswering(() => json(cached)).PUT(IRI, { body: cached })
    expect(Object.hasOwn(store, IRI)).toBe(false)
  })

  it("ignores reads", async () => {
    store[IRI] = { ...cached }
    await clientAnswering(() => json({ "@id": IRI, title: "other" })).GET(IRI, {})
    expect(store[IRI]).toEqual(cached)
  })

  it("does nothing when mutationsUpdateStore is false", async () => {
    configureClient({ mutationsUpdateStore: false })
    store[IRI] = { ...cached }
    await clientAnswering(() => new Response(null, { status: 204 })).DELETE(IRI, {})
    expect(store[IRI]).toEqual(cached)
  })
})

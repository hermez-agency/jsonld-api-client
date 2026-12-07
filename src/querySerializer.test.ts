import { describe, expect, it, vi } from "vitest"
import { apiPlatformQuerySerializer as serialize } from "@/querySerializer"
import { createGenericClient } from "@/client"

describe("apiPlatformQuerySerializer", () => {
  it("serialises an order object as order[title]=asc", () => {
    expect(serialize({ order: { title: "asc" } })).toBe("order[title]=asc")
  })

  it("serialises an array as repeated key[]", () => {
    expect(serialize({ tags: ["a", "b"] })).toBe("tags[]=a&tags[]=b")
  })

  it("serialises a range filter as price[gt]=10", () => {
    expect(serialize({ price: { gt: 10 } })).toBe("price[gt]=10")
    expect(serialize({ price: { gte: 1, lt: 5 } })).toBe("price[gte]=1&price[lt]=5")
  })

  it("serialises scalars and skips undefined and null", () => {
    expect(
      serialize({ title: "a b&c", page: 2, on: true, x: undefined, y: null })
    ).toBe("title=a%20b%26c&page=2&on=true")
  })

  it("serialises dates as ISO strings and nested objects", () => {
    expect(
      serialize({ createdAt: { after: new Date("2026-01-01T00:00:00Z") } })
    ).toBe("createdAt[after]=2026-01-01T00%3A00%3A00.000Z")
    expect(serialize({ a: { b: { c: 1 } } })).toBe("a[b][c]=1")
  })

  it("is used by default by createGenericClient", async () => {
    const fetch = vi.fn(async () => new Response("{}"))
    const client = createGenericClient<any>({
      baseUrl: "https://api.example.com",
      fetch,
    })
    await client.GET("/articles", {
      params: { query: { order: { title: "asc" }, tags: ["a", "b"] } },
    })
    const request = (fetch.mock.calls[0] as unknown as [Request])[0]
    expect(decodeURIComponent(request.url)).toBe(
      "https://api.example.com/articles?order[title]=asc&tags[]=a&tags[]=b"
    )
  })

  it("lets the caller override the serializer", async () => {
    const fetch = vi.fn(async () => new Response("{}"))
    const client = createGenericClient<any>({
      baseUrl: "https://api.example.com",
      fetch,
      querySerializer: () => "custom=1",
    })
    await client.GET("/articles", { params: { query: { a: 1 } } })
    const request = (fetch.mock.calls[0] as unknown as [Request])[0]
    expect(request.url).toBe("https://api.example.com/articles?custom=1")
  })
})

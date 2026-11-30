import { beforeEach, describe, expect, it, vi } from "vitest"
import genericClient from "@/client"
import { ApiError } from "@/ApiError"
import { iterateCollection } from "./iterateCollection"

vi.mock("@/client", () => ({
  default: {
    GET: vi.fn(),
  },
}))

function page(body: Record<string, unknown>) {
  return { data: body, error: undefined, response: new Response() }
}

async function collect<T>(iterator: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = []
  for await (const item of iterator) items.push(item)
  return items
}

describe("iterateCollection", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("yields every member of every page, following view.next", async () => {
    vi.mocked(genericClient.GET)
      .mockResolvedValueOnce(
        page({
          member: [{ "@id": "/api/articles/1" }, { "@id": "/api/articles/2" }],
          view: { "@id": "/api/articles?page=1", next: "/api/articles?page=2" },
        })
      )
      .mockResolvedValueOnce(
        page({
          member: [{ "@id": "/api/articles/3" }],
          view: { "@id": "/api/articles?page=2" },
        })
      )

    const items = await collect(iterateCollection("/api/articles"))

    expect(items.map((item) => item["@id"])).toEqual([
      "/api/articles/1",
      "/api/articles/2",
      "/api/articles/3",
    ])
    expect(genericClient.GET).toHaveBeenCalledTimes(2)
    expect(vi.mocked(genericClient.GET).mock.calls[1][0]).toBe(
      "/api/articles?page=2"
    )
  })

  it("stops when the view has no next", async () => {
    vi.mocked(genericClient.GET).mockResolvedValueOnce(
      page({ member: [{ "@id": "/api/articles/1" }] })
    )

    const items = await collect(iterateCollection("/api/articles"))

    expect(items).toHaveLength(1)
    expect(genericClient.GET).toHaveBeenCalledTimes(1)
  })

  it("reads hydra-prefixed keys", async () => {
    vi.mocked(genericClient.GET)
      .mockResolvedValueOnce(
        page({
          "hydra:member": [{ "@id": "/api/articles/1" }],
          "hydra:view": { "hydra:next": "/api/articles?page=2" },
        })
      )
      .mockResolvedValueOnce(
        page({ "hydra:member": [{ "@id": "/api/articles/2" }] })
      )

    const items = await collect(iterateCollection("/api/articles"))

    expect(items).toHaveLength(2)
  })

  it("sends the query of the first page only", async () => {
    vi.mocked(genericClient.GET)
      .mockResolvedValueOnce(
        page({
          member: [],
          view: { next: "/api/articles?itemsPerPage=10&page=2" },
        })
      )
      .mockResolvedValueOnce(page({ member: [] }))

    await collect(
      iterateCollection("/api/articles", { query: { itemsPerPage: 10 } })
    )

    const calls = vi.mocked(genericClient.GET).mock.calls
    expect(calls[0][1]).toMatchObject({ params: { query: { itemsPerPage: 10 } } })
    expect(calls[1][1]).toMatchObject({ params: {} })
  })

  it("does not loop on a next pointing to a page already read", async () => {
    vi.mocked(genericClient.GET).mockResolvedValue(
      page({ member: [{}], view: { next: "/api/articles" } })
    )

    const items = await collect(iterateCollection("/api/articles"))

    expect(items).toHaveLength(1)
  })

  it("fetches pages lazily", async () => {
    vi.mocked(genericClient.GET).mockResolvedValue(
      page({ member: [{}, {}], view: { next: "/api/articles?page=2" } })
    )

    for await (const item of iterateCollection("/api/articles")) {
      expect(item).toEqual({})
      break
    }

    expect(genericClient.GET).toHaveBeenCalledTimes(1)
  })

  it("passes the signal to the request and stops once it is aborted", async () => {
    const controller = new AbortController()
    vi.mocked(genericClient.GET).mockResolvedValue(
      page({ member: [{}, {}], view: { next: "/api/articles?page=2" } })
    )

    const items: unknown[] = []
    const loop = async () => {
      for await (const item of iterateCollection("/api/articles", {
        signal: controller.signal,
      })) {
        items.push(item)
        controller.abort()
      }
    }

    await expect(loop()).rejects.toMatchObject({ name: "AbortError" })
    expect(items).toHaveLength(1)
    expect(genericClient.GET).toHaveBeenCalledTimes(1)
    expect(vi.mocked(genericClient.GET).mock.calls[0][1]).toMatchObject({
      signal: controller.signal,
    })
  })

  it("does not request anything with an already aborted signal", async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(
      collect(iterateCollection("/api/articles", { signal: controller.signal }))
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(genericClient.GET).not.toHaveBeenCalled()
  })

  it("throws an ApiError on an error response", async () => {
    vi.mocked(genericClient.GET).mockResolvedValueOnce({
      data: undefined,
      error: { status: 403, title: "Forbidden" },
      response: new Response(null, { status: 403, statusText: "Forbidden" }),
    })

    await expect(collect(iterateCollection("/api/articles"))).rejects.toBeInstanceOf(
      ApiError
    )
  })
})

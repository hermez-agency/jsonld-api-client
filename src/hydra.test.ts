import { describe, expect, expectTypeOf, it } from "vitest"
import { getMembers, getTotalItems } from "./hydra"

interface Basket {
  "@id": string
  name: string
}

const a: Basket = { "@id": "/api/baskets/1", name: "a" }
const b: Basket = { "@id": "/api/baskets/2", name: "b" }

describe("getMembers", () => {
  it("reads hydra:member", () => {
    expect(getMembers({ "hydra:member": [a, b] })).toEqual([a, b])
  })

  it("reads member", () => {
    expect(getMembers({ member: [a, b] })).toEqual([a, b])
  })

  it("returns an empty array for an empty collection", () => {
    expect(getMembers({ "hydra:member": [] })).toEqual([])
    expect(getMembers({ member: [] })).toEqual([])
  })

  it("keeps the type of the members", () => {
    const prefixed: { "hydra:member": Basket[] } = { "hydra:member": [a] }
    const plain: { member: Basket[] } = { member: [a] }
    expectTypeOf(getMembers(prefixed)).toEqualTypeOf<Basket[]>()
    expectTypeOf(getMembers(plain)).toEqualTypeOf<Basket[]>()
  })
})

describe("getTotalItems", () => {
  it("reads hydra:totalItems", () => {
    expect(getTotalItems({ "hydra:member": [a], "hydra:totalItems": 12 })).toBe(12)
  })

  it("reads totalItems", () => {
    expect(getTotalItems({ member: [a], totalItems: 7 })).toBe(7)
  })

  it("returns 0 for an empty collection", () => {
    expect(getTotalItems({ "hydra:member": [], "hydra:totalItems": 0 })).toBe(0)
    expect(getTotalItems({ member: [] })).toBe(0)
  })

  it("falls back to the number of members when the total is missing", () => {
    expect(getTotalItems({ member: [a, b] })).toBe(2)
  })
})

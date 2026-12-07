/**
 * Serialises query parameters the way API Platform expects them:
 * `{ order: { title: "asc" } }` → `order[title]=asc`,
 * `{ tags: ["a", "b"] }` → `tags[]=a&tags[]=b`,
 * `{ price: { gt: 10 } }` → `price[gt]=10`.
 *
 * Brackets stay literal in the keys; values are percent-encoded.
 * `undefined` and `null` values are skipped.
 */
export function apiPlatformQuerySerializer(params: Record<string, unknown>): string {
  const parts: string[] = []
  for (const [key, value] of Object.entries(params ?? {})) {
    append(parts, encodeURIComponent(key), value)
  }
  return parts.join("&")
}

function append(parts: string[], key: string, value: unknown): void {
  if (value === undefined || value === null) return
  if (Array.isArray(value)) {
    for (const item of value) append(parts, `${key}[]`, item)
    return
  }
  if (value instanceof Date) {
    parts.push(`${key}=${encodeURIComponent(value.toISOString())}`)
    return
  }
  if (typeof value === "object") {
    for (const [subKey, subValue] of Object.entries(value)) {
      append(parts, `${key}[${encodeURIComponent(subKey)}]`, subValue)
    }
    return
  }
  parts.push(`${key}=${encodeURIComponent(String(value))}`)
}

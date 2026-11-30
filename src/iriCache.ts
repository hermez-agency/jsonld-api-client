import { BaseJsonLdItemInterface } from "jsonld-item"

/**
 * The IRI cache behind `httpApiStore`. It lives in a module of its own, with
 * no import, so the response middleware of the client can update it without
 * importing `httpApiStore`, which itself imports the client.
 */
export const store = {} as Record<string, BaseJsonLdItemInterface>

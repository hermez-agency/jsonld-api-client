---
"jsonld-api-client": minor
---

Le client sérialise désormais les filtres de requête au format API Platform :
`{ order: { title: "asc" } }` donne `order[title]=asc`, `{ tags: ["a", "b"] }`
donne `tags[]=a&tags[]=b` et `{ price: { gt: 10 } }` donne `price[gt]=10`. Les
valeurs `undefined` et `null` sont ignorées. Passer son propre `querySerializer`
à `createGenericClient` reste possible et prend le dessus.

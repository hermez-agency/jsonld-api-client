---
"jsonld-api-client": minor
---

Nouveaux helpers `getMembers(collection)` et `getTotalItems(collection)` : ils
lisent une collection Hydra avec ou sans le préfixe `hydra:` (API Platform 3 et
4) et conservent le type des membres. `getTotalItems` retombe sur le nombre de
membres quand le total est absent. Types exportés : `HydraCollection`,
`HydraMember`.

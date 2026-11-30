---
"jsonld-api-client": minor
---

`useMercure` met à jour le cache de `httpApiStore` à chaque message reçu : le
document reçu remplace l'entrée déjà en cache pour son `@id`, et un message ne
contenant que l'`@id` (suppression) la retire. Les collections ne sont pas
touchées.

Nouvelle option `mercureUpdatesStore` dans `configureClient`, à `true` par
défaut ; `false` laisse le cache intact.

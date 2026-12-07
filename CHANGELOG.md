# jsonld-api-client

## 0.3.0

### Minor Changes

- 6c848f6: Le cache de `httpApiStore` suit les écritures faites par le client : après un
  PUT ou un PATCH réussi, le document en cache est remplacé par le corps de la
  réponse ; après un DELETE réussi, il est retiré. Une réponse en erreur ne touche
  pas au cache, et les collections qui contiennent la ressource ne sont pas mises
  à jour.

  Nouvelle option `mutationsUpdateStore` dans `configureClient`, à `true` par
  défaut ; `false` laisse le cache intact. Appeler `removeDataFromApiPlatform` après
  une mise à jour n'est plus nécessaire.

- adfa6bf: Nouvelle option `getLocale()` dans `configureClient` : sa valeur, lue à chaque
  requête, est envoyée dans `Accept-Language` pour qu'API Platform traduise ses
  ressources et ses messages de validation. Le header est omis quand elle renvoie
  `undefined`.
- e5e3027: Nouveaux helpers `getMembers(collection)` et `getTotalItems(collection)` : ils
  lisent une collection Hydra avec ou sans le préfixe `hydra:` (API Platform 3 et 4) et conservent le type des membres. `getTotalItems` retombe sur le nombre de
  membres quand le total est absent. Types exportés : `HydraCollection`,
  `HydraMember`.
- 0c110b2: Nouvel itérateur `iterateCollection(path, { query, signal })` : un générateur
  asynchrone typé qui parcourt tous les membres d'une collection Hydra, page après
  page, en suivant `view.next` jusqu'à la dernière (clés préfixées `hydra:`
  comprises). Les pages sont chargées à la demande ; un `AbortSignal` annule la
  requête en cours et arrête la boucle.
- 78d71fc: `useMercure` met à jour le cache de `httpApiStore` à chaque message reçu : le
  document reçu remplace l'entrée déjà en cache pour son `@id`, et un message ne
  contenant que l'`@id` (suppression) la retire. Les collections ne sont pas
  touchées.

  Nouvelle option `mercureUpdatesStore` dans `configureClient`, à `true` par
  défaut ; `false` laisse le cache intact.

- a6c3c3f: Nouvelle option `onUnauthorized(response)` dans `configureClient`, appelée
  quand l'API répond 401 : point d'entrée unique pour déconnecter l'utilisateur
  ou rafraîchir le token. Plusieurs 401 simultanés ne déclenchent qu'un seul
  appel. Si le callback renvoie `true`, la requête est rejouée une fois avec le
  token courant.
- b6efb68: Le client sérialise désormais les filtres de requête au format API Platform :
  `{ order: { title: "asc" } }` donne `order[title]=asc`, `{ tags: ["a", "b"] }`
  donne `tags[]=a&tags[]=b` et `{ price: { gt: 10 } }` donne `price[gt]=10`. Les
  valeurs `undefined` et `null` sont ignorées. Passer son propre `querySerializer`
  à `createGenericClient` reste possible et prend le dessus.

## 0.2.0

### Minor Changes

- 1e18466: Initial release: a typed client for JSON-LD / Hydra APIs — openapi-fetch with
  the auth, scope and content-type headers such an API expects, an IRI cache, and
  Mercure subscriptions.

  The base URL, the bearer token and the scope come from `configureClient` rather
  than from imports, so the package stays unaware of the application hosting it
  and of how its session is stored. Covered by 24 tests.

- 4a917fc: Compatibilité avec le protocole Mercure 1.0 (hubs v1.0+, FrankenPHP 1.13+).

  Nouvelle option `mercureProtocol: "0.x" | "1.0"` dans `configureClient`, à
  `"1.0"` par défaut. En 1.0, `clientMercure` et `useMercure` s'abonnent avec
  `match=` pour un topic exact et `match_urlpattern=` pour un modèle (les `{id}`
  de `buildTopic()` deviennent `:id`), et ouvrent l'`EventSource` avec
  `withCredentials: true` pour que le cookie du hub parte aussi en cross-origin.

  **Changement cassant** : contre un hub 0.x, ajoutez
  `configureClient({ mercureProtocol: "0.x" })` pour retrouver `topic=`.

### Patch Changes

- d2742be: Métadonnées du paquet : le dépôt passe sous l'organisation GitHub `hermez-agency`
  (repository, bugs et homepage), author « Hermez (https://hermez.dev) ».

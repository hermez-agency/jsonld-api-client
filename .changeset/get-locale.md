---
"jsonld-api-client": minor
---

Nouvelle option `getLocale()` dans `configureClient` : sa valeur, lue à chaque
requête, est envoyée dans `Accept-Language` pour qu'API Platform traduise ses
ressources et ses messages de validation. Le header est omis quand elle renvoie
`undefined`.

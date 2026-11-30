---
"jsonld-api-client": minor
---

Le cache de `httpApiStore` suit les écritures faites par le client : après un
PUT ou un PATCH réussi, le document en cache est remplacé par le corps de la
réponse ; après un DELETE réussi, il est retiré. Une réponse en erreur ne touche
pas au cache, et les collections qui contiennent la ressource ne sont pas mises
à jour.

Nouvelle option `mutationsUpdateStore` dans `configureClient`, à `true` par
défaut ; `false` laisse le cache intact. Appeler `removeDataFromApiPlatform` après
une mise à jour n'est plus nécessaire.

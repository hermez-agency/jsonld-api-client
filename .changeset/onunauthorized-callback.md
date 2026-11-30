---
"jsonld-api-client": minor
---

Nouvelle option `onUnauthorized(response)` dans `configureClient`, appelée
quand l'API répond 401 : point d'entrée unique pour déconnecter l'utilisateur
ou rafraîchir le token. Plusieurs 401 simultanés ne déclenchent qu'un seul
appel. Si le callback renvoie `true`, la requête est rejouée une fois avec le
token courant.

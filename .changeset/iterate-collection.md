---
"jsonld-api-client": minor
---

Nouvel itérateur `iterateCollection(path, { query, signal })` : un générateur
asynchrone typé qui parcourt tous les membres d'une collection Hydra, page après
page, en suivant `view.next` jusqu'à la dernière (clés préfixées `hydra:`
comprises). Les pages sont chargées à la demande ; un `AbortSignal` annule la
requête en cours et arrête la boucle.

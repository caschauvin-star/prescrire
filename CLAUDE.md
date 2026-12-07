# Consignes pour Claude

## Inventaire des fonctions : à tenir à jour

Le fichier `agents/fonctions-prescrire.md` liste toutes les fonctions de Prescrire, de Prescrire Pro et de Prescrire BIB. Il sert de référence à d'autres agents IA (communication, benchmark, étude de marché).

**À chaque modification qui ajoute, retire ou change une fonction, ou change de version, mettre ce document à jour dans le même commit :**

1. Mettre à jour la fonction concernée dans la bonne section, avec son étiquette d'édition (Libre, Pro, BIB).
2. Mettre à jour en tête la version de l'application décrite et la date de mise à jour.
3. Ajouter une ligne au « Journal des mises à jour de ce document » (§ 11).
4. Si un module passe de « Pro en préparation » à disponible, ou si un prix est rendu public, mettre à jour les § 1, 4, 7 et 9.

Ce dépôt est public : ne jamais y écrire de prix ou de stratégie qui ne sont pas encore publics.

Sources à suivre : la liste `CHANGES` (nouveautés) et les constantes `HELP`, `FAQ`, `KEYS` et `SOON` dans `src/index.html`, le site `docs/index.html`, `README.md` et `LICENSING.md`.

N'y écrire que ce que l'application fait réellement.

## L'utilisateur

L'utilisateur est un complet débutant en programmation : lui répondre en français, simplement, sans jargon.

# Prescrire (édition libre) : notes pour l'assistant de code

Écrit le 23/12/2026, version libre **0.19.13**. Ce dépôt est **public** (GPL v3).

## L'utilisateur

L'auteur est architecte et **complet débutant en programmation**. Lui répondre **en français**, simplement, sans jargon, et lui montrer une maquette avant une grosse modification d'interface.

## Ce que contient ce dépôt

- `src/index.html` : l'application, une seule page HTML + JavaScript sans framework ni compilation. Elle fonctionne hors ligne.
- `src-tauri/` : la coquille de bureau Tauri 2 (Rust) : fichiers, dialogues, association des `.caz` et `.cazb`.
- `bib-app/` et `outils/fabriquer-bib.mjs` : Prescrire BIB, le gestionnaire de bibliothèques, fabriqué à partir du même `src/index.html`.
- `offre/` : Prescrire Offre (fichier HTML du dossier de consultation, rempli par les entreprises).
- `docs/` : le site **prescrire.pro** (GitHub Pages), dont `docs/chantier/` (application web de la tablette de chantier).
- `.github/workflows/fabriquer.yml` : fabrique les installateurs Mac et Windows à chaque envoi sur `main` et les publie dans *Releases*.

## Règle principale : ne pas modifier `src/index.html` à la main

`src/index.html` est **fabriqué** à partir d'une source commune aux deux éditions (libre et Pro), tenue dans un dépôt privé de l'auteur. Le script de fabrication retire le code des modules complémentaires et contrôle qu'il n'en reste rien.

- Une modification faite directement ici serait écrasée à la prochaine fabrication.
- Pour changer l'application, il faut modifier la source commune, puis refabriquer ce fichier.
- Le site (`docs/`), Prescrire BIB (`bib-app/`), `src-tauri/` et la documentation se modifient ici normalement.

## Règles

- Ne jamais travailler directement sur `main`, ne jamais fusionner une PR (l'auteur le fait), ne jamais forcer un envoi, n'ouvrir une PR que sur demande.
- Dépôt public : n'y écrire **ni prix, ni stratégie, ni secret, ni donnée personnelle**, ni les fichiers réels de l'utilisateur.
- Les modules complémentaires (planning, suivi financier, comptes rendus de chantier, réception, notation des offres) restent **verrouillés** dans l'édition libre.
- Vérifier dans le code avant d'affirmer qu'une fonction existe. La liste des nouveautés est dans la constante `CHANGES`, l'aide dans `HELP` et `FAQ`.
- Nouvelle version : augmenter le numéro dans `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` et `package.json`.

## Lancer en local

- Ouvrir `src/index.html` dans un navigateur suffit pour essayer l'interface (sans accès aux fichiers de l'ordinateur).
- Application de bureau (Node 20 et Rust) : `npm install`, puis `npx tauri dev`.
- Aucune variable d'environnement n'est nécessaire.

## En cours

- Issue #30 (connecteurs).
- La fabrication automatique dépend de GitHub Actions, actuellement bloqué par la facturation du compte.
- Changement de nom décidé (voir la branche `claude/amazing-faraday-hp155x`) : la version complète s'appellera **Nickel**, l'édition libre garde le nom **Prescrire**, l'éditeur est **Rhône Lab**. Le renommage n'est pas encore fait.

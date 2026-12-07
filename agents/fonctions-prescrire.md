# Prescrire : inventaire des fonctions

> **Document de référence pour les agents IA** (communication, benchmark, étude de marché).
> Il décrit ce que fait réellement l'application, version par version. Il est tenu à jour à chaque nouvelle version.
>
> - **Version de l'application décrite : 0.19.3** (6 décembre 2026)
> - **Dernière mise à jour du document : 7 décembre 2026**
> - Source : le code de l'application (`src/index.html`), son aide intégrée, son journal des nouveautés, le site `prescrire.pro` (`docs/index.html`), `README.md` et `LICENSING.md`.

## Consignes pour les agents qui lisent ce document

1. **N'inventez aucune fonction.** Si une fonction n'est pas listée ici, considérez qu'elle n'existe pas. Dites « non documenté » plutôt que de supposer.
2. **Distinguez toujours les éditions.** Chaque fonction porte une étiquette :
   - **Libre** : publiée, gratuite, dans l'application téléchargeable aujourd'hui ;
   - **Pro** : module de *Prescrire Pro*, **en préparation, pas encore commercialisé**. Dans l'édition libre, il apparaît seulement avec un cadenas, une description et une capture d'écran ;
   - **BIB** : dans l'application compagnon gratuite *Prescrire BIB*.
3. **Prix** : l'édition libre coûte 0 €. Le prix de Prescrire Pro **n'est pas encore fixé** (le site indique « Prix à déterminer »). N'annoncez aucun prix.
4. Le vocabulaire métier (CCTP, DPGF, PSE, DCE…) est expliqué au § 10.

---

## 1. Fiche d'identité

| Élément | Valeur |
|---|---|
| Nom | **Prescrire** (édition libre) · **Prescrire Pro** (édition complète, à venir) · **Prescrire BIB** (gestionnaire de bibliothèques) |
| Accroche | Rédaction de CCTP et de DPGF pour les architectes maîtres d'œuvre ; « Rédigez vos CCTP, chiffrez vos DPGF et pilotez vos chantiers. » |
| Promesse | Une seule source pour le CCTP et la DPGF : ce qui est écrit une fois sert aux deux documents, sans ressaisie, de l'esquisse (ESQ) à la réception (AOR). |
| Cible | Architectes et maîtres d'œuvre français, indépendants ou en agence, marchés publics (loi MOP, CCAG) et privés. Conçu par un architecte maître d'œuvre. |
| Auteur / éditeur | Casimir Chauvin, développeur unique |
| Plateformes | Application de bureau **macOS** 11+ (Intel et Apple Silicon) et **Windows** 10 et 11 (installation sans droits administrateur). Une **version d'essai dans le navigateur** existe aussi sur le site. |
| Technologie | Interface HTML/JavaScript dans une coquille Tauri 2 (Rust). Fonctionne **sans connexion internet**. |
| Langue | Français uniquement |
| Licence | Édition libre : **GNU GPL v3** (code source public sur GitHub). Modules Pro : licence commerciale distincte, hors du dépôt public. |
| Site | https://prescrire.pro |
| Distribution | Téléchargement gratuit après une « commande à 0 € » (sans carte bancaire) qui donne une clé et le lien. La clé est facultative : l'application marche sans elle. |
| Fichiers | Projets `.caz`, bibliothèques et fiches `.cazb` (anciens `.json` toujours lus). Formats ouverts. |
| Âge du produit | Premier commit le 12 novembre 2026 ; version 0.19.3 le 6 décembre 2026 (encore en version 0.x). |
| Signature | Applications **non signées** par Apple ni Microsoft : avertissement du système au premier lancement. |

---

## 2. Vue d'ensemble par phase (loi MOP)

La barre d'outils est rangée par phase. Les outils marqués Pro portent un cadenas.

| Phase | Outils | Édition |
|---|---|---|
| Toutes phases | Tableau de bord ; Comptes rendus et notes | Libre |
| Conception (ESQ, APS, APD, PRO) | Descriptif : CCTP et DPGF ; lieux et quantités ; bibliothèque | Libre |
| Consultation (DCE, ACT) | Publication du DCE (CCTP, DPGF) ; Analyse des offres | Libre |
| Consultation (ACT) | Notation des offres | **Pro** |
| Préparation / chantier | Calendrier des travaux (planning) | **Pro** |
| Chantier (EXE, DET) | Suivi financier du chantier ; Comptes rendus de chantier | **Pro** |
| Réception (AOR) | Réception des travaux | **Pro** |

---

## 3. Fonctions de l'édition libre

### 3.1 Rédaction du descriptif (CCTP et DPGF)

| Fonction | Description |
|---|---|
| Interface en trois colonnes | À gauche l'arbre des lots et prestations, au centre la fiche en cours, à droite le CCTP et la DPGF mis à jour en direct. Colonnes repliables et redimensionnables. |
| Lots, sous-lots, prestations | Arborescence avec numérotation automatique, réorganisation par glisser-déposer, sélection multiple (Cmd+clic, Maj+clic, Cmd+A) pour déplacer ou supprimer en bloc. |
| Tranches de travaux | Une tranche ferme et des tranches optionnelles ; un lot peut appartenir à plusieurs tranches. Les tranches apparaissent dans le CCTP, la DPGF, les exports et l'analyse des offres. |
| Fiche prestation | Nom, précision, catégorie, unité, descriptif, finition, état de rédaction, quantités, prix. Reliée à la bibliothèque, avec autocomplétion ; toute nouvelle prestation est ajoutée à la bibliothèque. |
| Descriptif détaillé en clauses | Paragraphes rangés sous des intertitres (clauses préalables, d'exécution, limites de prestation…), imprimés en alinéas a), b), c)… Paragraphes et intertitres à renommer, déplacer, supprimer ou ajouter ; seuls les paragraphes remplis s'impriment. |
| Phrases types | Phrases types du paragraphe « Limites de prestation », modifiables et partagées par l'agence via la bibliothèque. |
| Fiche lot / sous-lot | Intitulé, DTU et normes de référence, clauses générales imprimées une seule fois en tête du lot, variantes exigées. |
| États de rédaction | En rédaction (gris), à relire (orange), validée (vert), à réviser (rouge). Visibles en couleur dans l'arbre, reportés sur les lots, comptés en haut de l'arbre ; affichage activable ou masquable. |
| Notes internes | Remarques datées et signées des initiales du poste, **jamais imprimées ni exportées**. |
| Regroupement dans le CCTP | Les prestations qui se suivent et ne diffèrent que par la précision (menuiseries, poutres…) s'impriment une seule fois, suivies de la liste des articles avec leur précision, leur localisation et leur unité. |
| Import depuis un autre projet | Reprise de lots, sous-lots ou prestations d'un autre projet `.caz`, ou de fiches prestation partagées (`.cazb`, `.json`), directement dans le lot choisi. |
| Nouveau projet | Projet vide, projet exemple (six lots, lieux et quantités), ou départ d'un projet existant (lots, prestations, prix et clauses repris ; quantités, indices, notes et offres remis à zéro). |
| Annuler / rétablir | Cmd+Z, Cmd+Maj+Z. |
| Recherche | Recherche au clavier (Cmd+K) dans le projet ; filtre de l'arbre. |
| Copier pour Word | Copie du document affiché pour le coller dans Word. |

### 3.2 Lieux et quantités (métrés)

| Fonction | Description |
|---|---|
| Lieux en arborescence | Niveaux (RDC, R+1…) contenant des pièces, réorganisés par glisser-déposer. Chaque lieu a une surface au sol (S), un périmètre (P) et une hauteur (H). La surface d'un niveau vaut la somme de ses pièces si elle n'est pas saisie. |
| Quantités par lieu | Dans une prestation, choix des lieux concernés (recherche au clavier, « Niveau entier ») et quantité par lieu. La quantité de la prestation est la somme des lieux. |
| Formules | Nombres ou formules, avec les variables S, P et H du lieu : `P*H-8` donne la surface des murs moins 8 m² d'ouvertures. |
| Localisation imprimée | La pièce s'imprime avec son niveau : « Cuisine (RDC) » ; dans le CCTP les pièces d'un même niveau sont regroupées (« Palier, Escalier (R+1) »). |
| Vue par lieux | CCTP et DPGF affichables par lots ou **par lieux**. |

### 3.3 Prix et estimation

| Fonction | Description |
|---|---|
| Prix unitaires | Repris de la bibliothèque, modifiables dans le projet. Un prix non révisé depuis longtemps est signalé. |
| TVA | Taux du projet, ou taux propre à une prestation (10 %, 5,5 %…). Récapitulatif HT / TVA par taux / TTC. |
| PSE | Prestations supplémentaires éventuelles, chiffrées à part, hors total de base. |
| Variantes exigées | Créées dans la fiche du lot, chiffrées à part avec leur plus ou moins-value. |
| Coefficients | Coefficient sur tous les prix d'un lot ou de tout le projet, pour actualiser une estimation. |
| Ratio | Estimation ramenée au m² de la surface de référence du projet. |

> **Pas de base de prix fournie.** La bibliothèque livrée est un exemple ; ses prix sont indicatifs et doivent être remplacés par ceux de l'agence.

### 3.4 Bibliothèque d'articles

| Fonction | Description |
|---|---|
| Bibliothèque commune | Articles types (nom, catégorie, unité, prix, descriptif, clauses), communs à tous les projets du poste ou de l'agence. |
| Conformité | Prescrire signale si une prestation diffère de la bibliothèque et propose d'y reporter les changements. |
| Bibliothèque partagée en agence | Fichier placé dans un dossier partagé du serveur ; date et auteur de chaque modification ; fusion article par article quand deux postes écrivent en même temps. Toutes les bibliothèques `.cazb`/`.json` du dossier sont lues et réunies. |
| Doublons | Repérage des articles aux noms proches, comparaison champ par champ, fusion. |
| Partage | Partage d'une fiche prestation ou de la rédaction d'un lot entier ; import de fiches ou de recueils `.cazb`. |
| Import depuis Excel | Une colonne Désignation suffit ; colonnes Unité, Prix, Descriptif… reconnues. |
| Fiches lot | Par lot : DTU et normes de référence, clauses générales et communes, date de dernière vérification des références. Appliquées aux projets, avec signalement des écarts (« Reporter dans la bibliothèque » / « Revenir à la bibliothèque »). |
| Catégories | Catégories communes aux projets et à la bibliothèque. |

### 3.5 Phases, indices et contrôle

| Fonction | Description |
|---|---|
| Phases | De l'esquisse à la réception ; une étiquette (ex. « APD · ind. A ») et une barre situent le projet. Changer de phase fige l'indice en cours (copie gardée). |
| Indices | L'indice se fige avant chaque diffusion ; les indices figés restent consultables. |
| Comparaison de deux indices | Prestations ajoutées, supprimées et modifiées, avec l'écart de prix. |
| Check-list avant publication | Liste de contrôle réglable par l'agence (TVA vérifiée, page de garde à jour…). |
| Verrou de projet | Un fichier caché prévient si un projet est déjà ouvert sur un autre poste. |

### 3.6 Publication des documents

| Document | Formats | Détails |
|---|---|---|
| CCTP | **Word (.docx)** avec sommaire, ou **PDF** | Tous les lots ou une sélection, un fichier unique ou un fichier par lot (ou par tranche). |
| Modèle Word de l'agence | .docx | Page de garde, logo, en-têtes et styles de l'agence. Repères `{sommaire}`, `{dispositions}`, `{contenu}` ; champs `{projet}`, `{adresse}`, `{moa}`, `{moe}`, `{phase}`, `{indice}`, `{date}`, `{lots}` remplis partout, en-têtes compris. Rapport de reconnaissance des styles. |
| DPGF maître d'ouvrage | **Excel (.xlsx)** | Avec les prix ; sous-totaux par lot et par tranche en formules. |
| DPGF entreprises (cadre de DCE) | **Excel (.xlsx)** | Prix unitaires vides, totaux par formules ; se réimporte une fois remplie pour l'analyse des offres. |
| Tableau des choix | Export | Les finitions à arbitrer par le maître d'ouvrage, **sans prix**. |
| Projet | `.caz` | Format ouvert. |

### 3.7 Analyse des offres (consultation)

| Fonction | Description |
|---|---|
| Import des offres | Import des DPGF Excel remplies par les entreprises ; prix reconnus par le numéro d'article. |
| Synthèse | Comparaison de chaque lot à l'estimation : vert = moins-disant, rouge = plus de 20 % sous l'estimation, ocre = plus de 20 % au-dessus, jaune = prix manquant. Détail prix par prix pour un lot. Tranches prises en compte. |
| Gestion des offres | Renommer une offre, noter les variantes libres, retirer une offre. |
| Export | Classeur Excel : une synthèse et une feuille par lot, aux mêmes couleurs. |
| Onglet Notation | Visible mais **verrouillé** : renvoie à Prescrire Pro (voir § 4). |

### 3.8 Tableau de bord

S'ouvre au lancement. Chiffres du projet calculés en direct, limités à ce qui sert à la phase en cours : estimation HT et TTC, ratio au m², état de la rédaction lot par lot, répartition de l'estimation, meilleures offres, liste « À faire » (aussi sous la cloche). Valeurs à surveiller en rouge, clic sur un lot pour l'ouvrir, cartes masquables (« Personnaliser… »).

### 3.9 Comptes rendus et notes (toutes phases)

| Fonction | Description |
|---|---|
| Comptes rendus de réunion | Numérotés : date, horaires, lieu, objet, participants et diffusion, ordre du jour, développement point par point (titre, texte, décision), clôture et prochaine réunion. Un nouveau compte rendu reprend les participants, le lieu et le rédacteur du précédent. |
| Annuaire de l'opération | Intervenants du projet (nom, organisme, qualité, e-mail, téléphone) ; maître d'ouvrage et maître d'œuvre repris d'un clic. |
| Actions | Actions MOE et MOA suivies d'un compte rendu à l'autre, en onglets. |
| Mentions @ | Liens vers une personne, un lot, une prestation, un lieu, un compte rendu ou une note ; un clic les ouvre. |
| Notes | Notes datées et signées (appel, visite, décision…), jamais diffusées. Liste « À faire » par note (responsable, échéance) ; une tâche peut devenir une action du dernier compte rendu et se coche des deux côtés ; « Donner suite » transforme une note en action ou en point d'ordre du jour. |
| Diffusion | Export PDF ; bouton Envoyer qui prépare un e-mail aux destinataires (PDF joint, texte dans le message, ou les deux). |
| Fenêtre séparée | L'espace s'ouvre dans une fenêtre à part, à placer sur un autre écran. |

> Ces comptes rendus sont des comptes rendus de **réunion à toutes les phases** (édition libre). Les **comptes rendus de chantier** (observations par lot, photos, reprise des points non levés) sont un module Pro distinct.

### 3.10 Réglages, aide et confort

| Fonction | Description |
|---|---|
| Fenêtre Projet | Nom de l'opération, maître d'ouvrage, adresse, maître d'œuvre, phase, TVA par défaut, surface de référence, dispositions générales (en tête du CCTP). |
| Fenêtre Agence | Nom, adresse, téléphone, e-mail, logo des pages de garde, initiales du poste, check-list, modèle Word. |
| Menu Fichier | Nouveau, Ouvrir, Fermer, Enregistrer, Enregistrer sous, Agence, Projet, Lieux, Catégories, Bibliothèque ; écran d'accueil à la fermeture. Ouverture par glisser-déposer d'un `.caz`. |
| Aide intégrée | Manuel en 11 chapitres, questions fréquentes, raccourcis clavier, recherche dans l'aide, aide contextuelle (« ? ») dans les fenêtres. |
| Raccourcis clavier | Cmd+K, S, Maj+S, O, N, W, E, Z, Maj+Z, A ; Échap ; « ? » pour l'aide. |
| Mode sombre | Clair, sombre ou selon le système. |
| Suggestions | Bouton ampoule vers la page des suggestions du projet sur GitHub. |
| Signal d'utilisation | Une fois par semaine : identifiant tiré au hasard, version, système et clé de la copie si elle a été saisie. **Aucun contenu de projet envoyé.** Désactivable dans Aide > À propos. |

---

## 4. Modules de Prescrire Pro (en préparation)

Statut au 7 décembre 2026 : **non commercialisés**, prix à déterminer. Ils sont développés hors du dépôt public ; des captures d'écran de Prescrire Pro 0.1.5 existent. Dans l'édition libre, chaque module a un bouton avec un cadenas qui ouvre sa description, une capture et un lien vers `prescrire.pro/#tarifs`.

Les descriptions ci-dessous sont celles annoncées par l'éditeur. Ne les présentez pas comme disponibles aujourd'hui.

| Module | Description annoncée |
|---|---|
| **Notation des offres** | Noter et classer les offres selon des critères pondérés propres au projet (prix, valeur technique, délai…), avec des grilles réutilisables par client ; rapport d'analyse des offres en Word, PDF ou Excel. |
| **Calendrier** (planning) | Calendrier des travaux calculé à partir des durées (jours ouvrés) et des enchaînements entre lots, en sautant week-ends, jours fériés et congés de chantier ; export Excel et PDF A3. |
| **Suivi financier du chantier** | Marchés figés par lot, avenants (et TS), avancement, situations de travaux et états d'acompte, pénalités, décompte général ; alerte de dépassement. |
| **Comptes rendus de chantier** | Présences, observations par lot, échéances, photos, reprise automatique des points non levés. |
| **Réception des travaux** | Réserves lot par lot, procès-verbaux de réception et de levée, procédure du CCAG et formulaires EXE, suivi des levées jusqu'à la fin de la garantie de parfait achèvement. |

Note historique : des premières versions du planning et du suivi de chantier ont été publiées sous GPL jusqu'à la version 0.15.0 incluse ; ces anciennes versions restent libres. Leurs évolutions relèvent de Prescrire Pro.

---

## 5. Prescrire BIB (application compagnon gratuite)

Gestionnaire de bibliothèques, pour entretenir la bibliothèque sans projet ouvert. Travaille sur la même bibliothèque que Prescrire. Gratuit, GPL v3, macOS et Windows, essai dans le navigateur.

- Bibliothèque rangée par lots et sous-lots, fiche lot en tête de chaque lot.
- État de rédaction de chaque article ; jauge de complétude (descriptif, prix, unité, paragraphes) avec ce qui manque au survol ; articles incomplets et prix anciens signalés.
- Actions groupées (rangement, changement d'état), glisser-déposer, tri du plus complet au moins complet.
- Aperçu du CCTP à côté de la fiche ; colonnes réglables et masquables.
- Doublons ; exports Excel et `.cazb` ; export d'un lot en fiches à partager.
- Ouverture d'un autre fichier de bibliothèque sans toucher à celle du poste. Double-clic sur un `.cazb` pour l'ouvrir.

---

## 6. Formats et interopérabilité

| Entrée | Sortie |
|---|---|
| Projets `.caz`, fiches et bibliothèques `.cazb` / `.json` | CCTP `.docx` et `.pdf` |
| Bibliothèque depuis Excel | DPGF `.xlsx` (MOA ou entreprises, avec formules) |
| DPGF Excel remplies par les entreprises | Analyse des offres `.xlsx` |
| Modèle Word de l'agence `.docx` | Comptes rendus `.pdf`, e-mail préparé |
| | Tableau des choix ; projets `.caz` ; bibliothèques `.cazb` |

---

## 7. Limites connues (à mentionner honnêtement dans un benchmark)

- **Pas de BIM** : aucun import IFC, Revit, ArchiCAD ou DWG ; les métrés se saisissent par lieu (S, P, H) et par formules.
- **Pas de base de prix ni de bibliothèque de prescriptions professionnelle fournie** : la bibliothèque de départ est un exemple à remplacer.
- **Pas de travail simultané** sur un même projet : un projet s'ouvre sur un seul poste à la fois (la bibliothèque, elle, se partage).
- **Pas de cloud ni de compte en ligne** : fichiers locaux ou sur le serveur de l'agence. C'est aussi un argument (données chez soi, fonctionne hors ligne).
- **Pas d'application mobile ou tablette** dédiée.
- **Français uniquement**, pensé pour le contexte réglementaire français.
- **Applications non signées** (avertissement macOS/Windows au premier lancement).
- **Produit jeune** (version 0.x, moins d'un mois d'existence publique au 7 décembre 2026), développeur unique.
- **Modules de chantier pas encore disponibles** (Pro en préparation).

---

## 8. Points différenciants (arguments)

- **CCTP et DPGF issus d'une seule source** : numérotation, quantités et prix toujours cohérents entre les deux documents.
- **Métrés par pièce avec formules S/P/H**, localisation imprimée automatiquement dans le CCTP et ventilation par lieu dans la DPGF.
- **Boucle complète de consultation** : DPGF vierge exportée → remplie par les entreprises → réimportée → comparée à l'estimation.
- **Bibliothèque d'agence partagée** avec fusion article par article, doublons et fiches lot (DTU, normes).
- **Modèle Word de l'agence** respecté (page de garde, styles, champs automatiques).
- **Phases et indices** de la loi MOP, avec comparaison d'indices.
- **Libre et gratuit (GPL v3), formats ouverts, hors ligne, aucune donnée de projet envoyée.**
- Conçu par un architecte maître d'œuvre, pour son propre usage.

---

## 9. Positionnement prix

Le site affiche : édition libre 0 € ; Prescrire Pro « Prix à déterminer ». Aucun autre prix n'est public.

Repères concurrents relevés le 7 décembre 2026 (sources publiques, à revérifier) : Archipad environ 55 €/mois ou 550 €/an par utilisateur ; DeviSOC à partir de 149 €/mois ; Kaliti sur devis.

---

## 10. Glossaire métier

| Terme | Sens |
|---|---|
| **MOE** / **MOA** | Maîtrise d'œuvre (l'architecte) / maîtrise d'ouvrage (le client). |
| **CCTP** | Cahier des clauses techniques particulières : décrit les ouvrages et la façon de les réaliser, lot par lot. |
| **DPGF** | Décomposition du prix global et forfaitaire : tableau des quantités et prix, rempli par les entreprises. |
| **DCE** | Dossier de consultation des entreprises (dont CCTP et DPGF). |
| **Lot** | Corps d'état (gros œuvre, plâtrerie, électricité…). |
| **Tranche ferme / optionnelle** (TF / TO) | Partie de travaux commandée d'office / à la décision ultérieure du maître d'ouvrage. |
| **PSE** | Prestation supplémentaire éventuelle, chiffrée à part. |
| **Variante exigée** | Solution alternative imposée par le maître d'ouvrage, chiffrée à part. |
| **DTU** | Documents techniques unifiés : règles de l'art du bâtiment. |
| **Loi MOP** | Loi encadrant la maîtrise d'œuvre publique et ses phases : ESQ, APS, APD, PRO, DCE/ACT, EXE, DET, AOR. |
| **ACT** | Assistance pour la passation des contrats de travaux (analyse des offres). |
| **DET** | Direction de l'exécution des travaux (suivi de chantier). |
| **AOR** | Assistance aux opérations de réception. |
| **CCAG** | Cahier des clauses administratives générales des marchés publics de travaux. |
| **TS** / **avenant** | Travaux supplémentaires / modification du marché. |
| **Situation de travaux** | Relevé mensuel de l'avancement qui donne lieu à un acompte. |
| **DGD** | Décompte général et définitif. |
| **GPA** | Garantie de parfait achèvement (un an après la réception). |

---

## 11. Journal des mises à jour de ce document

| Date | Version de l'application | Changement |
|---|---|---|
| 7 décembre 2026 | 0.19.3 | Création du document. |

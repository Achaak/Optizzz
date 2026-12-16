# Feature : Chantiers en cours

Décidé lors d'une session de cadrage (`/grill-me`) le 2026-10-07.

## But

Remplacer les lignes « - Champignonnière 9 se termine dans : … » du jeu par un tableau lisible des constructions et recherches en cours ou en file d'attente.

## Comportement

- **Pages** : `construction.php` et `laboratoire.php`, même tableau.
- **Les lignes du jeu sont masquées, pas supprimées** : leurs `reste()` continuent de tourner sans erreur.
- **Colonnes** :

| Colonne       | Contenu                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------- |
| Élément       | « Champignonnière 8 → 9 »                                                                          |
| État          | « en cours », « en attente », « terminé » (la page n'est pas rechargée)                            |
| Progression   | barre de 0 à 100 %                                                                                 |
| Temps restant | décompte en direct, à la seconde sous l'heure (« 2 j 4 h », « 3 h 12 », « 12 min 05 s », « 45 s ») |
| Fin           | « aujourd'hui 14 h 23 », « demain 2 h 10 », « jeu. 9 h 05 »                                        |
| Annuler       | le lien du jeu (le jeu demande déjà une confirmation, on n'en ajoute pas)                          |

- **Progression** : la ligne du tableau du jeu affiche la durée du niveau d'après, bonus Architecture / Salle d'analyse inclus. Durée du niveau en chantier = durée affichée × le rapport de leurs durées dans la table des niveaux (`levelTimeRatio`, `packages/game/src/level-costs.ts`) : la ligne montre le niveau d'après le dernier du même bâtiment dans la file, et la table compte × 1,6 ou × 1,7 par niveau, puis ses paliers (× 1,3…) au-delà de 30 jours. Le bonus retire la même part à chaque niveau : le rapport vaut pour les durées affichées. Un nom inconnu de la table : pas de barre ; début = fin − durée ; barre bornée à [0, 100 %]. Un élément en attente commence à la fin du précédent : 0 % jusque-là, puis sa barre avance (sa durée est connue exactement). Limite connue : si Architecture ou Salle d'analyse monte pendant un chantier, la barre est fausse jusqu'à la fin de celui-ci.
- **Temps réel** (2026-12-16) : le tableau se redessine chaque seconde, sur place (les lignes sont construites une fois, seuls les textes changent : un « Annuler » survolé ou sélectionné ne bouge pas). La barre est tracée au centième de pourcent pour avancer chaque seconde même sur un long chantier ; le pourcentage affiché reste entier.
- **Page laissée ouverte** : le jeu ne la recharge pas ; le tableau avance tout seul (« terminé », l'élément suivant « en cours »), puis, 2 s après la fin d'un élément encore en cours au chargement, la page est actualisée (2026-12-16) : une simple visite de son adresse sans le jeton d'action (`safeUrl`, comme `safe-reload`), qui ne peut rejouer ni une construction ni une annulation. Un élément que le jeu montre déjà à 0 s au chargement ne déclenche rien : pas de boucle d'actualisations si le jeu traîne.
- **Emplacement** : le tableau prend la place de la première ligne du jeu masquée.
- **Pied** : « Aucune construction en cours » / « Aucune recherche en cours » quand la file est vide ; « File pleine : prochaine place libre aujourd'hui 14 h 23 » quand toutes les cellules d'action sont vides alors que la file n'est pas vide. Rien quand une place est libre.
- La lecture de la file sert aussi à `resource-forecast` (délai quand la file est pleine).

- Sur téléphone (mise en page mobile du jeu, moins de 41em) : la colonne « Temps restant » est masquée (« Fin » donne l'heure) et la barre raccourcie, pour que le tableau tienne avec « Annuler » (2026-10-16).

## Hors v1

Gain apporté par le niveau, durée mémorisée au lancement.

## Code

| Fichier                                              | Rôle                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------------- |
| `packages/game/src/pages/work-queue.ts`              | Lecture des chantiers en cours, file pleine, durée affichée               |
| `apps/extension/src/features/work-queue/progress.ts` | Début et progression d'un élément                                         |
| `apps/extension/src/features/work-queue/mount.ts`    | Masque les lignes du jeu, monte et redessine le tableau                   |
| `apps/extension/src/features/work-queue/index.ts`    | Feature du registre (script léger), style, rafraîchissement               |
| `packages/game/src/format/time-format.ts`            | Durées et heures (« 3 h 12 », « 4 min 07 s », « demain 2 h 10 »), partagé |

Tests vitest aux interfaces : `queue` (fixtures), `progress`, `mount` (fixtures, happy-dom), `time-format`. Le tableau avec une file pleine se vérifie dans le jeu.

# Journal des versions

## V4.1
- **Affectation allemande** (Grenadier / Panzergrenadier) choisie par le joueur avec le groupe, et filtrée
  par la colonne « Affectation de formation » : les références « Pzgrenadier » seules (Sd.Kfz. 250/251,
  la plupart des blindés…) sont réservées aux Panzergrenadiers. Un corps blindé passe en Panzergrenadier par défaut.
- **Armes antichar** (feuilles de référence) : Panzerschreck AC 8 = 35 pts ; PIAT AC 7 = 30 pts ;
  Bazooka AC 6 (1943) = 25 pts puis AC 7 (1944-45) = 30 pts.
- **Transport de munitions** : 5 pts confirmés.
- **Aviation allemande** : 91 appareils de la feuille SOURCE AVIATION, budgétés avec le barème AVIATION V3.60
  (même calcul que l'OdB URSS V11). Catégorie Reco ajoutée ; le choix d'un appareil fixe la catégorie de la formation.

## V4.0 — OdB / Budget V3.60
**Données**
- Catalogue régénéré depuis les OdB builder V3.60 : Allemagne V12 (295), URSS V11 (233),
  Commonwealth UK-CA V1.1 (314), Pologne V1 (59). Identifiants existants conservés (528 réutilisés).
- Barèmes Budget détaillé V3.60 : Reco 5 pts, Plateforme de réparation 12 pts (doublon 7/12 supprimé),
  Hypervélocité ±3, blindage additionnel par zone, support Anti-aérien +5.
- Données sorties d’index.html vers `data.js` (généré par `tools/import_odb.py`).

**Corrections**
- Chars légers soviétiques : ils n’étaient proposés dans aucune formation de chars légers
  (exclus à cause du trait « Reco » ou de leur ligne « Support de formation Char léger ») et
  portaient le rôle « appui feu ». La feuille OdB définit désormais la formation principale.
  Même défaut corrigé pour les Panzer I / II allemands.
- Supports : une référence peut être principale et support ; supports conditionnels
  (« si option … ») recrutés avec l’option requise.
- Tracteurs : la classe des canons et tracteurs est lue dans les traits (auparavant presque aucun
  tracteur n’était proposé) ; limites d’effectif des canons corrigées.
- Options canon « Canon / Mortier / Roquette » (indices multiplicateurs) retirées des options achetables.

**Nouveautés**
- Nations Commonwealth (UK / Canada) et Pologne, groupes d’armées issus des colonnes « Groupe … War ».
- Type de corps pour URSS / Commonwealth / Pologne, filtré par la colonne « Affectation de formation ».
- Front ASIE.
- Blindage additionnel par zone (caisse frontale, caisse latérale, tourelle) ; zones de série verrouillées.
- Confirmation avant changement de nation d’un corps ; message quand aucune référence n’est disponible.
- Notes OdB « à valider » affichées sur les fiches.
- Tests : `node tests/run_tests.js` (30 tests).

# Simulateur ADI · Lorvane

Ouvrir `index.html` dans Chrome, Chromium ou Firefox (aucune installation, aucun serveur), ou la version en ligne sur GitHub Pages.

Outil personnel de révision, **non officiel** et sans lien avec aucun organisme officiel ; à ne pas utiliser pour des opérations réelles. Le site ne collecte aucune donnée et ne dépose aucun cookie : voir [mentions légales](mentions-legales.html), [confidentialité](confidentialite.html) et [crédits](credits.html).

## Ce qu'il contient

- Les situations des livrets 1 à 9, découpées en 39 situations jouables et prolongées jusqu'à leur fin logique, plus 4 séances de synthèse de 25 à 35 minutes.
- Position SOL ou LOC au choix quand la situation s'y prête. Le simulateur tient l'autre position, l'Approche, le Chef de Tour, le BNIA, le SIV, Costes et les pilotes.
- Mode guidé : la scène s'arrête à chaque décision qui te revient. Après ton message, tu reçois une correction (éléments manquants, paramètres faux, règles enfreintes) et le message de référence.
- Mode libre : temps réel (×1, ×2, ×4). Le moteur de règles relève les erreurs au fil de l'eau, et le débriefing les reprend par règle.
- Mode auto : déroulement en continu sans compositeur de phraséologie. Le simulateur gère la radio et le téléphone et écrit directement les échanges dans l'onglet Radio, tout en laissant le tableau de strips manipulable. Une option « Masquer phraséo » permet de flouter la phraséologie du contrôleur et les collationnements pilotes (révélables au clic) et de couper la voix sur les collationnements pour s'entraîner à l'oral.
- Barre de lecture : permet de revenir en arrière (rejeu déterministe) ou d'avancer dans le futur (curseur, boutons `−1m` / `−15s` / `+15s` / `+1m`, touches `←` / `→` et `Maj+←` / `Maj+→`), dans tous les modes.

## Fichiers

| Fichier | Rôle |
|---|---|
| `js/world.js` | Géométrie de la plateforme (graphe de roulage, pistes, points d'attente, postes), CTR et points VFR, types d'avions, SID, codes |
| `js/phrase.js` | Blocs de phraséologie FR/EN, collationnements, ordre des éléments |
| `js/sim.js` | Moteur : horloge, cinématique sol et air, comportement des pilotes, radio, téléphone, événements |
| `js/rules.js` | Règles : verrous, pistes liées, sillage, départs IFR successifs, VFR spécial, codes, transferts… |
| `js/auto.js` | Contrôleur automatique (l'autre position) et réponse de référence du mode guidé |
| `js/agents.js` | Interlocuteurs téléphoniques |
| `js/strips.js` | Tableau de strips et contrôle de la tenue de tableau |
| `js/views.js` | Vue plateforme (tour en bas, est à gauche, comme les livrets) et IRMA |
| `js/scenarios.js` | Les situations |
| `js/ui.js` | Interface |
| `tools/run-scenarios.js` | Banc de test : `node tools/run-scenarios.js` joue toutes les situations sans navigateur |
| `AGENTS.md` | Description complète du projet pour une IA |

## Ajouter une situation

Ajoute un objet `S.push({...})` dans `js/scenarios.js` : heure, configuration (`cfg`), trafic, événements (`events`), textes du livret (`steps`). Si l'automate ne sait pas résoudre un cas, ajoute aussi la réponse attendue (`expect`). Les champs d'un mobile sont décrits dans `sim.js` (fonctions `spawn` et `place`).

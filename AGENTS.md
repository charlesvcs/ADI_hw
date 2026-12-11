# AGENTS.md — Simulateur ADI Lorvane

Ce document suffit pour comprendre et modifier tout le projet. Lis-le en entier avant de toucher au code.

## 1. Ce qu'est le projet

Un simulateur de tour de contrôle dans le navigateur, pour s'entraîner au degré **ADI** (contrôleur d'aérodrome) sur l'aérodrome fictif de **Lorvane** (indicateur `ZZZZ`, VOR/DME LRV). Exception voulue : en phraséologie (indicatifs de station, messages radio et téléphoniques des pilotes et des organismes), le terrain s'appelle « Bastié » (Bastié Sol, Bastié Tour, Bastié Approche, Bastié Info). Il propose 39 situations réparties en **livrets 1 à 9** et 4 séances de synthèse. Aucun document de formation tiers ne fait partie du dépôt ni ne doit y être ajouté, et aucun organisme (école, autorité) ne doit être nommé dans le site : les textes sont des rédactions propres.

- L'utilisateur tient **SOL** (Bastié Sol, 121.830, parking et taxiways jusqu'aux points d'attente de la piste principale) ou **LOC** (Bastié Tour, 120.455, pistes, FATO, taxiways entre les pistes, CTR sol–3200 ft QNH). Le simulateur tient l'autre position, l'Approche (APP), le Chef de Tour (CDT), le BNIA, Bastié Info (SIV), Costes et les pilotes.
- **Mode guidé** : la simulation s'arrête à chaque décision qui revient au joueur ; son message est noté contre une réponse de référence.
- **Mode libre** : temps réel ; un moteur de règles relève les erreurs ; débriefing par règle à la fin.
- **Mode auto** : temps réel sans compositeur (`#composer` masqué) ; `Auto.run` joue aussi la position choisie (radio et téléphone écrits directement dans les onglets) et `sim.ask` répond automatiquement ; le tableau de strips reste manipulable (avec « Tableau assisté » activable) ; option « Masquer phraséo » (`#optMask`) qui floute la phraséologie contrôleur (radio et téléphone sortant) et les collationnements pilotes (révélation au clic) et coupe la synthèse vocale sur les collationnements.
- Le joueur compose ses messages radio avec des **blocs de phraséologie** (ordre vérifié), téléphone via un panneau, range des **strips** sur un tableau.

Choix de conception (à respecter) : guidé + libre ; messages en blocs (pas de reconnaissance vocale) ; position SOL ou LOC au choix, l'autre automatisée ; livrets prolongés jusqu'à leur fin logique + séances de synthèse. Langue de l'interface et des textes : **français** ; les pilotes étrangers parlent anglais (`lang: 'en'`).

Direction visuelle : sobre, travaillée, pas de déguisement thématique. IBM Plex Sans/Mono, Barlow Condensed, strips couleur papier `#F2DFB8`, rouge départ, bleu arrivée, accent jaune signalisation `#F2C230`.

Publication : site statique sur GitHub Pages (compte `charlesvcs`), avec mentions légales, politique de confidentialité et crédits. Voir la section 15 : **aucune ressource externe, aucune donnée collectée**.

## 2. Lancer, tester

- Ouvrir `index.html` dans un navigateur. Pas de build, pas de dépendance, pas de serveur, pas de modules ES : des `<script>` classiques qui remplissent l'espace de noms global `window.ADI`.
- **Banc de test sans navigateur** (à lancer après toute modification du moteur, des règles, de l'automate ou des scénarios) :
  ```
  node tools/run-scenarios.js          # 43 situations × positions, automate aux deux postes
  node tools/run-scenarios.js L5-1 -v  # une situation : radio, téléphone, remarques
  ```
  Attendu : `fails 0`. Les `warn:strip` sont normaux (le banc ne range pas les strips du joueur). État de référence : en dehors des strips, il ne reste que 3 avertissements bénins (`taxiCross` dans S1/L7-1, `leaveEarly` dans L8-3). Un `[AW …]` restant dans l'état final signale un pilote resté sans réponse : à corriger dans `auto.js`.
- Test navigateur : un Chromium headless piloté par le protocole CDP (`--headless=new --remote-debugging-port=…`, WebSocket natif de Node) suffit ; vérifier l'absence d'erreurs console et de violations de la politique de sécurité.

## 3. Arborescence

```
simulateur/
  index.html        accueil (#home) + poste de travail (#app), ordre de chargement des scripts
  mentions-legales.html, confidentialite.html, credits.html   pages légales (même CSS, même CSP)
  css/fonts.css     @font-face des polices hébergées localement
  css/sim.css       tout le style (variables en tête de fichier ; pages légales en fin de fichier)
  fonts/            woff2 (sous-ensembles latin et latin-ext) + licences OFL
  .nojekyll         GitHub Pages sert les fichiers tels quels
  js/world.js       ADI.W  : géométrie, graphe de roulage, pistes, points d'attente, postes, CTR, points VFR, types, SID, codes
  js/geo.js         ADI.Geo: heures, distances, angles, information de trafic (horloge)
  js/phrase.js      ADI.P  : blocs de phraséologie, rendu FR/EN, collationnements, ordre des éléments
  js/sim.js         ADI.Sim: moteur (classe)
  js/rules.js       ADI.Rules: prédicats d'occupation de piste et contrôle d'un message
  js/agents.js      ADI.Agents: messages et réponses téléphoniques
  js/auto.js        ADI.Auto: contrôleur automatique et réponse de référence
  js/strips.js      ADI.Strips: zones du tableau, placement attendu, rendu DOM
  js/views.js       ADI.Views.Field (plateforme) et ADI.Views.Radar (IRMA), en SVG
  js/scenarios.js   ADI.SCN: les 43 situations
  js/ui.js          ADI.UI : interface, boucle temps réel, compositeur, téléphone, mode guidé, débriefing
  tools/run-scenarios.js  banc de test Node
  README.md         notice courte pour l'utilisateur
```
Ordre de chargement obligatoire : world, geo, phrase, sim, rules, agents, auto, strips, views, scenarios, ui (certains modules capturent `ADI.X` à leur chargement). Tout sauf `views.js` et `ui.js` tourne sous Node (le banc fait `global.window = globalThis; globalThis.ADI = {}` puis `require`).

## 4. Le monde (`world.js`)

**Repère « piste »** en mètres : origine au seuil 25R (point A2) ; **u** le long de la piste principale vers l'ouest (cap 252°) ; **v** perpendiculaire, positif vers le **sud** (côté piste secondaire et FATO). Le parking est au nord (v ≈ −300), la tour à v = −440. Cap interne `hdg` en radians dans ce repère (0 = vers l'ouest, π = vers l'est). `toNE / fromNE / fromRadial` convertissent vers est/nord autour du VOR LRV (`W.VOR`) (u 2300, v 250).

- **Pistes** (`W.RWY`) : `25R`/`07L` (principale, v 0, u 0→3000, 60 m), `25L`/`07R` (secondaire, v 200, u 0→1460), `FATO 25`/`FATO 07` (v 330, u 420→800). `dir` +1 pour les 25, −1 pour les 07 ; `thr` et `end` en u. `strip` ∈ MAIN, SEC, FATO.
- **Points d'attente** (`W.HP`) : A2 B2 D2 E2 G2 (principale, côté nord), C2 F2 (sorties rapides), A3 B3 D3 (piste secondaire ; `node` = attente 25L côté sud, `mainNode` = attente de la principale côté sud). `W.CROSS` donne la bretelle d'en face pour une traversée.
- **Graphe** `W.N` (nœuds) / `W.E` (arêtes `{a,b,name,kind}`), `kind` ∈ twy, apron, stand, svc, rwy, rwy2, rwyx (franchissement d'une ligne d'attente principale), rwyx2. Taxiway J à v −190 (nœuds JA…JG), liaisons parking C1 (u 960), D1 (1420), E1 (1825), F1 (vers l'aire Fox). `W.path(from, to, via, allow)` = Dijkstra avec suite ordonnée de noms d'arêtes à emprunter. `allowTaxi` (avions) et `allowVeh` (véhicules) filtrent.
- **Postes** (`W.STANDS`) : X, Y, Z (SOL, monomoteurs / biréacteurs légers en Z), W1–W5, V1–V6 et T1–T3 (gestionnaire ; V et T repoussent), S1–S3 (hélicoptères, auto-gérés). Les postes d'une même rangée sont chaînés : on traverse X1 pour aller en X2.
- **CTR** : polygone `W.CTR`, plafond 3200 ft, `W.inCTR(p, alt)`. Points VFR `W.PTS` : W, WA, EA, E, SA (radial/distance LRV) + `Wout`/`Eout` hors CTR. W et E sont sur la limite.
- **Types** `W.T` : `cat` (L/M/H/S), `vapp`, `vr`, `roll`, `climb`, `vclimb`, `taxi`, `heli`, `veh`, `eng`. `W.SID[qfu]` : SID → côté N/S. `W.SID_COORD` : SID dont le niveau se coordonne avec l'APP (MEN 1R en 25 ; MTL 1E et RETNO 1E en 07). Codes : SOL 7010–7015 (départs VFR avion), LOC 7001–7007 (arrivées/transits VFR), hélicoptères 7016–7017.

## 5. Le moteur (`sim.js`, classe `ADI.Sim`)

`new ADI.Sim(scn, { player: 'SOL'|'LOC', mode })`. Pas de temps fixe `step(0.25)` (secondes simulées). Champs principaux : `t`, `t0`, `cfg` (copie de `scn.cfg` : `qfu`, `atis`, `qnh`, `wind`, `met` VMC/SVFR, `vis`, `ceiling`, `r4088`, `glide`, `wet`, `wetAtis`, `windshear`, `birds`, `closed`, `costes`), `ac` (mobiles), `by` (par indicatif), `radio`, `phoneLog`, `issues`, `deps` (départs et remises de gaz, pour le sillage et les séparations), `chan` (file radio SOL/LOC), `sched` (échéancier), `expect` (réponses de référence du scénario), `squawksUsed`.

Événements émis (`sim.on(nom, fn)`) : `radio`, `phone`, `issue`, `note`, `alarm`, `cfg`, `handover`, `applied`, `landed`, `rotate`, `ga`, `gone`, `asked`, `end`, `visualOK`, `cdt`, `birds`.

**Un pas de simulation** : échéancier → diffusion des messages en file radio (un seul à la fois par fréquence, durée proportionnelle au nombre de mots) → pour chaque mobile `pilot()` (comportement) puis `move()` (cinématique) → `monitor()` (conflits sur piste, tenue de tableau toutes les 2 s).

**Mobile** (objet issu de la spec du scénario, `Object.assign` sur des valeurs par défaut) :
- identité : `cs` (clé), `rt` (indicatif radio complet), `abbr` (F-MP pour FGCMP), `spokenCs`, `abbrOK`, `lang`, `type`, `T`, `cat`, `kind` ∈ dep, arr, tran, circ, veh, tow, intr ; `rules` IFR/VFR.
- état : `pos{u,v}`, `hdg`, `alt`, `gs` (kt), `vs`, `onGround`, `ph` (phase), `m` (mode de mouvement : still, path, roll, air, land), `path/pi/lim` (sol), `wps/wi` (air : points avec `tag`), `leg` (dw, base, final), `orbitC` (attente), `freq` (SOL, LOC, APP, SIV ou null), `sq` (code affiché), `sqAssigned`, `tx`, `labelOn` (étiquette IRMA corrélée).
- phases `ph` : stand, pushing, pushed, taxi, hp, crossing, lineup, lined, roll, air, pre (hors CTR), inb, orbit, circ, final, landroll, vacating, vacated, parked, hover, fato, onrwy, idle, tow, held.
- clairances `clr` : startup, sid, fl, ok (collationnement confirmé), push, taxi, taxiVia, cross, takeoff, land, touch, ctr, limit, translate…
- dialogue : `awaiting {intent, t, unit, n}` (le pilote attend une réponse ; relance après 25 s avec remarque `noReply`), `lastSay`, `saidReady`, `readyToCopy`, `lastRb`, `inSight{cs}`, `rep{point}` (reports demandés), `reported{point}`.

**Placement** (`place`) selon la spec : départ au poste ; départ déjà au point d'attente (`start.hp`, transféré au LOC, `preHanded`) ; si le joueur est SOL, ce départ part de son poste et appelle assez tôt pour être au point d'attente vers l'heure du livret ; arrivée IFR sur l'axe à `startNM` (fréquence APP jusqu'à `call`) ou en approche à vue (`visual`, longue base) ; arrivée/transit VFR au-delà du point d'entrée (`entry`, `startNM`, `pos`) ou déjà en contact (`inContact` + `clearedTo`/`clearedVia`, ou `preContact`) ou déjà dans le circuit (`startPh`) ; départ déjà en vol (`air`) ; mobile au sol hors poste (`groundAt`) ; intrus (`intr`, `from`/`to`).

**Pilotes** : premier appel à `call` (`firstCall`) ; message court puis détails après « j'écoute », sauf `msg.first` (message scripté complet) ; réactions dans `apply(a, unit, items)` qui traduit chaque bloc reçu en clairance et en mouvement (`taxiTo`, `startPush`, `startCross`, `startLineup` avec alignement conditionnel `behind`, `startTakeoff`, `startTranslate`, `startInspection`, `joinRoute`, `goAround`, `divert`…) puis programme le collationnement (`P.readback`). Reports automatiques aux points (`onWaypoint`) : vent arrière, base, finale, 4 NM, verticale d'un point, piste dégagée.

**Cinématique** : au sol, suivi de chemin avec freinage, anti-collision (45 m, 75 m si H/S ; un véhicule cède aux avions ; on ne s'arrête pas pour un avion qui nous attend), cession de passage (`giveWay` : arrêt à 65–95 m du nœud partagé) ; roulement au décollage jusqu'à `vr` ; en vol, virage à taux limité vers le point suivant ; en finale (`tag 'thr'`), poursuite d'un point de l'axe en avant de l'avion (interception propre) puis plan à 318 ft/NM ; atterrissage, choix de la sortie (`chooseExit`), dégagement. **Tout changement de `a.wps` remet `a.wi` à 0 automatiquement** (détection par référence dans `moveAir`). Circuits au sud : `circuit(R, a)`, plus large pour les avions rapides.

**Radio contrôleur** : `transmit(unit, cs, items, {full})` → rendu texte, contrôle des règles (`Rules.check`, remarques émises si erreurs), journal, purge des reports encore en file de cet avion, marquage des `expect` satisfaits, puis `apply`.
**Téléphone** : `phone(from, to, kind, data, text)` (réponse de `Agents.reply` après un délai) ; `phoneIn(from, text, o)` (message entrant) ; `ask(ev)` / `answerAsk(e, opt, by)` pour les questions à choix (APP « acceptes-tu… en approche à vue ? », CDT pour une MVL, SIV) : si la position visée n'est pas jouée, l'automate répond la bonne option.
**Remarques** : `issue(sev 'err'|'warn', code, texte, cs, unit, règle)` ; `mine` vaut vrai si `unit === player` (seules celles-ci sont montrées et notées).

## 6. Phraséologie (`phrase.js`)

`P.B[clé] = { g: groupe, l: libellé, p: [paramètres], fr(it, c), en(it, c), rb: {fr, en} }` (`c = {sim, ac, unit}` ; les fonctions `rb` reçoivent `(it, c)`). Un message = suite d'items `{k, ...params}`. `P.render(sim, unit, ac, items, {full})` préfixe l'indicatif (sauf bloc `noCs`). `P.readback` produit le collationnement et injecte les erreurs scriptées (`ac.rbErr`, avec `full` pour remplacer tout le collationnement). `P.orderIssues(items)` applique les contraintes d'ordre `ORDER` (paires A avant B, tirées du manuel).

Blocs par groupe :
- base : station hello listen callback standby roger correct negative approved unable identified goodbye breakbreak stationCalling
- sol : startup slot reportCopy askCopy amended sid(sid) omni(alt) fl(fl) squawk(code) reportPush push(dir) reportTaxi qnh expect(rwy) giveWay(target,side) taxiHP(hp [+rwy, inter]) taxiStand(stand) via(tw) proceed(dest) tow(dest) holdShort(hp [+rwy]) holdPos contact(unit) leaveFreq acceptRwy(rwy)
- loc : follow(target) cross(rwy) behind(target) lineup(rwy,hp) lineupWait(rwy,hp) behindEnd rwy(rwy) ctoff cland ctouch wind wet wake number(n) report(pt) clearedTo(pt,via) joinDW(rwy) joinBase(rwy) continueApp goAround missed holdVisual(pt) svfrDep(via) svfrArr(via) leaveCtr translate(rwy) climb(fl) maintain2700 turnLeftTo(via) birds windshear glideUS intentions ident identSeen enterRwy(rwy,hp) rightTurnN flBelowTA(fl)
- info : traffic(target) reason(why) fullCs atisInfo rwysInUse metar

Valeurs de `pt` (report) : « vent arrière », base, finale, 4NM, ouverture, « avant SA », « en vue », « piste dégagée », prêt, ou un point VFR. `why` : traffic, wake, ifr, occupied, parallel.

## 7. Règles (`rules.js`)

Deux usages : **prédicats** (utilisés par l'automate pour décider) et **`check(sim, unit, a, items)`** (remarques sur un message émis).
- `takeoffBlockers(sim, a, rwy, startU)` → liste `{code, text, until?}` : occ (piste occupée), prevDep (départ précédent pas en bout de piste ni viré ; séparation réduite 25L/A3 entre deux monomoteurs VFR de jour en VMC, piste sèche), arr, lock (verrou 25R : IFR passé 4 NM ou autorisé ; approche à vue en base ; MVL), lock07 (VFR en base/finale 07R bloque les décollages 07L), linked (pistes liées MAIN–SEC et SEC–FATO), wake (turbulence de sillage, `wakeMin` avec cas « partie intermédiaire » : FATO = intermédiaire), seq (ordre de départ coordonné par le SOL via `seq`), catchup (rattrapage : même côté → clairance négociée avec l'APP ; SID divergents → attendre le virage), ifrSeq (premier IFR identifié et passé le bout de piste), svfr (règles VFR spécial : SA, sortie de CTR par 3200 ft, repère 18 NM), ctot (CTOT −5/+10).
- `lineupBlockers`, `crossBlockers`, `landBlockers`, `wakeWait`, `landingOrder`, `heavierAhead`, `etaThr`, `pushConflicts` (postes adjacents en V, T1/T2/T3/V1), `taxiConflicts` (face-à-face, trajectoires convergentes ; la cible peut être un point d'attente ou un nœud).
- Codes de `check` : order, freq, critical (parler pendant décollage/atterrissage/API), similar, readback, slot, sidQfu, r4088, sidPlan, coordFL, noFL, flMismatch, flTacit, noSq, copy, sqDup, sqRange, sqPlan, pushDir, push, pushNoClr, qnh, vfrSq, expect, hp, hpSol, hpRwy, qfu, closed, taxiFace/taxiCross, ctotLate, coordLoc, xferHold, xferEarly, noRwy, noWind, notReady, tko_* / lu_* / cr_* / ld_* (préfixe + code de blocage), wrongSide, vfrMain, noInter, condSight, noReason, lineup90, crossHold, wet, birds, ws, earlyLand, number, wakeCaution, ident, identNotif, svfrIn, svfrSA, svfr18, baseConflict, leaveEarly, noWindHelo, fatoOcc, climbCoord, earlyApp, apiCoord, identEarly, identCode, vehInfo. Le moteur ajoute : noReply, lateXfer, ctrExit (40 s hors CTR encore sur la fréquence), lateApp, noLand, face, rwyConflict, ctot, readback (erreur non relevée en 30 s) ; `strips.js` ajoute strip.
- `ruleOf(code)` donne le libellé de règle affiché au débriefing.

## 8. Contrôleur automatique (`auto.js`)

`decide(sim, unit)` renvoie des propositions triées par priorité, **sans rien modifier** : `{cs, items, why, prio, full?}` ou `{cs, phone: {kind, data}, why, prio}`. `run(sim, unit)` exécute la meilleure toutes les 2,5–4 s pour la position non jouée ; `exec` envoie (`transmit` ou `phone`) ; `markPhone` pose les drapeaux d'un appel (aussi utilisé quand le joueur téléphone).
- En tête : les entrées `sim.expect` actives (prio 7) — réponses de référence scriptées par le scénario.
- `sol()` : premier appel, mise en route (+ créneau), coordination de niveau, prêt à copier, clairance, correction de collationnement, repoussage, roulage (`hpDefault`, `viaDefault` selon la configuration et les taxiways fermés, priorité au premier roulant), coordination LOC et transfert au bon moment, arrivées (`standFor`, `standVia`), véhicules, tractage.
- `loc()` : hélicoptères (translation, décollage FATO), départs (traversée, alignement et décollage, alignement et attente avec raison, alignement conditionnel derrière une arrivée ou un départ, rattrapage → appel APP puis « modification de clairance », problème technique), `airborneDep()` (identification, transfert APP, BNIA, sortie de CTR), `loc2()` (arrivées IFR : numéro, 4 NM, atterrissage, « continuez », remise de gaz, API avec APP et CDT ; arrivées/transits VFR : code, clairance, VFR spécial, base ou vent arrière, numéro, mise en garde sillage, atterrissage ou toucher, traversée après dégagement, transfert SOL ; Costes ; AFIL), `climbFlows()` (montée VFR coordonnée ou refusée).
- **Cette même fonction fournit la réponse de référence du mode guidé** : toute amélioration de l'automate améliore la correction, et réciproquement une erreur de l'automate fausse la note.

## 9. Strips (`strips.js`)

Zones SOL : recu, att, mer (mise en route IFR), push, roul, bar (barrette piste). Zones LOC : recu, att, vol, circ, FATO, SEC, entre, MAIN, sous (les barrettes SEC/FATO disparaissent en VFR spécial). `expected(sim, a, unit)` calcule la zone attendue ; `monitor` remarque un strip mal placé plus de 25 s (ou range tout si `sim.assistStrips`). `a.strip = {unit, zone, order, printed, visible, c1..c4, coord: [{t, u (souligné), x (rayé)}], marks}`. Rendu DOM avec glisser-déposer natif.

## 10. Vues (`views.js`)

- `Field` : SVG en coordonnées (x = u, y = −v) → vue depuis la tour, sud en haut, est à gauche, comme les plans des livrets. Préréglages : field, apron, east, west, circuit. Zoom molette, déplacement à la souris. Les tailles de texte et de trait suivent le zoom via `data-fs` / `data-sw`.
- `Radar` (IRMA) : nord en haut (coordonnées est/nord), CTR, R4088 si active, axes de finale, repères 4 NM et 18 NM (en VFR spécial), pistes ; plots avec historique, vecteur vitesse, étiquette (indicatif si IFR corrélé, sinon code ; « APW » pour un 7000 dans la CTR ; 7600).

## 11. Interface (`ui.js`)

- Accueil : liste par livret, détail de la situation, choix position/mode, `start(scn, pos, mode)`.
- Boucle `requestAnimationFrame` : accumule le temps × vitesse, fait des `step(0.25)` + `Auto.run` pour l'autre position + `tick()` (étapes du livret, fin de situation, déclencheurs du mode guidé). Arrêtée si pause, si `guidedHold` est posé ou si un bandeau modal est ouvert.
- Barre de lecture (`#timeline`) : navigation arrière et avant dans toute la situation (`t0` → `end`) via curseur, boutons ±15 s / ±1 min ou flèches `←`/`→` (`Maj` : ±1 min). Le moteur utilise un PRNG déterministe (`sim.rand()`) et enregistre les actions du joueur (`UI.tl.actions`) ; le retour arrière rejoue depuis `t0` puis reconstruit vues, historique radar, journaux et strips (`syncUI`), tandis que l'avance au-delà de la progression atteinte simule l'intervalle en mode automatique (`sim._autoPlayer`, `autoRanges`).
- Mode guidé : `holdFor` sur (1) un appel pilote qui attend la position jouée, (2) une question téléphonique, (3) une proposition proactive nouvelle de `decide` (prio ≥ 3, ou appel ≥ 2), chacune une seule fois (`UI.seen`). Bandeau : Indice (le « why »), Voir la réponse (pré-remplit le compositeur), Laisser passer. À l'émission, `gradeRadio` compare aux blocs de référence (manquants, paramètres décisifs, en trop) et ajoute les remarques du moteur ; `gradePhone` et `answer` notent les appels et réponses.
- Compositeur : groupes de blocs, éditeur de paramètres (puces, codes libres suggérés par plage), réordonnancement, aperçu du texte et de l'ordre, Entrée pour émettre. Panneau téléphone : destinataire, type d'appel, texte modifiable.
- Journaux : Radio (autre fréquence grisée), Téléphone (boutons de réponse), Livret (étapes), Remarques. Débriefing : erreurs par règle, décisions à revoir, « À retenir ». Édition de strip au double-clic.

## 12. Écrire une situation (`scenarios.js`)

```js
S.push({
  id: 'L4-1', livret: 4, title: '…', sub: '…',
  position: 'LOC', positions: ['LOC', 'SOL'],          // positions jouables
  time: '13:59:50', end: '14:10:00',
  cfg: C({ atis: 'G', qnh: 1014 }),                     // C() complète les valeurs par défaut (25, VMC…)
  brief: '…', debrief: '…',
  steps: [{ t: '14:00:20', text: 'texte du livret affiché à cette heure' }],
  traffic: [ /* specs de mobiles */ ],
  events: [{ t: '14:00:00', do: 'glide', ok: false, onlyFor: 'LOC' }],
  expect: [{ t: '14:37:00', cs: 'HBEQB', why: '…', items: [{ k: 'traffic', target: 'AFR068' }, { k: 'wake' }], soft: true }]
});
```
- Spec de mobile, champs utiles : `cs rt lang type kind rules stand dest destName from fromName route sid sidPlan squawk appFL coordFL ctot call pushAt taxiAt fpl req{rwy,inter} start{hp, call, cross, node, side, ready} entry startNM pos inContact clearedTo clearedVia preContact startPh frac rwy visual mvl medevac wantsBase tdp tdpN tdpBefore divertAt divertSay exitPt seq perf{…} msg{initial, details, first{intent, text, details}, loc} rbErr{k, full, wrong, desc, fixSay, fixSayFr} techProblem{say, delay} readyDelay crossReadyDelay climbReq climbDeny similar similarFirst afil askCostes divertOnMetar orbitOnWake birdsGA silentVacate waitCfg rep4 air{pos|at, alt, identified} groundAt hdg freq0 clr{…} sidGiven svfr spawnT` ; véhicules : `at dest via unit0 callIntent rwyReq inspEndHP giveWayTo` ; tractage : `towTo`.
- Événements `do` : cfg (+`set`, `text`), note, phone, ask (`ask: [{l, say, ok, why, set:{cs, v, wpAlt}}]`), call (`cs, intent, text`), squawk, set, spawn (`spec`), glide, glideConfirm, r4088, birds/nobirds (`where{u,v}`), closeTwy/openTwy, radioFail/radioOk, end. `onlyFor` limite un événement à une position jouée.
- `expect` : à utiliser quand l'automate ne sait pas produire la bonne réponse (information de trafic, messages libres). Il est consommé par le premier message envoyé à cet avion dans les 10 s qui précèdent ou après `t`. `soft` : suggestion qui n'arrête pas le mode guidé.
- Séances `livret: 'S'` : les arrivées et transits sans `spawnT` apparaissent automatiquement 150 s (IFR) ou 70 s (VFR) avant leur appel.
- Après ajout : `node tools/run-scenarios.js <id> -v`, vérifier les heures obtenues par rapport au livret, puis l'absence de `[AW …]` et de remarques autres que strip.

## 13. Règles métier essentielles (pour juger si le comportement est juste)

- Zone SOL jusqu'aux points d'attente de la principale ; traversée de la 25R par le LOC. VFR au départ en 25L (« prévoyez piste 25 gauche »), hélicoptères en FATO.
- Transfert SOL→LOC avec coordination orale (régime de vol, intersection, + créneau, cat H/S, MEDEVAC, plan de vol VFR), départ A2 : après le travers de B2 ; intersection : au virage vers la bretelle ; G2 en 07 : après F2.
- Verrou 25R : IFR à 4 NM ou autorisé → plus d'alignement ni de traversée ; un IFR aligné au report 4 NM part en priorité.
- Pistes liées : 25R–25L, 25L–FATO ; 25R–FATO non liées mais séparées au titre du sillage.
- Sillage au départ (même direction) : derrière S → H 2 min, M/L 3 min (intermédiaire : 3 / 4) ; derrière H → M/L 2 min (3) ; derrière M → L 2 min (3). Compté depuis le lever des roues. Une API compte comme un départ (et comme un SID nord).
- Départs IFR successifs : sans rattrapage → premier identifié et en bout de piste ; rattrapage même côté → clairance négociée avec l'APP ; SID divergents → attendre le virage.
- R4088 active : ATN indisponible → DJL, prévenir l'APP. Repoussage face à l'est en 25, à l'ouest en 07, T1 toujours à l'ouest.
- VFR spécial (visibilité < 5 km ou plafond < 1500 ft ; possible si ≥ 1500 m et ≥ 600 ft) : piste principale seule, séparation stratégique par W, E, SA, sortie de CTR par 3200 ft et repère 18 NM.
- Approche à vue : intégration en base obligatoire. MVL 07L : ILS 25R puis ouverture à gauche vers la vent arrière main droite 07L ; aucun décollage piste 07 jusqu'au posé.

## 14. Pièges connus

- Ne pas modifier l'état dans `Auto.decide` (exception tolérée : drapeaux `*Asked` posés dans `exec`/`markPhone`). Les drapeaux d'avancement qui doivent valoir aussi pour le joueur sont posés dans `sim.apply` (copyAsked, amendAsked, omniOK, climbCbk, climbGiven, afilCbk, metarGiven…).
- `scn` est partagé entre parties : ne jamais le muter (le moteur copie `cfg` et `expect`).
- Un bloc doit avoir des `rb` de signature `(it, c)`.
- Un pilote en panne radio (`radioFail`) ne parle plus ; il répond par IDENT (`identFlash`).
- Les heures du livret sont des repères : les régler par `readyDelay`, `crossReadyDelay`, `startNM`, `call`, `spawn`, et vérifier avec le banc.

## 15. Conformité (RGPD, LCEN, droits) — à préserver

- **Aucune requête vers un tiers.** Polices, scripts et styles sont servis par le site (les polices Google Fonts ont été rapatriées dans `fonts/` : un chargement depuis Google transmettrait l'IP des visiteurs sans consentement). Ne jamais ajouter de CDN, de police distante, d'outil de statistiques, d'iframe ou d'image externe.
- **Content Security Policy** en `<meta>` sur chaque page : `default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'; …`. Conséquences : pas de `<script>` ni `<style>` en ligne, pas d'attribut `style="…"` dans du HTML injecté (passer par `element.style` ou des classes), pas de `fetch`. Toute nouvelle page doit reprendre le même en-tête (CSP, `referrer` `no-referrer`, `fonts.css`, `sim.css`).
- **Aucun stockage** : ni cookie, ni `localStorage`, ni `sessionStorage`, ni IndexedDB. C'est ce qui permet l'absence de bandeau de consentement. Si une sauvegarde de progression est un jour ajoutée, mettre à jour `confidentialite.html` avant (finalité, durée, effacement) ; le stockage local strictement nécessaire à une fonction demandée par l'utilisateur ne requiert pas de consentement mais doit être décrit.
- **Synthèse vocale** : uniquement les voix `localService` (le texte ne doit pas partir vers un service en ligne). La politique de confidentialité le promet.
- **Pages légales** : `mentions-legales.html` (éditeur non professionnel identifié par son compte GitHub, art. 6-III-2 LCEN ; hébergeur GitHub, Inc. ; avertissement « non officiel, sans lien avec un organisme officiel, pas pour un usage opérationnel » ; aérodrome et situations fictifs, procédure de retrait), `confidentialite.html`, `credits.html` (sources, polices et licences). Mettre à jour leur date quand on les modifie. Le pied de page de l'accueil y renvoie.
- **Droits de tiers** : ne nommer aucun organisme de formation ; le nom d'origine de l'aérodrome n'apparaît qu'en phraséologie (« Bastié ») ; ne recopier aucun passage de documents de formation ; réécrire. Ne jamais versionner de PDF.
- **Polices** : licence SIL OFL 1.1, les fichiers `fonts/OFL-*.txt` doivent rester à côté des woff2.

/* Scénarios : les situations des livrets ADI 1 à 9 (prolongées jusqu'à leur fin logique) et des séances de synthèse.
   Champs d'un mobile : voir sim.js (spawn/place). Étapes : texte du livret affiché au fil de l'eau ;
   « expect » fournit la réponse de référence quand l'automate ne la connaît pas (information de trafic, cas particuliers). */
(function () {
  const C = (o) => Object.assign({ qfu: '25', atis: 'C', qnh: 1017, wind: { dir: 260, spd: 10 }, met: 'VMC', vis: 10000, ceiling: 5000 }, o);
  const COSTES_G = 'METAR de Costes de 1400Z : vent 240° 4 nœuds, visibilité 7 kilomètres, nuages épars 2000 pieds, température 12, point de rosée 9, QNH 1014';

  const S = [];

  /* ================= LIVRET 1 · SOL ================= */
  S.push({
    id: 'L1-1', livret: 1, title: 'Départ VFR seul', sub: 'Méthode SOL : intégration, identification, détection, résolution, suivi',
    position: 'SOL', positions: ['SOL', 'LOC'], time: '08:59:45', end: '09:09:00', cfg: C(),
    brief: 'Pistes 25 en service (25R, 25L, FATO 25), ATIS C, QNH 1017, vent 260° 10 kt. Aucun trafic en compte. Un VFR va t’appeler depuis le parking.',
    steps: [
      { t: '09:00:00', text: 'FGCMP appelle. Aucune information sur lui sur l’IHM : premier contact, prends un strip vierge et réponds « j’écoute ».' },
      { t: '09:00:20', text: 'Intégration : remplis le strip, vérifie la lettre ATIS. Il demande B3 : ta zone s’arrête au point d’attente B2 (la traversée de la 25R est au LOC). Le taxiway logique de sortie est C1.' },
      { t: '09:01:00', text: 'Résolution : code transpondeur (7010 à 7015), QNH, « prévoyez piste 25 gauche », roulage B2 intersection via C1. Départ d’une bretelle intermédiaire : coordonne le LOC dès le début du roulage (« VFR, DR400, roulage pour B2 »).' },
      { t: '09:03:00', text: 'Suivi : le transfert d’un départ intermédiaire se fait quand l’avion amorce son virage vers la bretelle. Coordination orale au LOC (régime de vol + intersection, plan de vol éventuel) avant « maintenez avant point d’attente B2, contactez Bastié Tour 120.455 ».' }
    ],
    traffic: [
      { cs: 'FGCMP', type: 'DR40', kind: 'dep', rules: 'VFR', stand: 'X2', dest: 'LFLC', destName: 'Clermont-Ferrand', route: ['WA', 'W'], req: { rwy: '25L', inter: 'B3' }, call: '09:00:00' }
    ],
    debrief: 'Points clés : zone SOL limitée aux points d’attente de la piste principale, codes VFR SOL 7010–7015, « prévoyez piste 25 gauche », coordination LOC dès le roulage pour une intersection, transfert au virage vers la bretelle.'
  });

  S.push({
    id: 'L1-2', livret: 1, title: 'Départ IFR régulé', sub: 'Mise en route, créneau, coordination de niveau, clairance, repoussage',
    position: 'SOL', positions: ['SOL', 'LOC'], time: '09:04:50', end: '09:16:00', cfg: C(),
    brief: 'TAP1042 (A320, poste V4) va demander la mise en route pour Lisbonne. Son plan de vol prévoit le SID MEN 1R et un créneau (CTOT 09:10).',
    steps: [
      { t: '09:05:00', text: 'Vol régulé : départ entre CTOT-5 et CTOT+10. Le créneau doit être rappelé à la mise en route et collationné.' },
      { t: '09:05:40', text: 'En 25R, un seul SID se coordonne avec l’Approche : MEN 1R. Téléphone à l’APP pour obtenir le niveau initial, puis vérifie que l’équipage est prêt à copier.' },
      { t: '09:08:00', text: 'Clairance : SID, niveau coordonné, transpondeur. Confirme l’exactitude du collationnement (« correct ») et demande de rappeler prêt au repoussage (postes V et T).' },
      { t: '09:09:00', text: 'Repoussage : face à l’est en 25R (face à l’ouest en 07L ; T1 toujours face à l’ouest). Vérifie qu’aucun trafic ne roule derrière.' },
      { t: '09:11:00', text: 'Roulage A2 via D1. Transfert au LOC au travers de B2, avec coordination orale : IFR et créneau !' }
    ],
    traffic: [
      { cs: 'TAP1042', rt: 'Air Portugal 1042', lang: 'en', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V4', dest: 'LPPT', destName: 'Lisbon', sid: 'MEN 1R', sidPlan: 'MEN 1R', squawk: '3205', appFL: 80, ctot: '09:10', call: '09:05:00', pushAt: '09:09:00', taxiAt: '09:11:00' }
    ],
    debrief: 'Points clés : créneau collationné et souligné, coordination de niveau pour MEN 1R uniquement, « êtes-vous prêt à copier », « correct » après collationnement, repoussage face à l’est, transfert avec mention IFR + créneau.'
  });

  S.push({
    id: 'L1-3', livret: 1, title: 'R4088 active et conflit au sol', sub: 'Changement de SID, intersection B2, priorité au premier roulant',
    position: 'SOL', positions: ['SOL', 'LOC'], time: '09:19:50', end: '09:32:00', cfg: C({ r4088: true }),
    brief: 'La zone R4088 est active (IHM + Chef de Tour) : le SID ATN n’est plus disponible, on donne DJL et on prévient l’Approche. Aucun trafic en compte pour l’instant.',
    steps: [
      { t: '09:20:00', text: 'CTM3315 (Transall, W2) demande la mise en route. Son plan prévoit ATN 1W : écris DJL 1W en case coordination et préviens l’APP (avant ou après la clairance).' },
      { t: '09:23:00', text: 'CTM3315 demande B2. Départ intermédiaire : coordonne le LOC dès le début du roulage (« départ IFR, roulage pour B2 »).' },
      { t: '09:24:00', text: 'HBVXN (C172, X4, plan de vol VFR) demande à rouler. Son cheminement croise celui du Transall qui roule déjà : priorité au premier, « give way to a Transall coming from your right ». Le strip du Transall se place au-dessus.' },
      { t: '09:26:00', text: 'Transferts : CTM3315 sur B2 (« Transall IFR sur B2 ») puis H-XN sur A2 en signalant le plan de vol VFR (BNIA).' }
    ],
    traffic: [
      { cs: 'CTM3315', type: 'C160', kind: 'dep', rules: 'IFR', stand: 'W2', dest: 'LFPV', destName: 'Villacoublay', sid: 'ATN 1W', sidPlan: 'ATN 1W', squawk: '3212', req: { rwy: '25R', inter: 'B2' }, call: '09:20:00', taxiAt: '09:23:00' },
      { cs: 'HBVXN', lang: 'en', type: 'C172', kind: 'dep', rules: 'VFR', fpl: true, stand: 'X4', dest: 'LSZH', destName: 'Zurich', route: ['EA', 'E'], call: '09:24:10', msg: { first: { intent: 'taxiReq', details: true, text: 'Bastié Ground, HBVXN, C172, stand X4, VFR with flight plan to Zurich via EA, E, 2700 feet QNH, information C, request taxi' } } }
    ],
    events: [{ t: '09:20:00', do: 'phone', from: 'CDT', text: 'Chef de Tour : la R4088 est active, l’ATN n’est plus disponible.' }],
    debrief: 'Points clés : DJL à la place d’ATN quand la R4088 est active, notification APP, coordination LOC pour l’intersection B2, priorité au premier roulant avec côté d’arrivée, strip prioritaire au-dessus.'
  });

  S.push({
    id: 'L1-4', livret: 1, title: 'Véhicules', sub: 'Procéder, information de trafic réciproque',
    position: 'SOL', positions: ['SOL'], time: '09:31:50', end: '09:37:00', cfg: C(),
    brief: 'Aucun trafic en compte. Deux véhicules vont t’appeler presque en même temps.',
    steps: [
      { t: '09:32:00', text: 'Pour chaque véhicule : un strip (indicatif, départ, arrivée). On dit « procédez », pas « roulez ».' },
      { t: '09:32:20', text: 'Les deux trajectoires se croisent : entre véhicules, pas besoin de priorité, une information de trafic réciproque suffit.' }
    ],
    traffic: [
      { cs: 'MAINT', rt: 'Véhicule maintenance', kind: 'veh', type: 'VEH', at: 'TWR', dest: 'GLIDE', via: ['C1'], call: '09:32:00', msg: { initial: 'Bastié Sol, Véhicule maintenance, bonjour, au pied de la Tour, demande à procéder jusqu’au Glide via C1' } },
      { cs: 'SECU1', rt: 'Sécu 1', kind: 'veh', type: 'VEH', at: 'SSLIA', dest: 'TWR', call: '09:32:08', msg: { initial: 'Bastié Sol, Sécu 1, bonjour, demande à procéder du SSLIA jusqu’au pied de la Tour via les parkings' } }
    ],
    debrief: 'Points clés : « procédez », information de trafic réciproque entre véhicules, strips au milieu de la zone de roulage puis en attente au retour.'
  });

  /* ================= LIVRET 2 · LOC départs ================= */
  S.push({
    id: 'L2-1', livret: 2, title: 'Départ VFR seul puis IFR en 25R', sub: 'Traversée, pistes liées, BNIA, identification, transferts',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '09:05:45', end: '09:21:00', cfg: C(),
    brief: 'Tu es Bastié Tour 120.455. Le SOL te transfère FGCMP (VFR avec plan de vol) sur B2 : il doit traverser la 25R pour décoller de la 25L.',
    steps: [
      { t: '09:06:00', text: 'Strip sous la barrette 25R. Détection pour la traversée : rien sur la 25R, rien à moins de 4 NM en finale. La 25R est verrouillée dès qu’un IFR passe 4 NM ou est autorisé à atterrir.' },
      { t: '09:08:00', text: '« Piste dégagée » : vérifie visuellement, strip entre les barrettes 25R et 25L. Fais-le rappeler prêt.' },
      { t: '09:12:00', text: '25R et 25L sont liées (200 m), 25L et FATO aussi (130 m). Attends l’annonce « prêt » avant d’autoriser l’alignement. Après le décollage : heure en case 3, appel au BNIA (plan de vol VFR).' },
      { t: '09:15:00', text: 'F-RU (IFR, A2) est prêt alors que F-MP vient de décoller de la 25L : décollage 25R possible seulement quand le VFR a passé le travers de l’extrémité 25R ou viré vers le sud. Seul l’alignement est possible, avec la raison du délai.' },
      { t: '09:16:00', text: 'Le code de F-MP s’affiche : « identifié, rappelez W ». Pour F-RU : identifié dès l’étiquette (corrélation), puis transfert APP 136.080 avant 3200 ft.' },
      { t: '09:18:00', text: 'F-MP à W : transpondeur 7000, quittez l’espace contrôlé, information de vol sur Bastié Info 135.205. Heure de dernier contact en case 4.' }
    ],
    traffic: [
      { cs: 'FGCMP', type: 'DR40', kind: 'dep', rules: 'VFR', fpl: true, stand: 'X2', dest: 'LFLC', destName: 'Clermont-Ferrand', route: ['WA', 'W'], squawk: '7010', start: { hp: 'B2', call: '09:06:00', cross: true }, crossReadyDelay: 200 },
      { cs: 'FHBRU', type: 'BE20', kind: 'dep', rules: 'IFR', stand: 'Z1', dest: 'LFPN', destName: 'Toussus', sid: 'KELUK 1W', squawk: '3215', start: { hp: 'A2', call: '09:15:00' } }
    ],
    events: [
      { t: '09:05:50', do: 'phone', from: 'SOL', text: 'SOL : F-MP, VFR sur B2, avec plan de vol.', onlyFor: 'LOC' },
      { t: '09:14:50', do: 'phone', from: 'SOL', text: 'SOL : F-RU, IFR sur A2.', onlyFor: 'LOC' }
    ],
    debrief: 'Points clés : traversée avec limite B3, pistes liées 25R/25L, attente de l’annonce « prêt », alignement et attente avec raison, BNIA pour un VFR avec plan de vol, identification avant transfert APP, sortie de CTR à W (pas à WA : classe D).'
  });

  S.push({
    id: 'L2-2', livret: 2, title: 'Départ hélicoptère FATO 25', sub: 'Translation, vent obligatoire, codes 7016/7017',
    position: 'LOC', positions: ['LOC'], time: '09:24:50', end: '09:39:00', cfg: C(),
    brief: 'Un hélicoptère au poste S1 va t’appeler. Les postes S sont auto-gérés ; la FATO n’a pas de point d’attente : elle est occupée dès le début de la translation.',
    steps: [
      { t: '09:25:20', text: 'Codes hélicoptères : 7016 et 7017. Le vent est obligatoire dès la clairance de translation (le pilote réduit sa translation au minimum).' },
      { t: '09:30:00', text: 'Avant le décollage FATO : pas de mouvement sur la 25L (liée) ni sur la 25R, pas de conflit dans la CTR.' },
      { t: '09:32:00', text: 'Étiquette affichée : « identifié, rappelez W ». À W : 7000, quittez l’espace contrôlé, Bastié Info 135.205 ; raye le code attribué.' }
    ],
    traffic: [
      { cs: 'FGLJC', type: 'R44', kind: 'dep', rules: 'VFR', stand: 'S1', dest: 'LFPL', destName: 'Lognes', route: ['WA', 'W'], call: '09:25:00', readyDelay: 150 }
    ],
    debrief: 'Points clés : « translatez FATO 25, alignez-vous et attendez, vent…, rappelez prêt », codes 7016/7017, strip sur la barrette FATO puis au-dessus quand l’hélico a survolé l’extrémité.'
  });

  S.push({
    id: 'L2-3', livret: 2, title: 'Hélicoptère FATO et IFR en B2', sub: 'FATO et 25R indépendantes hors sillage, information de trafic',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '09:39:50', end: '09:50:00', cfg: C(),
    brief: 'FHARY (R44, S2) va demander sa translation. Ensuite le SOL te passera un Beech 200 IFR sur B2.',
    steps: [
      { t: '09:42:00', text: 'FATO 25 et 25R ne sont pas liées (330 m) : décollages simultanés possibles hors turbulence de sillage. Deux catégories L : pas de sillage, mais une information de trafic à F-OA.' },
      { t: '09:44:00', text: 'Évite de transmettre pendant le décollage. F-RY : « identifié, trafic Beech 200 au départ de la 25R vers le sud, rappelez W ».' }
    ],
    traffic: [
      { cs: 'FHARY', type: 'R44', kind: 'dep', rules: 'VFR', stand: 'S2', dest: 'LFPN', destName: 'Toussus-le-Noble', route: ['WA', 'W'], call: '09:40:00', readyDelay: 40 },
      { cs: 'FGHOA', type: 'BE20', kind: 'dep', rules: 'IFR', stand: 'Z2', dest: 'LFML', destName: 'Marseille', sid: 'MTL 1W', squawk: '3216', start: { hp: 'B2', call: '09:43:20' } }
    ],
    events: [{ t: '09:43:00', do: 'phone', from: 'SOL', text: 'SOL : j’ai pour toi un Beech 200 en IFR sur B2.', onlyFor: 'LOC' }],
    debrief: 'Points clés : FATO et piste principale indépendantes hors sillage, information de trafic entre deux départs simultanés, pas de message pendant le décollage.'
  });

  /* ================= LIVRET 3 · turbulence de sillage au départ ================= */
  const L3 = C({ atis: 'E', qnh: 1015 });
  S.push({
    id: 'L3-1', livret: 3, title: 'A320 en 25R puis hélicoptère FATO', sub: 'Seuil FATO décalé = partie intermédiaire : 3 minutes',
    position: 'LOC', positions: ['LOC'], time: '11:29:50', end: '11:40:00', cfg: L3,
    brief: 'Rappel : S = A380, H ≥ 136 t, M entre 7 et 136 t, L ≤ 7 t. Pistes et FATO à moins de 760 m : séparations augmentées au titre du sillage entre départs. Une remise de gaz est assimilée à un départ.',
    steps: [
      { t: '11:30:00', text: 'Dragon 69 (EC145, Protection Civile) demande sa translation de S2 à la FATO 25.' },
      { t: '11:31:00', text: 'AFR7643 (A320, cat M) est prêt en A2. Dragon 69 ne s’est pas encore annoncé prêt.' },
      { t: '11:32:05', text: 'Dragon 69 est prêt alors que l’A320 lève les roues. Le seuil FATO est décalé : départ depuis une partie intermédiaire. L derrière M : 3 minutes. Note l’heure de rotation + 3 min en case 1.' },
      { t: '11:33:30', text: 'L’A320 a franchi l’extrémité et est identifié : transfert APP.' }
    ],
    traffic: [
      { cs: 'DRAGON69', rt: 'Dragon 69', type: 'EC45', kind: 'dep', rules: 'VFR', stand: 'S2', dest: 'ZZZZ', destName: 'ouest des installations', route: ['WA', 'W'], call: '11:30:00', readyDelay: 85, msg: { first: { intent: 'translateReq', details: true, text: 'Bastié Tour, Dragon 69, EC145, vol dans l’ouest des installations via WA, W, 2700 pieds QNH, information E, demande de translation de poste S2 à FATO 25' } } },
      { cs: 'AFR7643', rt: 'Air France 7643', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V3', dest: 'LFPO', destName: 'Orly', sid: 'KELUK 1W', squawk: '3220', start: { hp: 'A2', call: '11:31:00' } }
    ],
    events: [{ t: '11:30:50', do: 'phone', from: 'SOL', text: 'SOL : j’ai pour toi un A320 IFR en A2.' }],
    debrief: 'Le livret le souligne : faire attendre 3 minutes un hélico aligné sur la FATO n’est pas opérationnel. Mieux valait le faire partir avant l’A320, ou temporiser sa translation.'
  });

  S.push({
    id: 'L3-2', livret: 3, title: 'A380 en 25R puis PA28 en 25L', sub: 'S puis L, même seuil : 3 minutes · 90 secondes d’alignement maximum',
    position: 'LOC', positions: ['LOC'], time: '11:39:50', end: '11:50:00', cfg: L3,
    brief: 'Le SOL te coordonne un PA28 VFR sur A2 qui doit traverser.',
    steps: [
      { t: '11:42:00', text: 'QFA35 (A380, Super) est prêt en A2.' },
      { t: '11:44:20', text: 'F-ZY est prêt alors que l’A380 lève les roues : 3 minutes pour décoller de la 25L. Fais-le maintenir avant A3 ; il est recommandé de ne pas occuper la piste plus de 90 s avant le décollage.' },
      { t: '11:46:20', text: 'Deux minutes ont passé : « alignez-vous et attendez piste 25L, intersection A3, cause turbulence de sillage ».' }
    ],
    traffic: [
      { cs: 'FONZY', type: 'PA28', kind: 'dep', rules: 'VFR', stand: 'X3', dest: 'LFBO', destName: 'Toulouse', route: ['WA', 'W'], squawk: '7011', start: { hp: 'A2', call: '11:40:00', cross: true }, crossReadyDelay: 200 },
      { cs: 'QFA35', rt: 'Qantas 35', lang: 'en', type: 'A388', kind: 'dep', rules: 'IFR', stand: 'T2', dest: 'YSSY', destName: 'Sydney', sid: 'MEN 1R', squawk: '3221', start: { hp: 'A2', call: '11:42:00' } }
    ],
    events: [{ t: '11:39:55', do: 'phone', from: 'SOL', text: 'SOL : j’ai pour toi un PA28 VFR sur A2.' }, { t: '11:41:50', do: 'phone', from: 'SOL', text: 'SOL : QFA35, SUPER, IFR sur A2 pour toi.' }],
    debrief: 'La turbulence commence au lever des roues : c’est cette heure qu’on note.'
  });

  S.push({
    id: 'L3-3', livret: 3, title: 'NH90 FATO puis C172 en 25L', sub: 'M puis L, le leader part plus loin : 2 minutes',
    position: 'LOC', positions: ['LOC'], time: '11:49:50', end: '12:00:00', cfg: L3,
    brief: 'FZWTO, NH90 (catégorie M) avec plan de vol VFR vers Marseille, va demander sa translation.',
    steps: [
      { t: '11:52:00', text: 'Le SOL te coordonne un C172 VFR sur A2 qui demande la traversée.' },
      { t: '11:55:00', text: 'F-XH est prêt une minute après le décollage du NH90 (M) : 2 minutes de séparation. Alignement et attente « cause turbulence de sillage ».' },
      { t: '11:56:30', text: 'N’oublie pas l’activation du plan de vol de F-TO auprès du BNIA.' }
    ],
    traffic: [
      { cs: 'FZWTO', type: 'NH90', kind: 'dep', rules: 'VFR', fpl: true, stand: 'S3', dest: 'LFML', destName: 'Marseille', route: ['EA', 'E'], call: '11:50:00', readyDelay: 60 },
      { cs: 'FBNXH', type: 'C172', kind: 'dep', rules: 'VFR', stand: 'X1', dest: 'LFLB', destName: 'Chambéry', route: ['WA', 'W'], squawk: '7012', start: { hp: 'A2', call: '11:52:00', cross: true }, crossReadyDelay: 140 }
    ],
    events: [{ t: '11:51:55', do: 'phone', from: 'SOL', text: 'SOL : VFR, C172, pour toi sur A2.' }],
    debrief: 'Si F-XH ne répond pas en sortie de CTR, il a peut-être quitté la fréquence : appelle Bastié Info.'
  });

  S.push({
    id: 'L3-4', livret: 3, title: 'Exercices de sillage', sub: 'Quatre couples de départs : S/H, S/L, H/L, M/L',
    position: 'LOC', positions: ['LOC'], time: '12:01:00', end: '12:37:00', cfg: L3,
    brief: 'Quatre situations s’enchaînent. À chaque fois, calcule l’heure de décollage possible du second et note-la en case 1.',
    steps: [
      { t: '12:01:30', text: 'AFR125 (A380) prêt en A2, puis BAW068 (B747, heavy). H derrière S : 2 minutes.' },
      { t: '12:10:00', text: 'F-VV (TB20) demande la traversée en B2, puis CCA931 (A380) prêt en A2. Ordonne tes messages : décollage de l’A380 dès que F-VV a dégagé, puis « F-VV, rappelez prêt ». L derrière S depuis une intersection (B3) : 4 minutes.' },
      { t: '12:20:00', text: 'F-OH (PA28) traverse en B2, DAL464 (B747) prêt en A2. L derrière H depuis une intersection : 3 minutes.' },
      { t: '12:30:00', text: 'F-QP (DR400) traverse en A2, AFR7835 (A320) part de B2. L derrière M, F-QP part du seuil, le leader plus loin : 2 minutes.' }
    ],
    traffic: [
      { cs: 'AFR125', rt: 'Air France 125', type: 'A388', kind: 'dep', rules: 'IFR', stand: 'T3', sid: 'MEN 1R', squawk: '3222', start: { hp: 'A2', call: '12:01:30' } },
      { cs: 'BAW068', rt: 'Speedbird 068', lang: 'en', type: 'B744', kind: 'dep', rules: 'IFR', stand: 'T1', sid: 'KELUK 1W', squawk: '3223', start: { hp: 'A2', node: 'JA', call: '12:03:00' } },
      { cs: 'FGEVV', type: 'TB20', kind: 'dep', rules: 'VFR', stand: 'Y2', route: ['WA', 'W'], squawk: '7013', start: { hp: 'B2', call: '12:10:00', cross: true }, crossReadyDelay: 400 },
      { cs: 'CCA931', rt: 'Air China 931', lang: 'en', type: 'A388', kind: 'dep', rules: 'IFR', stand: 'T2', sid: 'KELUK 1W', squawk: '3224', start: { hp: 'A2', call: '12:10:20' } },
      { cs: 'FBUOH', type: 'PA28', kind: 'dep', rules: 'VFR', stand: 'Y3', route: ['WA', 'W'], squawk: '7014', start: { hp: 'B2', call: '12:20:00', cross: true }, crossReadyDelay: 300 },
      { cs: 'DAL464', rt: 'Delta 464', lang: 'en', type: 'B744', kind: 'dep', rules: 'IFR', stand: 'T1', sid: 'MEN 1R', squawk: '3225', start: { hp: 'A2', call: '12:20:20' } },
      { cs: 'FGFQP', type: 'DR40', kind: 'dep', rules: 'VFR', stand: 'X2', route: ['WA', 'W'], squawk: '7015', start: { hp: 'A2', node: 'JA', call: '12:30:00', cross: true }, crossReadyDelay: 150 },
      { cs: 'AFR7835', rt: 'Air France 7835', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V4', sid: 'KELUK 1W', squawk: '3226', start: { hp: 'B2', call: '12:30:20' } }
    ],
    events: [
      { t: '12:01:20', do: 'phone', from: 'SOL', text: 'SOL : j’ai pour toi un IFR Super (A380) sur A2.' },
      { t: '12:02:50', do: 'phone', from: 'SOL', text: 'SOL : IFR, gros porteur, B747 pour toi sur A2.' },
      { t: '12:09:50', do: 'phone', from: 'SOL', text: 'SOL : VFR TB20 pour toi sur B2 et IFR Super sur A2.' },
      { t: '12:19:50', do: 'phone', from: 'SOL', text: 'SOL : VFR (PA28) pour toi sur B2 et IFR gros porteur (B747) sur A2.' },
      { t: '12:29:50', do: 'phone', from: 'SOL', text: 'SOL : un VFR (DR400) pour toi sur A2 et un IFR (A320) sur B2.' }
    ],
    debrief: 'Tableau à retenir (départs, même direction) : derrière S → H 2 min, M/L 3 min (intermédiaire : H 3, M/L 4). Derrière H → M/L 2 min (intermédiaire 3). Derrière M → L 2 min (intermédiaire 3).'
  });

  /* ================= LIVRET 4 · arrivées et transits ================= */
  const L4 = C({ atis: 'G', qnh: 1014, costes: COSTES_G });
  S.push({
    id: 'L4-1', livret: 4, title: 'Arrivée VFR seule et approche semi-directe', sub: 'Code 7001–7007, identification, clairance jusqu’à EA, entrée base',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '13:59:50', end: '14:10:00', cfg: L4,
    brief: 'Une arrivée VFR avec plan de vol va t’appeler à l’est.',
    steps: [
      { t: '14:00:20', text: 'Codes 7001 à 7007 pour les arrivées et transits VFR. Dès que le code s’affiche : « identifié, autorisé jusqu’à EA via E, 2700 pieds QNH 1014, rappelez EA ».' },
      { t: '14:04:00', text: 'À EA, il demande la base 25L. Pour accepter, il doit pouvoir s’intégrer sans gêner le trafic déjà dans le circuit ou y entrant avant lui. Seul trafic : accepté, « numéro 1 ».' }
    ],
    traffic: [
      { cs: 'FGHUP', type: 'C172', kind: 'arr', rules: 'VFR', fpl: true, from: 'LSGS', fromName: 'Sion', entry: 'E', startNM: 6, call: '14:00:00', wantsBase: true, estim: '14h05' }
    ],
    debrief: 'Pas d’appel BNIA pour une arrivée avec plan de vol à Lorvane : le service d’alerte reste chez les contrôleurs.'
  });

  S.push({
    id: 'L4-2', livret: 4, title: 'Météo de Costes et déroutement', sub: 'Service d’information de vol, sortie de CTR d’une arrivée',
    position: 'LOC', positions: ['LOC'], time: '14:09:50', end: '14:18:00', cfg: L4,
    brief: 'Un DR400 de Chambéry vers Lorvane va te demander la dernière météo de Costes.',
    steps: [
      { t: '14:10:10', text: 'Code transpondeur, « je vous rappelle ». Pour la météo : téléphone à Costes ou METAR de l’IHM, puis « êtes-vous prêt à copier » et retransmission.' },
      { t: '14:12:00', text: 'Identifie-le et autorise-le : E, EA, 2700 pieds QNH 1014. Un point de report n’est pas obligatoire mais fortement conseillé.' },
      { t: '14:15:00', text: 'Il se déroute vers Costes en passant E : 7000, quittez la fréquence, Bastié Info 135.205. Avec un plan de vol, il faudrait prévenir le BNIA (terrain de déroutement + estimée).' }
    ],
    traffic: [
      { cs: 'HBEQB', type: 'DR40', kind: 'arr', rules: 'VFR', from: 'LFLB', fromName: 'Chambéry', entry: 'E', startNM: 6, call: '14:10:00', divertAt: 'E', divertSay: 'H-QB, passe E, 2700 pieds QNH, je me déroute à Costes', msg: { first: { intent: 'arrDetails', details: true, text: 'Bastié Tour, HBEQB, DR400, vol VFR de LFLB à ZZZZ, demande la dernière météo de Costes' } } }
    ],
    debrief: 'La retransmission d’une météo est du service d’information de vol : elle passe après les actions de contrôle.'
  });

  S.push({
    id: 'L4-3', livret: 4, title: 'Arrivée IFR seule', sub: 'Numéro d’ordre, report 4 NM, verrou de piste',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '14:19:50', end: '14:30:00', cfg: L4,
    brief: 'L’Approche te transfère AFR7644 établi sur le localizer 25R.',
    steps: [
      { t: '14:20:00', text: 'Numéro d’ordre (pistes liées : les arrivées VFR comptent aussi), report 4 NM. Une clairance avant 4 NM est possible mais peu opportune : elle verrouille la 25R.' },
      { t: '14:22:30', text: 'Au report 4 NM : la 25R est verrouillée. Vérifie la 25R, la 25L et la FATO avant la clairance d’atterrissage.' },
      { t: '14:24:00', text: 'Après le dégagement : « maintenez position, contactez Bastié Sol 121.830 ».' }
    ],
    traffic: [
      { cs: 'AFR7644', rt: 'Air France 7644', type: 'A320', kind: 'arr', rules: 'IFR', from: 'LFPO', fromName: 'Orly', startNM: 7.5, call: '14:20:00' }
    ],
    debrief: 'Verrou 25R : IFR passé 4 NM ou autorisé à atterrir → plus d’alignement ni de traversée. Si un IFR est aligné au moment du report 4 NM, priorité à son décollage.'
  });

  S.push({
    id: 'L4-4', livret: 4, title: 'Deux, puis trois arrivées VFR', sub: 'Semi-directe acceptée puis refusée, dégagements de la piste secondaire',
    position: 'LOC', positions: ['LOC'], time: '14:31:20', end: '14:42:00', cfg: L4,
    brief: 'D-AB (PA27, 7001) et F-IM (TB20, 7002) sont identifiés et doivent rappeler EA et WA. Vitesses similaires.',
    steps: [
      { t: '14:32:00', text: 'D-AB à EA demande la base 25L : il s’intégrera devant F-IM sans le gêner. Accordé, « numéro 1 ».' },
      { t: '14:33:40', text: 'OOARD (TB10) avec plan de vol depuis le Luxembourg arrive par E : code, identification, clairance E-EA.' },
      { t: '14:35:00', text: 'O-RD demande la base à EA alors que F-IM approche du début de vent arrière : ils se retrouveraient ensemble en base. Refus motivé avec information de trafic, entrée en vent arrière.' },
      { t: '14:36:00', text: 'Surveille les dégagements de la 25L : maintiens les arrivées avant la piste principale s’il y a des mouvements, et ne fais traverser que si l’IFR est à plus de 4 NM.' }
    ],
    traffic: [
      { cs: 'DFMAB', lang: 'en', type: 'PA27', kind: 'arr', rules: 'VFR', from: 'LFLB', entry: 'E', pos: 'E', inContact: true, clearedTo: 'EA', squawk: '7001', wantsBase: true },
      { cs: 'FBTIM', type: 'TB20', kind: 'arr', rules: 'VFR', from: 'LFBO', entry: 'W', pos: 'W', inContact: true, clearedTo: 'WA', squawk: '7002' },
      { cs: 'OOARD', lang: 'en', type: 'TB10', kind: 'arr', rules: 'VFR', fpl: true, from: 'ELLX', fromName: 'Luxembourg', entry: 'E', startNM: 1.5, call: '14:33:40', wantsBase: true, msg: { first: { intent: 'arrDetails', details: true, text: 'Bastié, good morning, OOARD, TB10, VFR with flight plan, from Luxembourg, approaching E, 2700 feet, information G, for landing' } } }
    ],
    debrief: 'Quand D-AB est posé, réactualise le numéro d’ordre des autres.'
  });

  S.push({
    id: 'L4-5', livret: 4, title: 'IFR en 25R et VFR en vent arrière 25L', sub: 'Information de trafic et mise en garde turbulence de sillage',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '14:39:50', end: '14:48:00', cfg: L4,
    brief: 'G-TP (PA28) vient de passer WA et doit rappeler en vent arrière main gauche 25L. Un A320 va t’appeler en finale ILS.',
    steps: [
      { t: '14:40:00', text: 'AZA7278 sera le premier à se poser : numéro 1, report 4 NM.' },
      { t: '14:41:00', text: 'G-TP en vent arrière : information de trafic sur l’A320 en finale de la piste parallèle, « rappelez en vue ». Les VFR assurent eux-mêmes leur séparation de sillage, mais encore faut-il les mettre en garde : « numéro 2, attention turbulence de sillage, rappelez finale ».' }
    ],
    traffic: [
      { cs: 'GBNTP', lang: 'en', type: 'PA28', kind: 'arr', rules: 'VFR', from: 'LFBD', startPh: 'dw', frac: 0.02, rwy: '25L', squawk: '7002' },
      { cs: 'AZA7278', rt: 'Alitalia 7278', lang: 'en', type: 'A320', kind: 'arr', rules: 'IFR', from: 'LIRF', startNM: 7, call: '14:40:00', msg: { first: { intent: 'estab', text: 'Bastié Tower, good afternoon, Alitalia 7278, ILS final 25R' } } }
    ],
    events: [{ t: '14:41:00', do: 'call', cs: 'GBNTP', intent: 'reportDW', text: 'Bastié Tower, G-TP, left hand downwind runway 25L' }],
    debrief: 'Le report visuel du VFR sur l’A320 garantit qu’il peut s’en séparer (3 minutes ou trajectoire au-dessus de celle de l’A320).'
  });

  S.push({
    id: 'L4-6', livret: 4, title: 'Transit VFR', sub: 'Itinéraire obligatoire à 2700 ft, reports à la demande',
    position: 'LOC', positions: ['LOC'], time: '14:49:50', end: '15:00:00', cfg: L4,
    brief: 'Un DR400 en transit va t’appeler à l’ouest.',
    steps: [{ t: '14:51:00', text: 'L’itinéraire de transit à 2700 pieds est obligatoire ; les reports W, WA, EA ne sont demandés que si nécessaire.' }],
    traffic: [
      { cs: 'FGFJA', type: 'DR40', kind: 'tran', rules: 'VFR', fpl: true, from: 'LFLC', fromName: 'Clermont-Ferrand', dest: 'LSGG', destName: 'Genève', entry: 'W', startNM: 3, route: ['W', 'WA', 'EA', 'E'], exitPt: 'E', call: '14:50:00', estim: '14h52' }
    ]
  });

  S.push({
    id: 'L4-7', livret: 4, title: 'Intrusion sans contact radio', sub: 'APW, appels à l’aveugle, SIV, Chef de Tour',
    position: 'LOC', positions: ['LOC'], time: '14:59:50', end: '15:09:00', cfg: L4,
    brief: 'Aucun trafic en compte. Un plot VFR 7000 se rapproche de la CTR par l’ouest.',
    steps: [
      { t: '15:00:10', text: 'Essaie d’établir le contact : « aéronef dans l’ouest de la CTR, Bastié Tour, me recevez-vous ? », puis « si vous me recevez, transpondeur IDENT ». En français et en anglais.' },
      { t: '15:02:00', text: 'Il entre dans la CTR : APW en rouge. Tu peux demander au SIV s’il est en contact avec lui.' },
      { t: '15:03:00', text: 'Son code passe à 7020 : il est chez Bastié Info.' },
      { t: '15:05:00', text: 'Rends compte au Chef de Tour (intrusion) ; une FNE sera remplie.' }
    ],
    traffic: [
      { cs: 'DOAIF', rt: 'Aéronef dans l’ouest de la CTR', type: 'PA28', kind: 'intr', rules: 'VFR', from: { u: 21500, v: 1500 }, to: { u: -16000, v: 2500 }, alt: 2500 }
    ],
    events: [
      { t: '15:03:00', do: 'squawk', cs: 'DOAIF', code: '7020' },
      { t: '15:02:50', do: 'set', cs: 'DOAIF', v: { sivContact: true } },
      { t: '15:03:20', do: 'ask', from: 'SIV', cs: 'DOAIF', text: 'Bastié Info : DOAIF sur ma fréquence, transpondeur 7020, 2500 pieds QNH dans la CTR, PA28 de LFMK à LFLB, demande à monter FL75. Acceptes-tu que je l’envoie directement à l’APP ?', ask: [{ l: 'Approuvé', say: 'Approuvé, DOAIF, en montée FL75 en contact avec l’approche', ok: true, set: { cs: 'DOAIF', v: { rt: 'DOAIF' }, wpAlt: 7500 } }, { l: 'Négatif', say: 'Négatif, garde-le à 2500 pieds', ok: false, why: 'Le livret accepte la proposition du SIV : l’avion va quitter la CTR par le haut.' }] }
    ],
    debrief: 'Chaque incident doit générer une FNE (base SAFETY CUBE).'
  });

  /* ================= LIVRET 5 · situations particulières LOC ================= */
  const L5 = C({ atis: 'H', qnh: 1015, wind: { dir: 240, spd: 8 } });
  S.push({
    id: 'L5-1', livret: 5, title: 'Panne de glide, approche à vue, API', sub: 'MEDEVAC, alarme, péril aviaire, effarouchement',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '13:59:55', end: '14:14:00', cfg: L5,
    brief: 'L’alarme « panne de GLIDE » vient de se déclencher. LXJAG (Learjet, MEDEVAC) est en approche.',
    steps: [
      { t: '14:00:00', text: 'Acquitte l’alarme, préviens le Chef de Tour (il informe l’APP et la maintenance) et les IFR sur l’ILS (« indiquez intentions »).' },
      { t: '14:02:00', text: 'Les approches à vue se font obligatoirement par une intégration en base. « Numéro 1, rappelez finale ».' },
      { t: '14:02:30', text: 'Le voyant GLIDE repasse au vert : attends la confirmation de la maintenance.' },
      { t: '14:03:30', text: 'KLM1413 établi : un avion est en finale, numéro 2, suivez le Learjet, rappelez 4 NM.' },
      { t: '14:06:30', text: 'API : confirme « procédure standard d’approche interrompue », coordonne l’APP au plus vite, informe le Chef de Tour avec la cause. Une API est assimilée à un départ (sillage) et à un SID nord.' },
      { t: '14:10:00', text: 'Effaroucheur 1 en D2 demande à pénétrer et remonter la 25R.' },
      { t: '14:12:00', text: 'L’APP te propose une approche à vue : la piste est occupée par l’effaroucheur, durée inconnue.' }
    ],
    traffic: [
      { cs: 'KLM1413', lang: 'en', type: 'B738', kind: 'arr', rules: 'IFR', from: 'EHAM', fromName: 'Amsterdam', startNM: 17.5, call: '14:03:30', birdsGA: true }
    ],
    events: [
      { t: '14:00:00', do: 'glide', ok: false },
      { t: '14:00:15', do: 'ask', from: 'APP', cs: 'LXJAG', text: 'Bastié APP : acceptes-tu LXJAG en approche à vue ?', ask: [{ l: 'Approuvé, LXJAG en approche à vue', say: 'Approuvé, LXJAG en approche à vue', ok: true }, { l: 'Négatif', say: 'Négatif pour LXJAG', ok: false, why: 'Aucun autre trafic : rien ne s’oppose à l’approche à vue d’un MEDEVAC.' }] },
      { t: '14:01:50', do: 'spawn', spec: { cs: 'LXJAG', lang: 'en', type: 'LJ35', kind: 'arr', rules: 'IFR', visual: true, medevac: true, from: 'ELLX', call: '14:02:00' } },
      { t: '14:02:30', do: 'glide', ok: true },
      { t: '14:03:00', do: 'glideConfirm' },
      { t: '14:06:00', do: 'birds', where: { u: 60, v: 0 } },
      { t: '14:09:40', do: 'phone', from: 'SOL', text: 'SOL : tu vas avoir un véhicule en D2 pour l’effarouchement.', onlyFor: 'LOC' },
      { t: '14:09:45', do: 'spawn', spec: { cs: 'EFFAR1', rt: 'Effaroucheur 1', kind: 'veh', type: 'VEH', at: 'HD2', unit0: 'LOC', callIntent: 'rwyReq', rwyReq: '25R', inspEndHP: 'A2', call: '14:10:00', msg: { initial: 'Bastié Tour, bonjour, Effaroucheur 1, point d’attente D2, demande pénétrer et remonter la piste 25R, dégagement par A2' } } },
      { t: '14:12:00', do: 'ask', from: 'APP', text: 'Bastié APP : acceptes-tu Speedbird 360 en approche à vue ?', ask: [{ l: 'Négatif, la piste est occupée', say: 'Négatif pour Speedbird 360, la piste est occupée', ok: true }, { l: 'Approuvé', say: 'Approuvé, Speedbird 360 en approche à vue', ok: false, why: 'La piste est occupée par le véhicule d’effarouchement (durée inconnue) : une approche raccourcie finirait sans doute en nouvelle API.' }] },
      { t: '14:13:00', do: 'nobirds' }
    ],
    debrief: 'API : noter API en case coordination, le souligner après accord de l’APP ; strip sur la barrette tant que l’avion n’a pas survolé l’extrémité. Pas de message à l’équipage pendant la remise de gaz.'
  });

  S.push({
    id: 'L5-2', livret: 5, title: 'Transit, tour de piste et alignement conditionnel', sub: 'Informations de trafic, AFIL, problème technique, remise de gaz',
    position: 'LOC', positions: ['LOC'], time: '14:12:50', end: '14:31:00', cfg: C({ atis: 'H', qnh: 1015, wind: { dir: 280, spd: 8 } }),
    brief: 'F-MN (TB20, transit Chambéry → Limoges, 7001) passe E à 2700 ft. Deux arrivées vont t’appeler.',
    steps: [
      { t: '14:15:00', text: 'F-JZ et F-MN se croisent face à face entre W et WA : informations de trafic réciproques (« trafic midi, 8 nautiques, sens opposé… »). F-JZ et F-LN interfèrent aussi, mais c’est trop tôt : résolution différée.' },
      { t: '14:17:30', text: 'F-MN se déroute vers Bordeaux et demande un plan AFIL : en sortie de CTR il passera au SIV. Préviens d’abord ton collègue de l’Info par téléphone, transfère-le quand il est libéré de tout conflit et sorti de la CTR.' },
      { t: '14:21:30', text: 'F-VR (TBM700, A3) prêt, demande un tour de piste avant le départ. F-JZ est en finale : « rappelez en vue », puis alignement conditionnel « derrière le C172 en finale, alignez-vous et attendez… derrière ».' },
      { t: '14:26:00', text: 'F-VR a un problème technique, aligné. Ne l’incite pas à partir : si F-LN arrive en finale, remise de gaz (« piste 25L occupée »).' },
      { t: '14:27:00', text: 'F-VR prêt, F-LN en montée initiale : information de trafic avec la clairance de décollage (le TBM est plus rapide que le PA28).' }
    ],
    traffic: [
      { cs: 'FGBMN', type: 'TB20', kind: 'tran', rules: 'VFR', from: 'LFLB', fromName: 'Chambéry', dest: 'LFBL', destName: 'Limoges', entry: 'E', pos: 'E', inContact: true, clearedTo: 'W', clearedVia: ['EA', 'WA'], route: ['E', 'EA', 'WA', 'W'], exitPt: 'W', squawk: '7001', afil: true },
      { cs: 'FGGJZ', type: 'C172', kind: 'arr', rules: 'VFR', from: 'LFBL', fromName: 'Limoges', entry: 'W', startNM: 3, call: '14:13:10', tdp: true, tdpN: 1, msg: { details: 'FGGJZ, C172 de Limoges à Bastié, point W estimé dans 2 minutes, information Hôtel, pour un toucher suivi d’un tour de piste' } },
      { cs: 'FGDLN', type: 'PA28', kind: 'arr', rules: 'VFR', from: 'LFLB', fromName: 'Chambéry', entry: 'E', startNM: 4, call: '14:13:40', estim: '14h16' },
      { cs: 'FGCVR', type: 'TBM7', kind: 'dep', rules: 'VFR', stand: 'Y2', dest: 'LFBA', destName: 'Agen', route: ['WA', 'W'], tdpBefore: true, squawk: '7012', start: { hp: 'A3', call: '14:21:30' }, techProblem: { say: 'Bastié, F-VR, aligné piste 25L, nous avons un petit problème technique qui devrait être bientôt résolu, je vous rappelle', delay: 60 } }
    ],
    events: [
      { t: '14:17:30', do: 'call', cs: 'FGBMN', intent: 'free', text: 'F-MN, C172 en vue, je me déroute à Bordeaux, demande à déposer un plan de vol AFIL' },
      { t: '14:15:05', do: 'note', text: 'Information de trafic attendue : F-JZ et F-MN, face à face entre W et WA.' },
      { t: '14:21:20', do: 'phone', from: 'SOL', text: 'SOL : F-VR, TBM700, VFR sur A3.' }
    ],
    expect: [
      { t: '14:15:05', cs: 'FGGJZ', why: 'Information de trafic : F-MN face à face', items: [{ k: 'traffic', target: 'FGBMN' }], soft: true },
      { t: '14:17:31', cs: 'FGBMN', why: 'Demande d’AFIL : je vous rappelle', items: [{ k: 'roger' }, { k: 'callback' }] }
    ],
    debrief: 'Un TBM qui suit un PA28 dans le circuit doit adapter sa vitesse : l’information de trafic au décollage est indispensable.'
  });

  S.push({
    id: 'L5-3', livret: 5, title: 'B747 lourd au départ sud et arrivée VFR par W', sub: 'Information de trafic et mise en garde de sillage',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '14:34:50', end: '14:42:00', cfg: L5,
    brief: 'AFR068 (B747, KJFK, MEN 1R) est au point d’attente A2. Une arrivée VFR va t’appeler.',
    steps: [
      { t: '14:36:30', text: 'Destination lointaine : le B747 est lourd, pente de montée faible, départ sud. Surveille la convergence avec l’arrivée de W.' },
      { t: '14:37:00', text: 'Informe le VFR sans délai (position, B747, en montée, « attention turbulence de sillage »), puis le B747. Le DR400 doit voler au moins 1000 ft sous le B747.' }
    ],
    traffic: [
      { cs: 'AFR068', rt: 'Air France 068', type: 'B744', kind: 'dep', rules: 'IFR', stand: 'T2', sid: 'MEN 1R', dest: 'KJFK', destName: 'New York JFK', squawk: '3230', perf: { climb: 650, vclimb: 175 }, start: { hp: 'A2', call: '14:35:40' } },
      { cs: 'HBEQB', lang: 'en', type: 'DR40', kind: 'arr', rules: 'VFR', from: 'LFBA', fromName: 'Agen', entry: 'W', startNM: 6, call: '14:35:00', orbitOnWake: true, msg: { details: 'HBEQB, Robin 400, VFR from Agen, 2700 feet QNH, W point estimated in 4 minutes, information H, for landing' } }
    ],
    expect: [
      { t: '14:37:00', cs: 'HBEQB', why: 'B747 en montée lente vers le sud : information de trafic + mise en garde sillage', items: [{ k: 'traffic', target: 'AFR068' }, { k: 'wake' }] },
      { t: '14:37:20', cs: 'AFR068', why: 'Information de trafic réciproque au B747', items: [{ k: 'traffic', target: 'HBEQB' }], soft: true }
    ]
  });

  S.push({
    id: 'L5-4', livret: 5, title: 'Changement de configuration (SOL)', sub: 'Nouvel ATIS, dernière arrivée en 25R, départs dans la nouvelle configuration',
    position: 'SOL', positions: ['SOL'], time: '14:39:50', end: '14:53:00', cfg: C({ atis: 'H', qnh: 1015, wind: { dir: 120, spd: 10 } }),
    brief: 'Le vent est passé au 120°/10 kt : la configuration face à l’ouest n’est plus adaptée. Le Chef de Tour va organiser le changement.',
    steps: [
      { t: '14:40:00', text: 'Changement à 14h45, AF124NO dernière arrivée en 25R, ATIS India. Après l’heure de changement, plus de départ dans l’ancienne configuration sans l’accord du LOC et de l’APP.' },
      { t: '14:40:15', text: 'HOP234 a déjà sa clairance pour la 25R : informe-le du vent et de l’ATIS et demande s’il accepte la 25R au départ.' },
      { t: '14:43:00', text: 'FHTYL ne sera pas prêt avant 14h45 : vent, pistes 07 en service, ATIS India, « je vous rappelle ». Il roulera vers D2 pour la 07R, mais D2 est occupé par AF-NO pour l’instant.' },
      { t: '14:44:00', text: 'HOP234, dernier départ en 25R : transfère-le au LOC.' }
    ],
    traffic: [
      { cs: 'HOP234', rt: 'Hop 234', type: 'AT72', kind: 'dep', rules: 'IFR', stand: 'V2', sid: 'KELUK 1W', squawk: '3231', clr: { startup: true, ok: true, sid: 'KELUK 1W', push: true }, sidGiven: 'KELUK 1W', call: '14:40:10', msg: { first: { intent: 'free', text: 'Bastié Sol, Hop 234, demande roulage' } } },
      { cs: 'AF124NO', rt: 'Air France 124 November Oscar', type: 'A320', kind: 'arr', rules: 'IFR', startNM: 7, call: '14:41:00' },
      { cs: 'FHTYL', type: 'BE20', kind: 'dep', rules: 'VFR', stand: 'Z1', dest: 'LFLS', destName: 'Grenoble', route: ['E', 'EA'], waitCfg: '07', call: '14:43:00', msg: { first: { intent: 'free', details: true, text: 'Bastié Sol, FHTYL, bonjour, Beech 200 poste Z1, VFR destination Grenoble via E, EA, 2700 pieds QNH, information H, demande roulage' } } }
    ],
    events: [
      { t: '14:40:00', do: 'cfg', set: { atis: 'I' }, text: 'Chef de Tour : on changera de configuration à 14h45. L’AF124NO sera la dernière arrivée en 25R. ATIS India enregistré.' },
      { t: '14:45:00', do: 'cfg', set: { qfu: '07' }, text: 'Chef de Tour : changement de configuration effectué, pistes 07 en service.' }
    ],
    expect: [
      { t: '14:40:15', cs: 'HOP234', why: 'Informer du vent et de l’ATIS, demander s’il accepte la 25R', items: [{ k: 'wind' }, { k: 'atisInfo' }, { k: 'acceptRwy', rwy: '25R' }] },
      { t: '14:43:10', cs: 'FHTYL', why: 'Vent, pistes 07, ATIS India, je vous rappelle', items: [{ k: 'wind' }, { k: 'rwysInUse' }, { k: 'atisInfo' }, { k: 'callback' }] }
    ]
  });

  /* ================= LIVRET 6 · SOL, pistes 07 ================= */
  const L6 = C({ qfu: '07', atis: 'J', qnh: 1016, wind: { dir: 80, spd: 10 } });
  S.push({
    id: 'L6-1', livret: 6, title: 'Tractage, inspection de piste, taxiway fermé', sub: 'Priorités au sol, coordination LOC, fermeture de D1',
    position: 'SOL', positions: ['SOL', 'LOC'], time: '14:59:55', end: '15:13:00', cfg: L6,
    brief: 'Pistes 07 en service. Le Chef de Tour t’a informé qu’une inspection de la 07L doit avoir lieu. Un aéronef transportant des passagers est prioritaire sur un aéronef tracté.',
    steps: [
      { t: '15:00:10', text: 'FGLZU (A340 tracté) de W1 vers l’aire Fox pour essais moteurs (barrières anti-souffle) : « tractage approuvé ».' },
      { t: '15:01:00', text: 'FLYCO : l’inspection se fait face au trafic, donc depuis A2 en 07L. Avant de le faire procéder, coordonne le LOC (« FLYCO au roulage pour l’inspection de la 07L »). N’utilise que les pistes en service dans tes clairances.' },
      { t: '15:02:40', text: 'Flaque de kérosène sur D1 : informe le Chef de Tour. D1 fermé : les VFR passent par C1, les arrivées IFR par C1 ou E1, les IFR des postes W par E1.' },
      { t: '15:04:00', text: 'G-SI (Falcon 50) sur C2 sans poste prévu : Z1 (biréacteurs légers). Priorité au FLYCO qui roule déjà et participe à la sécurité.' },
      { t: '15:05:00', text: 'FONZY à X4 : il roulera après le Falcon, via C1, point d’attente D2 (07R).' },
      { t: '15:06:00', text: 'FLYCO au point d’attente A2 : transfère-le au LOC. Pendant l’inspection, coordonne avec le LOC les roulages vers G2.' }
    ],
    traffic: [
      { cs: 'FGLZU', type: 'A346', kind: 'tow', rules: 'TRACT', stand: 'W1', towTo: 'FOX', call: '15:00:05', msg: { initial: 'Bastié Sol, bonjour, FGLZU, A340 Air France en W1, demande tractage à l’aire Fox pour des essais moteurs' } },
      { cs: 'FLYCO', rt: 'FLYCO', kind: 'veh', type: 'VEH', at: 'TWR', dest: 'A2', via: ['D1'], giveWayTo: 'FGLZU', rwyReq: '07L', inspEndHP: 'G2', call: '15:01:00', msg: { initial: 'Bastié Sol, FLYCO, bonjour, au pied de la Tour, demande procéder point d’attente A2 pour inspecter la piste 07L' } },
      { cs: 'SECU1', rt: 'Sécurité 1', kind: 'veh', type: 'VEH', at: 'SSLIA', dest: 'D1', call: '15:03:20', msg: { initial: 'Bastié Sol, Sécurité 1, bonjour, au SSLIA, demande procéder D1 pour un nettoyage taxiway' } },
      { cs: 'GJPSI', lang: 'en', type: 'FA50', kind: 'arr', rules: 'IFR', groundAt: 'HC2', hdg: -Math.PI / 2, freq0: 'SOL', call: '15:04:00', msg: { initial: 'Bastié Ground, good afternoon, GJPSI, taxiway C2, request stand' } },
      { cs: 'FONZY', type: 'PA28', kind: 'dep', rules: 'VFR', stand: 'X4', dest: 'LFBO', destName: 'Toulouse Blagnac', route: ['WA', 'W'], call: '15:05:00' }
    ],
    events: [
      { t: '15:02:40', do: 'call', cs: 'FLYCO', intent: 'free', text: 'Bastié Sol, FLYCO, il y a une flaque de kérosène sur le taxiway D1 qui nécessite sa fermeture' },
      { t: '15:03:00', do: 'closeTwy', tw: 'D1' },
      { t: '15:03:55', do: 'phone', from: 'LOC', text: 'LOC : un Falcon 50 sur C2 pour toi.', onlyFor: 'SOL' },
      { t: '15:10:00', do: 'openTwy', tw: 'D1' }
    ],
    expect: [
      { t: '15:02:45', cs: 'FLYCO', why: 'Accuser réception, puis informer le Chef de Tour', items: [{ k: 'roger' }], soft: true },
      { t: '15:04:05', cs: 'GJPSI', why: 'Priorité au FLYCO, poste Z1 via C1', items: [{ k: 'giveWay', target: 'FLYCO' }, { k: 'taxiStand', stand: 'Z1' }, { k: 'via', tw: ['C1'] }] }
    ],
    debrief: 'Inspection : piste principale (60 m) en deux passages, secondaire en un seul. À la fin, le LOC rend compte au Chef de Tour et te rend le FLYCO sur G2.'
  });

  S.push({
    id: 'L6-2', livret: 6, title: 'Erreurs de collationnement et repoussages', sub: 'FL190 au lieu de FL090, via C1 au lieu de D1, T1 face à l’ouest',
    position: 'SOL', positions: ['SOL'], time: '15:11:55', end: '15:22:00', cfg: L6,
    brief: 'Pistes 07. Tu as donné la mise en route et la clairance à HOP3220 (W3). SAA344 (A340, T1) a la mise en route et l’APP t’a donné le FL90 (MTL et RETNO se coordonnent en 07).',
    steps: [
      { t: '15:12:05', text: 'SAA344 est prêt à copier : MTL 1E, FL90, transpondeur 3212, rappelez prêt au repoussage. Écoute bien le collationnement.' },
      { t: '15:14:00', text: 'Repoussage de T1 : toujours face à l’ouest. Pendant un repoussage de T1, pas de repoussage de T2, T3 ni V1.' },
      { t: '15:14:30', text: 'HOP3220 demande à rouler : G2 via D1. Écoute le collationnement.' },
      { t: '15:16:00', text: 'SAA344 demande à rouler : priorité à l’ATR42 déjà sur J. Le sillage de l’A340 aurait retardé l’ATR, et leurs SID divergent : pas de rattrapage.' }
    ],
    traffic: [
      { cs: 'SAA344', rt: 'Springbok 344', lang: 'en', type: 'A346', kind: 'dep', rules: 'IFR', stand: 'T1', dest: 'FAOR', destName: 'Johannesburg', sid: 'MTL 1E', sidPlan: 'MTL 1E', squawk: '3212', coordFL: 90, appFL: 90, clr: { startup: true }, call: '15:12:05', pushAt: '15:14:00', taxiAt: '15:16:00', msg: { first: { intent: 'readyCopy', text: 'Ready to copy, Springbok 344' } }, rbErr: { k: 'fl', full: 'MTL 1E departure, flight level 190, squawk 3212, reporting ready for pushback', desc: 'FL190 au lieu de FL090', fixSay: 'Flight level 090' } },
      { cs: 'HOP3220', rt: 'Hop 3220', type: 'AT42', kind: 'dep', rules: 'IFR', stand: 'W3', sid: 'KELUK 1E', squawk: '3211', clr: { startup: true, ok: true, sid: 'KELUK 1E' }, sidGiven: 'KELUK 1E', call: '15:14:30', msg: { first: { intent: 'taxiReq', text: 'Bastié Sol, Hop 3220, poste W3, demande roulage' } }, rbErr: { k: 'via', wrong: ['C1'], full: 'QNH 1016, je roule point d’attente piste 07L via C1', desc: 'via C1 au lieu de D1', fixSayFr: 'Via D1' } }
    ],
    debrief: 'Un collationnement erroné doit être corrigé immédiatement : « négatif » suivi de l’élément correct.'
  });

  /* ================= LIVRET 7 · LOC pistes 07 ================= */
  const L7 = C({ qfu: '07', atis: 'K', qnh: 1013, wind: { dir: 80, spd: 12 } });
  S.push({
    id: 'L7-1', livret: 7, title: 'Rattrapage au départ, même côté', sub: 'Alignement conditionnel, clairance négociée avec l’APP',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '15:59:55', end: '16:10:00', cfg: L7,
    brief: 'Pistes 07, VMC. Verrou IFR à 4 NM (approche VOR/DME 07L). Le SOL t’a passé HOP456 (numéro 1) et BAW2376 (A330, heavy).',
    steps: [
      { t: '16:00:00', text: 'COTAM035 à 4 NM finale 07L : autorisé atterrissage.' },
      { t: '16:00:30', text: 'Pour accélérer : alignement conditionnel de HOP456 derrière le Transall (« rappelez en vue » d’abord).' },
      { t: '16:00:40', text: 'BAW2376 rattrape HOP456 sur un SID du même côté : « hold short… I’ll call you back » et négocie une clairance initiale avec l’APP.' },
      { t: '16:02:00', text: '« Amended clearance, report ready to copy » puis la clairance négociée : départ omnidirectionnel, 5000 ft dans l’axe, 3 minutes derrière HOP456.' }
    ],
    traffic: [
      { cs: 'CTM035', rt: 'Cotam 035', type: 'C160', kind: 'arr', rules: 'IFR', startNM: 4.2, rep4: true, call: '16:00:00', msg: { first: { intent: 'report4', text: 'Bastié Tour, 4 nautiques finale piste 07L, Cotam 035' } } },
      { cs: 'HOP456', rt: 'Hop 456', type: 'AT72', kind: 'dep', rules: 'IFR', stand: 'V5', sid: 'KELUK 1E', squawk: '3240', seq: 1, start: { hp: 'G2', call: '16:00:20' } },
      { cs: 'BAW2376', rt: 'Speedbird 2376', lang: 'en', type: 'A332', kind: 'dep', rules: 'IFR', stand: 'T3', sid: 'ATN 1E', squawk: '3241', seq: 2, start: { hp: 'G2', node: 'JG', call: '16:00:35' } }
    ],
    events: [{ t: '15:59:58', do: 'phone', from: 'SOL', text: 'SOL : deux IFR pour toi sur G2, HOP456 numéro 1, puis BAW2376 gros porteur.', onlyFor: 'LOC' }],
    debrief: 'En 07, les avions posés en 07L dégagent par C2 : D2 reste le cheminement des VFR vers la 07R.'
  });

  S.push({
    id: 'L7-2', livret: 7, title: 'Rattrapage sur SID divergents', sub: 'Attendre le virage du premier',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '16:29:55', end: '16:38:00', cfg: L7,
    brief: 'HOP789 (ATR72, nord, numéro 1) et Air Algérie 038 (A320, sud) au point d’attente G2.',
    steps: [{ t: '16:30:40', text: 'Rattrapage sur SID divergents : « behind the departing ATR72, line up and wait », décollage dès que l’ATR a commencé son virage vers le nord.' }],
    traffic: [
      { cs: 'HOP789', rt: 'Hop 789', type: 'AT72', kind: 'dep', rules: 'IFR', stand: 'V2', sid: 'KELUK 1E', squawk: '3242', seq: 1, start: { hp: 'G2', call: '16:30:00' } },
      { cs: 'DAH038', rt: 'Air Algérie 038', lang: 'en', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V3', sid: 'MEN 1E', squawk: '3243', seq: 2, start: { hp: 'G2', node: 'JG', call: '16:30:40' } }
    ]
  });

  S.push({
    id: 'L7-3', livret: 7, title: 'Départs IFR successifs sans rattrapage', sub: 'Identifié et extrémité de piste franchie',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '16:59:55', end: '17:06:00', cfg: L7,
    brief: 'KLM089 (numéro 1) et DLH095, deux A320 sur le même SID.',
    steps: [{ t: '17:00:30', text: 'Sans rattrapage : décollage du second quand le premier est identifié et a franchi l’extrémité de piste (et sillage si nécessaire). Pas de coordination APP.' }],
    traffic: [
      { cs: 'KLM089', rt: 'KLM 089', lang: 'en', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V4', sid: 'DJL 1E', squawk: '3244', seq: 1, start: { hp: 'G2', call: '17:00:00' } },
      { cs: 'DLH095', rt: 'Lufthansa 095', lang: 'en', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V5', sid: 'DJL 1E', squawk: '3245', seq: 2, start: { hp: 'G2', node: 'JG', call: '17:00:30' } }
    ]
  });

  S.push({
    id: 'L7-4', livret: 7, title: 'Indicatifs similaires et montée VFR', sub: 'Indicatif complet, montée au-dessus de l’altitude de transition (FL)',
    position: 'LOC', positions: ['LOC'], time: '17:04:55', end: '17:13:00', cfg: L7,
    brief: 'FGDOH (C172, 7001) est en contact et estime W à 06. OEFHI (7010) vient de décoller vers EA avec un plan de vol.',
    steps: [
      { t: '17:05:10', text: 'Un avion appelle avec un indicatif abrégé : « station appelant Bastié Tour, bonjour, j’écoute ». Similitude : indicatifs complets pour les deux, et préviens chacun.' },
      { t: '17:06:00', text: 'O-HI demande le FL75 (demande correcte : en FL au-dessus de l’altitude de transition, 5000 ft). « Je vous rappelle », FL75 en case coordination, coordination APP, puis montée et transfert. BNIA !' }
    ],
    traffic: [
      { cs: 'FGDOH', type: 'C172', kind: 'arr', rules: 'VFR', from: 'LFBO', fromName: 'Toulouse', entry: 'W', startNM: 2, preContact: true, squawk: '7001', similar: true },
      { cs: 'FBUOH', type: 'PA28', kind: 'arr', rules: 'VFR', from: 'LFBD', fromName: 'Bordeaux', entry: 'W', startNM: 4.5, call: '17:05:10', similar: true, similarFirst: true, msg: { initial: 'Bastié Tour, F-OH, bonjour', details: 'FBUOH, Piper Cherokee, provenance Bordeaux, 2700 pieds QNH, estime W à 09, information K, pour atterrissage' } },
      { cs: 'OEFHI', lang: 'en', type: 'TB20', kind: 'dep', rules: 'VFR', fpl: true, dest: 'LSZH', destName: 'Zurich', air: { pos: { u: -1600, v: 900 }, alt: 1400 }, route: ['EA', 'E'], squawk: '7010', climbReq: 'FL75', call: '17:06:00', msg: { first: { intent: 'free', text: 'Bastié, O-HI, request climb level 75' } } }
    ],
    expect: [
      { t: '17:05:12', cs: 'FBUOH', why: 'Indicatif abrégé au premier appel : « station appelant… »', items: [{ k: 'stationCalling' }] },
      { t: '17:05:40', cs: 'FBUOH', why: 'Code et similitude d’indicatif', items: [{ k: 'squawk', code: '7002' }, { k: 'fullCs' }], soft: true }
    ]
  });

  S.push({
    id: 'L7-5', livret: 7, title: 'Panne d’émission d’un transit', sub: '7600, IDENT, Chef de Tour',
    position: 'LOC', positions: ['LOC'], time: '17:09:30', end: '17:16:00', cfg: L7,
    brief: 'FGFJA (DR400, Rodez → Chambéry) a été autorisé en transit W, WA, EA, E à 2700 ft, transpondeur 7001.',
    steps: [
      { t: '17:10:00', text: 'Son code passe à 7600. « F-JA, si vous me recevez, transpondeur IDENT ». Si IDENT s’affiche : « IDENT observé, vous êtes en panne d’émission, accusez réception de tous mes messages par IDENT ». Préviens le Chef de Tour sans délai (et à la fin de la panne).' }
    ],
    traffic: [
      { cs: 'FGFJA', type: 'DR40', kind: 'tran', rules: 'VFR', from: 'LFCR', fromName: 'Rodez', dest: 'LFLB', destName: 'Chambéry', entry: 'W', pos: 'W', inContact: true, clearedTo: 'E', clearedVia: ['WA', 'EA'], route: ['W', 'WA', 'EA', 'E'], exitPt: 'E', squawk: '7001' }
    ],
    events: [{ t: '17:10:00', do: 'radioFail', cs: 'FGFJA', mode: 'tx' }],
    expect: [{ t: '17:10:05', cs: 'FGFJA', why: 'Code 7600 : demander IDENT', items: [{ k: 'ident' }] }]
  });

  S.push({
    id: 'L7-6', livret: 7, title: 'Priorités, montée refusée, verrou 07', sub: 'Messages de contrôle avant information de vol · VFR en base 07R',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '17:11:55', end: '17:22:00', cfg: L7,
    brief: 'FHTYL (Beech 200, 7010) a décollé vers WA. HOP413F est établi en finale VOR 07L.',
    steps: [
      { t: '17:12:00', text: 'F-YL demande le FL45 alors que HOP413F approche de 4 NM : « je vous rappelle ». FL45 est sous l’altitude de transition : « FL45 impossible, confirmez demande 4500 pieds QNH 1013 ? ».' },
      { t: '17:12:40', text: 'Réponds d’abord à HOP413F (clairance d’atterrissage), puis à DEHUX.' },
      { t: '17:14:00', text: 'AF645BW prêt en G2 alors que HOP413F est en courte finale : alignement conditionnel. D-UX en vent arrière main droite 07R : quand il sera en base, il verrouillera les décollages 07L.' },
      { t: '17:16:00', text: 'Priorité au décollage d’AF645BW (D-UX déjà en vent arrière). EZY17KF suit sans rattrapage : « behind departing A319, line up and wait ».' },
      { t: '17:18:00', text: 'D-UX a tourné en base : trop tard pour EZY17KF, il décollera quand D-UX sera posé, vitesse contrôlée.' }
    ],
    traffic: [
      { cs: 'FHTYL', type: 'BE20', kind: 'dep', rules: 'VFR', dest: 'LFBD', destName: 'Bordeaux', air: { pos: { u: -1200, v: 700 }, alt: 1600, identified: true }, route: ['WA', 'W'], squawk: '7010', climbReq: 'FL45', climbDeny: true, call: '17:12:00', msg: { first: { intent: 'free', text: 'F-YL, demande montée FL45' } } },
      { cs: 'HOP413F', rt: 'Hop 413 Fox', type: 'AT72', kind: 'arr', rules: 'IFR', startNM: 5.6, preContact: true },
      { cs: 'DEHUX', lang: 'en', type: 'TB20', kind: 'arr', rules: 'VFR', fpl: true, from: 'LFKB', fromName: 'Bastia', entry: 'E', startNM: 1.6, call: '17:12:40', msg: { initial: 'Bastié Tower, DEHUX, good afternoon', details: 'DEHUX, TB20, VFR with flight plan, from Bastia, 2700 feet QNH, estimating E in 1 minute, information K, for landing' } },
      { cs: 'AF645BW', rt: 'Air France 645 Bravo Whiskey', type: 'A319', kind: 'dep', rules: 'IFR', stand: 'V3', sid: 'DJL 1E', squawk: '3246', seq: 1, start: { hp: 'G2', call: '17:14:00' } },
      { cs: 'EZY17KF', rt: 'Easy 17 Kilo Fox', lang: 'en', type: 'A319', kind: 'dep', rules: 'IFR', stand: 'V4', sid: 'DJL 1E', squawk: '3247', seq: 2, start: { hp: 'G2', node: 'JG', call: '17:16:00' } }
    ],
    expect: [
      { t: '17:12:02', cs: 'FHTYL', why: 'HOP413F va appeler à 4 NM : faire patienter F-YL', items: [{ k: 'callback' }] },
      { t: '17:13:30', cs: 'FHTYL', why: 'FL45 est sous l’altitude de transition', items: [{ k: 'flBelowTA', fl: 45 }], soft: true }
    ]
  });

  /* ================= LIVRET 8 ================= */
  const L8 = C({ atis: 'L', qnh: 1013, wind: { dir: 290, spd: 5 } });
  S.push({
    id: 'L8-1', livret: 8, title: 'Séparations réduites en 25L (A3)', sub: 'Deux monomoteurs VFR, de jour, VMC, piste sèche',
    position: 'LOC', positions: ['LOC'], time: '12:02:55', end: '12:09:00', cfg: L8,
    brief: 'N506TB (TB10) et FGDYS (DR400) sont au point d’attente A3.',
    steps: [{ t: '12:03:30', text: 'Séparation réduite : le second peut décoller dès que le premier a levé les roues et dépassé le travers de B3 (730 m). Aligne F-YS d’abord, puis décollage avec information de trafic sur le TB10 au départ devant.' }],
    traffic: [
      { cs: 'N506TB', lang: 'en', type: 'TB10', kind: 'dep', rules: 'VFR', stand: 'X1', route: ['WA', 'W'], squawk: '7010', start: { hp: 'A3', call: '12:03:00' } },
      { cs: 'FGDYS', type: 'DR40', kind: 'dep', rules: 'VFR', stand: 'X3', route: ['WA', 'W'], squawk: '7011', start: { hp: 'A3', side: 'S', call: '12:03:25' } }
    ]
  });

  S.push({
    id: 'L8-2', livret: 8, title: 'Péril animalier', sub: 'Information précise au pilote, Chef de Tour, effarouchement',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '12:07:20', end: '12:15:00', cfg: L8,
    brief: 'Au LOC : une arrivée IFR à 4 NM. Au SOL : Shamrock 55B (régulé CTOT 12:15) roule vers A2.',
    steps: [
      { t: '12:08:00', text: 'Oiseaux en bout de 25R : « caution bird hazard… report intentions ». C’est le pilote qui décide, pas toi. Pas le temps d’effaroucher : il est à 2 minutes.' },
      { t: '12:10:00', text: '(SOL) EIN55B signale des oiseaux sur la piste entre C2 et B2 : préviens le LOC et le Chef de Tour (il déclenchera l’effarouchement). Le créneau ne devrait pas être compromis.' }
    ],
    traffic: [
      { cs: 'RYR5964', rt: 'Ryanair 5964', lang: 'en', type: 'B738', kind: 'arr', rules: 'IFR', startNM: 4.1, rep4: true, call: '12:08:00', msg: { first: { intent: 'report4', text: 'Bastié Tower, Ryanair 5964, 4 miles final runway 25R' } } },
      { cs: 'EIN55B', rt: 'Shamrock 55B', lang: 'en', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'W4', sid: 'KELUK 1W', squawk: '3250', ctot: '12:15', clr: { startup: true, ok: true, sid: 'KELUK 1W' }, sidGiven: 'KELUK 1W', call: '12:07:40', msg: { first: { intent: 'taxiReq', text: 'Bastié Ground, Shamrock 55B, stand W4, request taxi' } } }
    ],
    events: [
      { t: '12:07:30', do: 'birds', where: { u: 2950, v: 0 } },
      { t: '12:10:00', do: 'call', cs: 'EIN55B', intent: 'free', text: 'Bastié Ground, Shamrock 55B, there is a flock of birds on the runway between C2 and B2, request bird scaring services before departure' }
    ],
    expect: [{ t: '12:10:05', cs: 'EIN55B', why: 'Accuser réception, puis LOC et Chef de Tour', items: [{ k: 'roger' }], soft: true }]
  });

  S.push({
    id: 'L8-3', livret: 8, title: 'Virage vers le nord d’un départ VFR', sub: 'Itinéraires obligatoires, dérogation pour raison de sécurité',
    position: 'LOC', positions: ['LOC'], time: '12:17:55', end: '12:28:00', cfg: C({ atis: 'L', qnh: 1013, wind: { dir: 210, spd: 10 } }),
    brief: 'VMC. Les itinéraires VFR à 2700 ft sont obligatoires (nuisances sur Norville et Villeneuve) sauf raison de sécurité.',
    steps: [
      { t: '12:18:00', text: 'H-LS demande un virage à droite vers le nord sans raison de sécurité : négatif, virage à gauche vers EA, E, puis alignement et décollage.' },
      { t: '12:22:30', text: 'F-OU, juste décollé, demande à virer à droite vers le nord pour éviter un orage au sud : demande recevable. Approuve le virage, le croisement de l’axe de la 25R, et demande d’éviter les agglomérations.' }
    ],
    traffic: [
      { cs: 'HBULS', lang: 'en', type: 'DR40', kind: 'dep', rules: 'VFR', stand: 'Y3', route: ['EA', 'E'], squawk: '7012', start: { hp: 'A3', call: '12:18:00' }, msg: { loc: 'Bastié Tower, HBULS, holding point A3, ready for departure, request right turn to the north' } }
    ],
    events: [
      { t: '12:22:20', do: 'spawn', spec: { cs: 'FPLOU', type: 'C172', kind: 'dep', rules: 'VFR', dest: 'LFPN', air: { pos: { u: 1700, v: 200 }, alt: 900, identified: true }, route: ['WA', 'W'], squawk: '7013', call: '12:22:30', msg: { first: { intent: 'free', text: 'Bastié Tour, F-OU, demande virage à droite vers le nord pour éviter un orage au sud du terrain' } } } }
    ],
    expect: [
      { t: '12:18:05', cs: 'HBULS', why: 'Pas de motif de sécurité : itinéraire obligatoire', items: [{ k: 'turnLeftTo', via: ['EA', 'E'] }, { k: 'lineup', rwy: '25L', hp: 'A3' }, { k: 'ctoff' }, { k: 'wind' }] },
      { t: '12:22:35', cs: 'FPLOU', why: 'Orage au sud : virage nord approuvé', items: [{ k: 'rightTurnN' }] }
    ]
  });

  S.push({
    id: 'L8-4', livret: 8, title: 'Piste mouillée et cisaillement de vent', sub: 'Information prioritaire, Chef de Tour',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '12:54:55', end: '13:04:00', cfg: C({ atis: 'J', qnh: 1013, wind: { dir: 190, spd: 8 } }),
    brief: 'Il se met à pleuvoir. Le Chef de Tour prépare l’ATIS K avec le nouveau RCR.',
    steps: [
      { t: '12:55:10', text: 'Avant le nouvel ATIS : « attention pluie, piste mouillée » au plus tard avec la clairance d’atterrissage.' },
      { t: '12:58:10', text: 'Swiss 530 signale un cisaillement : retransmets-le sans délai à DLH02, informe le Chef de Tour, note-le sur un strip info.' }
    ],
    traffic: [
      { cs: 'SWR530', rt: 'Swiss 530', lang: 'en', type: 'A320', kind: 'arr', rules: 'IFR', startNM: 4.1, rep4: true, silentVacate: true, call: '12:55:10', msg: { first: { intent: 'report4', text: 'Bastié Tower, Swiss 530, 4 miles final runway 25R' } } },
      { cs: 'DLH02', rt: 'Lufthansa 02', lang: 'en', type: 'A321', kind: 'arr', rules: 'IFR', startNM: 10.5, call: '12:57:30' }
    ],
    events: [
      { t: '12:55:00', do: 'cfg', set: { wet: true }, text: 'Chef de Tour : il pleut, je prépare l’ATIS K avec le nouveau RCR.' },
      { t: '12:58:10', do: 'call', cs: 'SWR530', intent: 'vacated', text: 'Bastié Tower, Swiss 530, runway 25R vacated via D2, we encountered wind shear last 300 feet of final approach with a loss of airspeed up to 15 knots' },
      { t: '12:58:10', do: 'cfg', set: { windshear: true } },
      { t: '13:00:30', do: 'cfg', set: { atis: 'K', wetAtis: true }, text: 'Chef de Tour : ATIS K enregistré (piste mouillée).' }
    ],
    expect: [{ t: '12:58:20', cs: 'DLH02', why: 'Retransmettre le cisaillement sans délai', items: [{ k: 'windshear' }] }]
  });

  S.push({
    id: 'L8-5', livret: 8, title: 'Changement de configuration et MVL 07L', sub: 'Manœuvre à vue au sud, verrou en cas de MVL',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '13:04:55', end: '13:22:00', cfg: C({ atis: 'M', qnh: 1013, wind: { dir: 120, spd: 10 } }),
    brief: 'Pistes 25 en service mais vent 120°/10 kt : changement de configuration prévu.',
    steps: [
      { t: '13:05:00', text: 'Si un départ IFR prévu en 25R avant 13h15 est retardé au-delà, le SOL modifie sa clairance pour la 07L et informe le LOC et l’APP.' },
      { t: '13:12:00', text: 'MVL 07L : météo compatible et pas d’interférence avec le trafic (aucune autre arrivée, aucun départ). Accepte.' },
      { t: '13:13:00', text: 'AF124NO établi localizer 25R suivi d’une manœuvre à vue 07L : « rappelez à l’ouverture ». Aucun décollage pistes 07 jusqu’à son posé. Traversées possibles jusqu’à 4 NM, puis après l’ouverture tant qu’il n’est pas en base 07L.' }
    ],
    traffic: [],
    events: [
      { t: '13:05:00', do: 'phone', from: 'CDT', text: 'Chef de Tour : on changera de configuration à 13h15. L’AF124NO sera la dernière arrivée en piste 25R.' },
      { t: '13:12:00', do: 'ask', from: 'CDT', cs: 'AF124NO', text: 'Chef de Tour : AF124NO demande à effectuer une MVL pour la piste 07L. Est-ce que c’est bon pour toi ?', ask: [{ l: 'OK pour la MVL', say: 'OK pour la MVL de AF124NO', ok: true }, { l: 'Négatif', say: 'Négatif pour la MVL', ok: false, why: 'VMC, aucun autre trafic : la MVL est possible.' }] },
      { t: '13:12:20', do: 'spawn', spec: { cs: 'AF124NO', rt: 'Air France 124 November Oscar', type: 'A320', kind: 'arr', rules: 'IFR', mvl: true, startNM: 8, call: '13:13:00' } },
      { t: '13:15:00', do: 'cfg', set: { qfu: '07', atis: 'N' }, text: 'Chef de Tour : pistes 07 en service, ATIS November.' }
    ]
  });

  /* ================= LIVRET 9 · VFR spécial ================= */
  const L9 = C({ atis: 'B', qnh: 1013, wind: { dir: 240, spd: 8 }, met: 'SVFR', vis: 4000, ceiling: 1400 });
  S.push({
    id: 'L9-1', livret: 9, title: 'Arrivée VFR quand Lorvane est en IMC', sub: 'VFR spécial impossible, météo de Costes',
    position: 'LOC', positions: ['LOC'], time: '08:49:55', end: '08:55:00', cfg: Object.assign({}, L9, { vis: 1400, ceiling: 500, atis: 'A', costes: 'la dernière de Costes : piste 09, vent calme, visibilité 6 kilomètres, nuages épars 5000 pieds, température 10, point de rosée 5, QNH 1013' }),
    brief: 'Visibilité 1400 m, plafond fragmenté 500 ft. Le VFR spécial exige au moins 1500 m et 600 ft : il n’est pas possible.',
    steps: [{ t: '08:50:20', text: '« Visibilité 1400 m, plafond fragmenté 500 pieds, impossible arrivée VFR spécial, indiquez intentions ». Par mauvais temps, appelle directement Costes plutôt que de lire le METAR.' }],
    traffic: [
      { cs: 'FGDCM', type: 'C172', kind: 'arr', rules: 'VFR', from: 'LFLB', fromName: 'Chambéry', entry: 'E', startNM: 3.5, call: '08:50:00', askCostes: true, divertOnMetar: true, msg: { details: 'FGDCM, C172 de Chambéry à Bastié, E estimé dans 2 minutes, demande arrivée VFR spécial' } }
    ],
    debrief: 'En VFR spécial une seule piste est utilisée (25R/07L) : barrettes 25L et FATO retirées du tableau. Visibilité ≤ 2500 m : balisage et rampe en brillance 2.'
  });

  S.push({
    id: 'L9-2', livret: 9, title: 'Départ IFR puis départ VFR spécial, arrivée en attente à W', sub: 'Sortie de CTR de l’IFR, sillage, départ IFR sud',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '08:57:50', end: '09:16:00', cfg: L9,
    brief: 'Nouvel ATIS : visibilité 4000 m, plafond 1400 ft. Une seule piste : la 25R. Le SOL délivre les clairances VFR spécial aux départs.',
    steps: [
      { t: '08:58:10', text: '(SOL) G-TP demande un départ VFR spécial : « cleared special VFR departure via SA, WA, W, 2700 ft QNH 1013, squawk…, taxi holding point A2 runway 25R ».' },
      { t: '09:01:00', text: 'Un départ VFR spécial décolle quand le départ IFR qui le précède est sorti de la CTR (plafond 3200 ft)… et après la séparation de sillage (L derrière M : 2 minutes).' },
      { t: '09:09:00', text: 'F-JA demande une arrivée VFR spécial alors que FPO2406 (départ IFR sud) n’est pas sorti : « identifié, attendez à vue verticale W cause trafic IFR » (entoure W sur le strip).' },
      { t: '09:11:00', text: 'FPO2406 a passé 3200 ft : « autorisé arrivée VFR spécial jusqu’à SA via WA, 2700 ft QNH 1013, rappelez avant SA ». Avant SA : entrée base main gauche 25R.' }
    ],
    traffic: [
      { cs: 'EZY4130', rt: 'Easy 4130', lang: 'en', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V5', sid: 'KELUK 1W', squawk: '3260', start: { hp: 'A2', call: '08:58:20' } },
      { cs: 'GBNTP', lang: 'en', type: 'PA28', kind: 'dep', rules: 'VFR', stand: 'Y1', dest: 'LFBD', destName: 'Bordeaux', route: ['WA', 'W'], call: '08:58:05', msg: { initial: 'Bastié Ground, G-TP, good morning', details: 'GBNTP, Piper Cherokee, stand Y1, VFR to Bordeaux, information B, request special VFR departure' } },
      { cs: 'FPO2406', rt: 'French Post 2406', type: 'B738', kind: 'dep', rules: 'IFR', stand: 'V2', sid: 'MTL 1W', squawk: '3261', clr: { startup: true, ok: true, sid: 'MTL 1W' }, sidGiven: 'MTL 1W', call: '08:59:00', msg: { first: { intent: 'pushReq', text: 'Bastié Sol, French Post 2406, poste V2, demande repoussage' } } },
      { cs: 'FGFJA', type: 'DR40', kind: 'arr', rules: 'VFR', from: 'LFCR', fromName: 'Rodez', entry: 'W', startNM: 2.5, call: '09:09:00', estim: '09h10' }
    ],
    debrief: 'Tableau à retenir : départ IFR sud → VFR S en attente hors CTR ; départ IFR nord → VFR S peut aller jusqu’à SA (attente éventuelle). Arrivée VFR S → départ IFR sud retenu jusqu’au posé.'
  });

  S.push({
    id: 'L9-3', livret: 9, title: 'Départs IFR nord et arrivées VFR spécial', sub: 'Attente à vue verticale SA',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '09:16:50', end: '09:30:00', cfg: L9,
    brief: 'HOP4030 (CRJ, départ nord) est prêt en A2. Des arrivées VFR spécial arrivent par l’est.',
    steps: [
      { t: '09:17:40', text: 'D-AB demande l’arrivée VFR spécial : avec un départ IFR nord, il peut entrer jusqu’à SA (attente éventuelle).' },
      { t: '09:19:00', text: 'HOP4030 n’est pas sorti de la CTR : « D-AB, hold visual over SA, due IFR traffic » (SA entouré). Dès 3200 ft : transfert de HOP4030 puis D-AB en base.' },
      { t: '09:24:30', text: 'DLH5012 (A320, nord) prêt alors que F-OL arrive vers SA : F-OL en attente à SA, puis décollage de DLH5012.' }
    ],
    traffic: [
      { cs: 'HOP4030', rt: 'Hop 4030', type: 'CRJ1', kind: 'dep', rules: 'IFR', stand: 'V4', sid: 'KELUK 1W', squawk: '3262', start: { hp: 'A2', call: '09:17:00' } },
      { cs: 'DEMAB', lang: 'en', type: 'PA27', kind: 'arr', rules: 'VFR', from: 'LFLB', fromName: 'Chambéry', entry: 'E', startNM: 1.5, call: '09:17:40', msg: { initial: 'Bastié Tower, D-AB, good morning', details: 'DEMAB, PA27, VFR flight from Chambéry, 2700 feet QNH, estimating E in 1 minute, information B, request special VFR arrival' } },
      { cs: 'DLH5012', rt: 'Lufthansa 5012', lang: 'en', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V3', sid: 'DJL 1W', squawk: '3263', start: { hp: 'A2', call: '09:24:30' } }
    ],
    events: [
      { t: '09:22:30', do: 'spawn', spec: { cs: 'FHBOL', type: 'C172', kind: 'arr', rules: 'VFR', svfr: true, from: 'LFLB', entry: 'E', pos: 'E', inContact: true, clearedTo: 'SA', clearedVia: ['EA'], squawk: '7002' } },
      { t: '09:16:55', do: 'phone', from: 'SOL', text: 'SOL : HOP4030, CRJ, IFR sur A2.', onlyFor: 'LOC' },
      { t: '09:24:20', do: 'phone', from: 'SOL', text: 'SOL : DLH5012, A320, IFR sur A2.', onlyFor: 'LOC' }
    ]
  });

  S.push({
    id: 'L9-4', livret: 9, title: 'Arrivées IFR et VFR spécial : le repère 18 NM', sub: 'Départ VFR S possible, arrivée VFR S retenue à SA',
    position: 'LOC', positions: ['LOC'], time: '09:29:55', end: '09:44:00', cfg: L9,
    brief: 'BEL2016 (arrivée IFR) est sur ton tableau, encore loin. N324JS (TBM700, VFR) est en A2. Affiche les marqueurs 18 NM.',
    steps: [
      { t: '09:30:10', text: 'Pas d’arrivée IFR à moins de 18 NM du toucher : le départ VFR spécial a le temps de rejoindre SA. « …cleared for take-off, report SA ».' },
      { t: '09:35:00', text: 'F-VV passe EA alors que HOP3215 est à moins de 18 NM : « attendez à vue verticale SA cause trafic IFR ».' }
    ],
    traffic: [
      { cs: 'BEL2016', rt: 'Beeline 2016', lang: 'en', type: 'A320', kind: 'arr', rules: 'IFR', startNM: 21, call: '09:35:40' },
      { cs: 'N324JS', lang: 'en', type: 'TBM7', kind: 'dep', rules: 'VFR', stand: 'Z2', route: ['WA', 'W'], squawk: '7013', start: { hp: 'A2', call: '09:30:10' } }
    ],
    events: [
      { t: '09:33:30', do: 'spawn', spec: { cs: 'HOP3215', rt: 'Hop 3215', type: 'CRJ1', kind: 'arr', rules: 'IFR', startNM: 17, call: '09:39:30' } },
      { t: '09:34:00', do: 'spawn', spec: { cs: 'FGEVV', type: 'TB20', kind: 'arr', rules: 'VFR', svfr: true, from: 'LFLC', entry: 'E', pos: 'E', inContact: true, clearedTo: 'SA', clearedVia: ['EA'], squawk: '7002' } }
    ],
    expect: [{ t: '09:35:00', cs: 'FGEVV', why: 'Arrivée IFR à moins de 18 NM : attente à SA', items: [{ k: 'holdVisual', pt: 'SA' }, { k: 'reason', why: 'ifr' }] }]
  });

  /* ================= SYNTHÈSES ================= */
  S.push({
    id: 'S1', livret: 'S', title: 'Séance VMC face à l’ouest', sub: '30 minutes de trafic mixte : départs VFR et IFR, hélicoptère, arrivées, véhicule, transit',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '09:00:00', end: '09:35:00', cfg: C({ atis: 'D', qnh: 1018, wind: { dir: 250, spd: 12 } }),
    brief: 'Séance de progression : configuration 25, ATIS D, QNH 1018, vent 250°/12 kt. L’autre position est tenue par le simulateur.',
    traffic: [
      { cs: 'FGLRT', type: 'DR40', kind: 'dep', rules: 'VFR', stand: 'X1', dest: 'LFLC', destName: 'Clermont-Ferrand', route: ['WA', 'W'], call: '09:00:30' },
      { cs: 'AFR1234', rt: 'Air France 1234', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V3', dest: 'LFPO', destName: 'Orly', sid: 'KELUK 1W', squawk: '3201', call: '09:01:30', pushAt: '09:05:00' },
      { cs: 'FGMLT', type: 'C172', kind: 'arr', rules: 'VFR', from: 'LFLB', fromName: 'Chambéry', entry: 'E', startNM: 6, call: '09:02:30', wantsBase: true },
      { cs: 'FHAVA', type: 'R44', kind: 'dep', rules: 'VFR', stand: 'S1', dest: 'LFLY', destName: 'Bron', route: ['EA', 'E'], call: '09:03:30', readyDelay: 30 },
      { cs: 'EZY2201', rt: 'Easy 2201', lang: 'en', type: 'A319', kind: 'arr', rules: 'IFR', from: 'EGKK', startNM: 15, call: '09:08:00' },
      { cs: 'TAP1047', rt: 'Air Portugal 1047', lang: 'en', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V5', dest: 'LPPR', destName: 'Porto', sid: 'MEN 1R', squawk: '3203', appFL: 70, ctot: '09:20', call: '09:08:30' },
      { cs: 'FBTXB', type: 'TB20', kind: 'arr', rules: 'VFR', from: 'LFBO', fromName: 'Toulouse', entry: 'W', startNM: 6, call: '09:09:30' },
      { cs: 'MAINT', rt: 'Véhicule maintenance', kind: 'veh', type: 'VEH', at: 'TWR', dest: 'GLIDE', via: ['C1'], call: '09:12:00', msg: { initial: 'Bastié Sol, Véhicule maintenance, bonjour, au pied de la Tour, demande à procéder jusqu’au Glide via C1' } },
      { cs: 'FGKPQ', type: 'PA28', kind: 'dep', rules: 'VFR', fpl: true, stand: 'Y2', dest: 'LSGG', destName: 'Genève', route: ['EA', 'E'], call: '09:13:00' },
      { cs: 'OOJAC', lang: 'en', type: 'TB10', kind: 'tran', rules: 'VFR', from: 'LFBD', fromName: 'Bordeaux', dest: 'LSGS', destName: 'Sion', entry: 'W', startNM: 4, route: ['W', 'WA', 'EA', 'E'], exitPt: 'E', call: '09:15:00' },
      { cs: 'DLH4AB', rt: 'Lufthansa 4 Alpha Bravo', lang: 'en', type: 'A321', kind: 'arr', rules: 'IFR', from: 'EDDF', startNM: 16, call: '09:19:30' },
      { cs: 'FHBXX', type: 'BE20', kind: 'dep', rules: 'IFR', stand: 'Z1', dest: 'LFPB', destName: 'Le Bourget', sid: 'DJL 1W', squawk: '3204', call: '09:18:00' },
      { cs: 'FGJAV', type: 'C172', kind: 'arr', rules: 'VFR', from: 'LFLC', fromName: 'Clermont-Ferrand', entry: 'W', startNM: 7, call: '09:22:00', tdp: true, tdpN: 1 }
    ]
  });

  S.push({
    id: 'S2', livret: 'S', title: 'Séance face à l’est', sub: 'Pistes 07 : rattrapage, approche VOR, circuits main droite, repoussages',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '15:30:00', end: '16:05:00', cfg: C({ qfu: '07', atis: 'L', qnh: 1012, wind: { dir: 70, spd: 14 } }),
    brief: 'Configuration 07, ATIS L, QNH 1012, vent 070°/14 kt. En 07, MTL et RETNO se coordonnent avec l’APP ; T1 repousse toujours face à l’ouest.',
    traffic: [
      { cs: 'HOP5521', rt: 'Hop 5521', type: 'AT72', kind: 'dep', rules: 'IFR', stand: 'W3', dest: 'LFRS', destName: 'Nantes', sid: 'KELUK 1E', squawk: '3301', call: '15:30:30', seq: 1 },
      { cs: 'FGAJP', type: 'C172', kind: 'dep', rules: 'VFR', stand: 'X2', dest: 'LFLS', destName: 'Grenoble', route: ['EA', 'E'], call: '15:31:00' },
      { cs: 'DEFXA', lang: 'en', type: 'TB10', kind: 'arr', rules: 'VFR', from: 'EDNY', entry: 'W', startNM: 6, call: '15:32:00', wantsBase: true },
      { cs: 'AFR7720', rt: 'Air France 7720', type: 'A320', kind: 'arr', rules: 'IFR', from: 'LFPG', startNM: 13, call: '15:34:00' },
      { cs: 'BAW331', rt: 'Speedbird 331', lang: 'en', type: 'A332', kind: 'dep', rules: 'IFR', stand: 'T2', dest: 'EGLL', destName: 'London', sid: 'ATN 1E', squawk: '3302', call: '15:33:30', seq: 2 },
      { cs: 'RAM971', rt: 'Royal Air Maroc 971', lang: 'en', type: 'B738', kind: 'dep', rules: 'IFR', stand: 'T1', dest: 'GMMN', destName: 'Casablanca', sid: 'MTL 1E', squawk: '3303', appFL: 90, call: '15:37:30' },
      { cs: 'FGRZB', type: 'DR40', kind: 'arr', rules: 'VFR', from: 'LFLB', entry: 'E', startNM: 5, call: '15:40:00', tdp: true, tdpN: 1 },
      { cs: 'FHDLE', type: 'EC45', kind: 'dep', rules: 'VFR', stand: 'S2', dest: 'LFBO', destName: 'Toulouse', route: ['WA', 'W'], call: '15:42:00', readyDelay: 30 },
      { cs: 'FBNOP', type: 'PA28', kind: 'tran', rules: 'VFR', from: 'LFLB', fromName: 'Chambéry', dest: 'LFBD', destName: 'Bordeaux', entry: 'E', startNM: 4, route: ['E', 'EA', 'WA', 'W'], exitPt: 'W', call: '15:44:00' },
      { cs: 'KLM1281', rt: 'KLM 1281', lang: 'en', type: 'B738', kind: 'arr', rules: 'IFR', from: 'EHAM', startNM: 15, call: '15:49:00' }
    ]
  });

  S.push({
    id: 'S3', livret: 'S', title: 'Météo dégradée puis retour VMC', sub: 'VFR spécial avec départs et arrivées IFR, puis réouverture de la piste secondaire',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '08:30:00', end: '08:58:00', cfg: C({ atis: 'A', qnh: 1009, wind: { dir: 230, spd: 8 }, met: 'SVFR', vis: 3000, ceiling: 1200 }),
    brief: 'Visibilité 3000 m, plafond 1200 ft : VFR spécial, piste 25R seule. Retour VMC annoncé vers 08h45.',
    traffic: [
      { cs: 'FGTOA', type: 'DR40', kind: 'dep', rules: 'VFR', stand: 'Y1', dest: 'LFBD', destName: 'Bordeaux', route: ['WA', 'W'], call: '08:30:30' },
      { cs: 'AFR6102', rt: 'Air France 6102', type: 'A320', kind: 'dep', rules: 'IFR', stand: 'V3', dest: 'LFMN', destName: 'Nice', sid: 'MTL 1W', squawk: '3401', call: '08:31:00' },
      { cs: 'FGLAB', type: 'C172', kind: 'arr', rules: 'VFR', from: 'LFLB', fromName: 'Chambéry', entry: 'E', startNM: 5, call: '08:33:00' },
      { cs: 'HOP7781', rt: 'Hop 7781', type: 'CRJ1', kind: 'dep', rules: 'IFR', stand: 'W2', dest: 'LFST', destName: 'Strasbourg', sid: 'DJL 1W', squawk: '3402', call: '08:36:00' },
      { cs: 'EZY4411', rt: 'Easy 4411', lang: 'en', type: 'A320', kind: 'arr', rules: 'IFR', from: 'EGGW', startNM: 19, call: '08:41:30' },
      { cs: 'FHBVA', type: 'TB20', kind: 'arr', rules: 'VFR', from: 'LFBO', entry: 'W', startNM: 6, call: '08:46:00', wantsBase: true },
      { cs: 'FGPMU', type: 'PA28', kind: 'dep', rules: 'VFR', stand: 'X3', dest: 'LFLC', destName: 'Clermont-Ferrand', route: ['WA', 'W'], call: '08:46:30' }
    ],
    events: [{ t: '08:45:00', do: 'cfg', set: { met: 'VMC', vis: 8000, ceiling: 2500, atis: 'B' }, text: 'Chef de Tour : retour aux conditions VMC, ATIS Bravo. Piste secondaire et FATO rouvertes (barrettes, PAPI 25L, marqueurs 18 NM retirés).' }]
  });

  S.push({
    id: 'S4', livret: 'S', title: 'Situations particulières', sub: 'R4088, panne de glide, péril aviaire et API, piste mouillée, sillage',
    position: 'LOC', positions: ['LOC', 'SOL'], time: '14:00:00', end: '14:32:00', cfg: C({ atis: 'H', qnh: 1015, wind: { dir: 240, spd: 10 } }),
    brief: 'Séance chargée en événements. Pense au Chef de Tour et à l’APP à chaque situation dégradée.',
    traffic: [
      { cs: 'AFR090', rt: 'Air France 090', type: 'B744', kind: 'dep', rules: 'IFR', stand: 'T2', dest: 'KJFK', destName: 'New York', sid: 'MEN 1R', squawk: '3501', appFL: 80, call: '14:01:00' },
      { cs: 'CTM1520', rt: 'Cotam 1520', type: 'C160', kind: 'dep', rules: 'IFR', stand: 'W2', dest: 'LFPV', destName: 'Villacoublay', sid: 'ATN 1W', sidPlan: 'ATN 1W', squawk: '3502', call: '14:04:00' },
      { cs: 'AFR7650', rt: 'Air France 7650', type: 'A320', kind: 'arr', rules: 'IFR', from: 'LFPO', startNM: 14, call: '14:09:30' },
      { cs: 'FGHJK', type: 'DR40', kind: 'arr', rules: 'VFR', from: 'LFBA', entry: 'W', startNM: 6, call: '14:11:00' },
      { cs: 'EZY8021', rt: 'Easy 8021', lang: 'en', type: 'B738', kind: 'arr', rules: 'IFR', from: 'EGKK', startNM: 15, call: '14:16:30', birdsGA: true },
      { cs: 'FHJKL', type: 'EC45', kind: 'dep', rules: 'VFR', stand: 'S2', dest: 'LFMN', route: ['EA', 'E'], call: '14:14:00', readyDelay: 30 },
      { cs: 'FGTRA', type: 'C172', kind: 'dep', rules: 'VFR', stand: 'X1', dest: 'LFLB', route: ['EA', 'E'], call: '14:19:00' }
    ],
    events: [
      { t: '14:02:00', do: 'r4088', on: true },
      { t: '14:08:00', do: 'glide', ok: false },
      { t: '14:12:30', do: 'glide', ok: true },
      { t: '14:13:30', do: 'glideConfirm' },
      { t: '14:18:00', do: 'birds', where: { u: 80, v: 0 } },
      { t: '14:21:00', do: 'cfg', set: { wet: true }, text: 'Chef de Tour : il pleut, nouvel ATIS en préparation.' },
      { t: '14:24:00', do: 'nobirds' }
    ]
  });

  // Séances de synthèse : les arrivées et transits apparaissent peu avant leur premier appel.
  const hms = t => { const p = t.split(':').map(Number); return p[0] * 3600 + p[1] * 60 + (p[2] || 0); };
  const fmt = s => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':');
  S.filter(x => x.livret === 'S').forEach(x => x.traffic.forEach(t => {
    if (!t.call || t.spawnT || !(t.kind === 'arr' || t.kind === 'tran')) return;
    const ifr = t.rules === 'IFR';
    t.spawnT = fmt(hms(t.call) - (ifr ? 150 : 70)); t.startNM = ifr ? 14 : 4.5;
  }));
  ADI.SCN = S;
})();

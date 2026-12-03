/* Phraséologie : catalogue des blocs, rendu FR/EN, collationnements, contrôle de l'ordre des éléments.
   Un message contrôleur = { to: indicatif, items: [{k, ...paramètres}] }. */
(function () {
  const W = ADI.W;
  const rwyTxt = (r, lang) => { const R = W.RWY[r]; if (!R) return r; return lang === 'en' ? (R.fato ? r : 'runway ' + r) : (R.fato ? r : 'piste ' + r); };
  const sideTxt = (r, lang) => {
    // circuits au sud : 25L/25R main gauche, 07R/07L main droite
    const left = r && r.startsWith('25');
    return lang === 'en' ? (left ? 'left-hand' : 'right-hand') : (left ? 'main gauche' : 'main droite');
  };
  const typeName = (ac, lang) => ac ? (W.T[ac.type] ? W.T[ac.type].fr : ac.type) : '';
  const fmtHM = s => { s = Math.round(s); const h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; return String(h).padStart(2, '0') + String(m).padStart(2, '0'); };
  const windTxt = (sim, lang) => { const w = sim.cfg.wind; return lang === 'en' ? `wind ${String(w.dir).padStart(3, '0')} degrees ${w.spd} knots` : `vent ${String(w.dir).padStart(3, '0')} degrés ${w.spd} nœuds`; };
  const unitTxt = (u, lang) => { const U = W.UNIT[u]; return U ? `${lang === 'en' ? U.en : U.fr} ${U.f}` : u; };
  const reportTxt = (p, lang) => {
    const fr = { 'vent arrière': 'vent arrière', base: 'base', finale: 'finale', '4NM': '4 nautiques finale', 'avant SA': 'avant SA', ouverture: 'à l’ouverture', 'en vue': 'en vue', 'piste dégagée': 'piste dégagée', prêt: 'prêt' };
    const en = { 'vent arrière': 'downwind', base: 'base', finale: 'final', '4NM': '4 miles final', 'avant SA': 'before SA', ouverture: 'breaking', 'en vue': 'in sight', 'piste dégagée': 'runway vacated', prêt: 'when ready' };
    return (lang === 'en' ? en[p] : fr[p]) || p;
  };

  /* Catalogue. g = groupe d'affichage ; p = paramètres ; fr/en = rendu ; rb = collationnement. */
  const B = {
    station: { g: 'base', l: 'Station', fr: (it, c) => W.UNIT[c.unit].fr, en: (it, c) => W.UNIT[c.unit].en },
    hello: { g: 'base', l: 'Bonjour', fr: () => 'bonjour', en: () => 'good morning' },
    listen: { g: 'base', l: 'J’écoute', fr: () => 'j’écoute', en: () => 'pass your message' },
    callback: { g: 'base', l: 'Je vous rappelle', fr: () => 'je vous rappelle', en: () => 'I call you back' },
    standby: { g: 'base', l: 'Attendez', fr: () => 'attendez', en: () => 'stand by' },
    roger: { g: 'base', l: 'Roger', fr: () => 'roger', en: () => 'roger' },
    correct: { g: 'base', l: 'Correct', fr: () => 'correct', en: () => 'correct' },
    negative: { g: 'base', l: 'Négatif', fr: () => 'négatif', en: () => 'negative' },
    approved: { g: 'base', l: 'Approuvé', fr: () => 'approuvé', en: () => 'approved' },
    unable: { g: 'base', l: 'Impossible', fr: () => 'impossible', en: () => 'unable' },
    identified: { g: 'base', l: 'Identifié', fr: () => 'identifié', en: () => 'identified' },
    goodbye: { g: 'base', l: 'Au revoir', fr: () => 'au revoir', en: () => 'goodbye' },
    breakbreak: { g: 'base', l: 'Break break', fr: () => 'break break', en: () => 'break break' },

    // --- Sol ---
    startup: { g: 'sol', l: 'Mise en route approuvée', fr: () => 'mise en route approuvée', en: () => 'start-up approved', rb: { fr: 'mise en route approuvée', en: 'start-up approved' } },
    slot: { g: 'sol', l: 'Créneau', fr: (it, c) => 'créneau ' + fmtHM(c.ac.ctot), en: (it, c) => 'slot ' + fmtHM(c.ac.ctot), rb: { fr: (it, c) => 'créneau ' + fmtHM(c.ac.ctot), en: (it, c) => 'slot ' + fmtHM(c.ac.ctot) } },
    reportCopy: { g: 'sol', l: 'Rappelez prêt à copier', fr: () => 'rappelez prêt à copier', en: () => 'report ready to copy', rb: { fr: 'je rappelle prêt à copier', en: 'reporting ready to copy' } },
    askCopy: { g: 'sol', l: 'Prêt à copier ?', fr: () => 'êtes-vous prêt à copier la clairance ?', en: () => 'are you ready to copy ATC clearance?' },
    amended: { g: 'sol', l: 'Modification de clairance', fr: () => 'modification de clairance, rappelez prêt à copier', en: () => 'amended clearance, report ready to copy' },
    sid: { g: 'sol', l: 'Départ (SID)', p: ['sid'], fr: it => 'départ ' + it.sid, en: it => it.sid + ' departure', rb: { fr: it => 'départ ' + it.sid, en: it => it.sid + ' departure' } },
    omni: { g: 'sol', l: 'Départ omnidirectionnel', p: ['alt'], fr: it => `réautorisé, départ omnidirectionnel, restez dans l’axe de la piste jusqu’à ${it.alt || 5000} pieds QNH`, en: it => `recleared, omnidirectional departure, continue runway track, climb ${it.alt || 5000} feet QNH`, rb: { fr: it => `réautorisé ${it.alt || 5000} pieds dans l’axe`, en: it => `recleared ${it.alt || 5000} feet on runway track` } },
    fl: { g: 'sol', l: 'Niveau', p: ['fl'], fr: it => 'niveau ' + it.fl, en: it => 'flight level ' + it.fl, rb: { fr: it => 'niveau ' + it.fl, en: it => 'flight level ' + it.fl } },
    squawk: { g: 'sol', l: 'Transpondeur', p: ['code'], fr: it => 'transpondeur ' + it.code, en: it => 'squawk ' + it.code, rb: { fr: it => 'transpondeur ' + it.code, en: it => 'squawk ' + it.code } },
    reportPush: { g: 'sol', l: 'Rappelez prêt au repoussage', fr: () => 'rappelez prêt pour le repoussage', en: () => 'report ready for pushback', rb: { fr: 'je rappelle prêt pour le repoussage', en: 'reporting ready for pushback' } },
    push: { g: 'sol', l: 'Repoussage approuvé', p: ['dir'], fr: it => 'repoussage approuvé face à l’' + (it.dir === 'W' ? 'ouest' : 'est'), en: it => 'pushback facing ' + (it.dir === 'W' ? 'west' : 'east') + ' approved', rb: { fr: it => 'je repousse face à l’' + (it.dir === 'W' ? 'ouest' : 'est'), en: it => 'pushback facing ' + (it.dir === 'W' ? 'west' : 'east') + ' approved' } },
    reportTaxi: { g: 'sol', l: 'Rappelez prêt à rouler', fr: () => 'rappelez prêt à rouler', en: () => 'report ready to taxi', rb: { fr: 'je rappelle prêt à rouler', en: 'reporting ready to taxi' } },
    qnh: { g: 'sol', l: 'QNH', fr: (it, c) => 'QNH ' + c.sim.cfg.qnh, en: (it, c) => 'QNH ' + c.sim.cfg.qnh, rb: { fr: (it, c) => 'QNH ' + c.sim.cfg.qnh, en: (it, c) => 'QNH ' + c.sim.cfg.qnh } },
    expect: { g: 'sol', l: 'Prévoyez piste', p: ['rwy'], fr: it => 'prévoyez ' + rwyTxt(it.rwy, 'fr'), en: it => 'expect ' + rwyTxt(it.rwy, 'en'), rb: { fr: it => 'je prévois ' + rwyTxt(it.rwy, 'fr'), en: it => 'expecting ' + rwyTxt(it.rwy, 'en') } },
    giveWay: { g: 'sol', l: 'Laissez passer', p: ['target', 'side'], fr: (it, c) => `laissez passer le ${typeName(c.sim.get(it.target))}${it.side ? ' venant de votre ' + (it.side === 'L' ? 'gauche' : 'droite') : ''}`, en: (it, c) => `give way to the ${typeName(c.sim.get(it.target))}${it.side ? ' coming from your ' + (it.side === 'L' ? 'left' : 'right') : ''}`, rb: { fr: (it, c) => `je laisse passer le ${typeName(c.sim.get(it.target))}`, en: (it, c) => `giving way to the ${typeName(c.sim.get(it.target))}` } },
    follow: { g: 'loc', l: 'Suivez', p: ['target'], fr: (it, c) => `suivez le ${typeName(c.sim.get(it.target))}${legTxt(c.sim.get(it.target), 'fr')}`, en: (it, c) => `follow the ${typeName(c.sim.get(it.target))}${legTxt(c.sim.get(it.target), 'en')}`, rb: { fr: (it, c) => `je suis le ${typeName(c.sim.get(it.target))}`, en: (it, c) => `following the ${typeName(c.sim.get(it.target))}` } },
    taxiHP: { g: 'sol', l: 'Roulez point d’attente', p: ['hp'], fr: (it) => it.inter ? `roulez point d’attente ${rwyTxt(it.rwy, 'fr')}, intersection ${it.hp}` : `roulez point d’attente ${it.hp} ${rwyTxt(it.rwy, 'fr')}`, en: (it) => it.inter ? `taxi holding point ${rwyTxt(it.rwy, 'en')}, intersection ${it.hp}` : `taxi holding point ${it.hp} ${rwyTxt(it.rwy, 'en')}`, rb: { fr: it => `je roule point d’attente ${it.hp} ${rwyTxt(it.rwy, 'fr')}`, en: it => `taxiing holding point ${it.hp} ${rwyTxt(it.rwy, 'en')}` } },
    taxiStand: { g: 'sol', l: 'Roulez poste', p: ['stand'], fr: it => 'roulez poste ' + it.stand, en: it => 'taxi stand ' + it.stand, rb: { fr: it => 'je roule poste ' + it.stand, en: it => 'taxiing stand ' + it.stand } },
    via: { g: 'sol', l: 'Via', p: ['tw'], fr: it => 'via ' + it.tw.join(', '), en: it => 'via ' + it.tw.join(', '), rb: { fr: it => 'via ' + it.tw.join(', '), en: it => 'via ' + it.tw.join(', ') } },
    proceed: { g: 'sol', l: 'Procédez', p: ['dest'], fr: it => 'procédez ' + placeTxt(it.dest, 'fr'), en: it => 'proceed ' + placeTxt(it.dest, 'en'), rb: { fr: it => 'je procède ' + placeTxt(it.dest, 'fr'), en: it => 'proceeding ' + placeTxt(it.dest, 'en') } },
    tow: { g: 'sol', l: 'Tractage approuvé', p: ['dest'], fr: it => 'tractage approuvé ' + placeTxt(it.dest || 'FOX', 'fr'), en: it => 'tow approved ' + placeTxt(it.dest || 'FOX', 'en'), rb: { fr: 'on débute le tractage', en: 'starting tow' } },
    holdShort: { g: 'sol', l: 'Maintenez avant point d’attente', p: ['hp'], fr: it => 'maintenez avant point d’attente ' + it.hp + (it.rwy ? ' ' + rwyTxt(it.rwy, 'fr') : ''), en: it => 'hold short of holding point ' + it.hp + (it.rwy ? ' ' + rwyTxt(it.rwy, 'en') : ''), rb: { fr: it => 'je maintiens avant point d’attente ' + it.hp, en: it => 'holding short of holding point ' + it.hp } },
    holdPos: { g: 'sol', l: 'Maintenez position', fr: () => 'maintenez position', en: () => 'hold position', rb: { fr: 'je maintiens position', en: 'holding position' } },
    contact: { g: 'sol', l: 'Contactez', p: ['unit'], fr: it => 'contactez ' + unitTxt(it.unit, 'fr'), en: it => 'contact ' + unitTxt(it.unit, 'en'), rb: { fr: it => 'je contacte ' + unitTxt(it.unit, 'fr'), en: it => 'contacting ' + unitTxt(it.unit, 'en') } },
    leaveFreq: { g: 'sol', l: 'Quittez la fréquence', fr: () => 'quittez la fréquence', en: () => 'leave frequency', rb: { fr: 'je quitte la fréquence', en: 'leaving frequency' } },
    traffic: { g: 'info', l: 'Information de trafic', p: ['target', 'txt'], fr: (it, c) => trafficTxt(it, c, 'fr'), en: (it, c) => trafficTxt(it, c, 'en') },
    reason: { g: 'info', l: 'Cause', p: ['why'], fr: it => reasonTxt(it.why, 'fr'), en: it => reasonTxt(it.why, 'en') },
    fullCs: { g: 'info', l: 'Indicatif complet', fr: () => 'pour information un autre aéronef avec un indicatif similaire, utilisez votre indicatif d’appel complet jusqu’à nouvel avis', en: () => 'use full callsign until further advised, due aircraft with similar callsign', rb: { fr: 'roger', en: 'roger' } },

    // --- Tour ---
    cross: { g: 'loc', l: 'Traversez piste', p: ['rwy'], fr: it => 'traversez ' + rwyTxt(it.rwy, 'fr'), en: it => 'cross ' + rwyTxt(it.rwy, 'en'), rb: { fr: it => 'je traverse ' + rwyTxt(it.rwy, 'fr'), en: it => 'crossing ' + rwyTxt(it.rwy, 'en') } },
    behind: { g: 'loc', l: 'Derrière (conditionnel)', p: ['target'], fr: (it, c) => `derrière le ${typeName(c.sim.get(it.target))}${legTxt(c.sim.get(it.target), 'fr')}`, en: (it, c) => `behind the ${typeName(c.sim.get(it.target))}${legTxt(c.sim.get(it.target), 'en')}`, rb: { fr: (it, c) => `derrière le ${typeName(c.sim.get(it.target))}`, en: (it, c) => `behind the ${typeName(c.sim.get(it.target))}` } },
    lineup: { g: 'loc', l: 'Alignez-vous', p: ['rwy', 'hp'], fr: it => `alignez-vous ${rwyTxt(it.rwy, 'fr')}${it.hp ? ', intersection ' + it.hp : ''}`, en: it => `line up ${rwyTxt(it.rwy, 'en')}${it.hp ? ', intersection ' + it.hp : ''}`, rb: { fr: it => `je m’aligne ${rwyTxt(it.rwy, 'fr')}`, en: it => `lining up ${rwyTxt(it.rwy, 'en')}` } },
    lineupWait: { g: 'loc', l: 'Alignez-vous et attendez', p: ['rwy', 'hp'], fr: it => `alignez-vous et attendez ${rwyTxt(it.rwy, 'fr')}${it.hp ? ', intersection ' + it.hp : ''}`, en: it => `line up and wait ${rwyTxt(it.rwy, 'en')}${it.hp ? ', intersection ' + it.hp : ''}`, rb: { fr: it => `je m’aligne et j’attends ${rwyTxt(it.rwy, 'fr')}`, en: it => `lining up and waiting ${rwyTxt(it.rwy, 'en')}` } },
    behindEnd: { g: 'loc', l: '… derrière', fr: () => 'derrière', en: () => 'behind', rb: { fr: 'derrière', en: 'behind' } },
    rwy: { g: 'loc', l: 'Piste', p: ['rwy'], fr: it => rwyTxt(it.rwy, 'fr'), en: it => rwyTxt(it.rwy, 'en'), rb: { fr: it => rwyTxt(it.rwy, 'fr'), en: it => rwyTxt(it.rwy, 'en') } },
    ctoff: { g: 'loc', l: 'Autorisé décollage', fr: () => 'autorisé décollage', en: () => 'cleared for take-off', rb: { fr: 'je décolle', en: 'taking off' } },
    cland: { g: 'loc', l: 'Autorisé atterrissage', fr: () => 'autorisé atterrissage', en: () => 'cleared to land', rb: { fr: 'j’atterris', en: 'landing' } },
    ctouch: { g: 'loc', l: 'Autorisé toucher', fr: () => 'autorisé toucher', en: () => 'cleared touch and go', rb: { fr: 'je touche', en: 'touch and go' } },
    wind: { g: 'loc', l: 'Vent', fr: (it, c) => windTxt(c.sim, 'fr'), en: (it, c) => windTxt(c.sim, 'en') },
    wet: { g: 'loc', l: 'Piste mouillée', fr: () => 'attention pluie, piste mouillée', en: () => 'caution rain, runway wet' },
    wake: { g: 'loc', l: 'Attention turbulence de sillage', fr: () => 'attention turbulence de sillage', en: () => 'caution wake turbulence' },
    number: { g: 'loc', l: 'Numéro', p: ['n'], fr: it => 'numéro ' + it.n, en: it => 'number ' + it.n, rb: { fr: it => 'numéro ' + it.n, en: it => 'number ' + it.n } },
    report: { g: 'loc', l: 'Rappelez', p: ['pt'], fr: it => 'rappelez ' + reportTxt(it.pt, 'fr'), en: it => 'report ' + reportTxt(it.pt, 'en'), rb: { fr: it => 'je rappelle ' + reportTxt(it.pt, 'fr'), en: it => 'reporting ' + reportTxt(it.pt, 'en') } },
    clearedTo: { g: 'loc', l: 'Autorisé jusqu’à … via …', p: ['pt', 'via'], fr: (it, c) => `autorisé jusqu’à ${it.pt}${it.via && it.via.length ? ' via ' + it.via.join(', ') : ''}, 2700 pieds QNH ${c.sim.cfg.qnh}`, en: (it, c) => `cleared to ${it.pt}${it.via && it.via.length ? ' via ' + it.via.join(', ') : ''}, 2700 feet QNH ${c.sim.cfg.qnh}`, rb: { fr: (it, c) => `je procède ${(it.via || []).concat(it.pt).join(', ')}, 2700 pieds QNH ${c.sim.cfg.qnh}`, en: (it, c) => `proceeding ${(it.via || []).concat(it.pt).join(', ')}, 2700 feet QNH ${c.sim.cfg.qnh}` } },
    joinDW: { g: 'loc', l: 'Entrez vent arrière', p: ['rwy'], fr: it => `entrez vent arrière ${sideTxt(it.rwy, 'fr')} ${rwyTxt(it.rwy, 'fr')}`, en: it => `join ${sideTxt(it.rwy, 'en')} downwind ${rwyTxt(it.rwy, 'en')}`, rb: { fr: it => `j’entre vent arrière ${sideTxt(it.rwy, 'fr')} ${rwyTxt(it.rwy, 'fr')}`, en: it => `joining ${sideTxt(it.rwy, 'en')} downwind ${rwyTxt(it.rwy, 'en')}` } },
    joinBase: { g: 'loc', l: 'Entrez base', p: ['rwy'], fr: it => `entrez base ${sideTxt(it.rwy, 'fr')} ${rwyTxt(it.rwy, 'fr')}`, en: it => `join ${sideTxt(it.rwy, 'en')} base ${rwyTxt(it.rwy, 'en')}`, rb: { fr: it => `j’entre base ${sideTxt(it.rwy, 'fr')} ${rwyTxt(it.rwy, 'fr')}`, en: it => `joining ${sideTxt(it.rwy, 'en')} base ${rwyTxt(it.rwy, 'en')}` } },
    continueApp: { g: 'loc', l: 'Continuez', fr: () => 'continuez', en: () => 'continue approach', rb: { fr: 'je continue', en: 'continuing' } },
    goAround: { g: 'loc', l: 'Remettez les gaz', fr: () => 'remettez les gaz', en: () => 'go around', rb: { fr: 'je remets les gaz', en: 'going around' } },
    missed: { g: 'loc', l: 'API standard', fr: () => 'procédure standard d’approche interrompue', en: () => 'standard missed approach procedure' },
    holdVisual: { g: 'loc', l: 'Attendez à vue verticale', p: ['pt'], fr: it => 'attendez à vue verticale ' + it.pt, en: it => 'hold visual over ' + it.pt, rb: { fr: it => 'j’attends à vue verticale ' + it.pt, en: it => 'holding visual over ' + it.pt } },
    svfrDep: { g: 'loc', l: 'Autorisé départ VFR spécial', p: ['via'], fr: (it, c) => `autorisé départ VFR spécial via ${(it.via || []).join(', ')}, 2700 pieds QNH ${c.sim.cfg.qnh}`, en: (it, c) => `cleared special VFR departure via ${(it.via || []).join(', ')}, 2700 feet QNH ${c.sim.cfg.qnh}`, rb: { fr: (it, c) => `départ VFR spécial via ${(it.via || []).join(', ')}, 2700 pieds QNH ${c.sim.cfg.qnh}`, en: (it, c) => `special VFR departure via ${(it.via || []).join(', ')}, 2700 feet QNH ${c.sim.cfg.qnh}` } },
    svfrArr: { g: 'loc', l: 'Autorisé arrivée VFR spécial', p: ['via'], fr: (it, c) => `autorisé arrivée VFR spécial jusqu’à SA via ${(it.via || []).join(', ')}, 2700 pieds QNH ${c.sim.cfg.qnh}`, en: (it, c) => `cleared special VFR arrival to SA via ${(it.via || []).join(', ')}, 2700 feet QNH ${c.sim.cfg.qnh}`, rb: { fr: (it, c) => `arrivée VFR spécial ${(it.via || []).concat('SA').join(', ')}, 2700 pieds QNH ${c.sim.cfg.qnh}`, en: (it, c) => `special VFR arrival ${(it.via || []).concat('SA').join(', ')}, 2700 feet QNH ${c.sim.cfg.qnh}` } },
    leaveCtr: { g: 'loc', l: '7000, quittez l’espace contrôlé', fr: () => 'transpondeur 7000, quittez l’espace aérien contrôlé, information de vol disponible sur Bastié Info 135.205', en: () => 'squawk 7000, leave controlled airspace, flight information service available on Bastié Information 135.205', rb: { fr: 'transpondeur 7000, je quitte la fréquence', en: 'squawk 7000, leaving frequency' } },
    translate: { g: 'loc', l: 'Translatez FATO', p: ['rwy'], fr: it => 'translatez jusqu’à ' + (it.rwy || 'FATO 25'), en: it => 'air-taxi to ' + (it.rwy || 'FATO 25'), rb: { fr: it => 'je translate jusqu’à ' + (it.rwy || 'FATO 25'), en: it => 'air-taxiing to ' + (it.rwy || 'FATO 25') } },
    climb: { g: 'loc', l: 'Montez niveau', p: ['fl'], fr: it => 'montez niveau ' + it.fl, en: it => 'climb flight level ' + it.fl, rb: { fr: it => 'je monte niveau ' + it.fl, en: it => 'climbing flight level ' + it.fl } },
    maintain2700: { g: 'loc', l: 'Maintenez 2700 ft', fr: () => 'maintenez 2700 pieds', en: () => 'maintain 2700 feet', rb: { fr: 'je maintiens 2700 pieds', en: 'maintaining 2700 feet' } },
    turnLeftTo: { g: 'loc', l: 'Négatif, virage à gauche', p: ['via'], fr: (it, c) => `négatif, virage à gauche vers ${(it.via || []).join(', ')}, 2700 pieds QNH`, en: (it, c) => `negative, left turn to ${(it.via || []).join(', ')}, 2700 feet QNH` },
    birds: { g: 'loc', l: 'Péril aviaire', fr: () => 'attention péril aviaire, vol d’oiseaux en bout de piste', en: () => 'caution bird hazard, a flock of birds at the end of the runway' },
    windshear: { g: 'loc', l: 'Cisaillement de vent', fr: () => 'cisaillement de vent signalé dans les 300 derniers pieds de la finale, perte de vitesse jusqu’à 15 nœuds', en: () => 'wind shear has been reported last 300 feet of final approach with a loss of airspeed up to 15 knots' },
    glideUS: { g: 'loc', l: 'Glide hors service', fr: (it, c) => 'glide hors service, QNH ' + c.sim.cfg.qnh, en: (it, c) => 'glide unserviceable, QNH ' + c.sim.cfg.qnh },
    intentions: { g: 'loc', l: 'Indiquez intentions', fr: () => 'indiquez intentions', en: () => 'report intentions' },
    ident: { g: 'loc', l: 'Si vous me recevez, IDENT', fr: () => 'si vous me recevez, transpondeur IDENT', en: () => 'if you read, squawk IDENT' },
    identSeen: { g: 'loc', l: 'IDENT observé', fr: () => 'IDENT observé, vous êtes en panne d’émission, accusez réception de tous mes messages par IDENT', en: () => 'IDENT observed, transmitter failure, acknowledge all messages by IDENT' },
    enterRwy: { g: 'loc', l: 'Pénétrez et remontez la piste', p: ['rwy', 'hp'], fr: it => `pénétrez et remontez ${rwyTxt(it.rwy, 'fr')}, rappelez piste dégagée sur ${it.hp}`, en: it => `enter and backtrack ${rwyTxt(it.rwy, 'en')}, report vacated at ${it.hp}`, rb: { fr: it => `je pénètre et remonte ${rwyTxt(it.rwy, 'fr')}`, en: it => `entering and backtracking ${rwyTxt(it.rwy, 'en')}` } },
    stationCalling: { g: 'base', l: 'Station appelant…', noCs: true, fr: (it, c) => `station appelant ${W.UNIT[c.unit].fr}, bonjour, j’écoute`, en: (it, c) => `station calling ${W.UNIT[c.unit].en}, good morning, pass your message` },
    atisInfo: { g: 'info', l: 'Information ATIS', fr: (it, c) => 'information ' + c.sim.cfg.atis, en: (it, c) => 'information ' + c.sim.cfg.atis, rb: { fr: (it, c) => 'information ' + c.sim.cfg.atis, en: (it, c) => 'information ' + c.sim.cfg.atis } },
    rwysInUse: { g: 'info', l: 'Pistes en service', fr: (it, c) => `pistes ${c.sim.cfg.qfu} en service`, en: (it, c) => `runways ${c.sim.cfg.qfu} in use` },
    acceptRwy: { g: 'sol', l: 'Acceptez-vous la piste … ?', p: ['rwy'], fr: it => `acceptez-vous la ${rwyTxt(it.rwy, 'fr')} au départ ?`, en: it => `do you accept ${rwyTxt(it.rwy, 'en')} for departure?` },
    rightTurnN: { g: 'loc', l: 'Virage nord approuvé', fr: (it, c) => `virage à droite vers le nord approuvé, traversez l’axe de la piste ${c.sim.rwyFor('MAIN')}, évitez le survol des agglomérations`, en: (it, c) => `right turn to the north approved, cross runway ${c.sim.rwyFor('MAIN')} centreline, avoid overflying built-up areas`, rb: { fr: 'virage à droite vers le nord, j’évite les agglomérations', en: 'right turn to the north, avoiding built-up areas' } },
    flBelowTA: { g: 'loc', l: 'FL impossible, confirmez altitude', p: ['fl'], fr: it => `niveau ${it.fl} impossible, confirmez demande ${it.fl * 100} pieds QNH`, en: it => `flight level ${it.fl} unable, confirm request ${it.fl * 100} feet QNH` },
    metar: { g: 'info', l: 'Météo Costes', fr: (it, c) => c.sim.cfg.costes || 'METAR de Costes : vent 240° 4 nœuds, visibilité 7 kilomètres, nuages épars 2000 pieds, température 12, point de rosée 9, QNH 1014', en: (it, c) => c.sim.cfg.costesEn || 'Costes METAR: wind 240 degrees 4 knots, visibility 7 kilometres, scattered 2000 feet, temperature 12, dew point 9, QNH 1014' }
  };

  function legTxt(t, lang) {
    if (!t) return '';
    const fr = { final: ' en finale', circ: '', dw: ' en vent arrière', base: ' en base', roll: ' au départ', air: ' au départ', taxi: ' au roulage', lined: ' aligné' };
    const en = { final: ' on final', circ: '', dw: ' on downwind', base: ' on base', roll: ' departing', air: ' departing', taxi: ' taxiing', lined: ' lined up' };
    const k = t.leg || t.ph;
    return (lang === 'en' ? en[k] : fr[k]) || '';
  }
  function placeTxt(p, lang) {
    const fr = { TWR: 'jusqu’au pied de la Tour', GLIDE: 'jusqu’au Glide', FOX: 'à l’aire Fox', SSLIA: 'jusqu’au SSLIA' };
    const en = { TWR: 'to the Tower', GLIDE: 'to the glide', FOX: 'to Fox area', SSLIA: 'to the fire station' };
    if (/^H?[A-G][23]$/.test(p)) return (lang === 'en' ? 'holding point ' : 'point d’attente ') + p.replace(/^H/, '');
    if (W.STANDS[p]) return (lang === 'en' ? 'stand ' : 'poste ') + p;
    if (/^[A-F]1$/.test(p)) return (lang === 'en' ? 'taxiway ' : 'taxiway ') + p;
    return (lang === 'en' ? en[p] : fr[p]) || p;
  }
  function reasonTxt(w, lang) {
    const fr = { wake: 'cause turbulence de sillage', ifr: 'cause trafic IFR', traffic: 'cause trafic', occupied: 'piste occupée', parallel: 'départ piste parallèle' };
    const en = { wake: 'due wake turbulence', ifr: 'due IFR traffic', traffic: 'due traffic', occupied: 'runway occupied', parallel: 'departing parallel runway' };
    return (lang === 'en' ? en[w] : fr[w]) || w;
  }
  function trafficTxt(it, c, lang) {
    if (it.txt) return it.txt;
    const t = c.sim.get(it.target), me = c.ac;
    if (!t) return lang === 'en' ? 'traffic' : 'trafic';
    return ADI.Geo ? ADI.Geo.trafficInfo(c.sim, me, t, lang) : (lang === 'en' ? 'traffic ' : 'trafic ') + typeName(t);
  }

  // Contraintes d'ordre (A avant B si les deux sont présents), d'après le manuel de phraséologie
  const ORDER = [
    ['squawk', 'qnh'], ['qnh', 'expect'], ['expect', 'taxiHP'], ['giveWay', 'taxiHP'], ['taxiHP', 'via'], ['taxiStand', 'via'],
    ['qnh', 'taxiHP'], ['squawk', 'taxiHP'], ['startup', 'slot'], ['sid', 'fl'], ['fl', 'squawk'], ['sid', 'squawk'],
    ['lineup', 'ctoff'], ['rwy', 'ctoff'], ['rwy', 'cland'], ['rwy', 'ctouch'], ['ctoff', 'wind'], ['cland', 'wind'], ['ctouch', 'wind'],
    ['behind', 'lineupWait'], ['lineupWait', 'behindEnd'], ['cross', 'holdShort'], ['holdShort', 'contact'], ['holdPos', 'contact'],
    ['identified', 'clearedTo'], ['clearedTo', 'report'], ['identified', 'report'], ['number', 'report'], ['follow', 'report'], ['wake', 'report'],
    ['joinDW', 'report'], ['translate', 'lineupWait'], ['squawk', 'translate'], ['qnh', 'translate'], ['lineupWait', 'report'],
    ['traffic', 'lineup'], ['traffic', 'rwy'], ['identified', 'contact'], ['svfrDep', 'squawk'], ['svfrDep', 'taxiHP'], ['negative', 'fl'], ['negative', 'via']
  ];

  function ctx(sim, ac, unit) { return { sim, ac, unit }; }
  function csSpoken(ac, lang, full) { return full || !ac.abbrOK ? ac.rt : ac.abbr; }

  function renderItem(it, c, lang) { const b = B[it.k]; if (!b) return '[' + it.k + ']'; return (lang === 'en' ? b.en : b.fr)(it, c); }
  function render(sim, unit, ac, items, opt) {
    opt = opt || {};
    const lang = ac ? ac.lang : 'fr';
    const c = ctx(sim, ac, unit);
    const parts = [];
    if (ac && !(items[0] && B[items[0].k] && B[items[0].k].noCs)) parts.push(opt.full ? ac.rt : (ac.spokenCs || ac.rt));
    items.forEach(it => parts.push(renderItem(it, c, lang)));
    let s = parts.filter(Boolean).join(', ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function readback(sim, unit, ac, items) {
    const lang = ac.lang, c = ctx(sim, ac, unit), parts = [];
    let hasRb = false;
    // décollage/atterrissage : le pilote collationne « piste 25R, je décolle »
    if (ac.rbErr && ac.rbErr.full && !ac.rbErr.done && items.some(it => it.k === ac.rbErr.k)) {
      ac.rbErr.done = true; ac.rbErr.active = true;
      return ac.rbErr.full + ', ' + (ac.spokenCs || ac.rt);
    }
    items.forEach(it => {
      const b = B[it.k]; if (!b || !b.rb) return;
      let r = lang === 'en' ? b.rb.en : b.rb.fr;
      if (typeof r === 'function') r = r(it, c);
      // erreurs de collationnement scénarisées
      if (ac.rbErr && ac.rbErr.k === it.k && !ac.rbErr.done) { r = ac.rbErr.say || r; ac.rbErr.done = true; ac.rbErr.active = true; }
      parts.push(r); hasRb = true;
    });
    if (!hasRb) return null;
    let s = parts.join(', ') + ', ' + (ac.spokenCs || ac.rt);
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function orderIssues(items) {
    const idx = {}; items.forEach((it, i) => { if (idx[it.k] == null) idx[it.k] = i; });
    const out = [];
    ORDER.forEach(([a, b]) => { if (idx[a] != null && idx[b] != null && idx[a] > idx[b]) out.push(`« ${B[a].l} » doit précéder « ${B[b].l} »`); });
    return out;
  }

  ADI.P = { B, render, readback, orderIssues, rwyTxt, typeName, fmtHM, placeTxt, reasonTxt, windTxt, unitTxt, legTxt };
})();

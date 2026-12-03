/* Interlocuteurs au téléphone / interphone : Approche, BNIA, Chef de Tour, SIV, Costes, et la position SOL/LOC automatique. */
(function () {
  const P = ADI.P, G = ADI.Geo;
  const NAMES = { APP: 'Approche', BNIA: 'BNIA', CDT: 'Chef de Tour', SIV: 'Bastié Info (SIV)', COSTES: 'Costes', SOL: 'SOL', LOC: 'LOC' };

  /* Types de messages téléphoniques : libellé, destinataire, paramètres, texte. */
  const KINDS = {
    reqLevel: { to: 'APP', l: 'Demande de niveau initial', need: 'cs', txt: (s, a, from) => `${from === 'SOL' ? 'Bastié Sol' : 'Bastié Tour'}, demande de niveau initial, ${a.cs}, départ ${a.sidGiven || a.sid}` },
    sidChange: { to: 'APP', l: 'Changement de SID (R4088)', need: 'cs', txt: (s, a, from) => `Bastié Sol, changement de SID, ${a.cs}, départ ${a.sid.replace('ATN', 'DJL')}, cause R4088 active` },
    api: { to: 'APP', l: 'Coordination API', need: 'cs', txt: (s, a) => `Bastié Tour, ${a.cs} en approche interrompue standard${a.gaReason ? ', cause ' + a.gaReason : ''}` },
    climb: { to: 'APP', l: 'Demande de montée (VFR)', need: 'cs', p: 'lvl', txt: (s, a, from, d) => `Bastié Tour, acceptes-tu ${a.cs} ${d.lvl || a.climbReq || 'FL75'}, ${a.kind === 'tran' ? 'transit' : 'départ'} VFR${a.fpl ? ' sous plan de vol' : ''}, transpondeur ${a.sq}, route ${(a.route || []).join(', ')} ?` },
    catchup: { to: 'APP', l: 'Rattrapage : demande de clairance', need: 'cs', p: 'lead', txt: (s, a, from, d) => `Bastié Tour, demande de changement de départ de ${a.cs}, cause rattrapage avec ${d.lead || '…'}` },
    visualOK: { to: 'APP', l: 'Approche à vue : approuvé', need: 'cs', txt: (s, a) => `Approuvé, ${a.cs} en approche à vue` },
    visualNO: { to: 'APP', l: 'Approche à vue : refusé', need: 'cs', txt: (s, a) => `Négatif pour ${a.cs}, la piste est occupée` },
    mvlOK: { to: 'CDT', l: 'MVL : accord', need: 'cs', txt: (s, a) => `OK pour la MVL de ${a.cs}` },
    bnia: { to: 'BNIA', l: 'Activation de plan de vol', need: 'cs', txt: (s, a) => `Bastié Tour, bonjour, activation de plan de vol, ${a.cs}, destination ${a.destName || a.dest}, décollage à ${G.hmShort(a.times.tko || s.t)}` },
    bniaDivert: { to: 'BNIA', l: 'Déroutement (PLN)', need: 'cs', txt: (s, a) => `Bastié Tour, ${a.cs} se déroute vers ${a.divertTo || 'Costes'}, estimée ${a.divertEta || '…'}` },
    cdtGlide: { to: 'CDT', l: 'Panne de glide', txt: () => 'Panne de glide 25R, alarme acquittée' },
    cdtApi: { to: 'CDT', l: 'API en cours (cause)', need: 'cs', txt: (s, a) => `${a.cs} en remise de gaz${a.gaReason ? ', cause ' + a.gaReason : ''}` },
    cdtBirds: { to: 'CDT', l: 'Péril aviaire', txt: () => 'Présence d’oiseaux sur / près de la piste, effarouchement à prévoir' },
    cdtFuel: { to: 'CDT', l: 'Flaque de kérosène / taxiway', txt: () => 'Flaque de kérosène sur le taxiway D1 signalée par le FLYCO, fermeture à prévoir' },
    cdtIntrusion: { to: 'CDT', l: 'Intrusion dans la CTR', txt: () => 'Aéronef entré dans la CTR sans contact radio (7000, APW)' },
    cdtRadio: { to: 'CDT', l: 'Panne radio', need: 'cs', txt: (s, a) => `${a.cs} en panne radio (7600)` },
    cdtRadioEnd: { to: 'CDT', l: 'Fin de panne radio', need: 'cs', txt: (s, a) => `Fin de panne radio pour ${a.cs}` },
    cdtWindshear: { to: 'CDT', l: 'Cisaillement de vent', txt: () => 'Cisaillement de vent signalé en courte finale 25R, perte de 15 kt' },
    cdtInspection: { to: 'CDT', l: 'Inspection terminée', txt: () => 'Inspection de piste terminée, rien à signaler' },
    siv: { to: 'SIV', l: 'Est-il chez toi ?', need: 'cs', txt: (s, a) => `Bastié Tour, ${a.cs} est-il en contact avec toi ?` },
    afil: { to: 'SIV', l: 'Dépôt de plan AFIL', need: 'cs', txt: (s, a) => `Bastié Tour, acceptes-tu de déposer un plan AFIL, ${a.cs}, ${a.lastPt ? 'verticale ' + a.lastPt : ''}, transpondeur ${a.sq} ?` },
    costes: { to: 'COSTES', l: 'Météo de Costes', txt: () => 'Bastié Tour, bonjour, pouvez-vous me donner votre dernière météo ?' },
    coord: { to: 'OTHER', l: 'Coordination (transfert / roulage)', need: 'cs', txt: (s, a, from, d) => d.txt || coordText(s, a, from) }
  };
  function coordText(sim, a, from) {
    if (from === 'SOL') {
      if (a.veh) return `${a.cs} au roulage pour l’inspection de la ${sim.rwyFor('MAIN')}`;
      const inter = a.hp && a.hp !== (sim.cfg.qfu === '25' ? 'A2' : 'G2');
      const extras = [];
      if (a.ctot) extras.push('créneau ' + P.fmtHM(a.ctot));
      if (a.cat === 'H') extras.push('gros porteur'); if (a.cat === 'S') extras.push('super');
      if (a.fpl && a.rules === 'VFR') extras.push('avec plan de vol');
      if (a.medevac) extras.push('MEDEVAC');
      if (a.ph === 'taxi' && inter && !a.handed && a.times.taxi && sim.t - a.times.taxi < 40) return `${a.rules}, ${P.typeName(a)}, roulage pour ${a.hp}`;
      return `${P.typeName(a)} ${a.rules} sur ${a.hp || a.atHP}${extras.length ? ', ' + extras.join(', ') : ''}`;
    }
    return `${a.cs} ${a.ph === 'vacated' ? 'dégage par ' + (a.exit && a.exit.name || '…') : ''}`;
  }

  function reply(sim, from, to, kind, d) {
    const a = d.cs ? sim.get(d.cs) : null;
    const K = KINDS[kind];
    switch (to) {
      case 'APP':
        if (kind === 'reqLevel') { const fl = (a && a.appFL) || 80; return { text: `${a.cs}, niveau ${fl}`, fx: () => { a.coordFL = fl; } }; }
        if (kind === 'sidChange') return { text: `Reçu, ${a.cs}, départ ${(a.sid || '').replace('ATN', 'DJL')}`, fx: () => { a.sidNotified = true; } };
        if (kind === 'api') return { text: `Reçu, ${a.cs}, laisse-le sur l’API standard et envoie-le moi`, fx: () => { a.apiCoord = true; } };
        if (kind === 'climb') { const ok = !a.climbDeny; const lvl = d.lvl || a.climbReq || 'FL75'; return { text: ok ? `Approuvé, ${a.cs} en montée ${lvl}, fréquence 136.080, je changerai son transpondeur` : `${a.cs}, montée impossible, cause trafic`, fx: () => { if (ok) a.climbCoord = lvl; else a.climbDenied = true; } }; }
        if (kind === 'catchup') return { text: `${a.cs}, départ omnidirectionnel, 5000 pieds dans l’axe, 3 minutes derrière ${d.lead || 'le précédent'}`, fx: () => { a.omniAvail = { alt: 5000, delay: 180 }; a.omniDelay = 180; } };
        if (kind === 'visualOK') return { text: 'Reçu', fx: () => { if (a) { a.visualAccepted = true; } sim.emit('visualOK', a); } };
        if (kind === 'visualNO') return { text: 'Reçu, je le garde sur l’ILS', fx: () => { if (a) a.visualRefused = true; } };
        return { text: 'Reçu' };
      case 'BNIA':
        if (kind === 'bnia') return { text: `Reçu, ${a.cs} décollé à ${G.hmShort(a.times.tko || sim.t)}`, fx: () => { a.bniaDone = true; } };
        return { text: 'Reçu', fx: () => { if (a) a.bniaDone = true; } };
      case 'CDT':
        return { text: kind === 'mvlOK' ? 'Je transmets ton accord à l’approche' : 'Reçu, je m’en occupe', fx: () => { sim.cdt = sim.cdt || {}; sim.cdt[kind + (a ? ':' + a.cs : '')] = sim.t; if (a && kind === 'cdtApi') a.cdtInformed = true; if (kind === 'mvlOK' && a) a.mvlAccepted = true; sim.emit('cdt', { kind, a }); } };
      case 'SIV':
        if (kind === 'siv') return { text: a && a.sivContact ? `Oui, ${a.cs} est chez moi` : `Négatif, je ne l’ai pas`, fx: () => { } };
        if (kind === 'afil') return { text: `Approuvé, ${a.cs}, transfert sur 135.205 pour dépôt de plan de vol`, fx: () => { a.afilOK = true; } };
        return { text: 'Reçu' };
      case 'COSTES':
        return { text: sim.cfg.costes || 'Costes : vent 240° 4 nœuds, visibilité 7 km, nuages épars 2000 ft, 12/9, QNH 1014', fx: () => { sim.costesKnown = true; } };
      case 'SOL': case 'LOC':
        if (to === sim.player) return null;
        return { text: kind === 'coord' ? 'OK, c’est noté' : 'Reçu', delay: 2, fx: () => { if (a) { if (to === 'LOC') a.coordLOC = true; else a.coordSOL = true; } } };
    }
    return { text: 'Reçu' };
  }
  ADI.Agents = { KINDS, NAMES, reply, coordText };
})();

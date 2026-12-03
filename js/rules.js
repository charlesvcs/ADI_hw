/* Moteur de règles : contrôles au moment d'une clairance et prédicats utilisés par le contrôleur automatique.
   Sources : livrets ADI 1 à 9, MANEX Maryse Bastié, manuel de phraséologie ADI. */
(function () {
  const W = ADI.W, G = ADI.Geo, P = ADI.P, NM = ADI.NM;
  const LINKED = { MAIN: ['SEC'], SEC: ['MAIN', 'FATO'], FATO: ['SEC'] };
  const HDG = s => (W.RWY[s] && W.RWY[s].dir > 0) ? 0 : Math.PI;
  const tn = a => P.typeName(a);

  // ---------- état des pistes ----------
  function depRecState(sim, d) {
    const a = d.a; const R = W.RWY[d.rwy];
    if (!a || a.gone) return { passed: true, turned: true };
    const endRef = d.strip === 'FATO' ? 1460 : d.strip === 'SEC' ? 3000 : 3000; // travers de l'extrémité de la piste la plus longue du couple lié
    const passedOwn = (a.pos.u - R.end) * R.dir >= 0 && !a.onGround;
    const passedMax = R.dir > 0 ? a.pos.u >= endRef : a.pos.u <= 0;
    const turned = !a.onGround && Math.abs(G.angNorm(a.hdg - (R.dir > 0 ? 0 : Math.PI))) > 0.35;
    return { passed: passedOwn, passedMax, turned, air: !a.onGround };
  }
  function activeDeps(sim, strip, except) {
    return sim.deps.filter(d => d.a !== except && d.strip === strip && !d.tg && (() => { const s = depRecState(sim, d); return !(s.passed || s.turned); })());
  }
  function clearedNotStarted(sim, strip, except) { return sim.ac.filter(o => o !== except && !o.gone && o.clr.takeoff && (o.ph === 'lineup' || o.ph === 'lined' || o.ph === 'fato') && o.depStrip === strip); }
  function arrivalsOn(sim, strip) {
    return sim.ac.filter(o => !o.gone && o.kind !== 'dep' && o.landStrip === strip && !o.ga && (o.ph === 'final' || o.ph === 'circ' || o.ph === 'landroll' || o.ph === 'inb'));
  }
  function arrState(sim, o) {
    const d = !o.onGround ? sim.distThr(o) / NM : 0;
    return {
      dist: d,
      cleared: !!o.clr.land,
      landing: o.ph === 'landroll' && o.gs > 40,
      rolling: o.ph === 'landroll',
      ifrIn4: o.rules === 'IFR' && o.ph === 'final' && d <= 4.05 && !o.mvl,
      visBase: o.rules === 'IFR' && o.visual && (o.leg === 'base' || o.leg === 'final'),
      vfrFinal: o.rules === 'VFR' && o.leg === 'final' && !o.onGround,
      vfrBase: o.rules === 'VFR' && (o.leg === 'base' || o.leg === 'final') && !o.onGround,
      mvlLock: o.mvl && !o.onGround
    };
  }
  function groundOccupants(sim, strip, except) {
    return sim.ac.filter(o => o !== except && !o.gone && o.onStrip === strip && (o.onGround || o.alt < 80) && o.ph !== 'hover' && !(o.ph === 'roll' && false));
  }

  // ---------- turbulence de sillage ----------
  function wakeMin(lead, fol, inter) {
    if (lead === 'S') { if (fol === 'S') return 0; if (fol === 'H') return inter ? 180 : 120; return inter ? 240 : 180; }
    if (lead === 'H') { if (fol === 'H' || fol === 'S') return 0; return inter ? 180 : 120; }
    if (lead === 'M') { if (fol === 'L') return inter ? 180 : 120; return 0; }
    return 0;
  }
  function wakeWait(sim, a, rwy, startU) {
    const R = W.RWY[rwy]; let worst = null;
    for (const d of sim.deps) {
      if (d.a === a || d.rotT == null) continue;
      const Rd = W.RWY[d.rwy];
      if (Rd.dir !== R.dir) continue;
      const inter = (startU - d.startU) * R.dir > 150;
      const min = wakeMin(d.cat, a.cat, inter);
      if (!min) continue;
      const until = d.rotT + min;
      if (until > sim.t && (!worst || until > worst.until)) worst = { until, min, lead: d, inter };
    }
    return worst;
  }

  // ---------- prédicats ----------
  function takeoffBlockers(sim, a, rwy, startU, o) {
    o = o || {};
    const out = [];
    const R = W.RWY[rwy]; if (!R) return [{ code: 'rwy', text: 'Piste inconnue.' }];
    const S = R.strip;
    if (startU == null) startU = a.startU != null ? a.startU : (W.HP[a.atHP] ? W.HP[a.atHP].u : R.thr);
    groundOccupants(sim, S, a).forEach(x => { if (x.ph === 'lined' || x.ph === 'lineup') { if ((x.pos.u - startU) * R.dir > 0) out.push({ code: 'occ', text: `${x.cs} est aligné devant sur la piste ${R.id}.` }); } else out.push({ code: 'occ', text: `Piste ${R.id} occupée par ${x.cs}${x.veh ? ' (véhicule)' : ''}.` }); });
    // départ précédent sur la même piste
    activeDeps(sim, S, a).forEach(d => {
      const reduced = sim.cfg.met === 'VMC' && R.id === '25L' && a.atHP === 'A3' && d.a && d.a.atHP0 === 'A3' && a.cat === 'L' && d.cat === 'L' && a.rules === 'VFR' && d.rules === 'VFR' && !a.heli && !d.heli && d.a.T.eng === 'P' && a.T.eng === 'P' && !sim.cfg.wet;
      if (reduced) { if (!(d.a && !d.a.onGround && d.a.pos.u > 650)) out.push({ code: 'prevDep', text: `Séparation réduite 25L : ${d.cs} doit avoir décollé et dépassé le travers de B3.` }); }
      else out.push({ code: 'prevDep', text: `${d.cs} au départ de la ${d.rwy} n’a pas franchi l’extrémité de piste ni amorcé de virage.` });
    });
    clearedNotStarted(sim, S, a).forEach(x => out.push({ code: 'prevDep', text: `${x.cs} a déjà une clairance de décollage sur la ${R.id}.` }));
    // arrivées sur la même piste
    arrivalsOn(sim, S).forEach(x => {
      const st = arrState(sim, x);
      if (st.rolling) out.push({ code: 'arr', text: `${x.cs} vient d’atterrir sur la ${x.landRwy} et n’a pas dégagé.` });
      else if (S === 'MAIN' && (st.ifrIn4 || (st.cleared && x.rules === 'IFR'))) {
        const exc = a.ph === 'lined' && a.rules === 'IFR' && !st.cleared && st.dist > 3.0;
        if (!exc) out.push({ code: 'lock', text: `Piste ${R.id} verrouillée : ${x.cs} ${st.cleared ? 'est autorisé à atterrir' : 'a passé 4 NM finale'}.` });
      }
      else if (S === 'MAIN' && st.visBase) out.push({ code: 'lock', text: `${x.cs} en approche à vue est en base / finale : piste ${R.id} verrouillée.` });
      else if (S === 'MAIN' && st.mvlLock) out.push({ code: 'lock', text: `MVL en cours (${x.cs}) : aucun décollage tant qu’il n’est pas posé.` });
      else if (st.vfrFinal || st.cleared) out.push({ code: 'lock', text: `${x.cs} est en finale ${x.landRwy}.` });
    });
    // MVL : établi localizer 25R avant le posé en 07L → pas de décollage piste principale (et 07 en général)
    sim.ac.filter(x => !x.gone && x.mvl && !x.onGround && x.freq).forEach(x => { if (S === 'MAIN' || sim.cfg.qfu === '07') out.push({ code: 'lock', text: `MVL en cours (${x.cs}) : aucun décollage jusqu’à son posé.` }); });
    // configuration 07 : décalage des seuils
    if (sim.cfg.qfu === '07' && S === 'MAIN') arrivalsOn(sim, 'SEC').forEach(x => { const st = arrState(sim, x); if (st.vfrBase || st.cleared || (st.rolling && x.gs > 40)) out.push({ code: 'lock07', text: `${x.cs} est en base / finale 07R : pas de décollage 07L avant son posé (vitesse contrôlée).` }); });
    // pistes liées
    (LINKED[S] || []).forEach(L => {
      sim.deps.filter(d => d.a !== a && d.strip === L && !d.tg).forEach(d => {
        const st = depRecState(sim, d);
        const ok = st.turned || (L === 'FATO' || S === 'FATO' ? st.passed || st.passedMax : st.passedMax);
        if (!ok) out.push({ code: 'linked', text: `${d.cs} décolle de la piste liée ${d.rwy} : attendre qu’il ait passé le travers de l’extrémité de piste ou amorcé son virage.` });
      });
      clearedNotStarted(sim, L, a).forEach(x => out.push({ code: 'linked', text: `${x.cs} a une clairance de décollage sur la piste liée.` }));
      arrivalsOn(sim, L).forEach(x => {
        const st = arrState(sim, x);
        if (st.landing || st.cleared) out.push({ code: 'linked', text: `${x.cs} ${st.landing ? 'atterrit' : 'est autorisé à atterrir'} sur la piste liée ${x.landRwy}.` });
        else if (L === 'MAIN' && st.ifrIn4) out.push({ code: 'linked', text: `${x.cs} a passé 4 NM finale ${x.landRwy} (piste liée).` });
        else if (L === 'SEC' && st.vfrFinal) out.push({ code: 'linked', text: `${x.cs} est en finale ${x.landRwy} (piste liée).` });
      });
    });
    // turbulence de sillage
    const wk = wakeWait(sim, a, rwy, startU);
    if (wk) out.push({ code: 'wake', text: `Turbulence de sillage : ${a.cs} (${a.cat}) derrière ${wk.lead.cs} (${wk.lead.cat})${wk.inter ? ' depuis une partie intermédiaire' : ''} : ${wk.min / 60} min, pas avant ${G.hm(wk.until)}.`, until: wk.until });
    // ordre de départ annoncé par le SOL (numéro 1, numéro 2…)
    if (a.seq) sim.ac.filter(o => o !== a && !o.gone && o.kind === 'dep' && o.seq && o.seq < a.seq && o.onGround && (o.ph === 'hp' || o.ph === 'lineup' || o.ph === 'lined')).forEach(o => {
      const catchUp = a.rules === 'IFR' && o.rules === 'IFR' && a.T.vclimb > o.T.vclimb + 15 && (W.SID[sim.cfg.qfu][a.sid] || 'N') === (W.SID[sim.cfg.qfu][o.sid] || 'N');
      if (catchUp && !a.omni) out.push({ code: 'catchup', text: `Rattrapage de ${o.cs} sur le même côté : négocier une clairance initiale avec l’APP.` });
      out.push({ code: 'seq', text: `${o.cs} est numéro 1 au départ (ordre coordonné par le SOL).` });
    });
    // départs IFR successifs
    if (a.rules === 'IFR' && S === 'MAIN') {
      sim.deps.filter(d => d.a !== a && d.rules === 'IFR' && d.strip === 'MAIN' && !d.ga && sim.t - d.t0 < 400).forEach(d => {
        const st = depRecState(sim, d); const lead = d.a;
        if (!lead) return;
        const catchUp = a.T.vclimb > lead.T.vclimb + 15;
        const side = W.SID[sim.cfg.qfu][a.sid] || 'N';
        if (catchUp && side === d.sidSide) {
          if (!a.omni) out.push({ code: 'catchup', text: `Rattrapage de ${d.cs} sur le même côté : négocier une clairance initiale avec l’APP.` });
          else if (d.rotT && sim.t < d.rotT + (a.omniDelay || 180)) out.push({ code: 'catchup', text: `Clairance négociée : ${Math.round((a.omniDelay || 180) / 60)} min derrière ${d.cs} (pas avant ${G.hm(d.rotT + (a.omniDelay || 180))}).`, until: d.rotT + (a.omniDelay || 180) });
        } else if (catchUp) { if (!st.turned) out.push({ code: 'catchup', text: `Rattrapage sur SID divergents : attendre le virage de ${d.cs}.` }); }
        else if (!(st.passed && lead.labelOn)) out.push({ code: 'ifrSeq', text: `${d.cs} doit être identifié radar et avoir franchi l’extrémité de piste.` });
      });
    }
    // VFR spécial
    if (sim.cfg.met === 'SVFR') svfrTakeoff(sim, a, out);
    // créneau
    if (a.ctot && (sim.t < a.ctot - 300)) out.push({ code: 'ctot', text: `Créneau ${P.fmtHM(a.ctot)} : décollage possible à partir de ${G.hm(a.ctot - 300)}.`, until: a.ctot - 300 });
    if (a.ctot && sim.t > a.ctot + 600) out.push({ code: 'ctot', text: `Créneau ${P.fmtHM(a.ctot)} dépassé (CTOT+10) : pas de clairance de décollage.` });
    return out;
  }
  function svfrTakeoff(sim, a, out) {
    const ifrOut = x => x.alt > 3200 || !W.inCTR(x.pos, x.alt) || x.gone;
    if (a.rules === 'VFR') {
      sim.ac.filter(x => !x.gone && x.rules === 'IFR' && x.kind === 'dep' && !x.onGround && !ifrOut(x)).forEach(x => out.push({ code: 'svfr', text: `VFR spécial : ${x.cs} (départ IFR) n’est pas sorti de la CTR.` }));
      sim.ac.filter(x => !x.gone && x.rules === 'IFR' && x.kind === 'arr' && !x.onGround && sim.distThr(x) / NM < 18).forEach(x => out.push({ code: 'svfr', text: `VFR spécial : ${x.cs} (arrivée IFR) est à moins de 18 NM du toucher.` }));
    } else {
      const side = W.SID[sim.cfg.qfu][a.sid] || 'N';
      sim.ac.filter(x => !x.gone && x.rules === 'VFR' && x.svfr && x.kind === 'arr' && !x.onGround && x.clr.ctr).forEach(x => {
        const pastSA = x.reported && x.reported.SA && x.ph !== 'orbit' || x.ph === 'circ';
        if (pastSA) out.push({ code: 'svfr', text: `${x.cs} (VFR spécial) a passé SA : départ IFR retenu jusqu’à son posé.` });
        else if (side === 'S') out.push({ code: 'svfr', text: `Départ IFR sud : retenu au sol tant que ${x.cs} (arrivée VFR spécial) n’est pas posé.` });
        else if (!(x.holdPt === 'SA')) out.push({ code: 'svfrHold', text: `Départ IFR nord : ${x.cs} doit être mis en attente à vue verticale SA.`, soft: true });
      });
      sim.ac.filter(x => !x.gone && x.rules === 'VFR' && x.svfr && x.kind === 'dep' && !x.onGround && W.inCTR(x.pos, x.alt)).forEach(x => {
        const pastSA = x.lastPt === 'SA' || (x.reported && x.reported.SA) || x.wi > 2;
        if (side === 'N' && !pastSA) out.push({ code: 'svfr', text: `${x.cs} (départ VFR spécial) n’a pas passé SA.` });
        if (side === 'S') out.push({ code: 'svfr', text: `${x.cs} (départ VFR spécial) n’est pas sorti de la CTR.` });
      });
    }
  }
  function lineupBlockers(sim, a, rwy, behindCs) {
    const out = []; const R = W.RWY[rwy]; if (!R) return out; const S = R.strip;
    if (R.fato) return out;
    arrivalsOn(sim, S).forEach(x => {
      if (behindCs === x.cs) return;
      const st = arrState(sim, x);
      if (st.rolling) out.push({ code: 'arr', text: `${x.cs} est en train d’atterrir sur la ${x.landRwy}.` });
      else if (S === 'MAIN' && (st.ifrIn4 || st.cleared)) out.push({ code: 'lock', text: `Piste ${R.id} verrouillée par ${x.cs} (${st.cleared ? 'autorisé à atterrir' : '4 NM finale passés'}) : plus d’alignement.` });
      else if (S === 'MAIN' && st.visBase) out.push({ code: 'lock', text: `${x.cs} (approche à vue) est en base : plus d’alignement.` });
      else if (S === 'SEC' && (st.vfrFinal || st.cleared)) out.push({ code: 'lock', text: `${x.cs} est en finale ${x.landRwy}.` });
    });
    sim.ac.filter(o => o !== a && !o.gone && o.ph === 'crossing' && o.onStrip === S).forEach(o => out.push({ code: 'occ', text: `${o.cs} traverse la piste ${R.id}.` }));
    sim.ac.filter(o => o !== a && !o.gone && o.ph === 'onrwy' && o.onRwyStrip === S).forEach(o => out.push({ code: 'occ', text: `${o.cs} (véhicule) est sur la piste.` }));
    return out;
  }
  function crossBlockers(sim, a, rwy) {
    const out = []; const R = W.RWY[rwy]; if (!R) return out; const S = R.strip;
    arrivalsOn(sim, S).forEach(x => {
      const st = arrState(sim, x);
      if (st.rolling) out.push({ code: 'arr', text: `${x.cs} atterrit sur la ${x.landRwy}.` });
      else if (st.cleared) out.push({ code: 'lock', text: `${x.cs} est autorisé à atterrir : piste ${R.id} verrouillée.` });
      else if (S === 'MAIN' && st.ifrIn4) out.push({ code: 'lock', text: `${x.cs} a passé 4 NM finale : plus de traversée de la ${R.id}.` });
      else if (S === 'MAIN' && st.visBase) out.push({ code: 'lock', text: `${x.cs} (approche à vue) en base : plus de traversée.` });
    });
    sim.deps.filter(d => d.strip === S && !d.tg).forEach(d => { const st = depRecState(sim, d); if (!st.passed && !(st.air && d.a.alt > 400)) out.push({ code: 'dep', text: `${d.cs} décolle de la ${d.rwy}.` }); });
    clearedNotStarted(sim, S, a).forEach(x => out.push({ code: 'dep', text: `${x.cs} a une clairance de décollage sur la ${R.id}.` }));
    sim.ac.filter(o => o !== a && !o.gone && o.ph === 'onrwy' && o.onRwyStrip === S).forEach(o => out.push({ code: 'occ', text: `${o.cs} (véhicule) est sur la piste.` }));
    return out;
  }
  function landBlockers(sim, a) {
    const out = []; const S = a.landStrip; const R = W.RWY[a.landRwy]; if (!R) return out;
    groundOccupants(sim, S, a).forEach(x => out.push({ code: 'occ', text: `Piste ${R.id} occupée par ${x.cs}.` }));
    activeDeps(sim, S, a).forEach(d => out.push({ code: 'prevDep', text: `${d.cs} au départ n’a pas franchi l’extrémité de piste ni viré.` }));
    clearedNotStarted(sim, S, a).forEach(x => out.push({ code: 'prevDep', text: `${x.cs} a une clairance de décollage sur la ${R.id}.` }));
    arrivalsOn(sim, S).filter(x => x !== a && x.clr.land && !x.onGround && sim.distThr(x) < sim.distThr(a)).forEach(x => out.push({ code: 'prevArr', text: `${x.cs} précède sur la même piste et n’est pas posé.` }));
    (LINKED[S] || []).forEach(L => {
      sim.deps.filter(d => d.strip === L && !d.tg).forEach(d => { const st = depRecState(sim, d); const ok = st.turned || st.passedMax || (L === 'FATO' && st.passed); if (!ok) out.push({ code: 'linked', text: `${d.cs} décolle de la piste liée ${d.rwy}.` }); });
      clearedNotStarted(sim, L, a).forEach(x => out.push({ code: 'linked', text: `${x.cs} a une clairance de décollage sur la piste liée.` }));
      arrivalsOn(sim, L).forEach(x => { const st = arrState(sim, x); if (st.cleared && !x.onGround || st.landing) out.push({ code: 'linked', text: `${x.cs} est autorisé à atterrir sur la piste liée ${x.landRwy} : pas de clairances simultanées.` }); });
    });
    return out;
  }

  // ---------- contrôle d'un message ----------
  function check(sim, unit, a, items, o) {
    o = o || {};
    const out = [];
    const has = k => items.find(i => i.k === k);
    const err = (code, text, rule) => out.push({ sev: 'err', code, text, rule });
    const warn = (code, text, rule) => out.push({ sev: 'warn', code, text, rule });
    const loc = unit === 'LOC', sol = unit === 'SOL';
    // phraséologie : ordre des éléments
    P.orderIssues(items).forEach(t => warn('order', 'Ordre des éléments : ' + t, 'Phraséologie'));
    // la bonne fréquence
    if (a.freq && a.freq !== unit && !(a.freq === 'APP' && false)) warn('freq', `${a.cs} n’est pas sur ta fréquence (${a.freq || 'aucune'}).`, 'Fréquence');
    // éviter de parler pendant décollage / atterrissage / API
    const critical = a.ph === 'roll' || a.ph === 'landroll' && a.gs > 60 || (a.ga && sim.t - (a.times.ga || 0) < 25);
    if (critical && !has('ctoff') && !has('cland') && !has('goAround') && !has('roger') && !has('missed')) warn('critical', `Éviter de transmettre à ${a.cs} pendant ${a.ph === 'roll' ? 'le décollage' : a.ga ? 'la remise de gaz' : 'l’atterrissage'}.`, 'Radiotéléphonie');
    // indicatif abrégé interdit en cas de similitude
    if (a.similar && !o.full && a.spokenCs !== a.rt) warn('similar', `Indicatifs similaires : utiliser l’indicatif complet de ${a.cs}.`, 'Similitude d’indicatifs');

    // --- correction de collationnement ---
    if (a.rbErr && a.rbErr.active && !has('negative')) err('readback', `Erreur de collationnement de ${a.cs} non corrigée (${a.rbErr.desc || a.rbErr.k}).`, 'Collationnement');

    // --- SOL ---
    if (has('startup') && a.ctot && !has('slot')) warn('slot', 'Vol régulé : rappeler le créneau à la mise en route.', 'Régulation');
    if (has('sid')) {
      const sid = has('sid').sid, q = sim.cfg.qfu;
      if (!W.SID[q][sid]) err('sidQfu', `${sid} n’est pas un SID de la configuration ${q}.`, 'SID');
      if (sim.cfg.r4088 && /^ATN/.test(sid)) err('r4088', 'R4088 active : le SID ATN n’est plus disponible (DJL).', 'R4088');
      if (!sim.cfg.r4088 && a.sidPlan && sid !== a.sidPlan && !/^DJL/.test(sid)) warn('sidPlan', `SID différent du plan de vol (${a.sidPlan}).`, 'SID');
      if (sim.cfg.r4088 && /^DJL/.test(sid) && a.sidPlan && /^ATN/.test(a.sidPlan)) { a.sidChanged = true; }
      if (W.SID_COORD[q].includes(sid)) {
        if (!a.coordFL) err('coordFL', `${sid} : niveau initial à coordonner avec l’APP avant la clairance.`, 'Coordination APP');
        else if (!has('fl')) err('noFL', `${sid} : la clairance doit contenir le niveau coordonné (FL${a.coordFL}).`, 'Clairance');
        else if (+has('fl').fl !== +a.coordFL) err('flMismatch', `Niveau différent de celui coordonné (FL${a.coordFL}).`, 'Clairance');
      } else if (has('fl') && !a.coordFL) warn('flTacit', `${sid} contient un niveau tacite : pas de niveau à donner.`, 'Clairance');
      if (!has('squawk')) err('noSq', 'Clairance de départ sans code transpondeur.', 'Clairance');
      if (!a.readyToCopy) warn('copy', 'S’assurer que l’équipage est prêt à copier avant la clairance.', 'Clairance');
    }
    if (has('squawk')) {
      const c = +has('squawk').code;
      const used = sim.squawksUsed[c];
      if (used && used !== a.cs && !sim.get(used)?.gone) err('sqDup', `Code ${c} déjà attribué à ${used}.`, 'Codes transpondeur');
      if (a.rules === 'VFR' && !a.svfrDep) {
        if (a.heli && !(c === 7016 || c === 7017)) err('sqRange', 'Départ hélicoptère : codes 7016 ou 7017.', 'Codes transpondeur');
        else if (!a.heli && a.kind === 'dep' && (c < 7010 || c > 7015)) err('sqRange', 'Départ VFR avion : codes 7010 à 7015 (SOL).', 'Codes transpondeur');
        else if ((a.kind === 'arr' || a.kind === 'tran') && (c < 7001 || c > 7007)) err('sqRange', 'Arrivée / transit VFR : codes 7001 à 7007 (LOC).', 'Codes transpondeur');
      }
      if (a.rules === 'IFR' && a.squawk && String(c) !== String(a.squawk)) warn('sqPlan', `Code différent de celui prévu par le STPV (${a.squawk}).`, 'Clairance');
    }
    if (has('push')) {
      const dir = has('push').dir, st = a.stand;
      const want = st === 'T1' ? 'W' : (sim.cfg.qfu === '25' ? 'E' : 'W');
      if (dir !== want && !a.pushOverride) warn('pushDir', `Repoussage ${st === 'T1' ? 'depuis T1 : toujours face à l’ouest' : 'face à l’' + (want === 'E' ? 'est en configuration 25' : 'ouest en configuration 07')}.`, 'Repoussage');
      pushConflicts(sim, a, dir).forEach(t => err('push', t, 'Repoussage'));
      if (!a.clr.ok && a.rules === 'IFR') warn('pushNoClr', 'Repoussage sans clairance de départ délivrée.', 'Méthode');
    }
    if (has('taxiHP')) {
      const it = has('taxiHP'), first = !a.clr.taxi;
      if (!has('qnh') && first) warn('qnh', 'Rappeler le QNH dans la clairance de roulage.', 'Phraséologie');
      if (a.rules === 'VFR' && a.kind === 'dep' && first && !a.sqAssigned && !has('squawk') && !a.svfrDep) err('vfrSq', 'Départ VFR : attribuer un code transpondeur (7010 à 7015).', 'Codes transpondeur');
      if (a.rules === 'VFR' && a.kind === 'dep' && first && !has('expect') && sim.cfg.met === 'VMC') warn('expect', `Départ VFR : préciser « prévoyez piste ${sim.rwyFor('SEC')} ».`, 'Phraséologie');
      const hp = W.HP[it.hp];
      if (!hp) err('hp', 'Point d’attente inconnu.', 'Roulage');
      if (hp && hp.strip === 'SEC') err('hpSol', 'La zone SOL s’arrête aux points d’attente de la piste principale (A2, B2…).', 'Zone de responsabilité');
      if (hp && it.rwy && W.RWY[it.rwy] && W.RWY[it.rwy].strip !== hp.strip) warn('hpRwy', `${it.hp} n’est pas un point d’attente de la ${it.rwy}.`, 'Roulage');
      if (it.rwy && sim.cfg.qfu !== it.rwy.slice(0, 2)) err('qfu', `La ${it.rwy} n’est pas en service.`, 'Configuration');
      const via = has('via') ? has('via').tw : [];
      (sim.cfg.closed || []).forEach(c => { if (via.includes(c)) err('closed', `Le taxiway ${c} est fermé.`, 'Taxiway fermé'); });
      taxiConflicts(sim, a, it.hp, via, items).forEach(c => (c.sev === 'err' ? err : warn)(c.code, c.text, 'Résolution de conflit au sol'));
      if (a.ctot && sim.t > a.ctot + 600) warn('ctotLate', 'Créneau dépassé : le vol ne pourra pas décoller.', 'Régulation');
    }
    if (has('contact') && has('contact').unit === 'LOC' && sol) {
      if (!a.coordLOC && !a.veh) warn('coordLoc', `Transfert sans coordination orale au LOC (régime de vol, intersection${a.ctot ? ', créneau' : ''}${a.fpl ? ', plan de vol VFR' : ''}${a.cat === 'H' || a.cat === 'S' ? ', catégorie ' + a.cat : ''}).`, 'Transfert');
      if (!has('holdShort') && a.kind === 'dep') warn('xferHold', 'Transfert : « maintenez avant point d’attente … ».', 'Phraséologie');
      if (a.kind === 'dep' && a.ph === 'taxi' && a.hp) {
        const hp = W.HP[a.hp];
        if (a.hp === 'A2' && a.pos.u > 700) warn('xferEarly', 'Transfert prématuré : attendre que l’avion ait passé B2 (risque d’erreur de cheminement).', 'Transfert');
        if (a.hp === 'G2' && a.pos.u < 2150) warn('xferEarly', 'Transfert prématuré : attendre que l’avion ait passé F2 (risque d’erreur de cheminement).', 'Transfert');
        if (a.hp !== 'A2' && a.hp !== 'G2' && hp && G.dist(a.pos, W.N[hp.node]) > 260) warn('xferEarly', `Transfert prématuré : attendre que l’avion amorce son virage vers ${a.hp}.`, 'Transfert');
      }
    }
    // --- LOC ---
    if (has('ctoff')) {
      const rw = (has('lineup') && has('lineup').rwy) || (has('rwy') && has('rwy').rwy) || a.depRwy;
      if (!has('rwy') && !has('lineup') && !(a.heli && has('rwy'))) warn('noRwy', 'Clairance de décollage : préciser la piste.', 'Phraséologie');
      if (!has('wind')) warn('noWind', 'Clairance de décollage : donner le vent.', 'Phraséologie');
      if (rw && sim.cfg.qfu !== rw.replace('FATO ', '').slice(0, 2)) err('qfu', `La ${rw} n’est pas en service.`, 'Configuration');
      if (!a.saidReady && !(a.ph === 'lined' && a.saidReady !== false && a.lineupCleared)) warn('notReady', `${a.cs} ne s’est pas annoncé prêt : attendre l’annonce avant d’autoriser alignement / décollage.`, 'Méthode');
      if (rw) {
        const hpN = (has('lineup') && has('lineup').hp) || a.atHP || a.lineupHP;
        const su = a.heli ? W.RWY[rw].thr : (hpN && W.HP[hpN] ? W.HP[hpN].u : (a.startU != null ? a.startU : W.RWY[rw].thr));
        takeoffBlockers(sim, a, rw, su).filter(b => !b.soft).forEach(b => err('tko_' + b.code, b.text, ruleOf(b.code)));
        if (W.RWY[rw] && W.RWY[rw].strip === 'SEC' && a.atHP && W.HP[a.atHP] && W.HP[a.atHP].strip === 'MAIN') err('wrongSide', `${a.cs} est au nord de la piste principale : il doit d’abord la traverser.`, 'Piste');
        if (a.rules === 'VFR' && !a.heli && W.RWY[rw] && W.RWY[rw].strip === 'MAIN' && sim.cfg.met === 'VMC') warn('vfrMain', 'En VMC les départs VFR avion utilisent la piste secondaire.', 'Pistes');
      }
      if (a.fpl && a.rules === 'VFR') a.needBnia = true;
    }
    if ((has('lineupWait') || has('lineup')) && !has('ctoff')) {
      const it = has('lineupWait') || has('lineup');
      if (!it.hp && !a.heli) warn('noInter', 'Préciser l’intersection à l’alignement (plusieurs points d’attente).', 'Phraséologie');
      lineupBlockers(sim, a, it.rwy, has('behind') ? has('behind').target : null).forEach(b => err('lu_' + b.code, b.text, ruleOf(b.code)));
      const bt = has('behind') && sim.get(has('behind').target);
      if (has('behind') && !(a.inSight && a.inSight[has('behind').target]) && !(bt && bt.kind === 'dep' && bt.depStrip === W.RWY[it.rwy].strip)) warn('condSight', 'Alignement conditionnel : le pilote doit d’abord avoir le trafic en vue (« rappelez en vue »).', 'Alignement conditionnel');
      if (!a.saidReady && !has('translate') && !(W.RWY[it.rwy] && W.RWY[it.rwy].fato)) warn('notReady', `${a.cs} ne s’est pas annoncé prêt : attendre l’annonce avant d’autoriser l’alignement.`, 'Méthode');
      if (!has('reason') && !has('behind') && !has('translate') && it.rwy && takeoffBlockers(sim, a, it.rwy).length && !has('traffic')) warn('noReason', 'Alignement et attente : donner la raison du délai au pilote.', 'Phraséologie');
      if (it.rwy) {
        const wk = wakeWait(sim, a, it.rwy, W.HP[it.hp || a.atHP] ? W.HP[it.hp || a.atHP].u : 0);
        if (wk && wk.until - sim.t > 95) warn('lineup90', 'Recommandation : ne pas aligner plus de 90 s avant l’heure prévue de décollage.', 'Sécurité piste');
      }
      a.lineupCleared = true;
    }
    if (has('lineup') && has('ctoff')) a.lineupCleared = true;
    if (has('cross')) {
      const rw = has('cross').rwy;
      crossBlockers(sim, a, rw).forEach(b => err('cr_' + b.code, b.text, ruleOf(b.code)));
      if (!has('holdShort') && a.kind === 'dep') warn('crossHold', 'Traversée : préciser la limite (« maintenez avant point d’attente … »).', 'Phraséologie');
    }
    if (has('cland') || has('ctouch')) {
      if (!has('rwy')) warn('noRwy', 'Clairance d’atterrissage : préciser la piste.', 'Phraséologie');
      if (!has('wind')) warn('noWind', 'Clairance d’atterrissage : donner le vent.', 'Phraséologie');
      landBlockers(sim, a).forEach(b => err('ld_' + b.code, b.text, ruleOf(b.code)));
      if (sim.cfg.wet && !sim.cfg.wetAtis && !has('wet') && !a.wetTold) warn('wet', 'Pluie : transmettre « piste mouillée » au plus tard avec la clairance d’atterrissage.', 'Piste mouillée');
      if (has('wet')) a.wetTold = true;
      if (sim.cfg.birds && !a.birdsTold && !has('birds')) warn('birds', 'Péril aviaire : informer le pilote avant l’atterrissage.', 'Péril animalier');
      if (sim.cfg.windshear && !a.wsTold && a.rules === 'IFR') warn('ws', 'Cisaillement de vent signalé : le retransmettre aux arrivées.', 'Cisaillement');
      if (a.rules === 'IFR' && a.ph === 'final' && sim.distThr(a) / NM > 4.5) warn('earlyLand', 'Clairance d’atterrissage avant 4 NM : possible mais peu opportun (elle verrouille la piste).', 'Verrou de piste');
    }
    if (has('birds')) a.birdsTold = true;
    if (has('windshear')) a.wsTold = true;
    if (has('number')) {
      const exp = landingOrder(sim, a);
      if (exp && +has('number').n !== exp) warn('number', `Numéro d’ordre : ${a.cs} devrait être numéro ${exp}.`, 'Numéro d’ordre');
      if (a.rules === 'VFR' && +has('number').n > 1 && !has('wake')) {
        const ahead = heavierAhead(sim, a);
        if (ahead) warn('wakeCaution', `Mise en garde « attention turbulence de sillage » attendue : ${a.cs} (${a.cat}) suit ${ahead.cs} (${ahead.cat}).`, 'Turbulence de sillage à l’arrivée');
      }
    }
    if (has('clearedTo') || has('svfrArr')) {
      if (!a.sq || a.sq !== a.sqAssigned) warn('ident', `${a.cs} n’est pas encore identifié : attribuer un code et attendre son affichage.`, 'Identification');
      else if (!has('identified') && !a.idNotified) warn('identNotif', 'Signifier « identifié » au pilote.', 'Identification');
      if (has('svfrArr')) sim.ac.filter(x => !x.gone && x.rules === 'IFR' && x.kind === 'dep' && !x.onGround && W.SID[sim.cfg.qfu][x.sid] === 'S' && x.alt < 3200 && W.inCTR(x.pos, x.alt)).forEach(x => err('svfrIn', `VFR spécial : attente hors CTR tant que ${x.cs} (départ IFR sud) n’est pas sorti.`, 'VFR spécial'));
    }
    if (has('joinBase') && a.svfr) {
      sim.ac.filter(x => !x.gone && x.rules === 'IFR' && x.kind === 'dep' && (x.ph === 'roll' || !x.onGround) && x.alt < 3200 && W.inCTR(x.pos, x.alt)).forEach(x => err('svfrSA', `${x.cs} (départ IFR) n’est pas sorti de la CTR : ${a.cs} attend à SA.`, 'VFR spécial'));
      sim.ac.filter(x => !x.gone && x.rules === 'IFR' && x.kind === 'arr' && !x.onGround && sim.distThr(x) / NM < 18).forEach(x => err('svfr18', `${x.cs} (arrivée IFR) est à moins de 18 NM du toucher : ${a.cs} attend à SA.`, 'VFR spécial'));
    }
    if (has('joinBase') && !a.svfr) {
      const R = has('joinBase').rwy;
      sim.ac.filter(x => x !== a && !x.gone && x.landStrip === (W.RWY[R] || {}).strip && !x.onGround && (x.leg === 'dw' || x.leg === 'base' || (x.ph === 'circ' && x.wps && x.wps[x.wi] && x.wps[x.wi].tag === 'dw'))).forEach(x => warn('baseConflict', `Entrée en base : ${x.cs} est déjà dans le circuit (ou y entre avant) — risque de se retrouver ensemble en base.`, 'Approche semi-directe'));
    }
    if (has('leaveCtr')) {
      const ahead = { u: a.pos.u + Math.cos(a.hdg) * 2500, v: a.pos.v + Math.sin(a.hdg) * 2500 };
      if (W.inCTR(a.pos, a.alt) && W.inCTR(ahead, a.alt) && !(a.lastPt === 'W' || a.lastPt === 'E') && a.kind !== 'arr' && !a.diverted) err('leaveEarly', `${a.cs} est encore dans la CTR (classe D) : contact radio obligatoire.`, 'Espace aérien');
    }
    if (has('translate')) {
      if (!has('wind')) err('noWindHelo', 'Translation : le vent est obligatoire.', 'Hélicoptères');
      const occ = groundOccupants(sim, 'FATO', a).concat(sim.ac.filter(o => o !== a && !o.gone && o.depStrip === 'FATO' && (o.ph === 'hover' || o.ph === 'fato')));
      if (occ.length) err('fatoOcc', `FATO occupée par ${occ[0].cs}.`, 'FATO');
    }
    if (has('climb') && a.rules === 'VFR' && !a.climbCoord) err('climbCoord', 'Montée d’un VFR au-dessus de 2700 ft : coordination APP préalable.', 'Coordination APP');
    if (has('contact') && has('contact').unit === 'APP' && a.rules === 'IFR' && a.kind === 'dep' && !a.labelOn) warn('earlyApp', 'Transférer à l’APP une fois l’avion identifié (étiquette mode A/C).', 'Transfert');
    if (has('contact') && has('contact').unit === 'APP' && a.ga && !a.apiCoord) warn('apiCoord', 'API : coordonner avec l’APP avant le transfert (et prévenir le Chef de Tour).', 'API');
    if (has('identified') && !(a.sq && (a.labelOn || a.kind !== 'dep' || a.heli))) warn('identEarly', 'Étiquette non encore affichée : impossible de signifier l’identification.', 'Identification');
    if (has('identified') && a.kind === 'dep' && a.sq && a.sqAssigned && a.sq !== a.sqAssigned) warn('identCode', 'Code affiché différent du code attribué.', 'Identification');
    // véhicules : information de trafic réciproque
    if (sol && a.veh && has('proceed')) {
      sim.ac.filter(o => o !== a && o.veh && !o.gone && (o.ph === 'taxi') ).forEach(o => { if (!has('traffic')) warn('vehInfo', `Véhicules en conflit (${o.cs}) : information de trafic réciproque.`, 'Véhicules'); });
    }
    return out;
  }
  function ruleOf(code) {
    return { seq: 'Ordre de départ', occ: 'Piste occupée', prevDep: 'Séparation sur piste', arr: 'Séparation sur piste', lock: 'Verrou de piste', lock07: 'Verrou de piste (config 07)', linked: 'Pistes liées', wake: 'Turbulence de sillage', catchup: 'Départs IFR successifs (rattrapage)', ifrSeq: 'Départs IFR successifs', svfr: 'VFR spécial', ctot: 'Régulation', dep: 'Piste occupée', prevArr: 'Séparation sur piste' }[code] || 'Règle';
  }
  function pushConflicts(sim, a, dir) {
    const out = []; const st = a.stand;
    const V = ['V6', 'V5', 'V4', 'V3', 'V2', 'V1'];
    sim.ac.filter(o => o !== a && !o.gone && o.ph === 'pushing').forEach(o => {
      const i = V.indexOf(st), j = V.indexOf(o.stand);
      if (i >= 0 && j >= 0 && Math.abs(i - j) === 1) out.push(`Repoussage simultané de postes adjacents (${o.stand}).`);
      if (o.stand === 'T1' && ['T2', 'T3', 'V1'].includes(st)) out.push('Repoussage de T1 en cours : T2, T3 et V1 bloqués.');
      if (o.stand === 'T2' && o.pushDir === 'W' && ['T3', 'V1'].includes(st)) out.push('Repoussage face ouest de T2 en cours : T3 et V1 bloqués.');
      if (st === 'T1' && ['T2', 'T3', 'V1'].includes(o.stand)) out.push(`${o.stand} repousse : T1 doit attendre.`);
    });
    // avion roulant derrière sur la voie de l'aire de trafic
    const S = W.STANDS[st]; if (S) sim.ac.filter(o => o !== a && !o.gone && o.onGround && (o.ph === 'taxi') && Math.abs(o.pos.v - (-300)) < 25 && Math.abs(o.pos.u - S.u) < 160).forEach(o => out.push(`${o.cs} roule derrière le poste ${st} : « attendez, ${tn(o)} roule derrière vous ».`));
    return out;
  }
  function taxiConflicts(sim, a, hpName, via, items) {
    const out = [];
    const hp = W.HP[hpName] || (W.N[hpName] ? { node: hpName } : null); if (!hp) return out;
    const from = sim.nearestNode(a);
    const p = W.path(from, hp.node, via, ed => W.allowTaxi(ed) && !(sim.cfg.closed || []).includes(ed.name)) || [];
    const gw = items.find(i => i.k === 'giveWay' || i.k === 'follow');
    sim.ac.filter(o => o !== a && !o.gone && o.onGround && o.path && (o.ph === 'taxi' || o.ph === 'tow' || o.ph === 'pushing' || (o.veh && o.ph === 'taxi')) && o.pi <= o.lim).forEach(o => {
      const rest = o.path.slice(o.pi - 1 < 0 ? 0 : o.pi - 1).map(x => x.id);
      const shared = p.filter(id => rest.includes(id) && !W.STANDS[id]);
      if (shared.length < 1) return;
      if (gw && gw.target === o.cs) return;
      if (o.giveWay === a.cs) return;
      // face à face : arête commune parcourue en sens inverse
      let face = false;
      for (let i = 0; i < p.length - 1; i++) { const x = rest.indexOf(p[i]), y = rest.indexOf(p[i + 1]); if (x >= 0 && y >= 0 && y < x) face = true; }
      if (face) out.push({ sev: 'err', code: 'taxiFace', text: `Face-à-face avec ${o.cs} (${tn(o)}) : établir une priorité (« laissez passer… »).` });
      else if (shared.length) {
        const dA = G.dist(a.pos, W.N[shared[0]]), dO = G.dist(o.pos, W.N[shared[0]]);
        if (dO < 600 && dA < 600) out.push({ sev: 'warn', code: 'taxiCross', text: `Trajectoires de ${a.cs} et ${o.cs} convergentes en ${shared[0].replace(/^J/, 'J/').replace(/^P\d+/, 'parking')} : établir une priorité.` });
      }
    });
    return out;
  }
  function etaThr(sim, a) {
    if (a.onGround) return a.ph === 'landroll' ? -1 : 9999;
    let d = 0, p = a.pos;
    if (a.wps) for (let i = a.wi; i < a.wps.length; i++) { d += G.dist(p, a.wps[i]); p = a.wps[i]; if (a.wps[i].tag === 'thr') break; }
    if (a.ph === 'orbit' || a.ph === 'pre') d += 8000;
    return d / Math.max(30, a.gs * ADI.KT);
  }
  function landingOrder(sim, a) {
    if (!a.landStrip) return null;
    const strips = a.landStrip === 'FATO' ? ['FATO'] : ['MAIN', 'SEC'];
    const list = sim.ac.filter(o => !o.gone && o.kind !== 'dep' && !o.onGround && o.landStrip && strips.includes(o.landStrip) && o.freq === 'LOC' && (o.ph === 'final' || o.ph === 'circ' || o.ph === 'inb'));
    if (!list.includes(a)) list.push(a);
    list.sort((x, y) => etaThr(sim, x) - etaThr(sim, y));
    const i = list.indexOf(a) + 1;
    // tolérance : si deux arrivées à moins de 25 s, les deux numéros sont acceptables
    return i;
  }
  function heavierAhead(sim, a) {
    const mine = etaThr(sim, a);
    return sim.ac.filter(o => o !== a && !o.gone && o.kind !== 'dep' && !o.onGround && o.landStrip && W.CAT_RANK[o.cat] > W.CAT_RANK[a.cat] && etaThr(sim, o) < mine)[0];
  }

  ADI.Rules = { check, takeoffBlockers, lineupBlockers, crossBlockers, landBlockers, wakeWait, wakeMin, landingOrder, heavierAhead, depRecState, arrState, etaThr, pushConflicts, taxiConflicts, LINKED };
})();

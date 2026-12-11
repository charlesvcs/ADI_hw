/* Contrôleur automatique : tient la position que le joueur ne joue pas, et fournit la « réponse de référence »
   en mode guidé et les indices en mode libre. decide() ne modifie rien : elle propose des actions. */
(function () {
  const W = ADI.W, G = ADI.Geo, P = ADI.P, R = ADI.Rules, NM = ADI.NM;

  function hpDefault(sim, a) {
    const q = sim.cfg.qfu;
    if (a.veh) return a.dest;
    if (a.rules === 'VFR' && !a.heli) {
      if (a.req && a.req.inter) return a.req.inter === 'B3' || a.req.inter === 'B2' ? 'B2' : a.req.inter.replace('3', '2');
      if (sim.cfg.met === 'SVFR') return q === '25' ? 'A2' : 'G2';
      return q === '25' ? 'A2' : 'D2';
    }
    if (a.req && a.req.inter) return a.req.inter;
    return q === '25' ? 'A2' : 'G2';
  }
  function viaDefault(sim, a, hp) {
    const st = a.stand || '', q = sim.cfg.qfu, closed = sim.cfg.closed || [];
    const pick = list => list.find(x => !closed.includes(x));
    if (/^[XYZ]/.test(st) || /^W[2345]/.test(st)) return q === '25' ? [pick(['C1', 'D1', 'E1'])] : [pick(['D1', 'C1', 'E1'])];
    if (/^W1/.test(st)) return q === '25' ? [pick(['C1', 'D1'])] : [pick(['D1', 'E1'])];
    if (/^V/.test(st)) return q === '25' ? [pick(['D1', 'C1'])] : [pick(['E1', 'D1'])];
    if (/^T/.test(st)) return q === '25' ? [pick(['D1', 'E1'])] : [pick(['E1', 'D1'])];
    return [];
  }
  function standVia(sim, a) {
    const st = a.stand || '', closed = sim.cfg.closed || [];
    const pick = list => list.find(x => !closed.includes(x));
    if (/^[XYZW]/.test(st)) return [pick(['C1', 'D1', 'E1'])];
    if (/^V/.test(st)) return [pick(['D1', 'E1', 'C1'])];
    if (/^T/.test(st)) return [pick(['E1', 'D1'])];
    return [];
  }
  function standFor(sim, a) {
    if (a.stand) return a.stand;
    const free = id => !sim.ac.some(o => o !== a && !o.gone && (o.stand === id) && (o.ph === 'parked' || o.ph === 'stand' || o.ph === 'taxi'));
    const T = a.T;
    const order = T.cat === 'L' && !a.T.eng?.includes('J') && a.type !== 'BE20' ? ['X1', 'X2', 'X3', 'X4', 'Y1', 'Y2', 'Y3', 'Y4'] : (a.type === 'BE20' || a.type === 'FA50' || a.type === 'LJ35') ? ['Z1', 'Z2', 'Z3'] : T.cat === 'H' || T.cat === 'S' ? ['T2', 'T3', 'W1'] : ['V3', 'V2', 'V4', 'V5', 'V6', 'V1'];
    return order.find(free) || order[0];
  }
  function sideOf(o, a) {
    // l'autre arrive-t-il par la gauche ou la droite de « a » ?
    const rel = G.angNorm(G.bearingTo(a.pos, o.pos) - a.hdg);
    return rel > 0 ? 'L' : 'R';
  }
  function exitPt(a) { const r = a.route || []; return r[r.length - 1] || 'W'; }
  function rwyMain(sim) { return sim.rwyFor('MAIN'); }
  function rwySec(sim) { return sim.rwyFor(sim.cfg.met === 'SVFR' ? 'MAIN' : 'SEC'); }

  /* Propose les actions de la position « unit ». Chaque proposition : {cs, items, phone, why, prio, kind}. */
  function decide(sim, unit) {
    const out = [];
    // réponses de référence des livrets (prioritaires)
    (sim.expect || []).forEach(x => {
      if (x.done || sim.t < x.tt) return;
      if (x.phone) { if ((x.unit || 'LOC') === unit) out.push({ cs: x.cs || null, phone: { kind: x.phone, data: Object.assign({ cs: x.cs }, x.data || {}) }, why: x.why, prio: 7, expect: x }); return; }
      const a = sim.get(x.cs); if (!a || a.gone || a.freq !== unit) return;
      out.push({ cs: x.cs, items: JSON.parse(JSON.stringify(x.items)), why: x.why, prio: 7, expect: x, soft: x.soft });
    });
    for (const a of sim.ac) {
      if (a.gone || a.radioFail === 'both') continue;
      if (a.freq !== unit && !(unit === 'SOL' && a.kind === 'dep' && !a.handed && a.freq === 'SOL')) { proactiveOff(sim, unit, a, out); continue; }
      const aw = a.awaiting && a.awaiting.unit === unit ? a.awaiting.intent : null;
      const f = unit === 'LOC' ? loc : sol;
      f(sim, a, aw, out);
    }
    out.sort((x, y) => (y.prio || 0) - (x.prio || 0));
    return out;
  }
  function push(out, a, items, why, prio, extra) { out.push(Object.assign({ cs: a.cs, items, why, prio: prio || 1 }, extra || {})); }
  function phone(out, a, kind, data, why, prio, from) { out.push({ cs: a ? a.cs : null, phone: { kind, data: Object.assign({ cs: a ? a.cs : null }, data || {}) }, why, prio: prio || 2 }); }

  // ---------- SOL ----------
  function sol(sim, a, aw, out) {
    const q = sim.cfg.qfu;
    if (a.veh) {
      if (aw === 'vehReq' || aw === 'initial') {
        const others = sim.ac.filter(o => o !== a && o.veh && !o.gone && (o.awaiting && o.awaiting.intent === 'vehReq' || o.ph === 'taxi'));
        const items = [{ k: 'proceed', dest: a.dest }]; if (a.via && a.via.length) items.push({ k: 'via', tw: a.via });
        if (others.length) items.unshift({ k: 'traffic', target: others[0].cs, txt: `pour info ${others[0].cs} ${P.placeTxt(others[0].at || '', 'fr').replace('jusqu’', 'd')} vers ${P.placeTxt(others[0].dest || '', 'fr').replace('jusqu’', 'l')}` });
        if (a.giveWayTo) items.unshift({ k: 'giveWay', target: a.giveWayTo });
        push(out, a, items, 'Véhicule : procédez', 5);
      }
      if (aw === 'vacated' || (a.inspDone && a.freq === 'SOL' && (aw === 'free' || aw === 'vehReq'))) push(out, a, [{ k: 'proceed', dest: 'TWR' }, { k: 'via', tw: [['D1', 'E1', 'C1'].find(x => !(sim.cfg.closed || []).includes(x))] }], 'Retour du véhicule', 4);
      // transfert au LOC une fois au point d'attente
      if (a.ph === 'hp' && !a.handed && /^[A-G]2$/.test(a.dest || '')) {
        if (!a.coordLOC) phone(out, a, 'coord', { txt: `${a.cs} sur ${a.atHP}` }, 'Coordination LOC', 4);
        else push(out, a, [{ k: 'holdShort', hp: a.atHP }, { k: 'contact', unit: 'LOC' }], 'Transfert du véhicule au LOC', 4);
      }
      return;
    }
    if (a.kind === 'tow') { if (aw === 'towReq') push(out, a, [{ k: 'tow', dest: a.towTo || 'FOX' }], 'Tractage', 4); return; }
    if (a.rbErr && a.rbErr.active) {
      const k = a.rbErr.k, it = [{ k: 'negative' }];
      if (k === 'fl') it.push({ k: 'fl', fl: a.clr.fl }); else if (k === 'via') it.push({ k: 'via', tw: a.clr.taxiVia && a.clr.taxiVia.length ? a.clr.taxiVia : viaDefault(sim, a) });
      return push(out, a, it, 'Corriger le collationnement', 6);
    }
    if (a.kind === 'dep' && !a.heli) {
      if (aw === 'initial') return push(out, a, [{ k: 'station' }, { k: 'hello' }, { k: 'listen' }], 'Premier appel', 5, { full: true });
      if (a.promise && a.ph === 'stand' && !a.clr.taxi && a.rules === 'VFR' && !aw && (!a.waitCfg || sim.cfg.qfu === a.waitCfg)) aw = 'taxiReq';
      if (aw === 'startup') {
        if (sim.cfg.r4088 && /^ATN/.test(a.sid || '') && !a.sidChanged) { a.sid = a.sid.replace('ATN', 'DJL'); a.sidChanged = true; }
        const needLvl = W.SID_COORD[q].includes(a.sid);
        const items = [{ k: 'startup' }]; if (a.ctot) items.push({ k: 'slot' });
        if (!needLvl) items.push({ k: 'reportCopy' });
        return push(out, a, items, 'Mise en route', 5);
      }
      if (a.clr.startup && !a.clr.sid) {
        if (W.SID_COORD[q].includes(a.sid) && !a.coordFL && !a.lvlAsked) return phone(out, a, 'reqLevel', {}, 'Niveau initial à coordonner avec l’APP', 4);
        if (sim.cfg.r4088 && a.sidChanged && !a.sidNotified && !a.sidNoteAsked) phone(out, a, 'sidChange', {}, 'Prévenir l’APP du changement de SID', 2);
        if (aw === 'readyCopy') {
          const items = [{ k: 'sid', sid: a.sid }]; if (a.coordFL) items.push({ k: 'fl', fl: a.coordFL }); items.push({ k: 'squawk', code: a.squawk || sim.allocSq('APP', a) });
          return push(out, a, items, 'Clairance de départ', 5);
        }
        if (W.SID_COORD[q].includes(a.sid) && a.coordFL && !a.copyAsked && !a.readyToCopy) return push(out, a, [{ k: 'askCopy' }], 'Prêt à copier ?', 4);
      }
      if (a.clr.sid && !a.clr.ok && a.lastRb) {
        if (a.rbErr && a.rbErr.active) { const it = a.rbErr.k === 'fl' ? [{ k: 'negative' }, { k: 'fl', fl: a.clr.fl }] : [{ k: 'negative' }]; return push(out, a, it, 'Corriger le collationnement', 6); }
        const S = W.STANDS[a.stand];
        return push(out, a, [{ k: 'correct' }, S && S.push ? { k: 'reportPush' } : { k: 'reportTaxi' }], 'Collationnement correct', 5);
      }
      if (aw === 'pushReq') {
        const dir = a.stand === 'T1' ? 'W' : (q === '25' ? 'E' : 'W');
        const c = R.pushConflicts(sim, a, dir);
        if (c.length) return push(out, a, [{ k: 'standby' }], 'Repoussage impossible : ' + c[0], 3);
        return push(out, a, [{ k: 'push', dir }, { k: 'reportTaxi' }], 'Repoussage', 5);
      }
      if (aw === 'taxiReq' || aw === 'atHP') {
        if (aw === 'atHP') return transferSol(sim, a, out, true);
        const hp = hpDefault(sim, a), via = viaDefault(sim, a, hp);
        const items = [];
        const vfr = a.rules === 'VFR';
        if (a.req && a.req.inter) items.push({ k: 'approved' });
        if (sim.cfg.met === 'SVFR' && vfr) items.push({ k: 'svfrDep', via: ['SA'].concat(a.route || ['WA', 'W']) });
        if (vfr && !a.sqAssigned) items.push({ k: 'squawk', code: sim.allocSq('SOL', a) });
        items.push({ k: 'qnh' });
        if (vfr && sim.cfg.met === 'VMC') items.push({ k: 'expect', rwy: rwySec(sim) });
        // conflits : priorité au premier appelant
        const tmp = R.taxiConflicts(sim, a, hp, via, []);
        const cand = sim.ac.filter(o => o !== a && !o.gone && o.onGround && o.path && (o.ph === 'taxi' || o.ph === 'tow') && !o.veh && tmp.some(c => c.text.includes(o.cs)));
        const first = cand.find(o => tmp.some(c => c.code === 'taxiFace' && c.text.includes(o.cs))) || cand[0];
        if (first) items.push({ k: 'giveWay', target: first.cs, side: sideOf(first, a) });
        items.push({ k: 'taxiHP', hp, rwy: rwyMain(sim), inter: hp !== (q === '25' ? 'A2' : 'G2') && !(q === '07' && hp === 'D2' && vfr) });
        if (via.length && via[0]) items.push({ k: 'via', tw: via });
        return push(out, a, items, 'Roulage', 5);
      }
      if (a.ph === 'taxi' && !a.handed && a.freq === 'SOL') {
        // coordination d'une intersection dès le début du roulage
        const inter = a.hp && a.hp !== (q === '25' ? 'A2' : 'G2') && !(q === '07' && a.hp === 'D2');
        if (inter && !a.coordStart && sim.t - (a.times.taxi || 0) < 60) { return phone(out, a, 'coord', { txt: `${a.rules}, ${P.typeName(a)}, roulage pour ${a.hp}`, start: true }, 'Coordination LOC (intersection)', 3); }
        transferSol(sim, a, out, false);
      }
      if (a.ph === 'hp' && !a.handed && a.freq === 'SOL') transferSol(sim, a, out, true);
      return;
    }
    if (a.kind === 'arr') {
      if (aw === 'standReq') {
        const st = standFor(sim, a); a.stand = st; const via = standVia(sim, a);
        const tmp = R.taxiConflicts(sim, a, st, via, []);
        const first = sim.ac.find(o => o !== a && !o.gone && o.onGround && o.path && (o.ph === 'taxi' || o.ph === 'tow') && tmp.some(c => c.text.includes(o.cs)));
        return push(out, a, (first ? [{ k: 'giveWay', target: first.cs, side: sideOf(first, a) }] : []).concat([{ k: 'taxiStand', stand: st }, { k: 'via', tw: via }]), 'Roulage au poste', 5);
      }
      if (aw === 'atStand') return push(out, a, [{ k: 'leaveFreq' }, { k: 'goodbye' }], 'Fin de roulage', 3);
      if (aw === 'initial') return push(out, a, [{ k: 'station' }, { k: 'hello' }, { k: 'listen' }], 'Premier appel', 5, { full: true });
    }
  }
  function transferSol(sim, a, out, late) {
    const q = sim.cfg.qfu; const hp = a.hp;
    let ready = late;
    if (!ready && hp) {
      const H = W.HP[hp];
      if (hp === 'A2') ready = a.pos.u < 600 && a.pos.v > -230;
      else if (hp === 'G2') ready = a.pos.u > 2300 && a.pos.v > -230;
      else ready = G.dist(a.pos, W.N[H.node]) < 200;
    }
    if (!ready) return;
    if (!a.coordLOC) return phone(out, a, 'coord', {}, 'Coordination orale au LOC avant transfert', 4);
    push(out, a, [{ k: 'holdShort', hp: a.hp }, { k: 'contact', unit: 'LOC' }], 'Transfert au LOC', 4);
  }

  // ---------- LOC ----------
  function loc(sim, a, aw, out) {
    const q = sim.cfg.qfu, svfr = sim.cfg.met === 'SVFR';
    const main = rwyMain(sim), sec = rwySec(sim), fato = sim.rwyFor('FATO');
    if (a.veh) {
      if (aw === 'rwyReq') { const b = R.crossBlockers(sim, a, main).concat(R.lineupBlockers(sim, a, main)); if (!b.length) push(out, a, [{ k: 'enterRwy', rwy: a.rwyReq || main, hp: a.inspEndHP || (q === '25' ? 'A2' : 'G2') }], 'Pénétrer sur la piste', 5); else push(out, a, [{ k: 'holdShort', hp: a.atHP }], 'Piste non disponible', 2); }
      if (aw === 'vacated') push(out, a, [{ k: 'holdPos' }, { k: 'contact', unit: 'SOL' }], 'Retour au SOL', 4);
      return;
    }
    if (aw === 'initial') return push(out, a, [{ k: 'station' }, { k: 'hello' }, { k: 'listen' }], 'Premier appel', 5, { full: true });
    // ----- hélicoptères au départ -----
    if (a.heli && a.kind === 'dep') {
      if (aw === 'translateReq') {
        const sq = a.sqAssigned || sim.allocSq('LOC', a);
        const occ = sim.ac.some(o => o !== a && !o.gone && o.depStrip === 'FATO' && (o.ph === 'hover' || o.ph === 'fato'));
        const wk = R.wakeWait(sim, a, fato, W.RWY[fato].thr);
        if (occ || (wk && wk.until - sim.t > 60)) return push(out, a, [{ k: 'squawk', code: sq }, { k: 'qnh' }, { k: 'holdPos' }, { k: 'reason', why: wk ? 'wake' : 'traffic' }, { k: 'callback' }], 'Temporiser la translation', 4);
        return push(out, a, [{ k: 'squawk', code: sq }, { k: 'qnh' }, { k: 'translate', rwy: fato }, { k: 'wind' }, { k: 'lineupWait', rwy: fato }, { k: 'report', pt: 'prêt' }], 'Translation', 5);
      }
      if (a.ph === 'stand' && a.promise && !a.clr.translate) {
        const wk = R.wakeWait(sim, a, fato, W.RWY[fato].thr);
        if (!wk || wk.until - sim.t < 45) push(out, a, [{ k: 'translate', rwy: fato }, { k: 'wind' }, { k: 'lineupWait', rwy: fato }, { k: 'report', pt: 'prêt' }], 'Translation (rappel)', 3);
      }
      if ((aw === 'ready' || (a.ph === 'fato' && a.saidReady)) && !a.clr.takeoff) {
        const b = R.takeoffBlockers(sim, a, fato, W.RWY[fato].thr).filter(x => !x.soft);
        if (!b.length) return push(out, a, [{ k: 'rwy', rwy: fato }, { k: 'ctoff' }, { k: 'wind' }], 'Décollage FATO', 5);
        if (aw === 'ready') return push(out, a, [{ k: 'callback' }], 'Attente : ' + b[0].text, 2);
      }
    }
    // ----- départs avion au point d'attente -----
    if (a.kind === 'dep' && !a.heli) {
      if (a.techPending) { if (aw === 'free') return push(out, a, [{ k: 'roger' }, { k: 'holdPos' }, { k: 'report', pt: 'prêt' }], 'Problème technique : maintenir position', 4); return; }
      if (a.omniAvail && !a.omni && !a.amendAsked && a.onGround) { return push(out, a, [{ k: 'amended' }], 'Clairance négociée : modification de clairance', 4); }
      if (a.omniAvail && !a.omni && aw === 'readyCopy') return push(out, a, [{ k: 'omni', alt: a.omniAvail.alt }], 'Nouvelle clairance (départ omnidirectionnel)', 5);
      if (a.omni && a.lastRb && !a.omniOK && a.onGround) return push(out, a, [{ k: 'correct' }, { k: 'holdShort', hp: a.atHP }, { k: 'callback' }], 'Collationnement correct', 4, { after: x => { x.omniOK = true; } });
      if ((aw === 'ready' || (a.ph === 'hp' && a.saidReady)) && !a.omniAvail && !a.catchAsked && a.rules === 'IFR') {
        const H = W.HP[a.atHP];
        const b = H ? R.takeoffBlockers(sim, a, rwyMain(sim), H.u) : [];
        const c = b.find(x => x.code === 'catchup' && /négocier/.test(x.text));
        if (c) { const lead = sim.deps.find(d => d.a !== a && d.rules === 'IFR' && !d.ga && d.strip === 'MAIN' && sim.t - d.t0 < 400) || {}; const lead2 = lead.cs || (sim.ac.find(o => o !== a && o.rules === 'IFR' && o.kind === 'dep' && !o.gone && (o.ph === 'lined' || o.ph === 'lineup' || o.ph === 'roll' || o.behindCs)) || {}).cs; if (aw === 'ready') push(out, a, [{ k: 'holdShort', hp: a.atHP }, { k: 'callback' }], 'Rattrapage : faire patienter', 4); return phone(out, a, 'catchup', { lead: lead2 }, 'Rattrapage : négocier une clairance avec l’APP', 4); }
      }
      if (aw === 'crossReq') {
        const b = R.crossBlockers(sim, a, main);
        const to = W.CROSS[a.atHP] || 'B3';
        if (!b.length) return push(out, a, [{ k: 'cross', rwy: main }, { k: 'holdShort', hp: to, rwy: sec }, { k: 'report', pt: 'piste dégagée' }], 'Traversée', 5);
        return push(out, a, [{ k: 'holdShort', hp: a.atHP }, { k: 'reason', why: 'traffic' }], 'Traversée impossible : ' + b[0].text, 3);
      }
      if (aw === 'ready' || (a.ph === 'lined' && !a.clr.takeoff) || (a.ph === 'hp' && a.saidReady && !a.clr.takeoff && !a.waitBehind)) {
        const hp = a.atHP;
        const H = W.HP[hp]; if (!H) return;
        const rw = a.acceptedRwy || (H.strip === 'SEC' ? sec : main);
        if (a.tdpBefore && aw === 'ready') a.tdpPending = true;
        if (a.ph === 'lined') {
          const b = R.takeoffBlockers(sim, a, a.depRwy || rw, a.startU).filter(x => !x.soft);
          if (!b.length) return push(out, a, [{ k: 'rwy', rwy: a.depRwy || rw }, { k: 'ctoff' }, { k: 'wind' }], 'Décollage', 5);
          return;
        }
        const b = R.takeoffBlockers(sim, a, rw, H.u).filter(x => !x.soft);
        const items0 = [];
        const parDep = sim.deps.find(d => d.a !== a && d.strip !== H.strip && d.a && !d.a.gone && !d.a.onGround && sim.t - (d.rotT || 0) < 90 && a.cat === d.cat);
        if (!b.length) {
          if (parDep && a.rules === 'IFR') items0.push({ k: 'traffic', target: parDep.cs });
          return push(out, a, items0.concat([{ k: 'lineup', rwy: rw, hp }, { k: 'ctoff' }, { k: 'wind' }]), 'Alignement et décollage', 5);
        }
        const lb = R.lineupBlockers(sim, a, rw);
        const soon = b.every(x => x.until ? x.until - sim.t <= 90 : ['prevDep', 'linked'].includes(x.code));
        if (!lb.length && soon && aw === 'ready') {
          const why = b.some(x => x.code === 'wake') ? 'wake' : 'traffic';
          return push(out, a, [{ k: 'lineupWait', rw: rw, rwy: rw, hp }, { k: 'reason', why }], 'Alignement et attente : ' + b[0].text, 4);
        }
        // alignement conditionnel derrière un départ (même piste)
        const depAhead = sim.ac.find(o => o !== a && !o.gone && o.kind === 'dep' && o.onGround && o.depStrip === H.strip && (o.ph === 'roll' || ((o.ph === 'lined' || o.ph === 'lineup') && o.clr.takeoff)));
        if (depAhead && aw === 'ready' && !lb.length && b.every(x => ['prevDep', 'seq', 'ifrSeq', 'catchup', 'wake'].includes(x.code)) && !b.some(x => x.code === 'catchup' && /négocier/.test(x.text))) return push(out, a, [{ k: 'behind', target: depAhead.cs }, { k: 'lineupWait', rwy: rw, hp }, { k: 'behindEnd' }], 'Alignement derrière le départ', 4);
        // alignement conditionnel derrière une arrivée en finale
        const arr = sim.ac.find(o => !o.gone && o.landStrip === H.strip && o.kind !== 'dep' && !o.onGround && (o.leg === 'final' || (o.ph === 'final' && sim.distThr(o) < 4 * NM)));
        if (arr && aw === 'ready' && !lb.filter(x => !x.text.includes(arr.cs)).length) {
          if (!(a.inSight && a.inSight[arr.cs])) return push(out, a, [{ k: 'holdShort', hp }, { k: 'traffic', target: arr.cs }, { k: 'report', pt: 'en vue' }], 'Préparer un alignement conditionnel', 4);
        }
        if (arr && a.inSight && a.inSight[arr.cs] && !a.behindCs && a.ph === 'hp') return push(out, a, [{ k: 'behind', target: arr.cs }, { k: 'lineupWait', rwy: rw, hp }, { k: 'behindEnd' }], 'Alignement conditionnel', 4);
        if (aw === 'ready') return push(out, a, [{ k: 'holdShort', hp }, { k: 'reason', why: b.some(x => x.code === 'wake') ? 'wake' : 'traffic' }, { k: 'callback' }], 'Maintien : ' + b[0].text, 3);
      }
      return airborneDep(sim, a, aw, out);
    }
    if (a.kind === 'dep' && a.heli && !a.onGround) return airborneDep(sim, a, aw, out);
    loc2(sim, a, aw, out);
  }
  function airborneDep(sim, a, aw, out) {
    {
      // en vol
      if (!a.onGround && a.labelOn) {
        if (a.rules === 'IFR' && !a.transferredApp) return push(out, a, [{ k: 'identified' }, { k: 'contact', unit: 'APP' }], 'Identification et transfert APP', 4);
        if (a.rules === 'VFR' && !a.idNotified && !a.climbReq) { const ex = a.climbCoord ? null : exitPt(a); return push(out, a, ex ? [{ k: 'identified' }, { k: 'report', pt: ex }] : [{ k: 'identified' }], 'Identification', 3); }
      }
      if (a.rules === 'VFR' && a.fpl && a.times.tko && !a.bniaDone && !a.bniaAsked) phone(out, a, 'bnia', {}, 'Activation du plan de vol (BNIA)', 2);
      if (aw === 'report' && (a.lastPt === 'W' || a.lastPt === 'E')) return push(out, a, [{ k: 'leaveCtr' }, { k: 'goodbye' }], 'Sortie de CTR', 5);
      if (a.turnNorth && !a.leaving && !a.onGround && a.wps && a.wps[a.wi] && G.dist(a.pos, a.wps[a.wps.length - 1]) < 4500) return push(out, a, [{ k: 'leaveCtr' }, { k: 'goodbye' }], 'Sortie de CTR par le nord', 4);
      if (!a.climbReq) return;
      return climbFlows(sim, a, aw, out);
    }
  }
  function loc2(sim, a, aw, out) {
    const q = sim.cfg.qfu, svfr = sim.cfg.met === 'SVFR';
    const main = rwyMain(sim), sec = rwySec(sim), fato = sim.rwyFor('FATO');
    // ----- arrivées IFR -----
    if (a.kind === 'arr' && a.rules === 'IFR') {
      if (aw === 'estab') {
        const n = R.landingOrder(sim, a) || 1;
        const items = [];
        if (!sim.cfg.glide && !a.glideTold && a.landRwy === '25R' && !a.visual) { items.push({ k: 'glideUS' }, { k: 'intentions' }); return push(out, a, items, 'Panne glide : informer', 5); }
        if (a.landRwy === '07L' || a.mvl) items.push({ k: 'qnh' });
        if (a.mvl) return push(out, a, items.concat([{ k: 'report', pt: 'ouverture' }]), 'MVL : rappeler à l’ouverture', 5);
        items.push({ k: 'number', n });
        const prev = n > 1 && sim.ac.find(o => o !== a && !o.gone && o.landStrip === a.landStrip && o.kind !== 'dep' && !o.onGround && R.etaThr(sim, o) < R.etaThr(sim, a));
        if (prev) items.push({ k: 'follow', target: prev.cs });
        items.push({ k: 'report', pt: a.visual ? 'finale' : '4NM' });
        return push(out, a, items, 'Premier contact IFR', 5);
      }
      if (aw === 'report4' || aw === 'reportFinal' || (a.ph === 'final' && a.rep4 && !a.clr.land) || (a.leg === 'final' && !a.clr.land && a.visual)) {
        const b = R.landBlockers(sim, a);
        const items = [];
        if (sim.cfg.birds && !a.birdsTold) return push(out, a, [{ k: 'birds' }, { k: 'intentions' }], 'Péril aviaire', 5);
        if (!b.length) { items.push({ k: 'rwy', rwy: a.landRwy }, { k: 'cland' }, { k: 'wind' }); if (sim.cfg.wet && !sim.cfg.wetAtis) items.push({ k: 'wet' }); return push(out, a, items, 'Atterrissage', 5); }
        if (a.ph === 'final' && sim.distThr(a) / NM < 1.0) return push(out, a, [{ k: 'goAround' }, { k: 'reason', why: 'occupied' }], 'Remise de gaz : ' + b[0].text, 6);
        if (aw === 'report4' || aw === 'reportFinal') return push(out, a, [{ k: 'continueApp' }], 'Continuer : ' + b[0].text, 4);
      }
      if (aw === 'report' && a.mvl) return push(out, a, [{ k: 'report', pt: 'vent arrière' }], 'MVL', 4);
      if (aw === 'reportDW' && a.mvl) return push(out, a, [{ k: 'number', n: 1 }, { k: 'report', pt: 'finale' }], 'MVL', 4);
      if (aw === 'vacated') return push(out, a, [{ k: 'holdPos' }, { k: 'contact', unit: 'SOL' }], 'Transfert au SOL', 4);
      if (aw === 'goAround') return push(out, a, [{ k: 'roger' }, { k: 'missed' }], 'API', 5);
      if (a.ga && !a.apiCoord && !a.apiAsked) phone(out, a, 'api', {}, 'Coordonner l’API avec l’APP', 3);
      if (a.ga && !a.cdtInformed && !a.cdtAsked) phone(out, a, 'cdtApi', {}, 'Informer le Chef de Tour', 2);
      if (a.ga && a.apiCoord && !a.transferredApp && a.alt > 1500) return push(out, a, [{ k: 'contact', unit: 'APP' }], 'Transfert APP', 3);
      return;
    }
    // ----- arrivées / transits VFR -----
    if (a.kind === 'arr' || a.kind === 'tran' || a.kind === 'circ') {
      if (aw === 'arrDetails' || aw === 'transitReq') {
        if (svfr && sim.cfg.vis < 1500) return push(out, a, [{ k: 'unable' }, { k: 'intentions' }], 'VFR spécial impossible', 5);
        return push(out, a, [{ k: 'squawk', code: a.sqAssigned || sim.allocSq('LOC', a) }], 'Code transpondeur', 5);
      }
      if (a.sq && a.sq === a.sqAssigned && !a.clr.ctr && !a.holdPt) {
        const entry = a.entry || 'E';
        if (a.kind === 'tran') { const ex = a.exitPt || 'E'; const via = (a.route || []).filter(p => p !== ex); return push(out, a, [{ k: 'identified' }, { k: 'clearedTo', pt: ex, via }, { k: 'report', pt: ex }], 'Transit', 4); }
        if (svfr) {
          const ifrS = sim.ac.find(x => !x.gone && x.rules === 'IFR' && x.kind === 'dep' && (x.ph === 'roll' || !x.onGround) && W.SID[q][x.sid] === 'S' && x.alt < 3200);
          if (ifrS) return push(out, a, [{ k: 'identified' }, { k: 'holdVisual', pt: entry }, { k: 'reason', why: 'ifr' }], 'VFR spécial : attente hors CTR', 4);
          return push(out, a, [{ k: 'identified' }, { k: 'svfrArr', via: [entry === 'E' ? 'EA' : 'WA'] }, { k: 'report', pt: 'avant SA' }], 'Arrivée VFR spécial', 4);
        }
        const lim = entry === 'E' ? 'EA' : entry === 'W' ? 'WA' : entry;
        return push(out, a, [{ k: 'identified' }, { k: 'clearedTo', pt: lim, via: [entry] }, { k: 'report', pt: lim }], 'Entrée en CTR', 4);
      }
      if (svfr && a.holdPt && a.ph === 'orbit' && a.holdPt !== 'SA') {
        const ifrS = sim.ac.find(x => !x.gone && x.rules === 'IFR' && x.kind === 'dep' && !x.onGround && W.SID[q][x.sid] === 'S' && x.alt < 3200);
        if (!ifrS) return push(out, a, [{ k: 'svfrArr', via: [a.holdPt === 'E' ? 'EA' : 'WA'] }, { k: 'report', pt: 'avant SA' }], 'Sortie d’attente', 4);
      }
      if (aw === 'report' || (a.ph === 'orbit' && a.clr.ctr && !a.holdPt)) {
        const p = a.lastPt;
        if (a.kind === 'tran' && (p === a.exitPt || p === 'E' || p === 'W') && a.reported && a.reported[a.exitPt || p]) return push(out, a, [{ k: 'leaveCtr' }, { k: 'goodbye' }], 'Sortie de CTR', 5);
        if (a.divertAt && p === a.divertAt) return push(out, a, [{ k: 'roger' }, { k: 'leaveCtr' }, { k: 'goodbye' }], 'Déroutement', 5);
        if (svfr || a.svfr) {
          const blocking = sim.ac.find(x => !x.gone && x.rules === 'IFR' && ((x.kind === 'dep' && (x.ph === 'roll' || (!x.onGround && x.alt < 3200 && W.inCTR(x.pos, x.alt)))) || (x.kind === 'arr' && !x.onGround && sim.distThr(x) / NM < 18)));
          if (blocking) return push(out, a, [{ k: 'holdVisual', pt: 'SA' }, { k: 'reason', why: 'ifr' }], 'VFR spécial : attente à SA', 4);
          return push(out, a, [{ k: 'number', n: 1 }, { k: 'joinBase', rwy: main }, { k: 'report', pt: 'base' }], 'Sortie d’attente : entrée en base', 4);
        }
        const conflict = sim.ac.find(x => x !== a && !x.gone && x.landStrip === 'SEC' && !x.onGround && (x.leg === 'dw' || x.leg === 'base' || (x.ph === 'circ' && x.wps && x.wps[x.wi] && x.wps[x.wi].tag === 'dw') || (x.ph === 'inb' && x.clr.limit && R.etaThr(sim, x) < R.etaThr(sim, a) + 60)));
        if (a.reqBase && !conflict) { const n = R.landingOrder(sim, a) || 1; return push(out, a, [{ k: 'joinBase', rwy: sec }, { k: 'number', n }, { k: 'report', pt: 'base' }], 'Entrée en base acceptée', 4); }
        const items = [];
        if (a.reqBase && conflict) items.push({ k: 'unable' }, { k: 'traffic', target: conflict.cs });
        items.push({ k: 'joinDW', rwy: sec }, { k: 'report', pt: 'vent arrière' });
        return push(out, a, items, a.reqBase ? 'Entrée en base refusée (trafic)' : 'Intégration en vent arrière', 4);
      }
      if (aw === 'reportDW' || aw === 'reportBase') {
        const n = R.landingOrder(sim, a) || 1;
        const items = [{ k: 'number', n }];
        const prev = n > 1 && sim.ac.find(o => o !== a && !o.gone && o.kind !== 'dep' && !o.onGround && o.landStrip && R.etaThr(sim, o) < R.etaThr(sim, a));
        if (prev && prev.landStrip === a.landStrip) items.push({ k: 'follow', target: prev.cs });
        if (prev && prev.landStrip !== a.landStrip) items.unshift({ k: 'traffic', target: prev.cs });
        if (R.heavierAhead(sim, a)) items.push({ k: 'wake' });
        items.push({ k: 'report', pt: aw === 'reportDW' ? 'finale' : 'finale' });
        return push(out, a, items, 'Numéro d’ordre', 4);
      }
      if (aw === 'reportFinal' || (a.leg === 'final' && !a.clr.land && !a.onGround)) {
        const b = R.landBlockers(sim, a);
        if (!b.length) return push(out, a, (sim.cfg.birds && !a.birdsTold ? [{ k: 'birds' }] : []).concat([{ k: 'rwy', rwy: a.landRwy }, a.tdp && !(a.tdpCount >= (a.tdpN || 1)) ? { k: 'ctouch' } : { k: 'cland' }, { k: 'wind' }]).concat(sim.cfg.wet && !sim.cfg.wetAtis ? [{ k: 'wet' }] : []), 'Atterrissage', 5);
        if (sim.distThr(a) < 700) return push(out, a, [{ k: 'goAround' }, { k: 'reason', why: 'occupied' }, { k: 'report', pt: 'vent arrière' }], 'Remise de gaz : ' + b[0].text, 6);
        if (aw === 'reportFinal') return push(out, a, [{ k: 'continueApp' }, { k: 'reason', why: b.some(x => x.code === 'occ') ? 'occupied' : 'traffic' }], 'Continuer : ' + b[0].text, 4);
      }
      if (aw === 'goAround') return push(out, a, [{ k: 'report', pt: 'vent arrière' }], 'Remise de gaz', 3);
      if ((aw === 'vacated' && !a.clr.cross) || (a.ph === 'vacated' && a.vacatedRwy && W.RWY[a.vacatedRwy].strip === 'SEC' && !a.clr.cross && sim.t - (a.times.vacated || 0) > 6)) {
        const b = R.crossBlockers(sim, a, main);
        const hp = Object.keys(W.HP).find(k => W.HP[k].mainNode === a.node) || 'B3';
        if (!b.length) return push(out, a, [{ k: 'cross', rwy: main }, { k: 'report', pt: 'piste dégagée' }], 'Traversée piste principale', 4);
        if (aw === 'vacated') return push(out, a, [{ k: 'holdShort', hp, rwy: main }, { k: 'traffic', target: (sim.ac.find(x => x.landStrip === 'MAIN' && !x.gone && x.kind !== 'dep') || {}).cs }], 'Maintien avant piste principale', 4);
      }
      if (a.ph === 'vacated' && a.clr.cross && a.vacatedRwy === main && !a.handed) return push(out, a, [{ k: 'holdPos' }, { k: 'contact', unit: 'SOL' }], 'Transfert au SOL', 3);
      if (a.ph === 'vacated' && a.vacatedRwy === main && !a.handed && a.onGround && aw === 'vacated') return push(out, a, [{ k: 'holdPos' }, { k: 'contact', unit: 'SOL' }], 'Transfert au SOL', 3);
    }
    climbFlows(sim, a, aw, out);
    // météo de Costes demandée par un pilote
    if (aw === 'free' && a.askCostes && !sim.costesKnown && !a.costesAsked) { a.costesAsked = true; return phone(out, a, 'costes', {}, 'Demander la météo à Costes', 3); }
    if (a.askCostes && sim.costesKnown && !a.metarGiven && a.freq === 'LOC') return push(out, a, [{ k: 'metar' }], 'Retransmettre la météo de Costes', 4, { after: x => { x.metarGiven = true; } });
    // demande d'AFIL d'un transit
    if (a.afil && aw === 'free' && !a.afilCbk) return push(out, a, [{ k: 'roger' }, { k: 'callback' }], 'Demande d’AFIL : je vous rappelle', 4);
    if (a.afil && a.afilCbk && !a.afilOK && !a.afilAsked) { a.afilAsked = true; return phone(out, a, 'afil', {}, 'Prévenir le SIV (dépôt AFIL)', 3); }
    if (a.afil && a.afilOK && !a.afilXfer && !a.leaving && a.lastPt && (a.lastPt === a.exitPt || (a.reported && a.reported[a.exitPt]))) return push(out, a, [{ k: 'leaveCtr' }, { k: 'goodbye' }], 'Transfert au SIV pour l’AFIL', 5, { after: x => { x.afilXfer = true; } });
  }
  function climbFlows(sim, a, aw, out) {
    if (aw === 'free' && a.climbReq && !a.climbCoord && !a.climbDenied && !a.climbCbk) return push(out, a, [{ k: 'callback' }], 'Demande de montée : je vous rappelle', 3, { after: x => { x.climbCbk = true; } });
    if (a.climbReq && a.climbCbk && !a.climbCoord && !a.climbDenied && !a.climbAsked) return phone(out, a, 'climb', { lvl: a.climbFix || a.climbReq }, 'Coordonner la montée avec l’APP', 3);
    if (a.climbCoord && !a.climbGiven) return push(out, a, [{ k: 'climb', fl: +String(a.climbCoord).replace(/\D/g, '') }, { k: 'contact', unit: 'APP' }], 'Montée coordonnée : montée et transfert APP', 4, { after: x => { x.climbGiven = true; } });
    if (a.climbDenied && !a.climbDenTold) return push(out, a, [{ k: 'unable' }, { k: 'reason', why: 'traffic' }, { k: 'report', pt: exitPt(a) }], 'Montée refusée par l’APP', 3, { after: x => { x.climbDenTold = true; } });
  }
  function proactiveOff(sim, unit, a, out) { /* rien pour l'instant */ }

  /* Exécution automatique pour la position non jouée. */
  function run(sim, unit) {
    sim._autoNext = sim._autoNext || {};
    if (sim.t < (sim._autoNext[unit] || 0)) return;
    const props = decide(sim, unit);
    if (!props.length) { sim._autoNext[unit] = sim.t + 1; return; }
    const p = props[0];
    exec(sim, unit, p);
    sim._autoNext[unit] = sim.t + 2.5 + (sim.rand ? sim.rand() : Math.random()) * 1.5;
  }
  // drapeaux posés quand une action téléphonique est faite (par l'automate ou par le joueur)
  function markPhone(sim, a, k, data, to) {
    if (!a) return;
    const f = { catchup: 'catchAsked', climb: 'climbAsked', reqLevel: 'lvlAsked', sidChange: 'sidNoteAsked', api: 'apiAsked', cdtApi: 'cdtAsked', bnia: 'bniaAsked' }[k];
    if (f) a[f] = true;
    if (k === 'coord') { if (data && data.start) a.coordStart = true; else if (to === 'LOC') a.coordLOC = true; else a.coordSOL = true; }
  }
  function exec(sim, unit, p) {
    const a = p.cs ? sim.get(p.cs) : null;
    if (p.phone) {
      if (p.expect) p.expect.done = true;
      const k = p.phone.kind, K = ADI.Agents.KINDS[k];
      let to = K.to === 'OTHER' ? sim.other(unit) : K.to;
      const txt = K.txt(sim, a, unit, p.phone.data);
      if (a) { if (k === 'catchup') a.catchAsked = true; if (k === 'climb') a.climbAsked = true; if (k === 'reqLevel') a.lvlAsked = true; if (k === 'sidChange') a.sidNoteAsked = true; if (k === 'api') a.apiAsked = true; if (k === 'cdtApi') a.cdtAsked = true; if (k === 'bnia') a.bniaAsked = true; if (k === 'coord') { if (p.phone.data.start) a.coordStart = true; else if (to === 'LOC') a.coordLOC = true; else a.coordSOL = true; if (p.phone.data.start) a.coordStart = true; } }
      sim.phone(unit, to, k, p.phone.data, txt);
      return;
    }
    if (a) {
      if (p.items.some(i => i.k === 'askCopy')) a.copyAsked = true;
      if (p.items.some(i => i.k === 'amended')) a.amendAsked = true;
      if (p.after) p.after(a);
      sim.transmit(unit, p.cs, p.items, { full: p.full, auto: true });
      if (p.items.some(i => i.k === 'sid')) a.lastRb = null;
    }
  }
  ADI.Auto = { decide, run, exec, hpDefault, viaDefault, standFor, standVia, markPhone };
})();

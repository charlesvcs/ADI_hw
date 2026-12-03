/* Monde : géométrie de la plateforme Maryse Bastié, espace aérien, types, SID.
   Repère « piste » en mètres : origine au seuil 25R (A2), u le long de la piste vers l'ouest (cap 252°),
   v perpendiculaire, positif vers le sud (côté piste secondaire / FATO). */
var ADI = window.ADI = window.ADI || {};

ADI.NM = 1852;
ADI.KT = 0.514444; // m/s par nœud

(function () {
  const BST = { u: 2300, v: 250 };                 // VOR/DME BST dans le repère piste
  const dU = { e: -0.951057, n: -0.309017 };       // axe u exprimé en (est, nord)
  const dV = { e: 0.309017, n: -0.951057 };        // axe v exprimé en (est, nord)

  function toNE(p) { const du = p.u - BST.u, dv = p.v - BST.v; return { e: du * dU.e + dv * dV.e, n: du * dU.n + dv * dV.n }; }
  function fromNE(e, n) { return { u: BST.u + e * dU.e + n * dU.n, v: BST.v + e * dV.e + n * dV.n }; }
  function fromRadial(r, dNM) { const d = dNM * ADI.NM, a = r * Math.PI / 180; return fromNE(d * Math.sin(a), d * Math.cos(a)); }

  // Points de compte rendu VFR (MANEX 6.2.8 : distance/radial BST)
  const PTS = {
    W: Object.assign(fromRadial(217, 7.98), { name: 'W', desc: 'Péage autoroute' }),
    WA: Object.assign(fromRadial(199, 5.50), { name: 'WA', desc: 'Centre commercial' }),
    EA: Object.assign(fromRadial(110, 6.98), { name: 'EA', desc: 'Château d’eau' }),
    E: Object.assign(fromRadial(112, 8.71), { name: 'E', desc: 'Installations sportives' }),
    SA: Object.assign(fromRadial(147, 2.29), { name: 'SA', desc: 'Silos de Montserra' }),
    Wout: fromRadial(217, 12.5),
    Eout: fromRadial(112, 13.0),
    BST: { u: BST.u, v: BST.v, name: 'BST' }
  };

  // CTR (sol – 3200 ft QNH), polygone approché à partir de l'image IRMA ; W et E sur la limite.
  const CTR = [
    { u: -12500, v: -7400 }, { u: 16500, v: -7400 }, { u: 16500, v: 3500 },
    { u: PTS.W.u, v: PTS.W.v }, { u: 8500, v: 11600 }, { u: -2500, v: 12400 },
    { u: PTS.E.u, v: PTS.E.v }, { u: -12500, v: 5600 }
  ];
  const CTR_TOP = 3200;
  function inCTR(p, alt) {
    if (alt != null && alt > CTR_TOP) return false;
    let c = false;
    for (let i = 0, j = CTR.length - 1; i < CTR.length; j = i++) {
      const a = CTR[i], b = CTR[j];
      if (((a.v > p.v) !== (b.v > p.v)) && (p.u < (b.u - a.u) * (p.v - a.v) / (b.v - a.v) + a.u)) c = !c;
    }
    return c;
  }

  // Pistes. dir = sens du décollage/atterrissage en u.
  const RWY = {
    '25R': { id: '25R', strip: 'MAIN', v: 0, thr: 0, end: 3000, dir: 1, w: 60, lbl: '25 droite', en: '25 right' },
    '07L': { id: '07L', strip: 'MAIN', v: 0, thr: 3000, end: 0, dir: -1, w: 60, lbl: '07 gauche', en: '07 left' },
    '25L': { id: '25L', strip: 'SEC', v: 200, thr: 0, end: 1460, dir: 1, w: 30, lbl: '25 gauche', en: '25 left' },
    '07R': { id: '07R', strip: 'SEC', v: 200, thr: 1460, end: 0, dir: -1, w: 30, lbl: '07 droite', en: '07 right' },
    'FATO 25': { id: 'FATO 25', strip: 'FATO', v: 330, thr: 420, end: 800, dir: 1, w: 30, lbl: 'FATO 25', en: 'FATO 25', fato: true },
    'FATO 07': { id: 'FATO 07', strip: 'FATO', v: 330, thr: 800, end: 420, dir: -1, w: 30, lbl: 'FATO 07', en: 'FATO 07', fato: true }
  };
  const STRIPS = { MAIN: { v: 0, u0: 0, u1: 3000, hw: 30 }, SEC: { v: 200, u0: 0, u1: 1460, hw: 15 }, FATO: { v: 330, u0: 420, u1: 800, hw: 15 } };

  // Graphe de roulage
  const N = {};
  function n(id, u, v, k) { N[id] = { id, u, v, k: k || '' }; }
  // Taxiway J
  [['JA', 60], ['JGL', 300], ['JB', 650], ['JC1', 960], ['JC2', 1010], ['JD', 1420], ['JE', 1825], ['JF2', 2190], ['JF1', 2250], ['JG', 2940]].forEach(([id, u]) => n(id, u, -190));
  // Points d'attente nord (piste principale)
  n('HA2', 0, -90, 'hp'); n('HB2', 650, -90, 'hp'); n('HD2', 1420, -90, 'hp'); n('HE2', 1825, -90, 'hp'); n('HG2', 3000, -90, 'hp');
  n('HC2', 1150, -95, 'hp'); n('HF2', 2050, -95, 'hp');
  // Axe piste principale
  n('RA', 0, 0, 'rwy'); n('RB', 650, 0, 'rwy'); n('RC2', 1300, 0, 'rwy'); n('RD', 1420, 0, 'rwy'); n('RE', 1825, 0, 'rwy'); n('RF2', 1900, 0, 'rwy'); n('RG', 3000, 0, 'rwy');
  // Entre les pistes (A3, B3, D3) : n = attente piste principale (côté sud), s = attente piste secondaire
  n('HA3n', 0, 88, 'hp'); n('HB3n', 650, 88, 'hp'); n('HD3n', 1420, 88, 'hp');
  n('HA3s', 0, 150, 'hp'); n('HB3s', 650, 150, 'hp'); n('HD3s', 1420, 150, 'hp');
  // Piste secondaire
  n('LA', 0, 200, 'rwy2'); n('LB', 650, 200, 'rwy2'); n('LD', 1420, 200, 'rwy2'); n('LEND', 1460, 200, 'rwy2');
  // FATO et postes S
  n('FT', 420, 330, 'fato'); n('FE', 800, 330, 'fato');
  n('S3', 560, 445, 'stand'); n('S2', 610, 445, 'stand'); n('S1', 660, 445, 'stand');
  // Aire de trafic
  const lane = [870, 890, 935, 960, 985, 1080, 1160, 1270, 1380, 1420, 1460, 1505, 1550, 1595, 1640, 1685, 1760, 1825, 1860, 1950, 1990];
  lane.forEach(u => n('P' + u, u, -300, 'apron'));
  const STANDS = {};
  function stand(id, u, v, opt) { n(id, u, v, 'stand'); STANDS[id] = Object.assign({ id, u, v, lane: 'P' + u }, opt || {}); }
  stand('Z1', 890, -335, { by: 'SOL', push: false, face: 'W' }); stand('Z2', 890, -365, { by: 'SOL' }); stand('Z3', 890, -395, { by: 'SOL' });
  ['Y1', 'Y2', 'Y3', 'Y4'].forEach((s, i) => stand(s, 935, -328 - i * 22, { by: 'SOL' }));
  ['X1', 'X2', 'X3', 'X4'].forEach((s, i) => stand(s, 985, -328 - i * 22, { by: 'SOL' }));
  stand('W4', 1080, -340, { by: 'GEST' }); stand('W5', 1080, -395, { by: 'GEST' });
  stand('W2', 1160, -340, { by: 'GEST' }); stand('W3', 1160, -395, { by: 'GEST' });
  stand('W1', 1270, -355, { by: 'GEST' });
  ['V6', 'V5', 'V4', 'V3', 'V2', 'V1'].forEach((s, i) => stand(s, 1460 + i * 45, -355, { by: 'GEST', push: true }));
  stand('T3', 1760, -372, { by: 'GEST', push: true }); stand('T2', 1860, -385, { by: 'GEST', push: true }); stand('T1', 1950, -372, { by: 'GEST', push: true });
  ['S1', 'S2', 'S3'].forEach(s => STANDS[s] = { id: s, u: N[s].u, v: N[s].v, by: 'AUTO', helo: true });
  n('SSLIA', 800, -330, 'place'); n('TWR', 1380, -440, 'place'); n('FOX', 2250, -385, 'place'); n('GLIDE', 300, -132, 'place');

  const E = []; // arêtes {a,b,name,kind}
  function e(a, b, name, kind) { E.push({ a, b, name, kind: kind || 'twy' }); }
  // J
  [['JA', 'JGL'], ['JGL', 'JB'], ['JB', 'JC1'], ['JC1', 'JC2'], ['JC2', 'JD'], ['JD', 'JE'], ['JE', 'JF2'], ['JF2', 'JF1'], ['JF1', 'JG']].forEach(([a, b]) => e(a, b, 'J'));
  e('JA', 'HA2', 'A2'); e('JB', 'HB2', 'B2'); e('JD', 'HD2', 'D2'); e('JE', 'HE2', 'E2'); e('JG', 'HG2', 'G2');
  e('JC2', 'HC2', 'C2'); e('JF2', 'HF2', 'F2');
  // Liaison point d'attente ↔ piste (franchissement de la ligne d'attente)
  e('HA2', 'RA', 'A2', 'rwyx'); e('HB2', 'RB', 'B2', 'rwyx'); e('HD2', 'RD', 'D2', 'rwyx'); e('HE2', 'RE', 'E2', 'rwyx'); e('HG2', 'RG', 'G2', 'rwyx');
  e('HC2', 'RC2', 'C2', 'rwyx'); e('HF2', 'RF2', 'F2', 'rwyx');
  e('RA', 'HA3n', 'A3', 'rwyx'); e('RB', 'HB3n', 'B3', 'rwyx'); e('RD', 'HD3n', 'D3', 'rwyx');
  e('HA3n', 'HA3s', 'A3'); e('HB3n', 'HB3s', 'B3'); e('HD3n', 'HD3s', 'D3');
  e('HA3s', 'LA', 'A3', 'rwyx2'); e('HB3s', 'LB', 'B3', 'rwyx2'); e('HD3s', 'LD', 'D3', 'rwyx2');
  // pistes (pour les véhicules et le roulage à l'atterrissage)
  [['RA', 'RB'], ['RB', 'RC2'], ['RC2', 'RD'], ['RD', 'RE'], ['RE', 'RF2'], ['RF2', 'RG']].forEach(([a, b]) => e(a, b, 'RWY', 'rwy'));
  [['LA', 'LB'], ['LB', 'LD'], ['LD', 'LEND']].forEach(([a, b]) => e(a, b, 'RWY2', 'rwy2'));
  // liaisons aire de trafic
  e('JC1', 'P960', 'C1'); e('JD', 'P1420', 'D1'); e('JE', 'P1825', 'E1'); e('JF1', 'FOX', 'F1'); e('JGL', 'GLIDE', 'GL', 'svc');
  for (let i = 0; i < lane.length - 1; i++) e('P' + lane[i], 'P' + lane[i + 1], 'APRON', 'apron');
  e('SSLIA', 'P870', 'SSLIA', 'svc'); e('TWR', 'P1380', 'TWR', 'svc');
  // postes en colonne
  function col(ids) { let prev = 'P' + STANDS[ids[0]].u; ids.forEach(id => { e(prev, id, 'STAND', 'stand'); prev = id; }); }
  col(['Z1', 'Z2', 'Z3']); col(['Y1', 'Y2', 'Y3', 'Y4']); col(['X1', 'X2', 'X3', 'X4']); col(['W4', 'W5']); col(['W2', 'W3']); col(['W1']);
  ['V6', 'V5', 'V4', 'V3', 'V2', 'V1', 'T3', 'T2', 'T1'].forEach(id => col([id]));

  const ADJ = {};
  E.forEach((ed, i) => { ed.i = i; ed.len = Math.hypot(N[ed.a].u - N[ed.b].u, N[ed.a].v - N[ed.b].v); (ADJ[ed.a] = ADJ[ed.a] || []).push({ to: ed.b, ed }); (ADJ[ed.b] = ADJ[ed.b] || []).push({ to: ed.a, ed }); });

  /* Plus court chemin avec contrainte « via » (suite ordonnée de noms d'arêtes à emprunter).
     allow(ed) filtre les arêtes. Renvoie une liste d'identifiants de nœuds ou null. */
  function path(from, to, via, allow) {
    via = (via || []).map(s => s.toUpperCase());
    const key = (nd, k) => nd + '|' + k;
    const dist = {}, prev = {}, done = {};
    const startK = key(from, 0);
    dist[startK] = 0;
    const open = [[0, from, 0]];
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [d, nd, k] = open.shift();
      const kk = key(nd, k);
      if (done[kk]) continue; done[kk] = true;
      if (nd === to && k === via.length) {
        const out = []; let c = kk;
        while (c) { out.unshift(c.split('|')[0]); c = prev[c]; }
        return out;
      }
      for (const { to: nb, ed } of (ADJ[nd] || [])) {
        if (allow && !allow(ed, nd, nb)) continue;
        let k2 = k;
        if (k < via.length && ed.name === via[k]) k2 = k + 1;
        // Un « via J » est satisfait par n'importe quel tronçon J ; on autorise aussi de rester sur J.
        const nk = key(nb, k2), nd2 = d + ed.len;
        if (dist[nk] == null || nd2 < dist[nk]) { dist[nk] = nd2; prev[nk] = kk; open.push([nd2, nb, k2]); }
      }
    }
    return null;
  }
  const allowTaxi = ed => ed.kind === 'twy' || ed.kind === 'apron' || ed.kind === 'stand';
  const allowVeh = ed => ed.kind !== 'rwy' && ed.kind !== 'rwy2' && ed.kind !== 'rwyx' && ed.kind !== 'rwyx2';

  // Points d'attente : nom → nœud, piste, position d'alignement
  const HP = {
    A2: { node: 'HA2', strip: 'MAIN', entry: 'RA', u: 0 },
    B2: { node: 'HB2', strip: 'MAIN', entry: 'RB', u: 650 },
    D2: { node: 'HD2', strip: 'MAIN', entry: 'RD', u: 1420 },
    E2: { node: 'HE2', strip: 'MAIN', entry: 'RE', u: 1825 },
    G2: { node: 'HG2', strip: 'MAIN', entry: 'RG', u: 3000 },
    A3: { node: 'HA3s', strip: 'SEC', entry: 'LA', u: 0, mainNode: 'HA3n' },
    B3: { node: 'HB3s', strip: 'SEC', entry: 'LB', u: 650, mainNode: 'HB3n' },
    D3: { node: 'HD3s', strip: 'SEC', entry: 'LD', u: 1420, mainNode: 'HD3n' }
  };
  // Bretelle nord correspondant à une bretelle entre pistes (traversée de la piste principale)
  const CROSS = { A3: 'A2', B3: 'B2', D3: 'D2', A2: 'A3', B2: 'B3', D2: 'D3' };

  /* Types d'aéronefs : cat (turbulence), perf. vapp, vr (kt), roll (m jusqu'à la rotation), climb (ft/min), vclimb (kt). */
  const T = {
    DR40: { n: 'DR400', fr: 'Robin 400', cat: 'L', vapp: 70, vr: 60, roll: 380, climb: 650, vclimb: 85, taxi: 12, eng: 'P' },
    C172: { n: 'C172', fr: 'Cessna 172', cat: 'L', vapp: 70, vr: 58, roll: 360, climb: 650, vclimb: 80, taxi: 12, eng: 'P' },
    PA28: { n: 'PA28', fr: 'Piper Cherokee', cat: 'L', vapp: 72, vr: 60, roll: 380, climb: 650, vclimb: 85, taxi: 12, eng: 'P' },
    PA27: { n: 'PA27', fr: 'Piper Aztec', cat: 'L', vapp: 90, vr: 75, roll: 450, climb: 1100, vclimb: 110, taxi: 13, eng: 'P' },
    TB10: { n: 'TB10', fr: 'Tobago', cat: 'L', vapp: 72, vr: 60, roll: 380, climb: 700, vclimb: 85, taxi: 12, eng: 'P' },
    TB20: { n: 'TB20', fr: 'Trinidad', cat: 'L', vapp: 85, vr: 70, roll: 420, climb: 1000, vclimb: 100, taxi: 12, eng: 'P' },
    BE20: { n: 'BE20', fr: 'Beech 200', cat: 'L', vapp: 105, vr: 95, roll: 650, climb: 1800, vclimb: 150, taxi: 15, eng: 'T' },
    TBM7: { n: 'TBM7', fr: 'TBM 700', cat: 'L', vapp: 90, vr: 80, roll: 550, climb: 1800, vclimb: 130, taxi: 14, eng: 'T' },
    R44: { n: 'R44', fr: 'Robinson 44', cat: 'L', heli: true, vapp: 60, climb: 800, vclimb: 70, taxi: 10 },
    EC45: { n: 'EC45', fr: 'EC145', cat: 'L', heli: true, vapp: 70, climb: 1000, vclimb: 90, taxi: 10 },
    NH90: { n: 'NH90', fr: 'NH90', cat: 'M', heli: true, vapp: 80, climb: 1200, vclimb: 110, taxi: 10 },
    FA50: { n: 'FA50', fr: 'Falcon 50', cat: 'M', vapp: 120, vr: 115, roll: 900, climb: 3000, vclimb: 220, taxi: 15, eng: 'J' },
    LJ35: { n: 'LJ35', fr: 'Learjet', cat: 'M', vapp: 125, vr: 120, roll: 950, climb: 3500, vclimb: 230, taxi: 15, eng: 'J' },
    AT42: { n: 'AT42', fr: 'ATR 42', cat: 'M', vapp: 110, vr: 105, roll: 900, climb: 1300, vclimb: 170, taxi: 15, eng: 'T' },
    AT72: { n: 'AT72', fr: 'ATR 72', cat: 'M', vapp: 115, vr: 110, roll: 1000, climb: 1300, vclimb: 170, taxi: 15, eng: 'T' },
    CRJ1: { n: 'CRJ1', fr: 'CRJ', cat: 'M', vapp: 135, vr: 135, roll: 1300, climb: 2500, vclimb: 210, taxi: 15, eng: 'J' },
    A319: { n: 'A319', fr: 'Airbus 319', cat: 'M', vapp: 135, vr: 140, roll: 1300, climb: 2500, vclimb: 220, taxi: 15, eng: 'J' },
    A320: { n: 'A320', fr: 'Airbus 320', cat: 'M', vapp: 138, vr: 145, roll: 1400, climb: 2400, vclimb: 220, taxi: 15, eng: 'J' },
    A321: { n: 'A321', fr: 'Airbus 321', cat: 'M', vapp: 142, vr: 150, roll: 1600, climb: 2200, vclimb: 220, taxi: 15, eng: 'J' },
    B738: { n: 'B738', fr: 'Boeing 737', cat: 'M', vapp: 145, vr: 150, roll: 1600, climb: 2200, vclimb: 220, taxi: 15, eng: 'J' },
    C160: { n: 'C160', fr: 'Transall', cat: 'M', vapp: 115, vr: 110, roll: 1000, climb: 1200, vclimb: 170, taxi: 12, eng: 'T' },
    C130: { n: 'C130', fr: 'Hercules', cat: 'M', vapp: 120, vr: 115, roll: 1000, climb: 1300, vclimb: 180, taxi: 12, eng: 'T' },
    A332: { n: 'A332', fr: 'Airbus 330', cat: 'H', vapp: 140, vr: 150, roll: 1900, climb: 1800, vclimb: 230, taxi: 15, eng: 'J' },
    A346: { n: 'A346', fr: 'Airbus 340', cat: 'H', vapp: 145, vr: 155, roll: 2100, climb: 1500, vclimb: 230, taxi: 15, eng: 'J' },
    B744: { n: 'B744', fr: 'Boeing 747', cat: 'H', vapp: 150, vr: 160, roll: 2200, climb: 1400, vclimb: 230, taxi: 15, eng: 'J' },
    B77W: { n: 'B77W', fr: 'Boeing 777', cat: 'H', vapp: 150, vr: 160, roll: 2100, climb: 1600, vclimb: 230, taxi: 15, eng: 'J' },
    A388: { n: 'A388', fr: 'Airbus 380', cat: 'S', vapp: 145, vr: 155, roll: 2200, climb: 1400, vclimb: 230, taxi: 13, eng: 'J' },
    VEH: { n: 'VEH', fr: 'véhicule', cat: '-', veh: true, taxi: 20 }
  };
  const CAT_RANK = { L: 1, M: 2, H: 3, S: 4 };

  // SID : côté (N/S), coordination du niveau avec l'APP selon la configuration
  const SID = {
    '25': { 'ATN 1W': 'N', 'DJL 1W': 'N', 'KELUK 1W': 'N', 'MEN 1R': 'S', 'MTL 1W': 'S', 'RETNO 1W': 'S' },
    '07': { 'ATN 1E': 'N', 'DJL 1E': 'N', 'KELUK 1E': 'N', 'MEN 1E': 'S', 'MTL 1E': 'S', 'RETNO 1E': 'S' }
  };
  const SID_COORD = { '25': ['MEN 1R'], '07': ['MTL 1E', 'RETNO 1E'] };

  const FREQ = { SOL: '121.830', LOC: '120.455', APP: '136.080', SIV: '135.205', ATIS: '126.180' };
  const UNIT = {
    SOL: { fr: 'Bastié Sol', en: 'Bastié Ground', f: FREQ.SOL },
    LOC: { fr: 'Bastié Tour', en: 'Bastié Tower', f: FREQ.LOC },
    APP: { fr: 'Bastié Approche', en: 'Bastié Approach', f: FREQ.APP },
    SIV: { fr: 'Bastié Info', en: 'Bastié Information', f: FREQ.SIV }
  };
  const SQUAWK = { SOL: [7010, 7015], LOC: [7001, 7007], HELO: [7016, 7017] };

  ADI.W = { BST, PTS, CTR, CTR_TOP, inCTR, toNE, fromNE, fromRadial, RWY, STRIPS, N, E, ADJ, path, allowTaxi, allowVeh, HP, CROSS, STANDS, T, CAT_RANK, SID, SID_COORD, FREQ, UNIT, SQUAWK };
})();

/* Outils géométriques et utilitaires partagés */
(function () {
  const W = ADI.W;
  const D2R = Math.PI / 180;
  const hm = s => { s = Math.round(s); const h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, x = s % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };
  const hmShort = s => hm(s).slice(0, 5).replace(':', 'h');
  const parseT = s => { if (typeof s === 'number') return s; const p = String(s).split(':').map(Number); return p[0] * 3600 + (p[1] || 0) * 60 + (p[2] || 0); };
  const dist = (a, b) => Math.hypot(a.u - b.u, a.v - b.v);
  const angNorm = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  // cap vrai (degrés) d'un vecteur du repère piste
  function trueHdg(h) { const e = Math.cos(h) * -0.951057 + Math.sin(h) * 0.309017, n = Math.cos(h) * -0.309017 + Math.sin(h) * -0.951057; let d = Math.atan2(e, n) / D2R; return (d + 360) % 360; }
  function bearingTo(a, b) { return Math.atan2(b.v - a.v, b.u - a.u); }

  function clockOf(me, t) {
    const rel = angNorm(bearingTo(me.pos, t.pos) - me.hdg);
    // dans le repère (u, v) le sens horaire vu de dessus correspond à v croissant à gauche de u ? u vers l'ouest, v vers le sud :
    // un angle positif (de u vers v) tourne vers la gauche du pilote (u = 252°, v = 162°). On inverse donc le signe.
    let c = Math.round((-rel) / (Math.PI / 6));
    c = ((c % 12) + 12) % 12; return c === 0 ? 12 : c;
  }
  function trafficInfo(sim, me, t, lang) {
    const en = lang === 'en';
    const tn = W.T[t.type] ? W.T[t.type].fr : t.type;
    const strip = t.onStrip;
    if (t.leg === 'final' || t.ph === 'final') {
      const par = me && me.strip && t.landStrip && t.landStrip !== me.stripTarget ? (en ? ' parallel runway' : ' piste parallèle') : '';
      return en ? `traffic ${tn} on final${par}` : `trafic ${tn} en finale${par}`;
    }
    if (!me || me.onGround || t.onGround) {
      if (t.ph === 'roll' || (t.ph === 'air' && t.alt < 1500 && t.kind === 'dep')) return en ? `traffic ${tn} departing` : `trafic ${tn} au départ`;
      return en ? `traffic ${tn}` : `trafic ${tn}`;
    }
    const d = dist(me.pos, t.pos) / ADI.NM;
    const c = clockOf(me, t);
    const da = Math.round((t.alt - me.alt) / 100) * 100;
    const altTxt = Math.abs(da) < 200 ? (en ? 'same altitude' : 'même altitude') : (en ? `${Math.abs(da)} feet ${da > 0 ? 'above' : 'below'}` : `${Math.abs(da)} pieds plus ${da > 0 ? 'haut' : 'bas'}`);
    const rh = Math.abs(angNorm(t.hdg - me.hdg));
    const dir = rh > 2.6 ? (en ? 'opposite direction' : 'sens opposé') : rh < 0.6 ? (en ? 'same direction' : 'même sens') : '';
    const trend = t.vs > 200 ? (en ? 'climbing' : 'en montée') : t.vs < -200 ? (en ? 'descending' : 'en descente') : (en ? 'steady' : 'stable');
    return (en ? `traffic ${c} o'clock, ${Math.max(1, Math.round(d))} miles` : `trafic ${c} heures, ${Math.max(1, Math.round(d))} nautiques`) + (dir ? ', ' + dir : '') + `, ${tn}, ${altTxt}, ${trend}`;
  }
  ADI.Geo = { hm, hmShort, parseT, dist, angNorm, trueHdg, bearingTo, clockOf, trafficInfo, D2R };
})();

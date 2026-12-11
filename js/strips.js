/* Tableau de strips : zones, placement attendu, rendu et interactions. */
(function () {
  const W = ADI.W, G = ADI.Geo, P = ADI.P;

  function zonesFor(sim, unit) {
    const q = sim.cfg.qfu, sv = sim.cfg.met === 'SVFR';
    if (unit === 'SOL') return [
      { id: 'recu', l: 'Reçus du LOC', kind: 'tray' },
      { id: 'att', l: 'Attente', kind: 'tray' },
      { id: 'mer', l: 'Mise en route IFR', kind: 'zone' },
      { id: 'push', l: 'Repoussage', kind: 'zone' },
      { id: 'roul', l: 'Roulage', kind: 'zone', big: true },
      { id: 'bar', l: 'Barrette piste ' + sim.rwyFor('MAIN'), kind: 'bar' }
    ];
    const z = [
      { id: 'recu', l: 'Reçus du SOL', kind: 'tray' },
      { id: 'att', l: 'Attente', kind: 'tray' },
      { id: 'vol', l: 'En vol · hors circuit', kind: 'zone' },
      { id: 'circ', l: 'Arrivées · circuit (ordre d’atterrissage)', kind: 'zone', big: true }
    ];
    if (!sv) z.push({ id: 'FATO', l: sim.rwyFor('FATO'), kind: 'bar' }, { id: 'SEC', l: 'Piste ' + sim.rwyFor('SEC'), kind: 'bar' }, { id: 'entre', l: 'Entre les pistes', kind: 'zone' });
    z.push({ id: 'MAIN', l: 'Piste ' + sim.rwyFor('MAIN'), kind: 'bar' }, { id: 'sous', l: 'Points d’attente piste principale', kind: 'zone' });
    return z;
  }

  function expected(sim, a, unit) {
    unit = unit || a.strip.unit;
    if (unit === 'SOL') {
      if (a.kind === 'dep' && !a.heli && !a.veh) {
        if (a.handed) return null;
        if (a.ph === 'taxi' || a.ph === 'hp') {
          const H = W.HP[a.hp];
          const near = a.hp === 'A2' ? a.pos.u < 600 : a.hp === 'G2' ? a.pos.u > 2300 : H && G.dist(a.pos, W.N[H.node]) < 220;
          return near || a.ph === 'hp' ? 'bar' : 'roul';
        }
        if (a.ph === 'pushing' || a.ph === 'pushed' || a.clr.push) return 'push';
        if (a.clr.startup && a.rules === 'IFR') return 'mer';
        return 'att';
      }
      if (a.veh || a.kind === 'tow') return a.ph === 'taxi' || a.ph === 'tow' || a.ph === 'hp' ? 'roul' : 'att';
      if (a.kind === 'arr') return a.ph === 'parked' ? 'att' : 'roul';
      return 'att';
    }
    // LOC
    if (a.veh) return a.ph === 'onrwy' ? 'MAIN' : 'sous';
    if (a.kind === 'dep') {
      if (a.heli) return a.ph === 'stand' && !a.clr.translate ? 'att' : (a.onGround || a.ph === 'hover' || a.ph === 'fato' || (a.alt < 200 && a.pos.u < 900)) ? 'FATO' : 'vol';
      if (!a.onGround) { const R = W.RWY[a.depRwy || sim.rwyFor('MAIN')]; const past = (a.pos.u - R.end) * R.dir > 0 || Math.abs(a.pos.v - R.v) > 600; return past ? 'vol' : R.strip; }
      if (a.ph === 'roll' || a.ph === 'lined' || a.ph === 'lineup') return W.RWY[a.depRwy] ? W.RWY[a.depRwy].strip : 'MAIN';
      if (a.ph === 'crossing') return a.crossVacated ? 'entre' : 'MAIN';
      if (a.ph === 'hp' && W.HP[a.atHP] && W.HP[a.atHP].strip === 'SEC') return 'entre';
      return 'sous';
    }
    if (a.kind === 'arr' || a.kind === 'tran' || a.kind === 'circ') {
      if (a.freq !== 'LOC' && !a.called && !a.handed) return 'att';
      if (a.kind === 'tran') return 'vol';
      if (a.onGround) {
        if (a.ph === 'landroll' || a.ph === 'vacating') return a.landStrip || 'MAIN';
        if (a.ph === 'crossing') return a.crossVacated ? 'sous' : 'MAIN';
        if (a.ph === 'vacated') return a.vacatedRwy && W.RWY[a.vacatedRwy] && W.RWY[a.vacatedRwy].strip === 'SEC' && !a.clr.cross ? 'entre' : 'sous';
        return 'sous';
      }
      if (a.ga && a.rules === 'IFR') return (a.alt < 500 ? a.landStrip : 'vol');
      if (a.clr.land) return a.landStrip || 'MAIN';
      return 'circ';
    }
    return 'att';
  }

  /* Surveillance de la tenue de tableau (position du joueur), ou placement automatique en mode assisté. */
  function monitor(sim) {
    for (const a of sim.ac) {
      const st = a.strip; if (!st || !st.visible) continue;
      // les positions automatiques rangent leurs strips elles-mêmes
      if (st.unit !== sim.player || sim.assistStrips || sim._autoPlayer) {
        const e = expected(sim, a, st.unit); if (e && st.zone !== e && st.zone !== 'recu' || (st.zone === 'recu' && st.unit !== sim.player)) { st.zone = e || st.zone; st.order = ++sim.stripSeq; }
        if (st.unit === sim.player && (sim.assistStrips || sim._autoPlayer) && st.zone === 'recu') { st.zone = expected(sim, a, st.unit) || 'att'; }
        autoFill(sim, a);
        continue;
      }
      const e = expected(sim, a, st.unit);
      if (!e || a.gone && st.zone === 'vol') { st.badSince = null; continue; }
      if (st.zone !== e) {
        if (!st.badSince || st.badFor !== e) { st.badSince = sim.t; st.badFor = e; }
        if (sim.t - st.badSince > 25 && !(st.flagged || {})[e]) {
          st.flagged = st.flagged || {}; st.flagged[e] = true;
          const zl = (zonesFor(sim, st.unit).find(z => z.id === e) || {}).l || e;
          sim.issue('warn', 'strip', `Tenue de tableau : le strip de ${a.cs} devrait être en « ${zl} ».`, a.cs, st.unit, 'Tenue de tableau');
        }
      } else st.badSince = null;
    }
  }
  function autoFill(sim, a) {
    const st = a.strip;
    if (a.times.tko && !st.c3) st.c3 = G.hm(a.times.tko).slice(0, 5).replace(':', '');
    if (a.times.ldg && !st.c3) st.c3 = G.hm(a.times.ldg).slice(0, 5).replace(':', '');
    if (a.times.ga && !st.c3) st.c3 = '↑' + G.hm(a.times.ga).slice(0, 5).replace(':', '');
    if (a.times.last && !st.c4) st.c4 = G.hm(a.times.last).slice(0, 5).replace(':', '');
    if (a.clr.ok && st.marks) st.marks.clr = true;
  }

  /* ---- rendu DOM ---- */
  function render(sim, unit, root, ui) {
    const zones = zonesFor(sim, unit);
    const cur = root.dataset.layout;
    const key = zones.map(z => z.id + z.l).join('|');
    if (cur !== key) {
      root.dataset.layout = key;
      root.innerHTML = '';
      const trays = el('div', 'trays'), board = el('div', 'board');
      zones.forEach(z => {
        const d = el('div', 'zone z-' + z.kind + (z.big ? ' big' : ''));
        d.dataset.zone = z.id;
        const h = el('div', 'zlbl'); h.textContent = z.l; d.appendChild(h);
        const body = el('div', 'zbody'); d.appendChild(body);
        (z.kind === 'tray' ? trays : board).appendChild(d);
        d.addEventListener('dragover', e => { e.preventDefault(); d.classList.add('over'); });
        d.addEventListener('dragleave', () => d.classList.remove('over'));
        d.addEventListener('drop', e => {
          e.preventDefault(); d.classList.remove('over');
          const curSim = (ui && ui.sim) || sim;
          const cs = e.dataTransfer.getData('text/cs'); const a = curSim.get(cs); if (!a) return;
          a.strip.zone = z.id;
          // ordre : position verticale de dépôt
          const kids = [...body.children]; let ord = null;
          for (const k of kids) { const r = k.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { const o = curSim.get(k.dataset.cs); ord = o ? o.strip.order - 0.5 : null; break; } }
          a.strip.order = ord != null ? ord : ++curSim.stripSeq;
          renumber(curSim, z.id);
          if (ui && ui.onStripMove) ui.onStripMove(cs, z.id, a.strip.order);
          ui && ui.refreshStrips();
        });
      });
      root.appendChild(trays); root.appendChild(board);
    }
    // remplir
    const byZone = {};
    sim.ac.filter(a => a.strip && a.strip.visible && a.strip.unit === unit && !(a.done && a.strip.zone === 'att' && a.offFreq)).forEach(a => { (byZone[a.strip.zone || 'att'] = byZone[a.strip.zone || 'att'] || []).push(a); });
    root.querySelectorAll('.zone').forEach(d => {
      const id = d.dataset.zone; const body = d.querySelector('.zbody');
      const list = (byZone[id] || []).sort((x, y) => x.strip.order - y.strip.order);
      const want = list.map(a => a.cs).join(',');
      if (body.dataset.list !== want || true) {
        body.dataset.list = want;
        body.innerHTML = '';
        list.forEach(a => body.appendChild(stripEl(sim, a, ui)));
      }
      d.classList.toggle('empty', !list.length);
    });
  }
  function renumber(sim, zone) { let i = 0; sim.ac.filter(a => a.strip && a.strip.zone === zone).sort((x, y) => x.strip.order - y.strip.order).forEach(a => a.strip.order = ++i + 0); sim.stripSeq = Math.max(sim.stripSeq, i + 1); }
  function el(t, c) { const d = document.createElement(t); if (c) d.className = c; return d; }
  function stripEl(sim, a, ui) {
    const st = a.strip;
    const d = el('div', 'strip ' + stripKind(a) + (ui && ui.sel === a.cs ? ' sel' : '') + (a.awaiting && a.awaiting.unit === sim.player ? ' calling' : '') + (st.badSince && sim.t - st.badSince > 25 ? ' misplaced' : ''));
    d.draggable = true; d.dataset.cs = a.cs;
    d.addEventListener('dragstart', e => { e.dataTransfer.setData('text/cs', a.cs); d.classList.add('drag'); });
    d.addEventListener('dragend', () => d.classList.remove('drag'));
    d.addEventListener('click', () => ui && ui.select(a.cs));
    const T = a.T;
    const sq = a.sqAssigned || a.squawk || '';
    const route = a.kind === 'dep' ? (a.rules === 'IFR' ? (a.sidGiven || a.sid || '') : (a.route || []).join(' ')) : a.kind === 'tran' ? (a.route || []).join(' ') : a.rules === 'IFR' ? 'ILS ' + (a.landRwy || '') : (a.entry || '');
    const lv = a.kind === 'dep' ? (a.hp || a.atHP || '') : '';
    const coord = (st.coord || []).map(c => `<span class="${c.u ? 'u' : ''} ${c.x ? 'x' : ''}">${esc(c.t)}</span>`).join(' ');
    const auto = [];
    if (a.ctot) auto.push(`<span class="${st.marks.ctot ? 'u' : ''}">CTOT ${P.fmtHM(a.ctot)}</span>`);
    if (a.medevac) auto.push('<b class="medevac">MEDEVAC</b>');
    if (a.coordFL && a.rules === 'IFR') auto.push(`<span class="u">FL${a.coordFL}</span>`);
    if (a.sidChanged) auto.push(`<span class="x">${esc(a.sidPlan || 'ATN')}</span> <span class="${a.sidNotified ? 'u' : ''}">${esc(a.sid)}</span>`);
    if (a.fpl && a.rules === 'VFR' && a.kind === 'dep') auto.push(`<span class="${a.bniaDone ? 'u' : ''}">BNIA</span>`);
    if (a.ga && a.rules === 'IFR') auto.push(`<span class="${a.apiCoord ? 'u' : ''}">API</span>`);
    if (a.holdPt) auto.push(`<span class="circ">${a.holdPt}</span>`);
    if (a.tdp || a.tdpBefore) auto.push(`TdP${'|'.repeat(a.tdpCount || 0)}`);
    if (a.climbReq) auto.push(`<span class="${a.climbCoord ? 'u' : a.climbDenied ? 'x' : ''}">${esc(a.climbReq)}</span>`);
    const filled = st.printed || a.detailsGiven || a.called;
    d.innerHTML = `
      <div class="s-cs"><b>${esc(a.cs)}</b> <i class="${st.marks.clr || a.clr.ok ? 'u' : ''}">${esc(sq)}</i><small>${esc(T.n || a.type)}${a.cat && a.cat !== '-' ? ' ' + a.cat : ''} · ${a.rules}</small></div>
      <div class="s-route"><span>${esc(a.from || (a.kind === 'dep' ? 'ZZZZ' : ''))} → ${esc(a.dest || (a.kind === 'arr' ? 'ZZZZ' : ''))}</span><span class="${a.clr.ok ? 'u' : ''}">${esc(route)}</span></div>
      <div class="s-coord">${auto.join(' ')} ${coord}</div>
      <div class="s-lv">${esc(lv)}${a.svfr ? ' <small>VFR SPÉ</small>' : ''}</div>
      <div class="s-atis">${filled ? esc(sim.cfg.atis) : ''}<small>${esc(a.stand || '')}</small></div>
      <div class="s-c"><span title="Case 1">${esc(st.c1 || '')}</span><span title="Case 2 : piste">${esc(st.c2 || a.depRwy || a.landRwy || a.expectRwy || '')}</span><span title="Case 3 : décollage / atterrissage">${esc(st.c3 || '')}</span><span title="Case 4 : dernier contact">${esc(st.c4 || '')}</span></div>`;
    if (!filled && !st.printed) d.classList.add('blank');
    return d;
  }
  function stripKind(a) { if (a.veh || a.kind === 'tow') return 'k-veh'; if (a.tdp || a.kind === 'circ') return 'k-circ'; if (a.kind === 'dep') return 'k-dep'; if (a.kind === 'tran') return 'k-tran'; return 'k-arr'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  ADI.Strips = { zonesFor, expected, monitor, render, autoFill, esc };
})();

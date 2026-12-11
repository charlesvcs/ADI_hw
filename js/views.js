/* Vues : plateforme (vue extérieure, comme le plan des livrets : tour en bas, est à gauche) et IRMA (nord en haut). */
(function () {
  const W = ADI.W, G = ADI.Geo, P = ADI.P, NM = ADI.NM;
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };

  /* ---------- Plateforme ---------- */
  class Field {
    constructor(svg, ui) {
      this.svg = svg; this.ui = ui;
      this.vb = { x: -250, y: -1150, w: 3500, h: 1700 };
      this.static = mk('g', { class: 'static' }); this.dyn = mk('g', { class: 'dyn' }); this.lbl = mk('g', { class: 'lbls' });
      svg.appendChild(this.static); svg.appendChild(this.dyn); svg.appendChild(this.lbl);
      this.icons = {};
      this.drawStatic();
      this.bindZoom();
      this.apply();
    }
    preset(p) {
      const P0 = { field: { x: -250, y: -1150, w: 3500, h: 1700 }, apron: { x: 780, y: 230, w: 1280, h: 260 }, circuit: { x: -2400, y: -2600, w: 6200, h: 3200 }, west: { x: 1700, y: -500, w: 1500, h: 720 }, east: { x: -250, y: -500, w: 1500, h: 720 } };
      const r = this.svg.getBoundingClientRect(); const ar = r.width / Math.max(1, r.height);
      const v = Object.assign({}, P0[p] || P0.field);
      // ajuster au format du panneau
      if (v.w / v.h < ar) { const nw = v.h * ar; v.x -= (nw - v.w) / 2; v.w = nw; } else { const nh = v.w / ar; v.y -= (nh - v.h) / 2; v.h = nh; }
      this.vb = v; this.apply();
    }
    apply() { const v = this.vb; this.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); const r = this.svg.getBoundingClientRect(); this.k = v.w / Math.max(200, r.width); this.svg.style.setProperty('--k', this.k); this.restyle(); }
    restyle() { const k = this.k; this.svg.querySelectorAll('[data-fs]').forEach(t => t.setAttribute('font-size', t.dataset.fs * k)); this.svg.querySelectorAll('[data-sw]').forEach(t => t.setAttribute('stroke-width', t.dataset.sw * k)); }
    bindZoom() {
      const s = this.svg;
      s.addEventListener('wheel', e => {
        e.preventDefault();
        const r = s.getBoundingClientRect(), v = this.vb;
        const mx = v.x + (e.clientX - r.left) / r.width * v.w, my = v.y + (e.clientY - r.top) / r.height * v.h;
        const f = Math.exp(e.deltaY * 0.0012);
        const nw = Math.max(250, Math.min(14000, v.w * f)), nh = nw * v.h / v.w;
        this.vb = { x: mx - (mx - v.x) * nw / v.w, y: my - (my - v.y) * nh / v.h, w: nw, h: nh }; this.apply();
      }, { passive: false });
      let drag = null;
      s.addEventListener('pointerdown', e => { if (e.target.closest('.ac')) return; drag = { x: e.clientX, y: e.clientY, vb: Object.assign({}, this.vb) }; s.setPointerCapture(e.pointerId); });
      s.addEventListener('pointermove', e => { if (!drag) return; const r = s.getBoundingClientRect(); const dx = (e.clientX - drag.x) / r.width * drag.vb.w, dy = (e.clientY - drag.y) / r.height * drag.vb.h; this.vb = Object.assign({}, drag.vb, { x: drag.vb.x - dx, y: drag.vb.y - dy }); this.apply(); });
      s.addEventListener('pointerup', () => drag = null);
    }
    drawStatic() {
      const g = this.static; const N = W.N;
      const X = p => p.u, Y = p => -p.v;
      // herbe / emprise
      g.appendChild(mk('rect', { x: -20000, y: -20000, width: 43000, height: 40000, class: 'f-grass' }));
      // aire de trafic
      g.appendChild(mk('path', { d: 'M 860 285 L 2010 285 L 2010 400 L 1990 410 L 860 410 Z', class: 'f-apron' }));
      g.appendChild(mk('rect', { x: 2200, y: 345, width: 100, height: 70, rx: 12, class: 'f-apron' }));
      // pistes
      const rw = (u0, u1, v, w, cls) => g.appendChild(mk('rect', { x: u0, y: -v - w / 2, width: u1 - u0, height: w, class: cls }));
      rw(0, 3000, 0, 60, 'f-rwy'); rw(0, 1460, 200, 30, 'f-rwy'); rw(420, 800, 330, 30, 'f-rwy f-fato');
      // axes
      g.appendChild(mk('line', { x1: 60, y1: 0, x2: 2940, y2: 0, class: 'f-cl', 'data-sw': 1.2 }));
      g.appendChild(mk('line', { x1: 40, y1: -200, x2: 1420, y2: -200, class: 'f-cl', 'data-sw': 1 }));
      // voies de circulation
      W.E.forEach(ed => {
        if (ed.kind === 'rwy' || ed.kind === 'rwy2') return;
        const a = N[ed.a], b = N[ed.b];
        const w = ed.kind === 'stand' ? 14 : ed.kind === 'svc' ? 8 : 23;
        g.appendChild(mk('line', { x1: X(a), y1: Y(a), x2: X(b), y2: Y(b), class: 'f-twy ' + (ed.kind === 'svc' ? 'svc' : ''), 'stroke-width': w, 'data-tw': ed.name }));
      });
      W.E.forEach(ed => { if (ed.kind === 'rwy' || ed.kind === 'rwy2' || ed.kind === 'svc') return; const a = N[ed.a], b = N[ed.b]; g.appendChild(mk('line', { x1: X(a), y1: Y(a), x2: X(b), y2: Y(b), class: 'f-twyc', 'data-sw': 1, 'data-tw': ed.name })); });
      // seuils et désignations
      const lab = (x, y, t, fs, cls) => { const e = mk('text', { x, y, class: cls || 'f-lbl', 'data-fs': fs || 11, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, t); g.appendChild(e); return e; };
      lab(-70, 0, '25R', 12, 'f-rwyl'); lab(3070, 0, '07L', 12, 'f-rwyl');
      lab(-70, -200, '25L', 11, 'f-rwyl'); lab(1530, -200, '07R', 11, 'f-rwyl');
      lab(370, -330, 'FATO 25', 9, 'f-rwyl'); lab(860, -330, '07', 9, 'f-rwyl');
      // points d'attente (panneaux)
      Object.entries(W.HP).forEach(([k, h]) => { const n = N[h.node]; const s = mk('g', { class: 'f-hp' }); s.appendChild(mk('circle', { cx: X(n), cy: Y(n), r: 9, class: 'f-hpdot' })); g.appendChild(s); const off = n.v < 0 ? 26 : -26; lab(X(n) + 34, Y(n) + (n.v < 0 ? 4 : -4), k, 10, 'f-hpl'); if (h.mainNode) { const m = N[h.mainNode]; g.appendChild(mk('circle', { cx: X(m), cy: Y(m), r: 7, class: 'f-hpdot' })); } });
      lab(N.HC2.u + 30, -N.HC2.v - 5, 'C2', 10, 'f-hpl'); lab(N.HF2.u + 30, -N.HF2.v - 5, 'F2', 10, 'f-hpl');
      // noms des taxiways
      [['J1', 350, -190], ['J2', 800, -190], ['J4', 1220, -190], ['J5', 1620, -190], ['J6', 2010, -190], ['J8', 2600, -190], ['C1', 960, -250], ['D1', 1420, -250], ['E1', 1825, -250], ['F1', 2250, -280]].forEach(([t, u, v]) => lab(u + 22, -v + 1, t, 9, 'f-twl'));
      // postes
      Object.values(W.STANDS).forEach(s => {
        g.appendChild(mk('rect', { x: s.u - 13, y: -s.v - 9, width: 26, height: 18, class: 'f-stand' + (s.push ? ' push' : '') + (s.by === 'SOL' ? ' sol' : '') }));
        lab(s.u, -s.v + (s.helo ? -22 : 22), s.id, 8, 'f-stl');
      });
      // installations
      const box = (n, t, w, h) => { g.appendChild(mk('rect', { x: n.u - w / 2, y: -n.v - h / 2, width: w, height: h, class: 'f-bld' })); lab(n.u, -n.v + h / 2 + 22, t, 9, 'f-lbl'); };
      box(N.TWR, 'TWR', 34, 34); box(N.SSLIA, 'SSLIA', 70, 34); lab(N.FOX.u, -N.FOX.v, 'Fox', 9, 'f-lbl');
      g.appendChild(mk('circle', { cx: N.GLIDE.u, cy: -N.GLIDE.v, r: 10, class: 'f-aid' })); lab(N.GLIDE.u, -N.GLIDE.v - 24, 'GP 25R', 8, 'f-lbl');
      g.appendChild(mk('circle', { cx: W.VOR.u, cy: -W.VOR.v, r: 12, class: 'f-aid' })); lab(W.VOR.u, -W.VOR.v - 26, 'VOR/DME LRV', 8, 'f-lbl');
      // repères zone SOL / LOC
      g.appendChild(mk('line', { x1: -300, y1: 62, x2: 3300, y2: 62, class: 'f-limit', 'data-sw': 1 }));
      lab(3260, 92, 'SOL', 9, 'f-zone'); lab(3260, 32, 'LOC', 9, 'f-zone');
      // orientation
      lab(-180, -1080, '← EST', 10, 'f-zone'); lab(3150, -1080, 'OUEST →', 10, 'f-zone'); lab(1500, -1080, 'SUD (vue depuis la tour)', 10, 'f-zone');
      // circuit sud (indicatif)
      const c = (thr, dir, v, dv) => `M ${thr + dir * 1700 * -1} ${-(v + 150)} L ${thr - dir * 1700} ${-(v + dv)} L ${thr + dir * 1760} ${-(v + dv)}`;
      g.appendChild(mk('path', { d: c(0, 1, 200, 1700), class: 'f-circuit', 'data-sw': 1 }));
      this.restyle && this.restyle();
    }
    update(sim) {
      const seen = {};
      const sel = this.ui && this.ui.sel;
      for (const a of sim.ac) {
        if (a.gone) continue;
        const air = !a.onGround && a.alt > 50;
        if (air && a.alt > 3000) continue;
        if (a.ph === 'pre' && !a.called) continue;
        seen[a.cs] = true;
        let ic = this.icons[a.cs];
        if (!ic) {
          ic = mk('g', { class: 'ac', 'data-cs': a.cs });
          const shape = mk('path', { d: iconPath(a), class: 'shape' });
          const label = mk('text', { class: 'aclbl', 'text-anchor': 'start' });
          ic.appendChild(shape); this.dyn.appendChild(ic); this.lbl.appendChild(label);
          ic._label = label; ic._shape = shape;
          ic.addEventListener('click', e => { e.stopPropagation(); this.ui && this.ui.select(a.cs); });
          label.addEventListener('click', e => { e.stopPropagation(); this.ui && this.ui.select(a.cs); });
          this.icons[a.cs] = ic;
        }
        const scale = (air ? 1.4 : 1) * iconScale(a) * Math.max(1, this.k / 2.6);
        const deg = -a.hdg * 180 / Math.PI;
        ic.setAttribute('transform', `translate(${a.pos.u.toFixed(1)} ${(-a.pos.v).toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${scale.toFixed(2)})`);
        ic.setAttribute('class', 'ac ' + kindCls(a) + (sel === a.cs ? ' sel' : '') + (air ? ' air' : '') + (a.awaiting && a.awaiting.unit === sim.player ? ' calling' : ''));
        const l = ic._label;
        l.setAttribute('x', (a.pos.u + 14 * this.k).toFixed(1)); l.setAttribute('y', (-a.pos.v - 10 * this.k).toFixed(1));
        l.setAttribute('font-size', (10.5 * this.k).toFixed(1));
        l.textContent = (a.abbrOK ? a.abbr : a.cs) + (air ? ' ' + Math.round(a.alt / 100).toString().padStart(3, '0') : '');
        l.setAttribute('class', 'aclbl ' + kindCls(a) + (sel === a.cs ? ' sel' : ''));
      }
      for (const cs in this.icons) if (!seen[cs]) { this.icons[cs].remove(); this.icons[cs]._label.remove(); delete this.icons[cs]; }
      // chemin de l'avion sélectionné
      let pth = this.svg.querySelector('#selpath');
      const a = sel && sim.get(sel);
      if (a && a.path && a.m === 'path' && a.pi <= a.lim) {
        const pts = [a.pos].concat(a.path.slice(a.pi, a.lim + 1));
        const d = 'M ' + pts.map(p => `${p.u.toFixed(0)} ${(-p.v).toFixed(0)}`).join(' L ');
        if (!pth) { pth = mk('path', { id: 'selpath', class: 'f-selpath' }); this.dyn.insertBefore(pth, this.dyn.firstChild); }
        pth.setAttribute('d', d); pth.setAttribute('stroke-width', 3 * this.k);
      } else if (pth) pth.remove();
      // taxiways fermés
      this.svg.querySelectorAll('.f-twy').forEach(l => l.classList.toggle('closed', (sim.cfg.closed || []).includes(l.dataset.tw)));
      // oiseaux
      let b = this.svg.querySelector('#birds');
      if (sim.cfg.birds) { if (!b) { b = mk('g', { id: 'birds', class: 'f-birds' }); for (let i = 0; i < 9; i++) b.appendChild(mk('path', { d: `M ${-14 + (i % 3) * 14} ${-8 + Math.floor(i / 3) * 10} q 4 -5 8 0 q 4 -5 8 0`, fill: 'none' })); this.dyn.appendChild(b); } const w = typeof sim.cfg.birds === 'object' ? sim.cfg.birds : { u: 2900, v: 0 }; b.setAttribute('transform', `translate(${w.u} ${-w.v}) scale(${Math.max(1, this.k / 2)})`); }
      else if (b) b.remove();
    }
  }
  function kindCls(a) { if (a.veh || a.kind === 'tow') return 'k-veh'; if (a.kind === 'dep') return 'k-dep'; if (a.kind === 'tran') return 'k-tran'; if (a.kind === 'intr') return 'k-intr'; return 'k-arr'; }
  function iconScale(a) { if (a.veh) return 0.9; if (a.heli) return 1; const c = a.cat; return c === 'S' ? 3.4 : c === 'H' ? 3 : c === 'M' ? (a.T.vapp > 125 ? 1.9 : 1.6) : 0.9; }
  function iconPath(a) {
    if (a.veh || a.kind === 'veh') return 'M -9 -5 L 9 -5 L 9 5 L -9 5 Z';
    if (a.heli) return 'M -12 0 L 6 0 M 0 -11 L 0 11 M -3 -11 L 3 11 M 3 -11 L -3 11 M 6 -2 a 4 4 0 1 1 0 4 Z M -14 -3 L -12 0 L -14 3';
    // avion vu de dessus, nez vers +x
    return 'M 13 0 L 9 -1.6 L 2 -1.8 L -1 -11 L -4 -11 L -2.5 -1.8 L -8 -1.6 L -11 -5 L -13 -5 L -11.5 0 L -13 5 L -11 5 L -8 1.6 L -2.5 1.8 L -4 11 L -1 11 L 2 1.8 L 9 1.6 Z';
  }

  /* ---------- IRMA ---------- */
  class Radar {
    constructor(svg, ui) {
      this.svg = svg; this.ui = ui;
      this.range = 13 * NM; this.cx = -1.5 * NM; this.cy = -3 * NM;
      this.static = mk('g', {}); this.dyn = mk('g', {}); svg.appendChild(this.static); svg.appendChild(this.dyn);
      this.tracks = {};
      this.hist = {};
      this.apply(); this.drawStatic(); this.bind();
    }
    apply() {
      const r = this.svg.getBoundingClientRect(); const ar = r.width / Math.max(1, r.height);
      const h = this.range * 2, w = h * ar;
      this.vb = { x: this.cx - w / 2, y: -this.cy - h / 2, w, h };
      this.svg.setAttribute('viewBox', `${this.vb.x} ${this.vb.y} ${w} ${h}`);
      this.k = w / Math.max(200, r.width);
      this.svg.querySelectorAll('[data-fs]').forEach(t => t.setAttribute('font-size', t.dataset.fs * this.k));
      this.svg.querySelectorAll('[data-sw]').forEach(t => t.setAttribute('stroke-width', t.dataset.sw * this.k));
    }
    bind() {
      this.svg.addEventListener('wheel', e => { e.preventDefault(); this.range = Math.max(3 * NM, Math.min(40 * NM, this.range * Math.exp(e.deltaY * 0.0012))); this.apply(); }, { passive: false });
      let drag = null;
      this.svg.addEventListener('pointerdown', e => { if (e.target.closest('.trk')) return; drag = { x: e.clientX, y: e.clientY, cx: this.cx, cy: this.cy }; this.svg.setPointerCapture(e.pointerId); });
      this.svg.addEventListener('pointermove', e => { if (!drag) return; const r = this.svg.getBoundingClientRect(); this.cx = drag.cx - (e.clientX - drag.x) / r.width * this.vb.w; this.cy = drag.cy + (e.clientY - drag.y) / r.height * this.vb.h; this.apply(); });
      this.svg.addEventListener('pointerup', () => drag = null);
    }
    ne(p) { const q = W.toNE(p); return { x: q.e, y: -q.n }; }
    drawStatic() {
      const g = this.static; g.innerHTML = '';
      const c = this.ne(W.VOR);
      [5, 10, 15, 20].forEach(r => g.appendChild(mk('circle', { cx: c.x, cy: c.y, r: r * NM, class: 'r-ring', 'data-sw': 1 })));
      // CTR
      const ctr = W.CTR.map(p => this.ne(p)); g.appendChild(mk('path', { d: 'M ' + ctr.map(p => `${p.x} ${p.y}`).join(' L ') + ' Z', class: 'r-ctr', 'data-sw': 1.4 }));
      // R4088 (position indicative, au nord-est)
      this.r4088 = mk('path', { d: (() => { const pts = [{ e: 6 * NM, n: 6 * NM }, { e: 16 * NM, n: 8 * NM }, { e: 17 * NM, n: 1 * NM }, { e: 8 * NM, n: -0.5 * NM }]; return 'M ' + pts.map(p => `${p.e} ${-p.n}`).join(' L ') + ' Z'; })(), class: 'r-zone', 'data-sw': 1.2 });
      g.appendChild(this.r4088);
      this.r4088l = mk('text', { x: 11 * NM, y: -4 * NM, class: 'r-zl', 'data-fs': 11, 'text-anchor': 'middle' }, 'R4088'); g.appendChild(this.r4088l);
      // pistes
      const rl = (a, b, cls) => { const p = this.ne(a), q = this.ne(b); g.appendChild(mk('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, class: cls, 'data-sw': 2.5 })); };
      rl({ u: 0, v: 0 }, { u: 3000, v: 0 }, 'r-rwy'); rl({ u: 0, v: 200 }, { u: 1460, v: 200 }, 'r-rwy');
      // axes de finale et repères 4 NM
      const fin = (thr, dir) => { const a = this.ne({ u: thr, v: 0 }), b = this.ne({ u: thr - dir * 10 * NM, v: 0 }); g.appendChild(mk('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'r-axis', 'data-sw': 1 })); for (const d of [4, 18]) { const m = this.ne({ u: thr - dir * d * NM, v: 0 }); const t = mk('g', { class: d === 18 ? 'r-18' : 'r-4' }); t.appendChild(mk('circle', { cx: m.x, cy: m.y, r: 220, class: 'r-mark' })); t.appendChild(mk('text', { x: m.x, y: m.y - 380, class: 'r-ml', 'data-fs': 9, 'text-anchor': 'middle' }, d + ' NM')); g.appendChild(t); } };
      fin(0, 1); fin(3000, -1);
      // points VFR
      ['W', 'WA', 'EA', 'E', 'SA'].forEach(k => { const p = this.ne(W.PTS[k]); g.appendChild(mk('path', { d: `M ${p.x - 300} ${p.y} L ${p.x + 300} ${p.y} M ${p.x} ${p.y - 300} L ${p.x} ${p.y + 300}`, class: 'r-pt', 'data-sw': 1.2 })); g.appendChild(mk('text', { x: p.x + 420, y: p.y + 120, class: 'r-ptl', 'data-fs': 12 }, k)); });
      const b = this.ne(W.VOR); g.appendChild(mk('circle', { cx: b.x, cy: b.y, r: 250, class: 'r-vor', 'data-sw': 1 })); g.appendChild(mk('text', { x: b.x + 420, y: b.y - 300, class: 'r-ptl dim', 'data-fs': 10 }, 'LRV'));
      g.appendChild(mk('text', { x: c.x, y: c.y - 20.3 * NM, class: 'r-ptl dim', 'data-fs': 11, 'text-anchor': 'middle' }, 'N'));
      this.apply();
    }
    clearHistory() { this.hist = {}; }
    sampleHistory(sim) {
      for (const a of sim.ac) {
        if (a.gone || a.onGround || !a.tx || a.alt < 30 || a.ph === 'hover') continue;
        if (a.ph === 'pre' && !a.called && G.dist(a.pos, W.VOR) > 25 * NM) continue;
        const H = this.hist[a.cs] = this.hist[a.cs] || [];
        if (H.lastT == null || sim.t - H.lastT >= 4) { H.push(this.ne(a.pos)); H.lastT = sim.t; if (H.length > 6) H.shift(); }
      }
    }
    update(sim) {
      this.r4088.style.display = sim.cfg.r4088 ? '' : 'none'; this.r4088l.style.display = sim.cfg.r4088 ? '' : 'none';
      this.static.querySelectorAll('.r-18').forEach(e => e.style.display = sim.cfg.met === 'SVFR' ? '' : 'none');
      this.static.querySelectorAll('.r-4').forEach((e, i) => e.style.display = (sim.cfg.qfu === '25') === (i === 0) ? '' : 'none');
      const seen = {}; const sel = this.ui && this.ui.sel;
      for (const a of sim.ac) {
        if (a.gone || a.onGround || !a.tx || a.alt < 30 || a.ph === 'hover') continue;
        if (a.ph === 'pre' && !a.called && G.dist(a.pos, W.VOR) > 25 * NM) continue;
        seen[a.cs] = true;
        let t = this.tracks[a.cs];
        if (!t) {
          t = mk('g', { class: 'trk' });
          t._h = mk('g', { class: 'hist' }); t._p = mk('rect', { class: 'plot' }); t._v = mk('line', { class: 'vec' }); t._l = mk('line', { class: 'lead' }); t._t = mk('text', { class: 'tag' });
          [t._h, t._v, t._p, t._l, t._t].forEach(x => t.appendChild(x));
          t.addEventListener('click', () => this.ui && this.ui.select(a.cs));
          this.dyn.appendChild(t); this.tracks[a.cs] = t;
          if (!this.hist[a.cs]) this.hist[a.cs] = [];
        }
        const p = this.ne(a.pos), k = this.k;
        const H = this.hist[a.cs] = this.hist[a.cs] || [];
        if (H.lastT != null && (sim.t < H.lastT || sim.t - H.lastT > 20)) { H.length = 0; H.lastT = null; }
        if (H.lastT == null || sim.t - H.lastT >= 4) { H.push(p); H.lastT = sim.t; if (H.length > 6) H.shift(); }
        t._h.innerHTML = H.map(q => `<circle cx="${q.x}" cy="${q.y}" r="${1.6 * k}"/>`).join('');
        const s = 4.5 * k;
        t._p.setAttribute('x', p.x - s); t._p.setAttribute('y', p.y - s); t._p.setAttribute('width', 2 * s); t._p.setAttribute('height', 2 * s);
        const vdir = W.toNE({ u: W.VOR.u + Math.cos(a.hdg), v: W.VOR.v + Math.sin(a.hdg) });
        const vl = a.gs * ADI.KT * 60;
        t._v.setAttribute('x1', p.x); t._v.setAttribute('y1', p.y); t._v.setAttribute('x2', p.x + vdir.e * vl); t._v.setAttribute('y2', p.y - vdir.n * vl); t._v.setAttribute('stroke-width', k);
        const lx = p.x + 18 * k, ly = p.y - 16 * k;
        t._l.setAttribute('x1', p.x); t._l.setAttribute('y1', p.y); t._l.setAttribute('x2', lx); t._l.setAttribute('y2', ly + 4 * k); t._l.setAttribute('stroke-width', k);
        const correlated = a.rules === 'IFR' && (a.kind === 'arr' || a.labelOn);
        let name = correlated ? a.cs : (a.sq || '----');
        if (a.sq === '7600') name = '7600';
        const ident = a.identFlash && sim.t - a.identFlash < 12;
        const alt = String(Math.round(a.alt / 100)).padStart(3, '0');
        t._t.innerHTML = `<tspan x="${lx}" dy="0">${name}${a.apw ? ' APW' : ''}${ident ? ' ID' : ''}</tspan><tspan x="${lx}" dy="${12 * k}">${alt} ${a.vs > 300 ? '↑' : a.vs < -300 ? '↓' : ''}</tspan>`;
        t._t.setAttribute('x', lx); t._t.setAttribute('y', ly); t._t.setAttribute('font-size', 11 * k);
        t.setAttribute('class', 'trk ' + kindCls(a) + (sel === a.cs ? ' sel' : '') + (a.apw ? ' apw' : '') + (a.sq === '7600' ? ' emerg' : '') + (a.awaiting && a.awaiting.unit === sim.player ? ' calling' : ''));
      }
      for (const cs in this.tracks) if (!seen[cs]) { this.tracks[cs].remove(); delete this.tracks[cs]; delete this.hist[cs]; }
    }
  }
  ADI.Views = { Field, Radar };
})();

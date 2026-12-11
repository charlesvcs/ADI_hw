/* Moteur de simulation : horloge, mobiles (avions, hélicoptères, véhicules), cinématique, pilotes, radio, téléphone. */
(function () {
  const W = ADI.W, G = ADI.Geo, P = ADI.P;
  const KT = ADI.KT, NM = ADI.NM;
  const N = W.N;

  class Sim {
    constructor(scn, opt) {
      opt = opt || {};
      this.scn = scn;
      this.player = opt.player || scn.position || 'LOC';
      this.mode = opt.mode || 'free';
      this.t = G.parseT(scn.time || '09:00:00');
      this.t0 = this.t;
      this.cfg = Object.assign({ qfu: '25', atis: 'C', qnh: 1017, wind: { dir: 260, spd: 10 }, met: 'VMC', vis: 10000, ceiling: 5000, r4088: false, glide: true, wet: false, papi: true, closed: [] }, JSON.parse(JSON.stringify(scn.cfg || {})));
      this.ac = []; this.by = {};
      this.radio = []; this.phoneLog = []; this.issues = []; this.notes = [];
      this.deps = [];
      this.chan = { SOL: { busy: 0, q: [] }, LOC: { busy: 0, q: [] } };
      this.sched = [];
      this.L = {};
      this.squawksUsed = {};
      this.paused = false;
      this.seq = 0;
      this.stripSeq = 0;
      this._seed = (opt.seed != null ? opt.seed : hashSeed((scn.id || 'scn') + '|' + this.player)) >>> 0;
      this._autoPlayer = false;
      this.glideAlarmOn = false;
      (scn.traffic || []).forEach(s => { if (s.spawnT && G.parseT(s.spawnT) > this.t) this.at(G.parseT(s.spawnT), () => this.spawn(s)); else this.spawn(s); });
      // réponses de référence scénarisées (cas que l'automate ne sait pas résoudre seul)
      this.expect = (scn.expect || []).map(x => Object.assign({}, x, { tt: G.parseT(x.t), done: false }));
      (scn.events || []).filter(ev => !ev.onlyFor || ev.onlyFor === this.player).forEach(ev => this.at(G.parseT(ev.t), () => this.event(ev)));
    }
    // --- événements ---
    rand() {
      let t = (this._seed = (this._seed + 0x6D2B79F5) >>> 0);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    on(e, f) { (this.L[e] = this.L[e] || []).push(f); }
    emit(e, d) { (this.L[e] || []).forEach(f => { try { f(d); } catch (x) { console.error(x); } }); }
    at(t, fn) { this.sched.push({ t, fn, id: ++this.seq }); }
    after(dt, fn) { this.at(this.t + dt, fn); }
    get(cs) { return this.by[cs]; }
    hm() { return G.hm(this.t); }
    other(u) { return u === 'SOL' ? 'LOC' : 'SOL'; }
    rwyFor(strip) { const q = this.cfg.qfu; if (strip === 'MAIN') return q === '25' ? '25R' : '07L'; if (strip === 'SEC') return q === '25' ? '25L' : '07R'; return q === '25' ? 'FATO 25' : 'FATO 07'; }

    issue(sev, code, text, cs, unit, rule) {
      unit = unit || this.player;
      const key = code + '|' + (cs || '') + '|' + text;
      if (this.issues.some(i => i.key === key && this.t - i.t < 60)) return;
      const it = { t: this.t, sev, code, text, cs, unit, rule, key, mine: unit === this.player && !this._autoPlayer, _seq: ++this.seq };
      this.issues.push(it);
      this.emit('issue', it);
    }
    note(text, kind) { const n = { t: this.t, text, kind: kind || 'info', _seq: ++this.seq }; this.notes.push(n); this.emit('note', n); }

    event(ev) {
      const c = this.cfg;
      switch (ev.do) {
        case 'r4088': c.r4088 = ev.on; this.note(ev.on ? 'Zone R4088 active (IHM + Chef de Tour) : le SID ATN n’est plus disponible.' : 'Zone R4088 désactivée.', 'cdt'); this.phoneIn('CDT', ev.on ? 'Chef de Tour : la R4088 est active.' : 'Chef de Tour : fin d’activité R4088.'); break;
        case 'glide': c.glide = ev.ok; this.glideAlarmOn = !ev.ok; this.note(ev.ok ? 'Voyant GLIDE repassé au vert (attendre la confirmation de la maintenance).' : 'ALARME : panne de GLIDE 25R.', ev.ok ? 'info' : 'alarm'); this.emit('alarm', { kind: 'glide', ok: ev.ok }); break;
        case 'glideConfirm': c.glideConfirmed = true; this.phoneIn('CDT', 'Chef de Tour : la maintenance confirme que le glide est opérationnel.'); break;
        case 'cfg': Object.assign(c, ev.set); if (ev.text) this.phoneIn('CDT', ev.text); this.emit('cfg', c); break;
        case 'note': this.note(ev.text, ev.kind); break;
        case 'phone': this.phoneIn(ev.from || 'CDT', ev.text, ev.ask ? Object.assign({ ask: ev.ask }, ev) : null); break;
        case 'call': { const a = this.get(ev.cs); if (a) this.pilotSay(a, ev.intent || 'free', ev.text, { await: ev.await !== false }); break; }
        case 'squawk': { const a = this.get(ev.cs); if (a) { a.sq = ev.code; a.tx = true; if (ev.cs2) { a.rt = ev.cs2; } } break; }
        case 'birds': c.birds = ev.where || true; this.emit('birds', ev); break;
        case 'nobirds': c.birds = null; break;
        case 'closeTwy': c.closed = (c.closed || []).concat(ev.tw); this.note('Taxiway ' + ev.tw + ' fermé.', 'alarm'); break;
        case 'openTwy': c.closed = (c.closed || []).filter(x => x !== ev.tw); this.note('Taxiway ' + ev.tw + ' rouvert.'); break;
        case 'spawn': this.spawn(ev.spec); break;
        case 'set': { const a = this.get(ev.cs); if (a) Object.assign(a, ev.v); break; }
        case 'end': this.emit('end', {}); break;
        case 'radioFail': { const a = this.get(ev.cs); if (a) { a.radioFail = ev.mode || 'tx'; a.sq = '7600'; a.awaiting = null; } break; }
        case 'radioOk': { const a = this.get(ev.cs); if (a) { a.radioFail = null; a.sq = a.sqAssigned || a.sq; } break; }
        case 'ask': this.ask(ev); break;
      }
    }

    // --- création des mobiles ---
    spawn(s) {
      const T = W.T[s.type || 'VEH'] || W.T.C172;
      const a = Object.assign({
        lang: 'fr', rules: 'VFR', kind: 'dep', route: [], clr: {}, rep: {}, times: {}, flags: {},
        pos: { u: 0, v: 0 }, hdg: 0, alt: 0, gs: 0, vs: 0, onGround: true, ph: 'stand', m: 'still',
        path: null, pi: 0, lim: -1, wps: null, wi: 0, tx: false, sq: null, freq: null, awaiting: null
      }, JSON.parse(JSON.stringify(s)));
      a.T = s.perf ? Object.assign({}, T, s.perf) : T; a.cat = T.cat; a.heli = !!T.heli; a.veh = !!T.veh || s.kind === 'veh';
      a.rt = s.rt || s.cs; // indicatif radiotéléphonique complet
      a.abbr = s.abbr || abbrev(a.cs, a.rt);
      a.spokenCs = a.rt;
      a.callT = s.call != null ? G.parseT(s.call) : null;
      a.id = ++this.seq;
      if (s.ctot) a.ctot = G.parseT(s.ctot);
      if (s.wake === 'heavy' || a.cat === 'H') a.rtSuffix = a.lang === 'en' ? 'heavy' : 'gros porteur';
      if (a.cat === 'S') a.rtSuffix = 'super';
      if (s.clr && s.clr.sid && s.squawk) { a.sqAssigned = a.sq = s.squawk; a.tx = true; this.squawksUsed[s.squawk] = a.cs; }
      this.ac.push(a); this.by[a.cs] = a;
      this.place(a, s);
      this.makeStrip(a);
      return a;
    }
    place(a, s) {
      const st = s.start || {};
      const kind = a.kind;
      if (a.veh || kind === 'veh' || kind === 'tow') {
        const n0 = N[s.at || s.stand || 'TWR'];
        a.pos = { u: n0.u, v: n0.v }; a.node = n0.id; a.ph = 'idle'; a.hdg = Math.PI / 2;
        const hpk = Object.keys(W.HP).find(k => W.HP[k].node === n0.id); if (hpk) { a.atHP = hpk; a.atHP0 = hpk; a.ph = 'hp'; }
        if (kind === 'tow') { a.node = s.stand; a.ph = 'stand'; }
      } else if (s.groundAt) {
        // mobile déjà au sol hors poste (ex. arrivée qui a dégagé et attend le SOL)
        const n0 = N[s.groundAt]; a.pos = { u: n0.u, v: n0.v }; a.node = n0.id; a.onGround = true; a.ph = 'vacated'; a.m = 'still';
        a.hdg = s.hdg != null ? s.hdg : -Math.PI / 2; a.vacatedRwy = s.vacatedRwy || this.rwyFor('MAIN'); a.vacatedCalled = true; a.handed = true;
        a.freq = s.freq0 || 'SOL'; a.tx = true; a.sq = a.sqAssigned = s.squawk || null; a.identified = true;
      } else if (s.air) {
        // départ déjà en vol (montée initiale)
        const P0 = W.PTS[s.air.at] || s.air.pos || s.air;
        a.pos = { u: P0.u, v: P0.v }; a.alt = s.air.alt || 1500; a.onGround = false; a.ph = 'air'; a.m = 'air'; a.gs = a.T.vclimb || 100;
        a.freq = 'LOC'; a.handed = true; a.tx = true; a.sq = a.sqAssigned = s.squawk || '7010'; a.labelOn = true; a.idNotified = !!s.air.identified;
        a.times.tko = this.t - 60; a.times.rot = this.t - 60; a.clr.ok = true; a.wasIn = true;
        const route = (a.route && a.route.length ? a.route : ['WA', 'W']);
        a.wps = route.map(p => ({ u: W.PTS[p].u, v: W.PTS[p].v, alt: 2700, tag: 'pt:' + p }));
        const last = route[route.length - 1]; const out = W.PTS[last + 'out'] || W.PTS[last === 'EA' ? 'Eout' : 'Wout'];
        a.wps.push({ u: out.u, v: out.v, alt: 2700, tag: 'out' });
        a.hdg = G.bearingTo(a.pos, a.wps[0]);
      } else if (kind === 'dep') {
        if (st.hp && this.player === 'SOL' && !st.force && s.stand && !a.heli) {
          // la position SOL est jouée : le départ part de son poste et appelle assez tôt pour être au point d'attente à l'heure du livret
          const n0 = N[s.stand]; a.pos = { u: n0.u, v: n0.v }; a.node = n0.id; a.ph = 'stand';
          const S = W.STANDS[s.stand]; a.hdg = S && S.push ? Math.PI / 2 : -Math.PI / 2;
          const hp = W.HP[st.hp]; const p = hp ? W.path(s.stand, hp.strip === 'SEC' ? hp.mainNode : hp.node, [], W.allowTaxi) : null;
          let len = 0; if (p) for (let i = 1; i < p.length; i++) len += G.dist(N[p[i - 1]], N[p[i]]);
          const lead = len / ((a.T.taxi || 12) * ADI.KT) + (a.rules === 'IFR' ? (S && S.push ? 330 : 240) : 120);
          const want = st.call != null ? G.parseT(st.call) : (a.callT != null ? a.callT : this.t);
          a.callT = Math.max(this.t + 3 + (this._solStagger = (this._solStagger || 0) + 25) - 25, want - lead);
          if (a.rules === 'IFR' && !a.sid) a.sid = Object.keys(W.SID[this.cfg.qfu])[0];
          a.hp = s.hp || (st.hp === 'A3' || st.hp === 'B3' || st.hp === 'D3' ? null : st.hp);
          if (st.hp && /3$/.test(st.hp)) a.req = a.req || (st.hp === 'B3' ? { rwy: this.rwyFor('SEC'), inter: 'B3' } : null);
        } else if (st.hp && (this.player === 'LOC' || st.force || !s.stand)) {
          // départ déjà au point d'attente, transféré au LOC
          const hp = W.HP[st.hp];
          const node = st.node ? N[st.node] : st.side === 'S' ? N[hp.mainNode || hp.node] : N[hp.node];
          a.pos = { u: node.u, v: node.v }; a.node = node.id; a.ph = 'hp'; a.atHP = st.hp; a.atHP0 = st.hp; a.hp = s.hp || st.hp;
          a.hdg = Math.PI / 2 * (node.v < 0 ? 1 : -1); a.freq = 'LOC'; a.handed = true; a.clr.ok = true; a.clr.startup = true;
          if (a.rules === 'VFR' && !a.heli && !a.sqAssigned) a.sqAssigned = s.squawk || this.allocSq('SOL', a);
          if (a.rules === 'IFR') a.sqAssigned = s.squawk || '3201';
          a.callT = st.call != null ? G.parseT(st.call) : (a.callT != null ? a.callT : this.t);
          a.callIntent = st.cross ? 'crossReq' : 'ready';
          a.preHanded = true; a.sq = a.sqAssigned; a.tx = true; if (a.sqAssigned) this.squawksUsed[a.sqAssigned] = a.cs;
          if (st.ready) a.saidReady = true;
        } else if (a.heli) {
          const n0 = N[s.stand || 'S1']; a.pos = { u: n0.u, v: n0.v }; a.node = n0.id; a.ph = 'stand'; a.hdg = -Math.PI / 2;
        } else {
          const n0 = N[s.stand]; a.pos = { u: n0.u, v: n0.v }; a.node = n0.id; a.ph = 'stand';
          const S = W.STANDS[s.stand];
          a.hdg = S && S.push ? Math.PI / 2 : -Math.PI / 2; // nez vers la tour (repoussage) ou vers la voie de circulation
          if (S && /^[XY]/.test(s.stand)) a.hdg = -Math.PI / 2;
        }
      } else if (kind === 'arr' && a.rules === 'IFR') {
        const R = W.RWY[s.rwy || this.rwyFor('MAIN')];
        a.landRwy = R.id; a.landStrip = R.strip;
        const d = (s.startNM || 9) * NM;
        a.onGround = false; a.ph = 'final'; a.leg = 'final';
        if (s.visual) {
          // approche à vue : longue base au sud
          a.pos = { u: R.thr - R.dir * 4500, v: R.v + 6000 }; a.alt = 2500; a.hdg = -Math.PI / 2 * 1; a.leg = 'base'; a.ph = 'circ';
          a.wps = this.baseRoute(R, true, a);
        } else {
          a.pos = { u: R.thr - R.dir * d, v: R.v }; a.alt = Math.min(3200, 300 + d / NM * 318); a.hdg = R.dir > 0 ? 0 : Math.PI;
          a.wps = [{ u: R.thr, v: R.v, alt: 50, tag: 'thr' }];
        }
        a.gs = a.T.vapp + 30; a.m = 'air'; a.freq = 'APP'; a.tx = true; a.sq = s.squawk || (0o5000 + (a.id * 37) % 0o700).toString(8); a.sqAssigned = a.sq;
        a.identified = true;
        if (s.preContact) { a.freq = 'LOC'; a.called = true; }
      } else if (kind === 'arr' || kind === 'tran' || kind === 'circ') {
        const entry = s.entry || 'E';
        const P0 = W.PTS[entry + 'out'] || W.PTS[entry];
        const P1 = W.PTS[entry];
        const k = s.startNM != null ? s.startNM * NM / G.dist(P0, P1) : 1;
        a.pos = { u: P1.u + (P0.u - P1.u) * Math.min(1.6, k), v: P1.v + (P0.v - P1.v) * Math.min(1.6, k) };
        if (s.pos) a.pos = W.PTS[s.pos] ? { u: W.PTS[s.pos].u, v: W.PTS[s.pos].v } : s.pos;
        a.alt = s.alt || 2700; a.onGround = false; a.ph = 'pre'; a.m = 'air'; a.gs = a.T.vapp + 25;
        a.wps = [{ u: P1.u, v: P1.v, alt: a.alt, tag: 'entry:' + entry }];
        a.hdg = G.bearingTo(a.pos, P1);
        a.tx = true; a.sq = s.sq0 || '7000';
        if (s.inContact) { a.freq = 'LOC'; a.clr.ctr = true; a.sqAssigned = s.squawk; a.sq = s.squawk; a.identified = true; a.idNotified = true; a.wps = this.vfrInbound(a, s.clearedTo || (entry === 'E' ? 'EA' : entry === 'W' ? 'WA' : entry), s.clearedVia); a.ph = 'inb'; a.called = true; a.detailsGiven = true; if (s.rep) a.rep[s.rep] = true; }
        if (s.preContact) { a.freq = 'LOC'; a.sq = a.sqAssigned = s.squawk || a.sq; a.called = true; a.detailsGiven = true; a.identified = true; }
        if (s.startPh === 'dw' || s.startPh === 'base' || s.startPh === 'final') this.startInCircuit(a, s);
      } else if (kind === 'intr') {
        const P0 = s.from || { u: 16000, v: 6000 }, P1 = s.to || { u: -12000, v: 4000 };
        a.pos = { u: P0.u, v: P0.v }; a.alt = s.alt || 2500; a.onGround = false; a.ph = 'air'; a.m = 'air'; a.gs = 100; a.tx = true; a.sq = '7000';
        a.wps = [{ u: P1.u, v: P1.v, alt: a.alt, tag: 'end' }]; a.hdg = G.bearingTo(a.pos, P1); a.freq = null;
      }
    }
    startInCircuit(a, s) {
      const R = W.RWY[s.rwy || this.rwyFor(s.strip || 'SEC')];
      a.landRwy = R.id; a.landStrip = R.strip; a.clr.ctr = true; a.freq = 'LOC'; a.sq = a.sqAssigned = s.squawk || '7002'; a.identified = a.idNotified = true;
      const c = this.circuit(R, a);
      if (s.startPh === 'dw') { a.pos = { u: c.dwS.u + (c.dwE.u - c.dwS.u) * (s.frac || 0.3), v: c.dwS.v }; a.wps = [c.dwE, c.baseE, c.thrP].map(x => Object.assign({}, x)); a.leg = 'dw'; }
      if (s.startPh === 'base') { a.pos = { u: c.baseS.u, v: c.baseS.v - 400 }; a.wps = [c.baseE, c.thrP].map(x => Object.assign({}, x)); a.leg = 'base'; }
      if (s.startPh === 'final') { a.pos = { u: c.baseE.u + R.dir * 300, v: R.v }; a.wps = [Object.assign({}, c.thrP)]; a.leg = 'final'; a.alt = 900; }
      a.hdg = G.bearingTo(a.pos, a.wps[0]); a.ph = 'circ';
    }
    allocSq(pool, a) {
      const r = a && a.heli ? W.SQUAWK.HELO : W.SQUAWK[pool];
      for (let c = r[0]; c <= r[1]; c++) if (!this.squawksUsed[c]) { this.squawksUsed[c] = a ? a.cs : true; return String(c); }
      return String(r[0]);
    }
    makeStrip(a) {
      // Strip : imprimé (IFR, VFR avec plan de vol) ou à remplir à la main.
      const printed = a.rules === 'IFR' || a.fpl || a.kind === 'arr' && a.rules === 'IFR';
      a.strip = { cs: a.cs, printed, zone: null, unit: null, order: ++this.stripSeq, marks: {}, c1: '', c2: '', c3: '', c4: '', coord: [], lv: '', visible: false };
      if (a.kind === 'dep' && !a.heli && !a.veh) { a.strip.unit = 'SOL'; a.strip.zone = printed ? 'att' : null; a.strip.visible = printed; }
      if (a.kind === 'dep' && a.heli) { a.strip.unit = 'LOC'; a.strip.zone = null; }
      if (a.kind === 'arr' && a.rules === 'IFR') { a.strip.unit = 'LOC'; a.strip.zone = 'att'; a.strip.visible = true; }
      if ((a.kind === 'arr' || a.kind === 'tran') && a.rules === 'VFR' && a.fpl) { a.strip.unit = 'LOC'; a.strip.zone = 'att'; a.strip.visible = true; }
      if (a.preHanded) { a.strip.unit = 'LOC'; a.strip.zone = this.player === 'LOC' ? 'recu' : 'sous'; a.strip.visible = true; a.strip.lv = a.atHP; }
      if (a.kind === 'arr' && a.rules === 'VFR' && a.startPh) { a.strip.unit = 'LOC'; a.strip.zone = 'circ'; a.strip.visible = true; }
      if ((a.kind === 'arr' || a.kind === 'tran') && (a.inContact || a.preContact)) { a.strip.unit = 'LOC'; a.strip.zone = a.kind === 'tran' ? 'vol' : 'circ'; a.strip.visible = true; }
      if (a.groundAt) { a.strip.unit = a.freq0 || 'SOL'; a.strip.zone = a.strip.unit === this.player ? 'recu' : 'roul'; a.strip.visible = true; }
      if (a.air) { a.strip.unit = 'LOC'; a.strip.zone = 'vol'; a.strip.visible = true; }
    }

    // --- circuits et routes ---
    circuit(R, a) {
      const dir = R.dir, side = 1; // circuits au sud (v positif)
      const len = Math.abs(R.end - R.thr);
      const fast = a && a.T && a.T.vapp >= 100;
      const dv = fast ? 3200 : R.strip === 'MAIN' ? 2000 : 1700;
      const baseU = R.thr - dir * (fast ? 4200 : 1700), dwStartU = R.thr + dir * (len + 300);
      return {
        dwS: { u: dwStartU, v: R.v + side * dv, alt: fast ? 2500 : 2200, tag: 'dw' },
        dwE: { u: baseU, v: R.v + side * dv, alt: fast ? 2300 : 2000, tag: 'dwEnd' },
        baseS: { u: baseU, v: R.v + side * dv, alt: fast ? 2200 : 1900, tag: 'base' },
        baseE: { u: baseU, v: R.v + side * (fast ? 600 : 150), alt: fast ? 1500 : 1300, tag: 'final' },
        thrP: { u: R.thr, v: R.v, alt: 50, tag: 'thr' }
      };
    }
    baseRoute(R, ifr, a) { const c = this.circuit(R, a); return [Object.assign({}, c.baseS, { tag: 'base' }), c.baseE, c.thrP].map(x => Object.assign({}, x)); }
    vfrInbound(a, pt, via) {
      const out = [];
      (via || []).forEach(p => { if (W.PTS[p]) out.push({ u: W.PTS[p].u, v: W.PTS[p].v, alt: 2700, tag: 'pt:' + p }); });
      if (W.PTS[pt]) out.push({ u: W.PTS[pt].u, v: W.PTS[pt].v, alt: 2700, tag: 'pt:' + pt, limit: true });
      // on retire les points déjà dépassés
      while (out.length > 1 && G.dist(a.pos, out[0]) > G.dist(a.pos, out[1]) && G.dist(out[0], out[1]) < G.dist(a.pos, out[1])) out.shift();
      return out;
    }
    joinRoute(a, R, how) {
      const c = this.circuit(R, a);
      if (how === 'base') return [Object.assign({}, c.baseS, { u: c.baseS.u, v: c.baseS.v }), c.baseE, c.thrP].map(x => Object.assign({}, x));
      // vent arrière : rejoindre le début de vent arrière, ou le milieu si l'on vient de l'arrière
      const fromBehind = (a.pos.u - R.thr) * R.dir < 0; // à l'est d'un 25 (côté finale)
      const j = fromBehind ? { u: (c.dwS.u + c.dwE.u) / 2, v: c.dwS.v, alt: 2400, tag: 'dw' } : Object.assign({}, c.dwS);
      return [j, c.dwE, c.baseE, c.thrP].map(x => Object.assign({}, x));
    }
    depRoute(a, R, startU) {
      const dir = R.dir, wps = [];
      const endU = R.end;
      if (a.rules === 'IFR') {
        const side = (W.SID[this.cfg.qfu][a.sid] || 'N') === 'N' ? -1 : 1;
        if (a.omni) { wps.push({ u: endU + dir * 12000, v: R.v, alt: a.omni, tag: 'omni' }, { u: endU + dir * 30000, v: R.v, alt: a.omni, tag: 'out' }); return wps; }
        wps.push({ u: endU + dir * 2200, v: R.v, alt: 1800, tag: 'sid1' });
        wps.push({ u: endU + dir * 6000, v: R.v + side * 4500, alt: 4500, tag: 'turn' });
        wps.push({ u: endU + dir * 9000, v: R.v + side * 16000, alt: 9000, tag: 'out' });
        wps.push({ u: endU + dir * 12000, v: R.v + side * 40000, alt: 12000, tag: 'gone' });
        return wps;
      }
      // VFR (ou hélico) : montée dans l'axe puis virage vers le sud et itinéraire
      const special = this.cfg.met === 'SVFR';
      const route = (a.route && a.route.length ? a.route : ['WA', 'W']).slice();
      if (a.turnNorth) {
        wps.push({ u: startU + dir * 900, v: R.v, alt: 900, tag: 'climb' }, { u: startU + dir * 1600, v: R.v - 1500, alt: 1800, tag: 'turnN' });
      } else {
        wps.push({ u: startU + dir * (a.heli ? 500 : 1000), v: R.v + (a.heli ? 150 : 0), alt: a.heli ? 600 : 900, tag: 'climb' });
      }
      if (special && route[0] !== 'SA') route.unshift('SA');
      if (a.tdpBefore && !a.heli) { const c = this.circuit(R, a); wps.push(Object.assign({}, c.dwS), Object.assign({}, c.dwE, { tag: 'dwEnd' })); }
      route.forEach(p => { const P0 = W.PTS[p]; if (P0) wps.push({ u: P0.u, v: P0.v, alt: 2700, tag: 'pt:' + p }); });
      const last = route[route.length - 1];
      const out = W.PTS[last + 'out'] || W.PTS[last === 'EA' ? 'Eout' : 'Wout'];
      wps.push({ u: out.u, v: out.v, alt: 2700, tag: 'out' });
      return wps;
    }

    // --- boucle ---
    step(dt) {
      this.t += dt;
      // échéancier
      this.sched.sort((x, y) => x.t - y.t);
      while (this.sched.length && this.sched[0].t <= this.t) { const s = this.sched.shift(); try { s.fn(); } catch (x) { console.error(x); } }
      // radio : diffusion des messages en file
      for (const u of ['SOL', 'LOC']) {
        const ch = this.chan[u];
        if (ch.q.length && this.t >= ch.busy) { const m = ch.q.shift(); this.deliver(m); ch.busy = this.t + 1.2 + m.text.split(' ').length * 0.28; }
      }
      for (const a of this.ac) { if (a.gone) continue; this.pilot(a, dt); this.move(a, dt); }
      this.monitor(dt);
    }

    // --- radio ---
    pilotSay(a, intent, text, o) {
      o = o || {};
      const unit = o.unit || a.freq;
      if (!unit || !this.chan[unit]) return;
      if (a.radioFail && intent !== 'scripted') return;
      if (o.await !== false && intent !== 'readback') a.lastSay = text;
      this.chan[unit].q.push({ who: 'PIL', ac: a, cs: a.cs, unit, intent, text, await: o.await !== false && intent !== 'readback', t: this.t, sight: o.sight });
    }
    deliver(m) {
      const e = { t: this.t, unit: m.unit, who: m.who, cs: m.cs, text: m.text, intent: m.intent, items: m.items };
      this.radio.push(e);
      if (m.who === 'PIL') {
        const a = m.ac; a.lastCall = this.t;
        if (m.await) { a.awaiting = { intent: m.intent, t: this.t, unit: m.unit, n: (a.awaiting && a.awaiting.intent === m.intent ? a.awaiting.n + 1 : 1) }; }
        if (m.intent === 'ready') a.saidReady = true;
        if (m.intent === 'readyCopy') a.readyToCopy = true;
        if (m.intent === 'readback') a.lastRb = this.t;
        if (m.sight) { a.inSight = a.inSight || {}; a.inSight[m.sight] = true; }
        if (a.strip && !a.strip.visible && m.unit === this.player) { a.strip.visible = true; if (!a.strip.unit) a.strip.unit = m.unit; if (!a.strip.zone) a.strip.zone = 'att'; }
      }
      this.emit('radio', e);
    }
    /* Message contrôleur. unit = position émettrice ; items = blocs. Renvoie {text, issues}. */
    transmit(unit, cs, items, o) {
      o = o || {};
      const a = this.get(cs);
      if (!a) return null;
      const text = P.render(this, unit, a, items, { full: o.full });
      // contrôles réglementaires
      const iss = ADI.Rules ? ADI.Rules.check(this, unit, a, items, o) : [];
      if (!o.silent) iss.forEach(i => this.issue(i.sev, i.code, i.text, cs, unit, i.rule));
      const e = { t: this.t, unit, who: 'ATC', cs, text, items: JSON.parse(JSON.stringify(items)), auto: unit !== this.player || !!o.auto };
      this.radio.push(e);
      this.emit('radio', e);
      this.chan[unit] && (this.chan[unit].busy = Math.max(this.chan[unit].busy, this.t + 1 + text.split(' ').length * 0.25));
      // indicatif abrégé autorisé après le premier échange (sauf similitude)
      if (a.lastCall != null && !a.similar) { a.abbrOK = true; }
      if (a.abbrOK && !a.similar && a.abbr !== a.rt && /^[A-Z]{5}$/.test(a.cs)) a.spokenCs = a.abbr;
      const prevAwait = a.awaiting;
      a.awaiting = null;
      // un report encore en file d'attente radio devient sans objet
      if (this.chan[unit]) this.chan[unit].q = this.chan[unit].q.filter(m => !(m.cs === cs && ['report', 'reportDW', 'reportBase', 'reportFinal', 'report4', 'vacated', 'ready', 'atHP'].includes(m.intent)));
      this.expect.forEach(x => { if (!x.done && !x.phone && x.cs === cs && this.t >= x.tt - 10) { x.done = true; x.doneBy = unit; } });
      a.lastAtc = this.t; a.lastAtcUnit = unit;
      if (a.strip) { a.strip.visible = true; if (!a.strip.unit) a.strip.unit = unit; }
      this.apply(a, unit, items, prevAwait);
      return { text, issues: iss };
    }
    readbackLater(a, unit, items) {
      const txt = P.readback(this, unit, a, items);
      if (txt) this.after(1.2 + this.rand() * 1.2, () => this.pilotSay(a, 'readback', txt, { unit, await: false }));
    }

    // --- application des instructions ---
    apply(a, unit, items, prev) {
      const has = k => items.find(i => i.k === k);
      const S = this;
      let rb = true;
      a.lastItems = items;
      if (has('negative')) {
        // correction d'un collationnement erroné
        if (a.rbErr && a.rbErr.active) { a.rbErr.active = false; a.rbErr.fixed = true; this.after(1.5, () => this.pilotSay(a, 'readback', a.lang === 'en' ? `${a.rbErr.fixSay || 'Correct'}, ${a.spokenCs}` : `${a.rbErr.fixSayFr || a.rbErr.fixSay || 'Correction notée'}, ${a.spokenCs}`, { unit, await: false })); }
        rb = false;
      }
      if (has('correct')) { a.clr.ok = true; if (a.rbErr && a.rbErr.active && a.rbErr.k !== 'via') { a.rbErr.missed = true; } }
      if (has('listen')) { this.after(1.5, () => this.pilotDetails(a)); rb = false; }
      if (has('callback') || has('standby')) a.promise = this.t;
      if (has('identified')) a.idNotified = true;
      if (has('startup')) { a.clr.startup = true; a.ph = a.ph === 'stand' ? 'stand' : a.ph; a.times.startup = this.t; }
      // drapeaux d'avancement (valables que le message vienne du joueur ou de l'automate)
      if (has('askCopy')) a.copyAsked = true;
      if (has('amended')) a.amendAsked = true;
      if (has('sid') || has('omni')) a.lastRb = null;
      if (has('correct') && a.omni) a.omniOK = true;
      if ((has('callback') || has('standby')) && a.climbReq) a.climbCbk = true;
      if (has('climb')) a.climbGiven = true;
      if (has('unable') && a.climbDenied) a.climbDenTold = true;
      if (has('callback') && a.afil) a.afilCbk = true;
      if (has('metar')) a.metarGiven = true;
      if (has('reportCopy')) this.after(6 + this.rand() * 6, () => this.pilotSay(a, 'readyCopy', a.lang === 'en' ? `${a.rt}, ready to copy` : `${a.rt}, prêt à copier`));
      if (has('askCopy') || has('amended')) { rb = false; this.after(2, () => this.pilotSay(a, 'readyCopy', a.lang === 'en' ? `Ready to copy, ${a.rt}` : `Prêt à copier, ${a.rt}`)); }
      if (has('sid')) { a.clr.sid = has('sid').sid; a.sidGiven = a.clr.sid; a.sid = a.clr.sid; }
      if (has('fl')) { a.clr.fl = has('fl').fl; if (a.rbErr && a.rbErr.k === 'fl' && a.rbErr.active && has('negative')) a.rbErr.active = false; }
      if (has('squawk')) { const c = has('squawk').code; a.sqAssigned = c; this.squawksUsed[c] = a.cs; this.after(5, () => { a.sq = c; a.tx = true; }); }
      if (has('omni')) { a.omni = has('omni').alt || 5000; }
      if (has('reportPush')) { a.clr.reportPush = true; const tt = Math.max(this.t + 25, a.pushAt ? G.parseT(a.pushAt) : 0); this.at(tt, () => { if (a.ph === 'stand' && !a.clr.push) this.pilotSay(a, 'pushReq', a.lang === 'en' ? `${a.rt}, stand ${a.stand}, request pushback` : `${a.rt}, poste ${a.stand}, demande repoussage`); }); }
      if (has('push')) { this.startPush(a, has('push').dir); }
      if (has('reportTaxi')) {
        a.clr.reportTaxi = true;
        if (a.ph === 'stand' && a.kind === 'dep' && !a.heli) {
          const tt = Math.max(this.t + 30 + this.rand() * 15, a.taxiAt ? G.parseT(a.taxiAt) : 0);
          this.at(tt, () => { if (a.ph === 'stand' && !a.clr.taxi) { const r = a.req && a.req.inter; this.pilotSay(a, 'taxiReq', r ? (a.lang === 'en' ? `${a.spokenCs}, request departure from runway ${a.req.rwy}, intersection ${a.req.inter}` : `${a.spokenCs}, demande départ à partir piste ${a.req.rwy}, intersection ${a.req.inter}`) : (a.lang === 'en' ? `${a.spokenCs}, request taxi` : `${a.spokenCs}, demande roulage`)); } });
        }
      }
      if (has('giveWay')) { a.giveWay = has('giveWay').target; }
      if (has('follow') && a.onGround) { a.giveWay = has('follow').target; }
      if (has('taxiHP')) {
        const it = has('taxiHP'), via = has('via') ? has('via').tw.slice() : [];
        let viaEff = via;
        if (a.rbErr && a.rbErr.k === 'via' && !a.rbErr.fixed) { viaEff = a.rbErr.wrong; }
        a.hp = it.hp; a.clr.taxi = true; a.clr.taxiVia = via;
        const hp = W.HP[it.hp];
        const tgt = hp ? (hp.strip === 'SEC' ? hp.mainNode : hp.node) : null;
        if (tgt) this.taxiTo(a, tgt, viaEff);
        a.expectRwy = has('expect') ? has('expect').rwy : (hp ? this.rwyFor(hp.strip) : null);
        a.times.taxi = this.t;
      }
      if (has('negative') && has('via') && a.rbErr && a.rbErr.k === 'via') { a.rbErr.fixed = true; a.rbErr.active = false; const tgt = W.HP[a.hp] ? W.HP[a.hp].node : null; if (tgt) this.taxiTo(a, tgt, has('via').tw); }
      if (has('taxiStand')) { const st = has('taxiStand').stand; a.stand = st; const via = has('via') ? has('via').tw : []; this.taxiTo(a, st, via); a.clr.taxi = true; }
      if (has('proceed')) { const it = has('proceed'); const via = has('via') ? has('via').tw : []; let dest = it.dest; if (/^[A-G][23]$/.test(dest)) dest = W.HP[dest].node; if (/^[A-F]1$/.test(dest)) dest = { C1: 'P960', D1: 'P1420', E1: 'P1825', F1: 'FOX' }[dest]; this.taxiTo(a, dest, via, true); a.dest = it.dest; }
      if (has('tow')) { a.clr.tow = true; this.taxiTo(a, a.towTo || 'FOX', [], true); }
      if (has('holdShort')) { a.holdShort = has('holdShort').hp; }
      if (has('holdPos')) { a.halted = true; }
      else if (has('taxiHP') || has('taxiStand') || has('proceed') || has('cross')) a.halted = false;
      if (has('cross')) this.startCross(a, has('cross').rwy, has('holdShort') ? has('holdShort').hp : null);
      if (has('reportVacated') || (has('report') && has('report').pt === 'piste dégagée')) a.rep['piste dégagée'] = true;
      if (has('report')) { const pt = has('report').pt; a.rep[pt] = true; if (pt === 'prêt') a.rep.ready = true; }
      if (has('number')) a.num = has('number').n;
      if (has('follow') && !a.onGround) a.followCs = has('follow').target;
      if (has('wake')) a.wakeWarned = true;
      if (has('traffic')) {
        const t = has('traffic').target; a.infoGiven = a.infoGiven || {}; if (t) a.infoGiven[t] = this.t;
        const askSight = has('report') && has('report').pt === 'en vue';
        if (t && (!a.onGround || askSight) && !a.noSight) {
          const o = this.get(t); const tn = o ? P.typeName(o) : '';
          this.after(askSight ? 4 + this.rand() * 3 : 2, () => this.pilotSay(a, 'readback', a.lang === 'en' ? `${askSight && tn ? tn : 'Traffic'} in sight, ${a.spokenCs}` : `${askSight && tn ? tn : 'Trafic'} en vue, ${a.spokenCs}`, { unit, await: false, sight: t }));
          if (askSight) rb = false;
        }
      }
      if (has('traffic') && has('wake') && a.orbitOnWake && !a.onGround && !a.orbitUntil) { rb = false; a.orbitC = { u: a.pos.u + 600, v: a.pos.v }; a.orbitUntil = this.t + 100; this.after(2.5, () => this.pilotSay(a, 'readback', a.lang === 'en' ? `Traffic in sight, orbiting left from present position, ${a.spokenCs}` : `Trafic en vue, j’orbite à gauche sur place, ${a.spokenCs}`, { unit, await: false })); }
      if (has('birds') && has('intentions') && !a.birdsGA) { rb = false; this.after(3, () => this.pilotSay(a, 'report4', a.lang === 'en' ? `${a.spokenCs}, bird hazard copied, request landing` : `${a.spokenCs}, péril aviaire copié, demande atterrissage`)); }
      if (has('glideUS') && has('intentions')) { rb = false; a.glideTold = true; this.after(3, () => this.pilotSay(a, 'free', a.lang === 'en' ? `${a.spokenCs}, copied, continuing localizer only approach` : `${a.spokenCs}, bien copié, nous poursuivons en approche localizer seul`, { await: false })); }
      if (has('unable') && has('intentions') && a.askCostes) { rb = false; this.after(3, () => this.pilotSay(a, 'free', a.lang === 'en' ? `${a.spokenCs}, request latest Costes weather` : `${a.spokenCs}, demande la dernière météo de Costes`)); }
      if (has('metar') && a.divertOnMetar) { rb = false; this.after(3, () => { this.pilotSay(a, 'readback', a.lang === 'en' ? `Roger, ${a.spokenCs}, diverting to Costes, leaving frequency, goodbye` : `Roger, ${a.spokenCs}, je me déroute à Costes et quitte la fréquence, au revoir`, { unit, await: false }); this.divert(a); this.after(4, () => { a.offFreq = true; a.freq = 'SIV'; a.sq = '7000'; a.times.last = this.t; }); }); }
      if (has('flBelowTA')) { rb = false; const ft = has('flBelowTA').fl * 100; a.climbFix = ft + ' pieds QNH'; a.climbReq = ft + ' ft'; this.after(3, () => this.pilotSay(a, 'free', a.lang === 'en' ? `Affirm, ${ft} feet QNH, ${a.spokenCs}` : `Affirmatif, ${ft} pieds QNH, ${a.spokenCs}`, { await: false })); }
      if (has('stationCalling') && a.similarFirst) { rb = false; this.after(2, () => this.pilotDetails(a)); }
      if (has('acceptRwy')) { rb = false; this.after(3, () => this.pilotSay(a, 'free', a.lang === 'en' ? `Affirm, we keep runway ${has('acceptRwy').rwy}, ${a.spokenCs}` : `Affirmatif, nous gardons la ${has('acceptRwy').rwy}, ${a.spokenCs}`, { await: false })); a.acceptedRwy = has('acceptRwy').rwy; }
      if (has('rightTurnN')) { a.turnNorth = true; if (!a.onGround && a.wps) { const R = W.RWY[a.depRwy || this.rwyFor('SEC')]; a.wps = [{ u: a.pos.u + R.dir * 800, v: R.v - 2500, alt: 2700, tag: 'turnN' }, { u: a.pos.u + R.dir * 2500, v: R.v - 9000, alt: 2700, tag: 'out' }]; a.wi = 0; } }
      if (has('turnLeftTo')) { a.route = has('turnLeftTo').via.slice(); a.turnNorth = false; }
      if (has('behind')) { a.behindCs = has('behind').target; }
      if (has('lineupWait') || has('lineup')) { const it = has('lineupWait') || has('lineup'); this.startLineup(a, it.rwy, it.hp, has('ctoff')); }
      if (has('ctoff')) { a.clr.takeoff = true; a.times.ctoff = this.t; if (a.ph === 'lined' || a.ph === 'fato') this.startTakeoff(a); }
      if (has('cland') || has('ctouch')) { a.clr.land = true; a.clr.touch = !!has('ctouch'); a.times.cland = this.t; }
      if (has('clearedTo')) { const it = has('clearedTo'); a.clr.ctr = true; a.clr.limit = it.pt; a.wps = this.vfrInbound(a, it.pt, it.via); if (a.kind === 'tran') { const out = W.PTS[it.pt + 'out'] || W.PTS[it.pt === 'E' || it.pt === 'EA' ? 'Eout' : 'Wout']; a.wps[a.wps.length - 1].limit = false; a.wps.push({ u: out.u, v: out.v, alt: 2700, tag: 'out' }); } a.m = 'air'; if (a.ph === 'pre' || a.ph === 'orbit') a.ph = 'inb'; a.orbitC = null; }
      if (has('svfrArr')) { const it = has('svfrArr'); a.clr.ctr = true; a.clr.limit = 'SA'; a.svfr = true; a.wps = this.vfrInbound(a, 'SA', it.via); a.m = 'air'; a.ph = 'inb'; a.orbitC = null; }
      if (has('svfrDep')) { a.svfr = true; a.route = has('svfrDep').via.filter(p => p !== 'SA'); a.clr.svfr = true; }
      if (has('holdVisual')) { const pt = W.PTS[has('holdVisual').pt]; a.holdPt = has('holdVisual').pt; if (pt) { a.orbitAt = { u: pt.u, v: pt.v }; if (G.dist(a.pos, pt) < 1500 || a.ph === 'pre') { a.orbitC = { u: pt.u, v: pt.v }; a.ph = 'orbit'; } else { a.wps = this.vfrInbound(a, has('holdVisual').pt, a.svfr && has('holdVisual').pt === 'SA' ? ['WA'].filter(p => a.entry === 'W') : []); a.wps[a.wps.length - 1].limit = true; } } }
      if (has('joinDW') || has('joinBase')) { const it = has('joinDW') || has('joinBase'); const R = W.RWY[it.rwy]; a.landRwy = R.id; a.landStrip = R.strip; a.wps = this.joinRoute(a, R, has('joinBase') ? 'base' : 'dw'); a.ph = 'circ'; a.m = 'air'; a.orbitC = null; a.clr.ctr = true; }
      if (has('goAround')) { this.goAround(a, 'ordered'); }
      if (has('missed')) { a.apiConfirmed = true; }
      if (has('leaveCtr') && a.kind === 'arr' && !a.onGround) this.divert(a);
      if (has('leaveCtr') && (a.kind === 'tran' || a.kind === 'dep') && !a.onGround && a.wps && a.wi >= a.wps.length - 1) { const ex = a.lastPt || a.exitPt || 'W'; const out = W.PTS[ex + 'out'] || W.PTS[ex === 'EA' || ex === 'E' ? 'Eout' : 'Wout']; a.orbitC = null; a.wps = [{ u: out.u, v: out.v, alt: a.alt || 2700, tag: 'end' }]; }
      if (has('leaveCtr')) { a.leaving = true; a.times.last = this.t; this.after(5, () => { a.sq = '7000'; a.freq = 'SIV'; a.offFreq = true; }); if (a.sqAssigned) delete this.squawksUsed[a.sqAssigned]; }
      if (has('leaveFreq')) { a.offFreq = true; a.freq = null; a.times.last = this.t; if (a.ph === 'parked') a.done = true; if (a.kind === 'arr' && a.rules === 'VFR' && !a.onGround) { a.sq = '7000'; } }
      if (has('translate')) { a.clr.translate = true; this.startTranslate(a, has('translate').rwy || this.rwyFor('FATO')); }
      if (has('climb')) { a.climbTo = has('climb').fl * 100; (a.wps || []).forEach(w => { if (w.alt) w.alt = Math.max(w.alt, a.climbTo); }); }
      if (has('enterRwy')) { this.startInspection(a, has('enterRwy').rwy, has('enterRwy').hp); }
      if (has('ident')) { if (a.radioFail === 'tx' || (a.kind === 'intr' && a.identReply)) this.after(4, () => { a.identFlash = this.t; }); }
      if (a.radioFail === 'tx' && has('identSeen')) a.identAck = true;
      if (a.radioFail === 'tx' && a.identAck && !has('ident') && !has('identSeen')) this.after(4, () => { a.identFlash = this.t; });
      if (has('contact')) {
        const u2 = has('contact').unit; a.freq = u2; a.handedTo = u2; a.times.transfer = this.t;
        if (u2 === 'LOC' || u2 === 'SOL') { a.handed = true; this.handover(a, unit, u2); }
        if (u2 === 'APP') { a.transferredApp = true; a.times.last = this.t; }
        if (u2 === 'SOL' && a.kind === 'arr') { a.stripToSol = true; this.after(4 + this.rand() * 3, () => this.pilotSay(a, 'standReq', a.lang === 'en' ? `Bastié Ground, ${a.rt}, good afternoon, runway vacated, request taxi to stand` : `Bastié Sol, ${a.rt}, bonjour, piste dégagée, demande roulage poste`)); }
      }
      if (rb && !a.radioFail) this.readbackLater(a, unit, items);
      this.emit('applied', { a, unit, items });
    }
    handover(a, from, to) {
      // le strip passe d'une position à l'autre
      const st = a.strip; if (!st) return;
      st.unit = to;
      if (to === this.player) st.zone = 'recu';
      else st.zone = ADI.Strips ? ADI.Strips.expected(this, a, to) || 'att' : 'att';
      st.visible = true;
      // l'avion appelle la nouvelle position quand il est arrivé à sa limite
      if (to === 'LOC' && a.kind === 'dep') a.callLocWhenHP = true;
      if (to === 'LOC' && a.veh) a.callLocWhenHP = true;
      this.emit('handover', { a, from, to });
    }

    // --- mouvements au sol ---
    taxiTo(a, target, via, veh) {
      const from = this.nearestNode(a);
      const closed = this.cfg.closed || [];
      const allow = (ed) => (veh ? W.allowVeh(ed) : W.allowTaxi(ed)) && !closed.includes(ed.name);
      let p = W.path(from, target, via, allow);
      if (!p) p = W.path(from, target, [], allow);
      if (!p) { this.after(2, () => this.pilotSay(a, 'unable', a.lang === 'en' ? `${a.spokenCs}, unable, say again taxi route` : `${a.spokenCs}, impossible, répétez le cheminement`)); return false; }
      a.path = p.map(id => ({ id, u: N[id].u, v: N[id].v })); a.pi = 0; a.lim = a.path.length - 1; a.m = 'path'; a.rev = false;
      if (a.ph !== 'hp' || a.kind !== 'dep') a.ph = a.kind === 'tow' ? 'tow' : 'taxi';
      else a.ph = 'taxi';
      a.target = target; a.atHP = null; a.giveWayNode = null;
      if (a.giveWay) this.setGiveWay(a);
      a.stopNotified = false;
      return true;
    }
    nearestNode(a) {
      if (a.node && N[a.node] && G.dist(a.pos, N[a.node]) < 15) return a.node;
      let best = null, bd = 1e9;
      for (const id in N) { const d = G.dist(a.pos, N[id]); if (d < bd) { bd = d; best = id; } }
      return best;
    }
    setGiveWay(a) {
      const o = this.get(a.giveWay); if (!o || !o.path) { a.giveWayNode = null; return; }
      const mine = a.path.slice(a.pi).map(p => p.id), theirs = o.path.slice(o.pi).map(p => p.id);
      for (let i = 0; i < mine.length; i++) {
        if (theirs.includes(mine[i])) { a.giveWayNode = { idx: a.pi + Math.max(0, i - 1), shared: mine[i] }; return; }
      }
      a.giveWayNode = null;
    }
    startPush(a, dir) {
      const S = W.STANDS[a.stand]; if (!S) return;
      const lane = N[S.lane];
      a.path = [{ id: a.stand, u: a.pos.u, v: a.pos.v }, { id: S.lane, u: lane.u, v: lane.v }]; a.pi = 1; a.lim = 1; a.m = 'path'; a.rev = true; a.ph = 'pushing'; a.pushDir = dir; a.clr.push = true; a.times.push = this.t;
      a.node = S.lane;
    }
    startCross(a, rwy, hpName) {
      const here = this.nearestNode(a);
      // nord → sud (départ vers la piste secondaire) ou sud → nord (arrivée)
      const R = W.RWY[rwy];
      let to = null;
      for (const k in W.HP) { const h = W.HP[k]; if (h.node === here || h.mainNode === here) { to = W.CROSS[k]; } }
      if (!to) to = hpName || 'B3';
      const H = W.HP[to];
      const dest = H.strip === 'SEC' ? H.node : H.node;
      const p = W.path(here, dest, [], ed => ed.kind !== 'rwy' && ed.kind !== 'rwy2' && ed.kind !== 'rwyx2');
      if (!p) return;
      a.path = p.map(id => ({ id, u: N[id].u, v: N[id].v })); a.pi = 0; a.lim = a.path.length - 1; a.m = 'path'; a.ph = 'crossing'; a.clr.cross = true; a.crossTo = to; a.halted = false; a.times.cross = this.t;
    }
    startLineup(a, rwy, hpName, andGo) {
      const R = W.RWY[rwy]; if (!R) return;
      a.depRwy = rwy; a.depStrip = R.strip;
      if (R.fato) return; // l'hélico est aligné par la translation
      const hp = W.HP[hpName || a.atHP || a.hp];
      if (!hp) return;
      a.lineupHP = hpName || a.atHP;
      const here = this.nearestNode(a);
      const entry = N[hp.entry];
      const go = () => {
        const p = W.path(here, hp.entry, [], ed => true);
        const pts = (p || [here, hp.entry]).map(id => ({ id, u: N[id].u, v: N[id].v }));
        // point final : axe de piste, cap piste
        pts.push({ id: 'LU', u: entry.u + R.dir * (a.T.roll > 1500 ? 30 : 15), v: R.v });
        a.path = pts; a.pi = 0; a.lim = pts.length - 1; a.m = 'path'; a.ph = 'lineup'; a.halted = false;
        a.lineupStart = this.t; a.startU = entry.u; a.times.lineup = this.t;
      };
      if (a.behindCs) { a.waitBehind = go; a.ph = a.ph === 'hp' ? 'hp' : a.ph; }
      else go();
    }
    startTakeoff(a) {
      const R = W.RWY[a.depRwy || this.rwyFor(a.depStrip || 'MAIN')];
      a.ph = 'roll'; a.m = 'roll'; a.rollRwy = R.id; a.times.roll = this.t; a.hdg = R.dir > 0 ? 0 : Math.PI;
      if (a.startU == null) a.startU = a.pos.u;
      const dep = { cs: a.cs, cat: a.cat, strip: R.strip, rwy: R.id, startU: a.startU, t0: this.t, rotT: null, rules: a.rules, sidSide: a.rules === 'IFR' ? W.SID[this.cfg.qfu][a.sid] || 'N' : 'S', v: a.T.vclimb, heli: a.heli, a };
      this.deps.push(dep); a.dep = dep;
      if (a.heli) { a.m = 'air'; a.onGround = false; a.ph = 'air'; dep.rotT = this.t + 2; a.times.rot = this.t + 2; a.wps = this.depRoute(a, R, a.pos.u); a.gs = 20; a.times.tko = this.t; }
      if (a.ctot && (this.t < a.ctot - 300 || this.t > a.ctot + 600)) this.issue('err', 'ctot', `${a.cs} décolle hors de sa fenêtre de créneau (CTOT ${P.fmtHM(a.ctot)} : de -5 à +10 min).`, a.cs, 'LOC', 'Créneau');
    }
    startTranslate(a, rwy) {
      const R = W.RWY[rwy]; a.depRwy = rwy; a.depStrip = 'FATO';
      const thr = { u: R.thr, v: R.v };
      a.path = [{ id: a.node, u: a.pos.u, v: a.pos.v }, { id: 'FATO', u: thr.u + R.dir * 10, v: thr.v }]; a.pi = 1; a.lim = 1; a.m = 'path'; a.ph = 'hover'; a.onGround = false; a.alt = 0; a.startU = thr.u; a.times.translate = this.t;
    }
    startInspection(a, rwy, endHp) {
      const R = W.RWY[rwy];
      const here = this.nearestNode(a);
      const H = W.HP[endHp] || W.HP.A2;
      const start = N[here];
      const pts = [{ id: here, u: start.u, v: start.v }];
      // entrée sur piste au droit du point d'attente
      let entryU = start.u;
      pts.push({ id: 'IN', u: entryU, v: R.v - 8 });
      pts.push({ id: 'RUN', u: N[H.entry].u, v: R.v - 8 });
      pts.push({ id: H.node, u: N[H.node].u, v: N[H.node].v });
      a.path = pts; a.pi = 0; a.lim = pts.length - 1; a.m = 'path'; a.ph = 'onrwy'; a.onRwyStrip = R.strip; a.inspEnd = endHp; a.halted = false; a.times.enter = this.t;
    }

    goAround(a, why) {
      if (a.ph === 'air' && a.ga) return;
      const R = W.RWY[a.landRwy || this.rwyFor(a.landStrip || 'MAIN')];
      a.clr.land = false; a.ga = true; a.times.ga = this.t; a.leg = null;
      if (a.rules === 'IFR') {
        const side = -1; // API assimilée à un SID nord
        a.ph = 'air'; a.kind = 'arr';
        a.wps = [{ u: R.end + R.dir * 2000, v: R.v, alt: 2000, tag: 'api1' }, { u: R.end + R.dir * 6000, v: R.v + side * 5000, alt: 4000, tag: 'api2' }, { u: R.end + R.dir * 9000, v: R.v + side * 16000, alt: 5000, tag: 'gone' }];
        // l'API est un départ au titre de la turbulence de sillage (verticale seuil)
        this.deps.push({ cs: a.cs, cat: a.cat, strip: R.strip, rwy: R.id, startU: R.thr, t0: this.t, rotT: this.t, rules: 'IFR', sidSide: 'N', v: a.T.vclimb, ga: true, a });
        a.dep = this.deps[this.deps.length - 1];
        const reason = why === 'birds' ? (a.lang === 'en' ? 'There is a flock of birds over the threshold ' + R.id : 'vol d’oiseaux au-dessus du seuil ' + R.id) : '';
        if (why !== 'ordered') this.pilotSay(a, 'goAround', a.lang === 'en' ? `${a.spokenCs} going around, standard missed approach procedure${reason ? '. ' + reason : ''}` : `${a.spokenCs}, remise de gaz, procédure d’approche interrompue standard${reason ? ', ' + reason : ''}`);
      } else {
        a.ph = 'circ';
        const c = this.circuit(R, a);
        a.wps = [{ u: R.thr + R.dir * 900, v: R.v, alt: 900, tag: 'climb' }, Object.assign({}, c.dwS), c.dwE, c.baseE, c.thrP].map(x => Object.assign({}, x));
        a.rep = { 'vent arrière': true };
        if (why !== 'ordered') this.pilotSay(a, 'goAround', a.lang === 'en' ? `${a.spokenCs}, going around` : `${a.spokenCs}, je remets les gaz`);
      }
      a.m = 'air'; a.onGround = false; a.gs = Math.max(a.gs, a.T.vapp);
      if (why !== 'ordered' && why !== 'birds' && why !== 'pilot') this.issue('err', 'noLand', `${a.cs} remet les gaz : ${why === 'occupied' ? 'piste occupée' : 'pas de clairance d’atterrissage'}.`, a.cs, 'LOC', 'Atterrissage');
      this.emit('ga', a);
    }

    // --- cinématique ---
    move(a, dt) {
      if (a.m === 'path') this.moveGround(a, dt);
      else if (a.m === 'roll') this.moveRoll(a, dt);
      else if (a.m === 'air') this.moveAir(a, dt);
      else if (a.m === 'land') this.moveLand(a, dt);
      a.onStrip = this.stripOf(a);
    }
    stripOf(a) {
      if (!a.onGround && a.alt > 300) return null;
      for (const k in W.STRIPS) { const s = W.STRIPS[k]; if (Math.abs(a.pos.v - s.v) <= s.hw + (k === 'MAIN' ? 45 : 25) && a.pos.u >= s.u0 - 60 && a.pos.u <= s.u1 + 60) { if (k === 'FATO' && !a.heli && a.onGround) continue; return k; } }
      return null;
    }
    moveGround(a, dt) {
      if (!a.path || a.pi > a.lim) { a.gs = 0; return; }
      const tgt = a.path[a.pi];
      const T = a.T;
      let vmax = a.ph === 'pushing' ? 3 : a.kind === 'tow' ? 6 : a.ph === 'hover' ? 10 : a.ph === 'lineup' ? 8 : a.ph === 'onrwy' ? 25 : a.ph === 'vacating' ? 15 : (T.taxi || 14);
      if (a.halted) vmax = 0;
      // cédez le passage
      if (a.giveWay) {
        const o = this.get(a.giveWay);
        if (!a.giveWayNode && o && o.path) this.setGiveWay(a);
        if (o && a.giveWayNode) {
          const oi = o.path ? o.path.findIndex(p => p.id === a.giveWayNode.shared) : -1;
          const passed = !o.path || oi < 0 || o.pi > oi + 1 || (G.dist(o.pos, N[a.giveWayNode.shared] || o.pos) > 120 && o.pi > oi);
          // attente à bonne distance de l'intersection partagée
          const sh = N[a.giveWayNode.shared];
          const hold = (a.T.cat === 'H' || a.T.cat === 'S' || o.T.cat === 'H' || o.T.cat === 'S') ? 95 : 65;
          if (!passed && sh && G.dist(a.pos, sh) < hold + 10 && a.pi <= a.path.findIndex((p, i) => i >= a.pi && p.id === a.giveWayNode.shared) + 0) vmax = 0;
          if (passed) { a.giveWay = null; a.giveWayNode = null; }
        } else if (!o || o.gone) a.giveWay = null;
      }
      // anti-collision au sol
      let block = null;
      if (a.ph !== 'hover') for (const o of this.ac) {
        if (o === a || o.gone || !o.onGround || o.ph === 'hover') continue;
        if (a.veh && o.veh) continue; // les véhicules se croisent (information réciproque)
        if (!a.veh && o.veh && o.kind !== 'tow') continue; // le véhicule cède le passage à l'aéronef
        if (o.giveWay === a.cs && o.gs < 0.5) continue; // il m'attend : je passe
        if ((o.ph === 'parked' || o.ph === 'stand') && a.target && W.STANDS[a.target]) continue; // postes en enfilade
        const d = G.dist(a.pos, o.pos); if (d > 90) continue;
        const rel = Math.abs(G.angNorm(G.bearingTo(a.pos, o.pos) - (a.rev ? a.hdg + Math.PI : a.hdg)));
        const sep = (a.T.cat === 'H' || a.T.cat === 'S' || o.T.cat === 'H' || o.T.cat === 'S') ? 75 : 45;
        if (rel < 0.7 && d < sep) { block = o; break; }
      }
      if (block) {
        vmax = 0;
        a.blockedBy = block.cs; a.blockT = (a.blockT || 0) + dt;
        if (block.blockedBy === a.cs && a.blockT > 3 && block.blockT > 3 && !a.faceFlag) {
          a.faceFlag = block.faceFlag = true;
          this.issue('err', 'face', `Conflit au sol : ${a.cs} et ${block.cs} se retrouvent face à face (aucune priorité établie).`, a.cs, this.unitOfGround(a), 'Résolution de conflit au sol');
        }
        if (a.faceFlag && a.blockT > 8 && (a.lastCall || 0) <= (block.lastCall || 0)) { vmax = T.taxi || 12; block.blockT = 0; } // déblocage pour ne pas figer la scène
      } else { a.blockedBy = null; a.blockT = 0; }
      // freinage avant la fin
      const remain = this.remainPath(a);
      const vstop = Math.sqrt(2 * 1.2 * Math.max(0, remain - 2)) / KT;
      const vt = Math.min(vmax, vstop + 1);
      a.gs += Math.max(-4 * dt, Math.min(1.5 * dt, vt - a.gs));
      if (a.gs < 0.05 && vt <= 0) a.gs = 0;
      const step = a.gs * KT * dt;
      const d = G.dist(a.pos, tgt);
      const h = G.bearingTo(a.pos, tgt);
      if (d > 0.5) { const want = a.rev ? h + Math.PI : h; a.hdg = turnTo(a.hdg, want, (a.ph === 'pushing' ? 0.25 : 1.2) * dt); }
      if (step >= d) {
        a.pos = { u: tgt.u, v: tgt.v }; a.node = tgt.id; a.pi++;
        this.onNode(a, tgt);
        if (a.pi > a.lim) { a.gs = 0; this.onPathEnd(a); }
      } else { a.pos.u += Math.cos(h) * step; a.pos.v += Math.sin(h) * step; }
    }
    remainPath(a) { let r = 0, p = a.pos; for (let i = a.pi; i <= a.lim && i < a.path.length; i++) { r += G.dist(p, a.path[i]); p = a.path[i]; } return r; }
    unitOfGround(a) { return a.pos.v < -60 ? 'SOL' : 'LOC'; }
    onNode(a, nd) {
      // franchissement de la ligne d'attente côté sud lors d'une traversée → piste principale dégagée
      if (a.ph === 'crossing' && W.N[nd.id] && W.N[nd.id].k === 'hp' && a.pi > 1) {
        const hpName = Object.keys(W.HP).find(k => W.HP[k].node === nd.id || W.HP[k].mainNode === nd.id);
        if (!a.crossVacated && hpName && hpName !== a.atHP0) { a.crossVacated = true; a.times.vacated = this.t; if (a.rep['piste dégagée']) this.pilotSay(a, 'vacated', a.lang === 'en' ? `${a.spokenCs}, runway ${this.rwyFor('MAIN')} vacated` : `${a.spokenCs}, piste ${this.rwyFor('MAIN')} dégagée`, { await: false }); }
      }
      if (a.ph === 'vacating' && W.N[nd.id] && W.N[nd.id].k === 'hp' && !a.vacatedCalled) {
        a.vacatedCalled = true; a.times.vacated = this.t; a.ph = 'vacated'; a.vacatedRwy = a.landRwy;
        if (a.freq === 'LOC' && !a.silentVacate) this.after(1, () => this.pilotSay(a, 'vacated', a.lang === 'en' ? `${a.spokenCs}, runway ${a.landRwy} vacated` : `${a.spokenCs}, piste ${a.landRwy} dégagée`));
      }
      if (a.ph === 'onrwy' && nd.id === 'IN') a.onRwyIn = true;
    }
    onPathEnd(a) {
      const id = a.node;
      if (a.ph === 'pushing') { a.rev = false; a.ph = 'pushed'; a.hdg = a.pushDir === 'W' ? 0 : Math.PI; this.after(Math.max(20, (a.taxiAt ? G.parseT(a.taxiAt) - this.t : 25)), () => { if (a.ph === 'pushed') this.pilotSay(a, 'taxiReq', a.lang === 'en' ? `${a.spokenCs}, request taxi` : `${a.spokenCs}, demande roulage`); }); return; }
      if (a.ph === 'lineup') { a.ph = 'lined'; a.m = 'still'; const R = W.RWY[a.depRwy]; a.hdg = R.dir > 0 ? 0 : Math.PI; a.times.lined = this.t; if (a.clr.takeoff) this.after(3, () => this.startTakeoff(a)); else if (a.techProblem && !a.techSaid) { a.techSaid = true; a.techPending = true; this.after(4, () => this.pilotSay(a, 'free', a.techProblem.say, { await: true })); this.after(4 + (a.techProblem.delay || 70), () => { a.techPending = false; if (a.ph === 'lined' && !a.clr.takeoff) this.pilotSay(a, 'ready', a.lang === 'en' ? `${a.spokenCs}, ready` : `${a.spokenCs}, prêt`); }); } return; }
      if (a.ph === 'hover') { a.ph = 'fato'; a.m = 'still'; const R = W.RWY[a.depRwy]; a.hdg = R.dir > 0 ? 0 : Math.PI; a.times.fato = this.t; const dl = a.readyDelay != null ? a.readyDelay : 25; this.after(dl, () => { if (a.ph === 'fato' && !a.clr.takeoff) this.pilotSay(a, 'ready', a.lang === 'en' ? `${a.spokenCs}, ready for departure` : `${a.spokenCs}, prêt pour le départ`); }); return; }
      if (a.ph === 'crossing') {
        a.ph = 'hp'; a.m = 'still'; a.atHP = a.crossTo; a.atHP0 = a.crossTo; a.crossVacated = false;
        if (a.kind === 'dep') {
          const dl = a.crossReadyDelay != null ? a.crossReadyDelay : a.rep.ready ? 8 + this.rand() * 10 : 15;
          a.readyAt = this.t + dl;
        } else {
          // arrivée VFR revenue côté nord
          a.ph = 'vacated'; a.vacatedRwy = this.rwyFor('MAIN');
        }
        return;
      }
      if (a.ph === 'onrwy') { a.ph = 'hp'; a.m = 'still'; a.atHP = a.inspEnd; this.after(2, () => this.pilotSay(a, 'vacated', a.lang === 'en' ? `${a.cs}, runway vacated at ${a.inspEnd}` : `${a.cs}, piste ${this.rwyFor(a.onRwyStrip || 'MAIN')} dégagée sur ${a.inspEnd}`)); a.inspDone = true; return; }
      if (a.ph === 'vacating' || a.ph === 'vacated') { a.ph = 'vacated'; a.m = 'still'; return; }
      // fin de roulage
      a.m = 'still';
      const hpName = Object.keys(W.HP).find(k => W.HP[k].node === id || W.HP[k].mainNode === id);
      if (hpName && (a.kind === 'dep' || a.veh)) {
        a.ph = 'hp'; a.atHP = hpName; a.atHP0 = hpName; a.times.hp = this.t;
        if (a.freq === 'SOL' && !a.handed && !a.veh) {
          this.after(8, () => { if (a.freq === 'SOL' && a.ph === 'hp') { this.pilotSay(a, 'atHP', a.lang === 'en' ? `${a.spokenCs}, holding point ${hpName}` : `${a.spokenCs}, au point d’attente ${hpName}`); this.issue('warn', 'lateXfer', `${a.cs} est arrivé au point d’attente sans avoir été transféré au LOC.`, a.cs, 'SOL', 'Transfert'); } });
        }
        if (a.veh && a.freq === 'SOL' && a.dest && /^[A-G]2$/.test(a.dest)) this.after(2, () => this.pilotSay(a, 'atHP', `${a.cs}, point d’attente ${hpName}, pour débuter inspection de piste ${this.rwyFor('MAIN')}`));
        return;
      }
      if (W.STANDS[id] && (a.kind === 'arr' || a.kind === 'tow')) { a.ph = 'parked'; a.times.parked = this.t; if (a.kind === 'arr') this.after(4, () => this.pilotSay(a, 'atStand', a.lang === 'en' ? `${a.spokenCs}, stand ${id}, request leave frequency` : `${a.spokenCs}, poste ${id}, demande à quitter la fréquence`)); return; }
      if (a.veh || a.kind === 'tow') { a.ph = 'idle'; a.arrivedAt = id; if (a.kind === 'tow') this.after(3, () => this.pilotSay(a, 'atStand', `${a.spokenCs}, arrivé à l’aire Fox, je quitte la fréquence`, { await: false })); if (a.kind === 'tow') this.after(6, () => { a.freq = null; a.offFreq = true; }); return; }
      a.ph = 'held';
    }
    moveRoll(a, dt) {
      const R = W.RWY[a.rollRwy];
      const T = a.T;
      if (a.ph === 'roll') {
        const acc = (T.vr * KT) ** 2 / (2 * T.roll);
        a.gs += acc / KT * dt;
        a.pos.u += R.dir * a.gs * KT * dt; a.pos.v += (R.v - a.pos.v) * Math.min(1, dt);
        if (a.abort) { a.gs = Math.max(0, a.gs - 6 * dt); if (a.gs === 0) { a.m = 'still'; a.ph = 'lined'; } return; }
        if (a.gs >= T.vr) {
          a.ph = 'air'; a.m = 'air'; a.onGround = false; a.times.rot = this.t; if (a.dep) a.dep.rotT = this.t; a.times.tko = this.t;
          a.wps = this.depRoute(a, R, a.startU != null ? a.startU : a.pos.u);
          a.wi = 0;
          this.emit('rotate', a);
        }
      }
    }
    moveLand(a, dt) {
      const R = W.RWY[a.landRwy];
      const dec = a.T.cat === 'L' ? 2.2 : 2.0;
      const ex = a.exit;
      const vex = ex && ex.rapid ? 35 : 15;
      const distToExit = ex ? (ex.u - a.pos.u) * R.dir : 9999;
      const vneed = Math.sqrt(Math.max(0, (vex * KT) ** 2 + 2 * dec * Math.max(0, distToExit - 10))) / KT;
      const target = Math.min(a.gs, vneed);
      a.gs = Math.max(vex, Math.max(target, a.gs - dec / KT * dt * 1.6));
      if (a.touchGo && a.gs < a.T.vapp * 0.75) { // toucher-décoller
        a.touchGo = false; a.m = 'air'; a.onGround = false; a.ph = 'circ';
        const c = this.circuit(R, a);
        a.wps = [{ u: R.thr + R.dir * 1000, v: R.v, alt: 900, tag: 'climb' }, Object.assign({}, c.dwS), c.dwE, c.baseE, c.thrP].map(x => Object.assign({}, x));
        a.clr.land = false; a.clr.touch = false; a.tdpCount = (a.tdpCount || 0) + 1;
        this.deps.push({ cs: a.cs, cat: a.cat, strip: R.strip, rwy: R.id, startU: a.pos.u, t0: this.t, rotT: this.t, rules: 'VFR', sidSide: 'S', v: a.T.vclimb, a, tg: true });
        a.dep = this.deps[this.deps.length - 1];
        return;
      }
      a.pos.u += R.dir * a.gs * KT * dt;
      if (ex && distToExit <= 2) {
        // dégagement
        const pts = ex.nodes.map(id => ({ id, u: N[id].u, v: N[id].v }));
        a.path = pts; a.pi = 0; a.lim = pts.length - 1; a.m = 'path'; a.ph = 'vacating'; a.gs = vex;
      }
      if ((a.pos.u - R.end) * R.dir > 0) { a.pos.u = R.end; a.gs = 0; a.m = 'still'; a.ph = 'vacated'; }
    }
    chooseExit(a, R) {
      const list = {
        '25R': [{ u: 650, nodes: ['RB', 'HB2', 'JB'], light: true }, { u: 1420, nodes: ['RD', 'HD2', 'JD'], name: 'D2' }, { u: 1825, nodes: ['RE', 'HE2', 'JE'], name: 'E2' }, { u: 1900, nodes: ['RF2', 'HF2', 'JF2'], rapid: true, name: 'F2' }],
        '07L': [{ u: 1300, nodes: ['RC2', 'HC2', 'JC2'], rapid: true, name: 'C2' }],
        '25L': [{ u: 650, nodes: ['LB', 'HB3s', 'HB3n'], name: 'B3' }, { u: 1420, nodes: ['LD', 'HD3s', 'HD3n'], name: 'D3' }],
        '07R': [{ u: 650, nodes: ['LB', 'HB3s', 'HB3n'], name: 'B3' }, { u: 0, nodes: ['LA', 'HA3s', 'HA3n'], name: 'A3' }]
      }[R.id] || [];
      const dec = 2.0;
      const v = a.gs * KT;
      if (a.exitPref) { const e = list.find(x => x.name === a.exitPref); if (e) return e; }
      for (const e of list) {
        if (e.light && a.cat !== 'L') continue;
        const d = (e.u - a.pos.u) * R.dir;
        const vex = (e.rapid ? 35 : 15) * KT;
        if (d > 0 && (v * v - vex * vex) / (2 * dec) < d) return e;
      }
      return list[list.length - 1];
    }
    moveAir(a, dt) {
      const T = a.T;
      // nouvelle route : on repart de son premier point
      if (a.wps !== a._wpsRef) { a._wpsRef = a.wps; a.wi = 0; }
      // attente (orbite)
      if (a.orbitC) {
        const r = 700, c = a.orbitC;
        const ang = Math.atan2(a.pos.v - c.v, a.pos.u - c.u) + (a.gs * KT * dt) / r;
        const tgt = { u: c.u + Math.cos(ang) * r, v: c.v + Math.sin(ang) * r };
        const h = G.bearingTo(a.pos, tgt); a.hdg = turnTo(a.hdg, h, 0.07 * dt * 10);
        a.pos.u += Math.cos(a.hdg) * a.gs * KT * dt; a.pos.v += Math.sin(a.hdg) * a.gs * KT * dt; a.vs = 0;
        return;
      }
      const wp = a.wps && a.wps[a.wi];
      if (!wp) { a.pos.u += Math.cos(a.hdg) * a.gs * KT * dt; a.pos.v += Math.sin(a.hdg) * a.gs * KT * dt; return; }
      // vitesse
      let vt = a.kind === 'dep' || a.ga ? T.vclimb : (a.leg === 'final' || a.ph === 'final' ? T.vapp : T.vapp + 25);
      if (a.heli) vt = a.alt < 300 && a.kind === 'dep' ? 40 : T.vclimb;
      if (a.rules === 'IFR' && a.ph === 'final') { const dth = this.distThr(a) / NM; vt = dth > 5 ? T.vapp + 25 : T.vapp + Math.max(0, (dth - 1) * 5); }
      a.gs += Math.max(-3 * dt, Math.min(3 * dt, vt - a.gs));
      let h = G.bearingTo(a.pos, wp);
      let along = null;
      if (wp.tag === 'thr' && a.landRwy && W.RWY[a.landRwy]) {
        // finale : poursuite d'un point de l'axe en avant de l'avion (interception propre de l'axe)
        const Rw = W.RWY[a.landRwy]; along = (Rw.thr - a.pos.u) * Rw.dir;
        const L = Math.max(600, a.gs * KT * 12);
        h = G.bearingTo(a.pos, { u: Rw.thr - Rw.dir * Math.max(0, along - L), v: Rw.v });
      }
      const rate = (a.heli ? 6 : T.cat === 'L' ? 4 : 3) * Math.PI / 180;
      a.hdg = turnTo(a.hdg, h, rate * dt);
      a.pos.u += Math.cos(a.hdg) * a.gs * KT * dt; a.pos.v += Math.sin(a.hdg) * a.gs * KT * dt;
      // altitude
      const altT = a.climbTo && (a.kind === 'dep' || a.kind === 'tran') ? Math.max(wp.alt || a.alt, Math.min(a.climbTo, 99999)) : (wp.alt != null ? wp.alt : a.alt);
      const d = G.dist(a.pos, wp);
      let vs;
      if ((a.rules === 'IFR' && a.ph === 'final') || (along != null && along < 6000 && Math.abs(a.pos.v - W.RWY[a.landRwy].v) < 400)) { vs = -Math.max(0, a.alt - Math.max(50, Math.min(a.alt, Math.max(0, along != null ? along : this.distThr(a)) / NM * 318 + 50))) * 60 / Math.max(dt, 0.01); vs = Math.max(vs, -1800); a.alt = Math.max(50, Math.min(a.alt, Math.max(0, along != null ? along : this.distThr(a)) / NM * 318 + 50)); }
      else if (altT > a.alt) vs = (a.heli ? T.climb : T.climb);
      else if (altT < a.alt) { const tt = d / (a.gs * KT + 1); vs = -Math.min(1500, Math.max(300, (a.alt - altT) / Math.max(tt, 1) * 60)); }
      else vs = 0;
      a.vs = vs || 0;
      if (vs) { const na = a.alt + vs / 60 * dt; a.alt = vs > 0 ? Math.min(altT, na) : Math.max(altT, na); }
      // passage du point
      const capture = wp.tag === 'thr' ? 25 : Math.max(120, a.gs * KT * (a.heli ? 2 : 5));
      if (along != null ? along <= 15 : d < capture) { a.wi++; this.onWaypoint(a, wp); }
    }
    distThr(a) { const R = W.RWY[a.landRwy || this.rwyFor('MAIN')]; return Math.max(0, (R.thr - a.pos.u) * R.dir) + Math.abs(a.pos.v - R.v) * 0.2; }
    onWaypoint(a, wp) {
      const tag = wp.tag || '';
      if (tag === 'thr') {
        // arrivée au seuil
        const R = W.RWY[a.landRwy];
        if (a.clr.land) {
          a.onGround = true; a.alt = 0; a.m = 'land'; a.ph = 'landroll'; a.leg = null; a.times.ldg = this.t; a.pos.v = R.v; a.hdg = R.dir > 0 ? 0 : Math.PI;
          a.pos.u = R.thr + R.dir * 250;
          if (a.clr.touch) { a.touchGo = true; }
          else a.exit = this.chooseExit(a, R);
          this.emit('landed', a);
        } else this.goAround(a, a.wasOrderedGA ? 'ordered' : 'noclear');
        return;
      }
      if (tag.startsWith('pt:')) {
        const p = tag.slice(3);
        a.lastPt = p;
        if (a.rep[p] || a.divertAt === p || (a.kind === 'tran' && p === a.exitPt) || (a.kind === 'dep' && a.freq === 'LOC' && (p === 'W' || p === 'E')) || (a.kind === 'arr' && wp.limit)) {
          if (!a.reported) a.reported = {};
          if (!a.reported[p]) {
            a.reported[p] = this.t;
            let txt = a.lang === 'en' ? `${a.spokenCs}, over ${p}` : `${a.spokenCs}, verticale ${p}`;
            if (a.kind === 'arr' && a.wantsBase && wp.limit && !a.svfr) { const r = this.rwyFor('SEC'); txt += a.lang === 'en' ? `, request join ${r.startsWith('25') ? 'left' : 'right'}-hand base runway ${r}` : `, demande entrée base ${r.startsWith('25') ? 'main gauche' : 'main droite'} piste ${r}`; a.reqBase = true; }
            if (a.divertAt === p) { txt = a.divertSay || txt; }
            if (a.kind === 'arr' && a.svfr && p === 'SA') txt = a.lang === 'en' ? `${a.spokenCs}, approaching SA` : `${a.spokenCs}, avant SA`;
            if (a.freq === 'LOC') this.pilotSay(a, 'report', txt);
          }
        }
        if (wp.limit) {
          // limite de clairance : attente si rien d'autre
          if (a.wi >= a.wps.length) { a.orbitC = { u: wp.u, v: wp.v }; a.ph = 'orbit'; }
        }
        return;
      }
      if (tag.startsWith('entry:')) {
        // le VFR arrive au point d'entrée sans clairance : il attend hors CTR
        if (!a.clr.ctr) { const P0 = W.PTS[tag.slice(6) + 'out'] || a.pos; const dx = P0.u - wp.u, dy = P0.v - wp.v, n = Math.hypot(dx, dy) || 1; a.orbitC = { u: wp.u + dx / n * 1800, v: wp.v + dy / n * 1800 }; a.ph = 'orbit'; a.holdOutside = true; }
        return;
      }
      if (tag === 'dw') { a.leg = 'dw'; a.times.dw = this.t; if (a.rep['vent arrière'] && a.freq === 'LOC') { a.rep['vent arrière'] = false; this.pilotSay(a, 'reportDW', a.lang === 'en' ? `${a.spokenCs}, ${this.sideOf(a)} downwind runway ${a.landRwy}` : `${a.spokenCs}, vent arrière ${this.sideOf(a, 'fr')} piste ${a.landRwy}`); } return; }
      if (tag === 'dwEnd' || tag === 'base') {
        // extension de vent arrière si le trafic à suivre n'est pas encore passé
        if (a.followCs && tag === 'dwEnd') {
          const f = this.get(a.followCs);
          if (f && !f.gone && !f.onGround && (f.leg === 'dw' || f.leg === 'base' || (f.ph === 'final' && this.distThr(f) > 3500)) ) { a.wi--; a.wps.splice(a.wi, 0, { u: wp.u - W.RWY[a.landRwy].dir * 900, v: wp.v, alt: wp.alt, tag: 'dwEnd' }); a.wps.splice(a.wi + 1, 1); return; }
        }
        a.leg = 'base'; a.times.base = this.t;
        if (a.rep.base && a.freq === 'LOC') { a.rep.base = false; this.pilotSay(a, 'reportBase', a.lang === 'en' ? `${a.spokenCs}, ${this.sideOf(a)} base runway ${a.landRwy}` : `${a.spokenCs}, base ${this.sideOf(a, 'fr')} piste ${a.landRwy}`); }
        if (a.rules === 'IFR' && a.visual && a.freq === 'LOC' && !a.repBaseDone) { a.repBaseDone = true; }
        return;
      }
      if (tag === 'final') {
        a.leg = 'final'; a.times.final = this.t;
        if (a.freq === 'LOC' && !a.clr.land && (a.rep.finale || a.rules === 'VFR' || a.visual)) { a.rep.finale = false; this.pilotSay(a, 'reportFinal', a.lang === 'en' ? `${a.spokenCs}, final runway ${a.landRwy}` : `${a.spokenCs}, finale piste ${a.landRwy}`); }
        return;
      }
      if (tag === 'out' || tag === 'gone' || tag === 'end') {
        if (tag === 'gone' || tag === 'end' || a.offFreq || a.transferredApp || a.freq === 'APP' || a.freq === 'SIV' || a.freq == null) { a.gone = true; a.times.gone = this.t; this.emit('gone', a); }
        return;
      }
    }
    divert(a) {
      const out = G.dist(a.pos, W.PTS.Eout) < G.dist(a.pos, W.PTS.Wout) ? W.PTS.Eout : W.PTS.Wout;
      a.orbitC = null; a.wps = [{ u: out.u, v: out.v, alt: a.alt || 2700, tag: 'end' }]; a.wi = 0; a.ph = 'air'; a.kind = a.kind === 'arr' ? 'arr' : a.kind; a.diverted = true;
    }
    sideOf(a, lang) { const left = (a.landRwy || '').startsWith('25'); return lang === 'fr' ? (left ? 'main gauche' : 'main droite') : (left ? 'left-hand' : 'right-hand'); }

    // --- pilotes ---
    pilot(a, dt) {
      const t = this.t;
      // premier appel programmé
      if (!a.called && a.callT != null && t >= a.callT) { a.called = true; this.firstCall(a); }
      // relance si pas de réponse
      if (a.awaiting && a.awaiting.unit && t - a.awaiting.t > (a.awaiting.n > 1 ? 40 : 25) && !a.radioFail && a.awaiting.intent !== 'goAround') {
        const aw = a.awaiting;
        if (aw.unit === this.player || true) this.issue('warn', 'noReply', `${a.cs} n’a pas eu de réponse (${intentLabel(aw.intent)}).`, a.cs, aw.unit, 'Écoute');
        a.awaiting = null;
        if (aw.n < 3 && a.lastSay) this.pilotSay(a, aw.intent, a.lastSay.replace(/, bonjour/, ''), { unit: aw.unit });
      }
      if (a.rbErr && a.rbErr.active && a.lastRb && t - a.lastRb > 30 && !a.rbErr.flagged) { a.rbErr.flagged = true; this.issue('err', 'readback', `Erreur de collationnement de ${a.cs} non relevée (${a.rbErr.desc || a.rbErr.k}).`, a.cs, this.player, 'Collationnement'); }
      if (a.orbitUntil && t > a.orbitUntil) { a.orbitUntil = null; a.orbitC = null; }
      // appel au LOC une fois au point d'attente
      if (a.callLocWhenHP && a.freq === 'LOC' && (a.ph === 'hp') && !a.locCalled) {
        a.locCalled = true; a.callLocWhenHP = false;
        this.after(3 + this.rand() * 3, () => this.callLocAtHP(a));
      }
      if (a.preHanded && !a.locCalled && a.callT != null && t >= a.callT) { a.locCalled = true; this.callLocAtHP(a); }
      // prêt après traversée
      if (a.readyAt && t >= a.readyAt && a.ph === 'hp') { a.readyAt = null; const r = this.rwyFor('SEC'); this.pilotSay(a, 'ready', a.lang === 'en' ? `${a.spokenCs}, holding point ${a.atHP} runway ${r}, ready${a.tdpBefore ? ', request one circuit before departure' : ''}` : `${a.spokenCs}, point d’attente ${a.atHP} piste ${r}, prêt${a.tdpBefore ? ', demande un tour de piste avant le départ' : ''}`); }
      // alignement conditionnel
      if (a.waitBehind && a.behindCs) {
        const b = this.get(a.behindCs);
        if (!b || b.gone || (b.onGround && b.ph !== 'final' && (b.m === 'land' || b.ph === 'vacating' || b.ph === 'vacated' || b.ph === 'landroll') && (a.lineupHP && Math.abs(b.pos.u - W.HP[a.lineupHP].u) > 200 || true) && (b.ph !== 'landroll' || (b.pos.u - (W.HP[a.lineupHP] ? W.HP[a.lineupHP].u : 0)) * W.RWY[a.depRwy].dir > 150)) || (b.kind === 'dep' && !b.onGround) || (b.ga && !b.onGround && b.alt > 300) || (b.touchGo === false && b.tdpCount && !b.onGround)) {
          const f = a.waitBehind; a.waitBehind = null; a.behindCs = null; f();
        }
      }
      // IFR : marque 4 NM
      if (a.kind === 'arr' && a.rules === 'IFR' && a.ph === 'final' && !a.ga) {
        const d = this.distThr(a) / NM;
        if (a.freq === 'APP' && a.callT != null && t >= a.callT && !a.apCalled) { /* géré par firstCall */ }
        if (d <= 4.0 && !a.rep4) { a.rep4 = true; a.times.nm4 = t; if (a.freq === 'LOC' && !a.mvl) this.pilotSay(a, 'report4', a.lang === 'en' ? `${a.spokenCs}, 4 miles final runway ${a.landRwy}` : `${a.spokenCs}, 4 nautiques finale piste ${a.landRwy}`); }
        if (a.mvl && d <= 3.2 && !a.breakOff) { a.breakOff = true; this.mvlBreak(a); }
        // piste occupée en courte finale
        if (a.clr.land && d < 0.35 && !a.checkedOcc) { a.checkedOcc = true; const occ = this.runwayOccupied(a.landStrip, a); if (occ) { this.goAround(a, 'occupied'); } }
        if (a.birdsGA && this.cfg.birds && d < 1.2 && !a.ga) { this.goAround(a, 'birds'); }
      }
      if (!a.onGround && a.leg === 'final' && a.rules === 'VFR' && a.clr.land && !a.checkedOcc) {
        const d = this.distThr(a);
        if (d < 450) { a.checkedOcc = true; const occ = this.runwayOccupied(a.landStrip, a); if (occ) this.goAround(a, 'occupied'); }
      }
      if (!a.onGround && a.leg !== 'final') a.checkedOcc = false;
      // identification radar (étiquette)
      if (!a.onGround && a.times.rot && !a.labelOn && t - a.times.rot > 12) { a.labelOn = true; a.times.label = t; }
      // sortie de CTR
      if (!a.onGround && !a.gone && a.kind !== 'intr') {
        const inside = W.inCTR(a.pos, a.alt);
        if (a.wasIn && !inside && !a.exitedCTR) a.exitedCTR = t;
        if (inside) a.exitedCTR = null;
        if (a.wasIn && !inside && a.exitedCTR && t - a.exitedCTR > 40) {
          if (a.freq === 'LOC' && !a.leaving && !a.transferredApp && !a.offFreq) {
            this.issue('err', 'ctrExit', `${a.cs} est sorti de la CTR toujours sur la fréquence ${a.rules === 'IFR' ? '(transfert APP non fait)' : '(fin de contrôle non faite)'}.`, a.cs, 'LOC', 'Transfert / sortie de CTR');
            a.offFreq = true; a.freq = a.rules === 'IFR' ? 'APP' : 'SIV'; if (a.rules === 'VFR') a.sq = '7000';
          }
        }
        if (inside && (a.clr.ctr || a.kind === 'dep' || a.svfr && a.clr.ctr)) a.wasIn = true;
        if (a.rules === 'IFR' && a.kind === 'dep' && a.alt > 3200 && a.freq === 'LOC' && !a.lateFlag) { a.lateFlag = true; this.issue('warn', 'lateApp', `${a.cs} a passé 3200 ft sans être transféré à l’Approche.`, a.cs, 'LOC', 'Transfert'); }
      }
      // intrus : alarme APW
      if (a.kind === 'intr') { a.apw = a.sq === '7000' && W.inCTR(a.pos, a.alt); }
    }
    firstCall(a) {
      if (a.preHanded) return;
      const en = a.lang === 'en', atis = this.cfg.atis, st = W.UNIT[a.freq0 || this.firstUnit(a)];
      if (!a.groundAt && !a.air) a.freq = a.freq0 || this.firstUnit(a);
      const stn = en ? st.en : st.fr;
      const m = a.msg || {};
      if (m.first) { const txt = m.first.text; a.lastSay = txt; if (m.first.details) a.detailsGiven = true; return this.pilotSay(a, m.first.intent || 'free', txt); }
      if (a.groundAt) { const txt = m.initial || (en ? `${stn}, ${a.rt}, good afternoon, runway vacated, request taxi to stand` : `${stn}, ${a.rt}, bonjour, piste dégagée, demande roulage poste`); a.lastSay = txt; return this.pilotSay(a, 'standReq', txt); }
      if (a.kind === 'dep' && a.rules === 'IFR') { const txt = m.startup || (en ? `${stn}, ${a.rt}${a.rtSuffix ? ' ' + a.rtSuffix : ''}, good morning, stand ${a.stand}, IFR${a.destName || a.dest ? ' to ' + (a.destName || a.dest) : ''}, information ${atis}, request start-up` : `${stn}, ${a.rt}${a.rtSuffix ? ' ' + a.rtSuffix : ''}, bonjour, poste ${a.stand}, IFR${a.destName || a.dest ? ' destination ' + (a.destName || a.dest) : ''}, information ${atis}, demande mise en route`); a.lastSay = txt; return this.pilotSay(a, 'startup', txt); }
      if (a.veh) { const txt = m.initial || `${stn}, ${a.cs}, bonjour, ${P.placeTxt(a.at || 'TWR', 'fr').replace('jusqu’au ', 'au ')}, demande à procéder ${P.placeTxt(a.dest, 'fr')}${a.via && a.via.length ? ' via ' + a.via.join(', ') : ''}`; a.lastSay = txt; return this.pilotSay(a, a.callIntent || 'vehReq', txt); }
      if (a.kind === 'tow') { const txt = m.initial || `${stn}, ${a.rt}, ${P.typeName(a)} en ${a.stand}, demande tractage ${P.placeTxt(a.towTo || 'FOX', 'fr')}`; a.lastSay = txt; return this.pilotSay(a, 'towReq', txt); }
      if (a.kind === 'arr' && a.rules === 'IFR') {
        a.freq = 'LOC';
        const txt = m.initial || (a.visual ? (en ? `${stn}, ${a.rt}, visual approach, long base runway ${a.landRwy}` : `${stn}, ${a.rt}, approche à vue, longue base piste ${a.landRwy}`) : a.mvl ? (en ? `${stn}, ${a.rt}, good afternoon, established ILS runway 25R followed by circling to runway 07L` : `${stn}, ${a.rt}, bonjour, établi localizer piste 25R suivi d’une manœuvre à vue piste 07L`) : a.landRwy === '07L' ? (en ? `${stn}, good afternoon, ${a.rt}${a.rtSuffix ? ' ' + a.rtSuffix : ''}, on VOR final runway 07L` : `${stn}, bonjour, ${a.rt}${a.rtSuffix ? ' ' + a.rtSuffix : ''}, en finale VOR piste 07L`) : (en ? `${stn}, good afternoon, ${a.rt}${a.rtSuffix ? ' ' + a.rtSuffix : ''}, established on localizer runway ${a.landRwy}` : `${stn}, bonjour, ${a.rt}${a.rtSuffix ? ' ' + a.rtSuffix : ''}, établi sur le localizer piste ${a.landRwy}`));
        a.lastSay = txt; return this.pilotSay(a, 'estab', txt);
      }
      // VFR (départ, arrivée, transit, hélico) : appel court puis message après « j'écoute », sauf message complet scénarisé
      if (m.oneShot) { const txt = this.detailsText(a, stn); a.lastSay = txt; a.detailsGiven = true; return this.pilotSay(a, this.detailsIntent(a), txt); }
      const txt = m.initial || (en ? `${stn}, ${a.rt}, good ${this.t < 12 * 3600 ? 'morning' : 'afternoon'}` : `${stn}, ${a.rt}, bonjour`);
      a.lastSay = txt; this.pilotSay(a, 'initial', txt);
    }
    firstUnit(a) { if (a.groundAt || a.air) return a.freq || 'LOC'; if (a.kind === 'dep' && !a.heli) return 'SOL'; if (a.veh || a.kind === 'tow') return a.unit0 || 'SOL'; return 'LOC'; }
    detailsIntent(a) { if (a.kind === 'dep') return a.heli ? 'translateReq' : 'taxiReq'; if (a.kind === 'tran') return 'transitReq'; return 'arrDetails'; }
    detailsText(a, stn) {
      const en = a.lang === 'en', atis = this.cfg.atis, m = a.msg || {};
      if (m.details) return m.details;
      const tn = P.typeName(a), route = (a.route || []).join(', ');
      const fpl = a.fpl ? (en ? ' with flight plan' : ' avec plan de vol') : '';
      if (a.kind === 'dep' && a.heli) return en ? `${a.rt}, ${tn}, VFR${fpl} ${a.destName || a.dest ? 'to ' + (a.destName || a.dest) + ' ' : ''}via ${route}, 2700 feet QNH, information ${atis}, request air-taxiing from stand ${a.stand} to ${this.rwyFor('FATO')}` : `${a.rt}, ${tn}, VFR${fpl} ${a.destName || a.dest ? 'destination ' + (a.destName || a.dest) + ' ' : ''}via ${route}, 2700 pieds QNH, information ${atis}, demande de translation de poste ${a.stand} à ${this.rwyFor('FATO')}`;
      if (a.kind === 'dep') {
        const req = a.req && a.req.inter ? (en ? `, request departure from runway ${a.req.rwy}, intersection ${a.req.inter}` : `, demande départ à partir piste ${a.req.rwy}, intersection ${a.req.inter}`) : (en ? ', request taxi' : ', demande roulage');
        const sv = this.cfg.met === 'SVFR' ? (en ? ', request special VFR departure' : ', demande départ VFR spécial') : '';
        return en ? `${a.rt}, ${tn}, stand ${a.stand}, VFR${fpl} ${a.destName || a.dest ? 'to ' + (a.destName || a.dest) + ' ' : ''}via ${route}, 2700 feet QNH, information ${atis}${sv || req}` : `${a.rt}, ${tn}, poste ${a.stand}, VFR${fpl} ${a.destName || a.dest ? 'destination ' + (a.destName || a.dest) + ' ' : ''}via ${route}, 2700 pieds QNH, information ${atis}${sv || req}`;
      }
      const est = a.estim || G.hmShort(this.t + 180).replace('h', 'h');
      if (a.kind === 'tran') return en ? `${a.rt}, ${tn}, VFR${fpl} from ${a.fromName || a.from} to ${a.destName || a.dest}, 2700 feet QNH, estimating ${a.entry} at ${est}, request transit via ${(a.route || []).join(', ')}, information ${atis}` : `${a.rt}, ${tn}, VFR${fpl} de ${a.fromName || a.from} destination ${a.destName || a.dest}, 2700 pieds QNH, estime ${a.entry} à ${est}, demande transit via ${(a.route || []).join(', ')}, information ${atis}`;
      const sv = this.cfg.met === 'SVFR' ? (en ? 'request special VFR arrival' : 'demande arrivée VFR spécial') : (en ? 'for landing' : 'pour atterrissage');
      const tdp = a.tdp ? (en ? 'for touch and go followed by a circuit' : 'pour un toucher suivi d’un tour de piste') : sv;
      return en ? `${a.rt}, ${tn}, VFR${fpl} from ${a.fromName || a.from}, 2700 feet QNH, estimating ${a.entry} at ${est}, information ${atis}, ${tdp}` : `${a.rt}, ${tn}, VFR${fpl} provenance ${a.fromName || a.from}, 2700 pieds QNH, estime ${a.entry} à ${est}, information ${atis}, ${tdp}`;
    }
    pilotDetails(a) {
      if (a.detailsGiven) return;
      a.detailsGiven = true;
      const txt = this.detailsText(a);
      a.lastSay = txt;
      this.pilotSay(a, a.veh ? 'vehReq' : this.detailsIntent(a), txt);
    }
    callLocAtHP(a) {
      const en = a.lang === 'en', stn = en ? 'Bastié Tower' : 'Bastié Tour';
      const m = a.msg || {};
      if (a.veh) { const txt = m.loc || `${stn}, ${a.cs}, bonjour, point d’attente ${a.atHP}, demande pénétrer et remonter piste ${this.rwyFor('MAIN')}`; a.lastSay = txt; return this.pilotSay(a, 'rwyReq', txt); }
      const needCross = a.rules === 'VFR' && !a.heli && a.expectRwy && W.RWY[a.expectRwy] && W.RWY[a.expectRwy].strip === 'SEC' && W.HP[a.atHP] && W.HP[a.atHP].strip === 'MAIN';
      const needX = needCross || a.callIntent === 'crossReq';
      const suf = a.rtSuffix ? ' ' + a.rtSuffix : '';
      const txt = m.loc || (needX ? (en ? `${stn}, ${a.rt}, good morning, holding point ${a.atHP}, request cross runway ${this.rwyFor('MAIN')}` : `${stn}, ${a.rt}, bonjour, point d’attente ${a.atHP}, demande traversée piste ${this.rwyFor('MAIN')}`)
        : (en ? `${stn}, ${a.rt}${suf}, good morning, holding point ${a.atHP}, ready${a.tdpBefore ? ', request one circuit before departure' : ''}` : `${stn}, ${a.rt}${suf}, bonjour, point d’attente ${a.atHP}, prêt${a.tdpBefore ? ', demande un tour de piste avant le départ' : ''}`));
      a.lastSay = txt;
      this.pilotSay(a, needX ? 'crossReq' : 'ready', txt);
    }
    mvlBreak(a) {
      // MVL 07L : ouverture à gauche pour rejoindre la vent arrière main droite 07L
      const R = W.RWY['07L']; a.landRwy = '07L'; a.landStrip = 'MAIN'; a.ph = 'circ'; a.leg = 'break';
      const c = this.circuit(R, a);
      a.wps = [{ u: a.pos.u + 1500, v: 1800, alt: 1500, tag: 'brk' }, Object.assign({}, c.dwS, { alt: 1500 }), c.dwE, c.baseE, c.thrP].map(x => Object.assign({}, x));
      if (a.freq === 'LOC') this.pilotSay(a, 'report', a.lang === 'en' ? `${a.spokenCs}, breaking left` : `${a.spokenCs}, à l’ouverture`);
    }

    // --- occupation des pistes ---
    runwayOccupied(strip, except) {
      for (const o of this.ac) {
        if (o === except || o.gone) continue;
        if (o.onStrip === strip && (o.onGround || o.alt < 200) && !(o.ph === 'landroll' && except && except.clr && false)) {
          if (o.ph === 'air' && o.alt > 100) continue;
          return o;
        }
      }
      return null;
    }

    // --- surveillance continue ---
    monitor(dt) {
      // conflits sur piste : décollage ou atterrissage alors qu'un mobile est sur la même piste devant
      for (const a of this.ac) {
        if (a.gone || a.ph !== 'roll') continue;
        const R = W.RWY[a.rollRwy];
        for (const o of this.ac) {
          if (o === a || o.gone || o.onStrip !== R.strip || !o.onGround) continue;
          if ((o.pos.u - a.pos.u) * R.dir > 0 && !a.rwyConflict) { a.rwyConflict = true; this.issue('err', 'rwyConflict', `Conflit sur piste : ${a.cs} décolle alors que ${o.cs} est sur la piste ${R.id}.`, a.cs, 'LOC', 'Piste'); }
        }
      }
      // timer moniteur toutes les 2 s
      this._mt = (this._mt || 0) + dt;
      if (this._mt < 2) return; this._mt = 0;
      if (ADI.Strips) ADI.Strips.monitor(this);
    }

    // --- téléphone ---
    phone(from, to, kind, data, text) {
      const e = { t: this.t, from, to, text, kind, data, dir: 'out' };
      this.phoneLog.push(e); this.emit('phone', e);
      const reply = ADI.Agents ? ADI.Agents.reply(this, from, to, kind, data || {}) : null;
      if (reply) this.after(reply.delay || 3, () => { const r = { t: this.t, from: to, to: from, text: reply.text, kind: 'reply', dir: 'in' }; this.phoneLog.push(r); this.emit('phone', r); reply.fx && reply.fx(); });
      return e;
    }
    /* Question posée par téléphone (APP, Chef de Tour, SIV) : le joueur répond s'il tient la position visée, sinon l'automate. */
    ask(ev) {
      const e = this.phoneIn(ev.from || 'APP', ev.text, { ask: ev.ask, cs: ev.cs, to: ev.to || 'LOC' });
      if (e.to !== this.player || this.mode === 'auto' || this._autoPlayer) this.after(4, () => { if (!e.answered) this.answerAsk(e, ev.ask.find(o => o.ok) || ev.ask[0], 'auto'); });
      return e;
    }
    answerAsk(e, opt, by) {
      if (e.answered) return;
      e.answered = opt; e.answeredBy = by || 'player';
      const r = { t: this.t, from: e.to, to: e.from, text: opt.say || opt.l, dir: 'out', kind: 'answer' };
      this.phoneLog.push(r); this.emit('phone', r);
      if (opt.set) { const a = this.get(opt.set.cs); if (a) { Object.assign(a, opt.set.v || {}); if (opt.set.wpAlt && a.wps) a.wps.forEach(w => w.alt = opt.set.wpAlt); } }
      if (opt.reply) this.after(3, () => this.phoneIn(e.from, opt.reply, { to: e.to }));
      this.emit('asked', { e, opt, by: e.answeredBy });
    }
    phoneIn(from, text, o) {
      const e = Object.assign({ t: this.t, from, to: this.player, text, dir: 'in' }, o || {});
      this.phoneLog.push(e); this.emit('phone', e);
      return e;
    }
  }

  function hashSeed(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h || 1; }
  function turnTo(h, want, maxd) { const d = G.angNorm(want - h); return h + Math.max(-maxd, Math.min(maxd, d)); }
  function abbrev(cs, rt) {
    if (/^[A-Z]{5}$/.test(cs)) return cs[0] + '-' + cs.slice(3); // FGCMP → F-MP
    if (/^N\d/.test(cs)) return cs;
    return rt || cs;
  }
  function intentLabel(i) {
    return { initial: 'premier appel', startup: 'demande de mise en route', readyCopy: 'prêt à copier', pushReq: 'demande de repoussage', taxiReq: 'demande de roulage', ready: 'prêt au départ', crossReq: 'demande de traversée', estab: 'premier contact', report4: 'report 4 NM', reportFinal: 'report finale', reportDW: 'report vent arrière', reportBase: 'report base', report: 'report', vacated: 'piste dégagée', standReq: 'demande de roulage poste', atStand: 'au poste', arrDetails: 'message d’arrivée', transitReq: 'demande de transit', translateReq: 'demande de translation', vehReq: 'demande de véhicule', towReq: 'demande de tractage', rwyReq: 'demande de pénétrer sur la piste', atHP: 'au point d’attente', goAround: 'remise de gaz', free: 'message' }[i] || i;
  }
  Sim.intentLabel = intentLabel;
  ADI.Sim = Sim;
})();

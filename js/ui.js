/* Interface : accueil, boucle temps réel, vues, compositeur de messages, téléphone, mode guidé, débriefing. */
(function () {
  const W = ADI.W, G = ADI.Geo, P = ADI.P, R = ADI.Rules, A = ADI.Auto, AG = ADI.Agents;
  const $ = s => document.querySelector(s);
  const el = (t, c, h) => { const d = document.createElement(t); if (c) d.className = c; if (h != null) d.innerHTML = h; return d; };
  const esc = ADI.Strips.esc;
  const STEP = 0.25;

  const UI = {
    sim: null, scn: null, sel: null, speed: 1, items: [], editIdx: -1, group: null,
    mode: 'guided', paused: false, guidedHold: null, seen: {}, seenCalls: {}, cooldown: 0,
    grades: [], hintsUsed: 0, solUsed: 0, field: null, radar: null, unread: { phone: 0, notes: 0 }, tab: 'radio',
    lastProactive: 0, ended: false, tl: null, _replaying: false
  };
  window.ADI.UI = UI;

  /* ================= ACCUEIL ================= */
  const LIVRETS = { 1: 'Livret 1 · SOL', 2: 'Livret 2 · LOC départs', 3: 'Livret 3 · Sillage au départ', 4: 'Livret 4 · Arrivées et transits', 5: 'Livret 5 · Situations particulières', 6: 'Livret 6 · SOL en 07', 7: 'Livret 7 · LOC en 07', 8: 'Livret 8 · Séparations, météo, MVL', 9: 'Livret 9 · VFR spécial', S: 'Séances de synthèse' };
  let pick = { id: null, pos: null, mode: 'guided', mask: false };
  function home() {
    $('#app').hidden = true; $('#home').hidden = false;
    document.body.classList.remove('mask-phraseo');
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (UI.tl && UI.tl.scrubTimer) clearTimeout(UI.tl.scrubTimer);
    UI.tl = null;
    if (UI.sim) { UI.sim.paused = true; UI.running = false; }
    const list = $('#scnList'); list.innerHTML = '';
    const groups = {};
    ADI.SCN.forEach(s => (groups[s.livret] = groups[s.livret] || []).push(s));
    Object.keys(LIVRETS).forEach(k => {
      if (!groups[k]) return;
      const g = el('div', 'lv'); g.appendChild(el('h2', null, esc(LIVRETS[k])));
      groups[k].forEach(s => {
        const b = el('button', 'scn' + (pick.id === s.id ? ' on' : ''), `<b>${esc(s.title)}</b><span>${esc(s.sub || '')}</span><i>${s.time.slice(0, 5)} · ${s.positions.join(' / ')}</i>`);
        b.onclick = () => { pick.id = s.id; pick.pos = s.position; home(); };
        g.appendChild(b);
      });
      list.appendChild(g);
    });
    if (!pick.id) { pick.id = ADI.SCN[0].id; pick.pos = ADI.SCN[0].position; }
    detail();
  }
  function detail() {
    const s = ADI.SCN.find(x => x.id === pick.id); const d = $('#scnDetail');
    if (!pick.pos || !s.positions.includes(pick.pos)) pick.pos = s.position;
    const cfg = s.cfg;
    d.innerHTML = `
      <p class="kicker">${esc(LIVRETS[s.livret])}</p>
      <h2>${esc(s.title)}</h2>
      <p class="sub">${esc(s.sub || '')}</p>
      <dl class="cfg"><div><dt>Heure</dt><dd>${s.time.slice(0, 5)}</dd></div><div><dt>Pistes</dt><dd>${cfg.qfu === '25' ? '25R · 25L · FATO 25' : '07L · 07R · FATO 07'}</dd></div><div><dt>ATIS</dt><dd>${esc(cfg.atis)}</dd></div><div><dt>QNH</dt><dd>${cfg.qnh}</dd></div><div><dt>Vent</dt><dd>${String(cfg.wind.dir).padStart(3, '0')}° ${cfg.wind.spd} kt</dd></div><div><dt>Météo</dt><dd>${cfg.met === 'SVFR' ? 'VFR spécial · ' + cfg.vis + ' m · ' + cfg.ceiling + ' ft' : 'VMC'}</dd></div></dl>
      <p class="brief">${esc(s.brief || '')}</p>
      <div class="opt"><span>Ta position</span><div class="seg" id="segPos">${s.positions.map(p => `<button data-v="${p}" class="${p === pick.pos ? 'on' : ''}">${p === 'SOL' ? 'SOL · Bastié Sol' : 'LOC · Bastié Tour'}</button>`).join('')}</div></div>
      <div class="opt"><span>Mode</span><div class="seg" id="segMode"><button data-v="guided" class="${pick.mode === 'guided' ? 'on' : ''}">Guidé</button><button data-v="free" class="${pick.mode === 'free' ? 'on' : ''}">Libre</button><button data-v="auto" class="${pick.mode === 'auto' ? 'on' : ''}">Auto</button></div></div>
      <p class="modehelp">${pick.mode === 'guided' ? 'La situation s’arrête à chaque décision : tu composes ton message, la correction s’affiche avec la règle et la phraséologie de référence.' : pick.mode === 'auto' ? 'Sans compositeur de phraséologie : le simulateur gère la radio et le téléphone à ta place et écrit directement les échanges dans l’onglet Radio. Tu peux suivre la scène, ranger le tableau de strips et masquer la phraséologie pour t’entraîner à l’oral.' : 'Temps réel (pause, ×2, ×4). Tu donnes tes ordres quand tu veux ; le moteur de règles relève tes erreurs, le débriefing les reprend à la fin.'}</p>
      ${pick.mode === 'auto' ? `<label class="tgl home-opt"><input type="checkbox" id="homeMask" ${pick.mask ? 'checked' : ''}> Masquer la phraséologie contrôleur et les collationnements (clic pour révéler, voix coupée sur les collationnements)</label>` : ''}
      <button class="go" id="btnGo">Lancer la situation</button>
      <details class="howto"><summary>Comment jouer</summary>
        <ul>
          <li>Clique un avion (plateforme, IRMA ou strip) pour le sélectionner, puis assemble ton message avec les blocs. L’ordre des blocs compte. <kbd>Entrée</kbd> émet.</li>
          <li>Les pilotes collationnent : écoute-les. Un collationnement faux se corrige par « Négatif » suivi de l’élément exact.</li>
          <li>Onglet Téléphone du compositeur : Approche, Chef de Tour, BNIA, SIV, Costes et coordinations SOL / LOC.</li>
          <li>Range les strips en les glissant dans les zones du tableau (ou coche « Tableau assisté »). Double-clic sur un strip pour écrire dans les cases.</li>
          <li><kbd>Espace</kbd> : pause. <kbd>←</kbd> / <kbd>→</kbd> (ou la barre de lecture) : reculer ou avancer dans le temps. Molette : zoom. Les vues se déplacent à la souris.</li>
        </ul>
      </details>`;
    d.querySelectorAll('#segPos button').forEach(b => b.onclick = () => { pick.pos = b.dataset.v; detail(); });
    d.querySelectorAll('#segMode button').forEach(b => b.onclick = () => { pick.mode = b.dataset.v; detail(); });
    const hm = $('#homeMask'); if (hm) hm.onchange = () => { pick.mask = hm.checked; $('#optMask').checked = pick.mask; };
    $('#btnGo').onclick = () => start(s, pick.pos, pick.mode);
  }

  /* ================= DÉMARRAGE ================= */
  function attachSimEvents(sim) {
    sim.on('radio', onRadio);
    sim.on('phone', onPhone);
    sim.on('issue', onIssue);
    sim.on('note', n => { if (!UI._replaying) addNote(n.text, n.kind, null, null, n.t, true); });
    sim.on('alarm', a => { if (!UI._replaying) showAlarm(a); });
    sim.on('end', () => { if (!UI._replaying) finish(); });
  }
  function start(scn, pos, mode) {
    $('#home').hidden = true; $('#app').hidden = false;
    UI.scn = scn; UI.mode = mode; UI.sel = null; UI.items = []; UI.editIdx = -1; UI.seen = {}; UI.seenCalls = {}; UI.grades = []; UI.hintsUsed = 0; UI.solUsed = 0; UI.ended = false; UI.guidedHold = null; UI.cooldown = 0; UI.unread = { phone: 0, notes: 0 }; UI._replaying = false;
    const sim = UI.sim = new ADI.Sim(scn, { player: pos, mode });
    sim.assistStrips = $('#optAssist').checked;
    UI.group = pos === 'SOL' ? 'sol' : 'loc';
    UI.stepsShown = 0;
    const t0 = sim.t0, tEnd = scn.end ? G.parseT(scn.end) : t0 + 900;
    UI.tl = {
      t0, tEnd, dur: Math.max(1, Math.round(tEnd - t0)),
      totalSteps: Math.max(1, Math.round((tEnd - t0) / STEP)),
      step: 0, maxStep: 0, actions: [], autoRanges: [],
      initAssist: sim.assistStrips,
      scrubbing: false, wasPaused: false, scrubTimer: null
    };
    initTimeline();
    // vues (recréées à chaque lancement)
    ['#field', '#radar'].forEach(s => { $(s).innerHTML = ''; });
    UI.field = new ADI.Views.Field($('#field'), UI); UI.radar = new ADI.Views.Radar($('#radar'), UI);
    requestAnimationFrame(() => { UI.field.preset(pos === 'SOL' ? 'apron' : 'field'); UI.radar.apply(); });
    $('#board').dataset.layout = ''; $('#board').innerHTML = '';
    ['radio', 'phone', 'book', 'notes'].forEach(t => $('#log-' + t).innerHTML = '');
    $('#alarm').hidden = true; $('#modal').hidden = true; $('#stripEdit').hidden = true;
    $('#scnTitle').textContent = scn.title + (mode === 'auto' ? ' · Auto' : '');
    $('#posName').textContent = W.UNIT[pos].fr; $('#posFreq').textContent = W.UNIT[pos].f;
    document.body.dataset.pos = pos;
    document.body.dataset.mode = mode;
    $('#composer').hidden = mode === 'auto';
    $('#lblMask').hidden = mode !== 'auto';
    $('#optMask').checked = !!pick.mask;
    if (window.speechSynthesis) speechSynthesis.cancel();
    updateMask();
    setTab('radio');
    // livret
    const book = $('#log-book');
    book.appendChild(el('div', 'bk-brief', `<b>${esc(scn.title)}</b><p>${esc(scn.brief || '')}</p>`));
    // événements du moteur
    attachSimEvents(sim);
    setSpeed(1); setPaused(false); sim.paused = false; UI.running = true;
    hideBanner();
    if (mode !== 'auto') { renderComposer(); renderPhonePane(); }
    updateMet();
    $('#clock').textContent = sim.hm();
    updateTimeline();
    if (mode === 'guided') showBanner(`<b>Mode guidé</b><p>${esc(scn.brief || '')}</p><p class="muted">La situation s’arrêtera dès qu’une décision te revient.</p>`, [{ l: 'Commencer', primary: true, fn: () => { hideBanner(); } }], true);
    UI.lastFrame = performance.now(); UI.acc = 0;
    if (!UI.loopOn) { UI.loopOn = true; requestAnimationFrame(loop); }
  }

  /* ================= BARRE DE LECTURE & VOYAGE TEMPOREL ================= */
  function inAutoRange(ranges, k) {
    for (let i = 0; i < ranges.length; i++) if (k >= ranges[i].from && k <= ranges[i].to) return true;
    return false;
  }
  function addAutoRange(ranges, from, to) {
    if (from > to) return;
    if (ranges.length && ranges[ranges.length - 1].to >= from - 1) ranges[ranges.length - 1].to = Math.max(ranges[ranges.length - 1].to, to);
    else ranges.push({ from, to });
  }
  function truncateFuture(step) {
    const tl = UI.tl; if (!tl || step >= tl.maxStep) return;
    tl.actions = tl.actions.filter(a => a.step <= step);
    tl.autoRanges = tl.autoRanges.filter(r => r.from <= step).map(r => ({ from: r.from, to: Math.min(r.to, step) }));
    tl.maxStep = step;
  }
  function recordAction(act) {
    const tl = UI.tl; if (!tl || UI._replaying) return null;
    if (tl.step < tl.maxStep) truncateFuture(tl.step);
    const entry = Object.assign({ step: tl.step }, act);
    tl.actions.push(entry);
    return entry;
  }
  function recordStripEdit(cs) {
    const tl = UI.tl, a = UI.sim && UI.sim.get(cs);
    if (!tl || !a || !a.strip || UI._replaying) return;
    if (tl.step < tl.maxStep) truncateFuture(tl.step);
    const st = a.strip;
    const data = { step: tl.step, kind: 'stripEdit', cs, c1: st.c1, c2: st.c2, c3: st.c3, c4: st.c4, coord: JSON.parse(JSON.stringify(st.coord || [])) };
    const last = tl.actions[tl.actions.length - 1];
    if (last && last.kind === 'stripEdit' && last.step === tl.step && last.cs === cs) Object.assign(last, data);
    else tl.actions.push(data);
  }
  function stepOnce(sim, forceAutoPlayer) {
    sim._autoPlayer = !!forceAutoPlayer;
    sim.step(STEP);
    if (UI.mode === 'auto' || forceAutoPlayer) {
      A.run(sim, sim.player);
      if (forceAutoPlayer) {
        for (let i = 0; i < sim.phoneLog.length; i++) {
          const p = sim.phoneLog[i];
          if (p.ask && !p.answered && p.dir === 'in' && p.to === sim.player && sim.t - p.t >= 3) {
            sim.answerAsk(p, p.ask.find(o => o.ok) || p.ask[0], 'auto');
          }
        }
      }
    }
    A.run(sim, sim.other(sim.player));
    sim._autoPlayer = false;
  }
  function applyRecordedAction(sim, act) {
    switch (act.kind) {
      case 'radio': {
        sim.transmit(sim.player, act.cs, JSON.parse(JSON.stringify(act.items)), { full: act.full });
        if (act.grade) UI.grades.push(Object.assign({}, act.grade));
        break;
      }
      case 'phone': {
        const a = act.cs && sim.get(act.cs);
        const data = JSON.parse(JSON.stringify(act.data));
        A.markPhone(sim, a, act.phoneKind, data, act.to);
        sim.phone(sim.player, act.to, act.phoneKind, data, data.txt);
        if (act.expectIdx != null && sim.expect[act.expectIdx]) sim.expect[act.expectIdx].done = true;
        if (act.grade) UI.grades.push(Object.assign({}, act.grade));
        break;
      }
      case 'answerAsk': {
        const e = sim.phoneLog[act.phoneIdx];
        if (e && e.ask && !e.answered && e.ask[act.optIdx]) sim.answerAsk(e, e.ask[act.optIdx], 'player');
        if (act.grade) UI.grades.push(Object.assign({}, act.grade));
        break;
      }
      case 'stripMove': {
        const a = sim.get(act.cs);
        if (a && a.strip) { a.strip.zone = act.zone; a.strip.order = act.order; sim.stripSeq = Math.max(sim.stripSeq, act.order + 1); }
        break;
      }
      case 'stripEdit': {
        const a = sim.get(act.cs);
        if (a && a.strip) { a.strip.c1 = act.c1; a.strip.c2 = act.c2; a.strip.c3 = act.c3; a.strip.c4 = act.c4; a.strip.coord = JSON.parse(JSON.stringify(act.coord || [])); }
        break;
      }
      case 'assist': sim.assistStrips = !!act.on; break;
      case 'alarmAck': sim.glideAlarmOn = false; sim.note('Alarme GLIDE acquittée : préviens le Chef de Tour et les IFR sur l’ILS.', 'info'); break;
      case 'guidedSkip':
        if (act.grade) UI.grades.push(Object.assign({}, act.grade));
        if (act.callKey) UI.seenCalls[act.callKey] = true;
        if (act.seenKey) UI.seen[act.seenKey] = sim.t;
        break;
    }
  }
  function applyActionsAtStep(sim, k) {
    const acts = UI.tl && UI.tl.actions; if (!acts || !acts.length) return;
    for (let i = 0; i < acts.length; i++) if (acts[i].step === k) applyRecordedAction(sim, acts[i]);
  }
  function seekTo(targetStep, opts) {
    opts = opts || {};
    const tl = UI.tl; if (!tl || !UI.sim) return;
    targetStep = Math.max(0, Math.min(tl.totalSteps, Math.round(targetStep)));
    if (window.speechSynthesis) speechSynthesis.cancel();
    hideBanner(); UI.guidedHold = null; $('#stripEdit').hidden = true;
    if (targetStep < tl.totalSteps) { $('#modal').hidden = true; UI.ended = false; }
    if (targetStep === tl.step && !opts.force) { updateTimeline(); return; }

    UI._replaying = true; UI.acc = 0;
    const byStep = {};
    for (let i = 0; i < tl.actions.length; i++) {
      const a = tl.actions[i];
      if (a.step <= targetStep) (byStep[a.step] = byStep[a.step] || []).push(a);
    }

    if (targetStep > tl.step) {
      // Avance dans le temps (historique enregistré ou futur simulé automatiquement)
      if (targetStep > tl.maxStep && UI.mode !== 'auto') addAutoRange(tl.autoRanges, tl.maxStep + 1, targetStep);
      if (targetStep - tl.step > 96) UI.radar.clearHistory();
      const sim = UI.sim;
      for (let k = tl.step + 1; k <= targetStep; k++) {
        const forceAuto = UI.mode !== 'auto' && inAutoRange(tl.autoRanges, k);
        stepOnce(sim, forceAuto);
        if (byStep[k]) byStep[k].forEach(a => applyRecordedAction(sim, a));
        if (targetStep - k <= 96 && (targetStep - k) % 16 === 0) UI.radar.sampleHistory(sim);
      }
      tl.step = targetStep;
      if (targetStep > tl.maxStep) tl.maxStep = targetStep;
    } else {
      // Retour en arrière : rejeu déterministe depuis t0
      const player = UI.sim.player;
      const sim = UI.sim = new ADI.Sim(UI.scn, { player, mode: UI.mode });
      sim.assistStrips = tl.initAssist;
      attachSimEvents(sim);
      UI.grades = []; UI.seen = {}; UI.seenCalls = {}; UI.cooldown = 0;
      UI.radar.clearHistory();
      if (byStep[0]) byStep[0].forEach(a => applyRecordedAction(sim, a));
      for (let k = 1; k <= targetStep; k++) {
        const forceAuto = UI.mode !== 'auto' && inAutoRange(tl.autoRanges, k);
        stepOnce(sim, forceAuto);
        if (byStep[k]) byStep[k].forEach(a => applyRecordedAction(sim, a));
        if (targetStep - k <= 96 && (targetStep - k) % 16 === 0) UI.radar.sampleHistory(sim);
      }
      tl.step = targetStep;
      $('#optAssist').checked = !!sim.assistStrips;
    }

    UI._replaying = false;
    UI.lastProactive = UI.sim.t - 1;
    syncUI();
    if (!opts.preview && UI.mode === 'guided' && !UI.paused && !UI.ended) checkGuidedPending();
  }
  function checkGuidedPending() {
    const sim = UI.sim; if (!sim || UI.guidedHold || UI.ended) return;
    // Question téléphonique en attente
    const ask = sim.phoneLog.find(e => e.ask && !e.answered && e.dir === 'in' && e.to === sim.player);
    if (ask) { holdFor({ why: 'ask', e: ask }); return; }
    // Pilote en attente de réponse
    const a = sim.ac.find(x => !x.gone && x.awaiting && x.awaiting.unit === sim.player && !UI.seenCalls[x.cs + '|' + x.awaiting.t]);
    if (a) {
      UI.seenCalls[a.cs + '|' + a.awaiting.t] = true;
      holdFor({ cs: a.cs, why: 'call', intent: a.awaiting.intent, text: a.lastSay || '', callKey: a.cs + '|' + a.awaiting.t });
    }
  }
  function syncUI() {
    const sim = UI.sim, scn = UI.scn; if (!sim || !scn) return;
    // Radio
    const rLog = $('#log-radio'); rLog.innerHTML = '';
    const rSlice = sim.radio.slice(-400);
    for (let i = 0; i < rSlice.length; i++) renderRadioEntry(rSlice[i], false);
    rLog.scrollTop = 1e9;
    // Téléphone
    const pLog = $('#log-phone'); pLog.innerHTML = '';
    const pSlice = sim.phoneLog.slice(-400);
    for (let i = 0; i < pSlice.length; i++) renderPhoneEntry(pSlice[i], false);
    pLog.scrollTop = 1e9;
    // Livret
    const book = $('#log-book'); book.innerHTML = '';
    book.appendChild(el('div', 'bk-brief', `<b>${esc(scn.title)}</b><p>${esc(scn.brief || '')}</p>`));
    const steps = scn.steps || [];
    UI.stepsShown = 0;
    while (UI.stepsShown < steps.length && sim.t >= G.parseT(steps[UI.stepsShown].t)) {
      const st = steps[UI.stepsShown++];
      book.appendChild(el('div', 'bk-step', `<time>${G.hm(G.parseT(st.t)).slice(0, 5)}</time><p>${esc(st.text)}</p>`));
    }
    book.scrollTop = 1e9;
    // Remarques
    const nLog = $('#log-notes'); nLog.innerHTML = '';
    const merged = sim.notes.map(n => ({ t: n.t, seq: n._seq || 0, text: n.text, kind: n.kind }))
      .concat(sim.issues.filter(i => i.mine).map(i => ({ t: i.t, seq: i._seq || 0, text: i.text, kind: i.sev, rule: i.rule, cs: i.cs })))
      .sort((a, b) => a.t - b.t || a.seq - b.seq);
    for (let i = 0; i < merged.length; i++) addNote(merged[i].text, merged[i].kind, merged[i].rule, merged[i].cs, merged[i].t, false);
    nLog.scrollTop = 1e9;
    // Badges non lus
    UI.unread = { phone: 0, notes: 0 };
    ['#phoneBadge', '#noteBadge'].forEach(s => { const b = $(s); if (b) b.textContent = ''; });
    document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('flash'));
    // Alarme glide
    showAlarm({ kind: 'glide', ok: !sim.glideAlarmOn });
    // Sélection & compositeur
    if (UI.sel && !sim.get(UI.sel)) { UI.sel = null; UI.items = []; UI.editIdx = -1; }
    $('#cHead').dataset.key = ''; $('#cPreview').dataset.k = '';
    if (UI.mode !== 'auto') { renderComposer(); renderPhonePane(); }
    // Vues, strips, météo, barre de lecture
    UI.field.update(sim); UI.radar.update(sim);
    ADI.Strips.render(sim, sim.player, $('#board'), UI);
    updateMet();
    updateMask();
    $('#clock').textContent = sim.hm();
    updateTimeline();
  }
  function initTimeline() {
    const tl = UI.tl; if (!tl) return;
    $('#tlStart').textContent = G.hm(tl.t0).slice(0, 5);
    $('#tlEnd').textContent = G.hm(tl.tEnd).slice(0, 5);
    const rng = $('#tlRange');
    rng.min = 0; rng.max = tl.dur; rng.value = 0;
    const marks = $('#tlMarks'); marks.innerHTML = '';
    (UI.scn.steps || []).forEach(st => {
      const tt = G.parseT(st.t);
      if (tt < tl.t0 || tt > tl.tEnd) return;
      const m = el('div', 'tl-mark');
      m.style.left = ((tt - tl.t0) / tl.dur * 100).toFixed(3) + '%';
      m.dataset.t = tt;
      marks.appendChild(m);
    });
  }
  function updateTimeline(previewSec) {
    const tl = UI.tl; if (!tl) return;
    const sec = previewSec != null ? previewSec : Math.max(0, Math.min(tl.dur, tl.step * STEP));
    const pct = Math.max(0, Math.min(100, sec / tl.dur * 100));
    const rPct = Math.max(0, Math.min(100, (tl.maxStep * STEP) / tl.dur * 100));
    if (previewSec == null) $('#tlRange').value = Math.round(sec);
    $('#tlFill').style.width = pct.toFixed(3) + '%';
    $('#tlReached').style.width = rPct.toFixed(3) + '%';
    const curT = tl.t0 + sec;
    $('#tlMarks').querySelectorAll('.tl-mark').forEach(m => m.classList.toggle('past', +m.dataset.t <= curT));
    $('#btnRw60').disabled = tl.step <= 0;
    $('#btnRw15').disabled = tl.step <= 0;
    $('#btnFw15').disabled = tl.step >= tl.totalSteps;
    $('#btnFw60').disabled = tl.step >= tl.totalSteps;
  }
  function showTlTip(frac, sec) {
    const tl = UI.tl, tip = $('#tlTip'); if (!tl || !tip) return;
    const t = tl.t0 + sec;
    const steps = UI.scn.steps || [];
    let near = null, bd = 20;
    for (let i = 0; i < steps.length; i++) {
      const d = Math.abs(G.parseT(steps[i].t) - t);
      if (d < bd) { bd = d; near = steps[i]; }
    }
    tip.innerHTML = esc(G.hm(t)) + (near ? `<span>${esc(near.text.length > 52 ? near.text.slice(0, 51) + '…' : near.text)}</span>` : '');
    tip.style.left = Math.max(8, Math.min(92, frac * 100)).toFixed(2) + '%';
    tip.hidden = false;
  }
  function jumpBy(deltaSec) {
    const tl = UI.tl; if (!tl || !UI.sim) return;
    if (UI.ended && deltaSec < 0) setPaused(true);
    seekTo(tl.step + Math.round(deltaSec / STEP));
  }

  /* ================= BOUCLE ================= */
  function loop(now) {
    requestAnimationFrame(loop);
    const sim = UI.sim; if (!sim || !UI.running) { UI.lastFrame = now; return; }
    const dt = Math.min(0.3, (now - UI.lastFrame) / 1000); UI.lastFrame = now;
    const scrubbing = !!(UI.tl && UI.tl.scrubbing);
    const halted = UI.paused || UI.guidedHold || UI.bannerModal || scrubbing;
    if (!halted && !UI.ended) {
      UI.acc += dt * UI.speed; let n = 0;
      while (UI.acc >= STEP && n < 60) {
        if (UI.tl && UI.tl.step < UI.tl.maxStep && UI.mode !== 'auto') truncateFuture(UI.tl.step);
        const nextStep = UI.tl.step + 1;
        stepOnce(sim, false);
        UI.tl.step = nextStep;
        if (nextStep > UI.tl.maxStep) UI.tl.maxStep = nextStep;
        if (UI.mode === 'auto') applyActionsAtStep(sim, nextStep);
        tick(); UI.acc -= STEP; n++;
        if (UI.guidedHold || UI.bannerModal || UI.ended) { UI.acc = 0; break; }
      }
    }
    UI.field.update(sim); UI.radar.update(sim);
    if (!scrubbing) {
      $('#clock').textContent = sim.hm();
      updateTimeline();
    }
    document.body.classList.toggle('halted', !!halted);
    if (!UI._lastSlow || now - UI._lastSlow > 350) { UI._lastSlow = now; slowRefresh(); }
  }
  function slowRefresh() {
    if (!UI.dragging) ADI.Strips.render(UI.sim, UI.sim.player, $('#board'), UI);
    if (UI.mode !== 'auto') { renderHead(); renderPreview(); }
    updateMet();
  }
  // vérifications à chaque pas de simulation
  function tick() {
    const sim = UI.sim, scn = UI.scn;
    // étapes du livret
    const steps = scn.steps || [];
    while (UI.stepsShown < steps.length && sim.t >= G.parseT(steps[UI.stepsShown].t)) {
      const st = steps[UI.stepsShown++];
      const d = el('div', 'bk-step new', `<time>${G.hm(G.parseT(st.t)).slice(0, 5)}</time><p>${esc(st.text)}</p>`);
      $('#log-book').appendChild(d); $('#log-book').scrollTop = 1e9;
      flashTab('book');
    }
    // fin de la situation
    if (scn.end && sim.t >= G.parseT(scn.end) && !UI.ended) { finish(); return; }
    if (sim.ac.length && sim.ac.every(a => a.gone) && sim.sched.length === 0 && !UI.ended) { finish(); return; }
    // mode guidé : décisions proactives (transferts, identifications, coordinations…)
    if (UI.mode === 'guided' && !UI.guidedHold && sim.t - UI.lastProactive >= 1) {
      UI.lastProactive = sim.t;
      if (sim.t < UI.cooldown) return;
      const props = A.decide(sim, sim.player).filter(p => !p.soft && (p.prio >= 3 || (p.phone && p.prio >= 2)));
      for (const p of props) {
        const a = p.cs && sim.get(p.cs);
        if (a && a.awaiting && a.awaiting.unit === sim.player) continue; // déjà géré par l'appel du pilote
        const key = (p.cs || '') + '|' + p.why.split(' :')[0] + '|' + (p.phone ? p.phone.kind : p.items.map(i => i.k).join(','));
        if (UI.seen[key]) continue;
        UI.seen[key] = sim.t;
        holdFor({ cs: p.cs, why: 'action', prop: p, seenKey: key });
        return;
      }
    }
  }

  /* ================= RADIO ================= */
  const voice = { q: [] };
  function isMasked() { return UI.mode === 'auto' && $('#optMask').checked; }
  function updateMask() {
    const on = isMasked();
    document.body.classList.toggle('mask-phraseo', on);
    if (on && UI._speakingRb && window.speechSynthesis) speechSynthesis.cancel();
    document.querySelectorAll('.maskable').forEach(x => {
      if (on) x.title = 'Cliquer pour révéler ou masquer';
      else { x.removeAttribute('title'); x.classList.remove('revealed'); }
    });
  }
  function onRadio(e) {
    if (UI._replaying) return;
    renderRadioEntry(e, true);
  }
  function renderRadioEntry(e, live) {
    const sim = UI.sim;
    const mine = e.unit === sim.player;
    const a = sim.get(e.cs);
    const who = e.who === 'PIL' ? (a ? (a.abbrOK ? a.abbr : a.cs) : e.cs) : (e.auto || UI.mode === 'auto' ? (e.unit === 'SOL' ? 'Bastié Sol' : 'Bastié Tour') : 'Toi');
    const isRb = e.who === 'PIL' && e.intent === 'readback';
    const maskable = mine && (e.who === 'ATC' || isRb);
    const isMe = e.who === 'ATC' && mine && (!e.auto || UI.mode === 'auto');
    const d = el('div', 'rl ' + (e.who === 'PIL' ? 'pil' : 'atc') + (mine ? '' : ' other') + (isMe ? ' me' : '') + (isRb ? ' rb' : '') + (maskable ? ' maskable' : ''),
      `<time>${G.hm(e.t)}</time><span class="u">${e.unit}</span><b>${esc(who)}</b><p>${esc(e.text)}</p>`);
    if (maskable && isMasked()) d.title = 'Cliquer pour révéler ou masquer';
    d.onclick = () => {
      if (maskable && isMasked()) d.classList.toggle('revealed');
      if (e.cs) select(e.cs);
    };
    const log = $('#log-radio'); log.appendChild(d); trim(log);
    if (live) {
      log.scrollTop = 1e9;
      if (e.who === 'PIL' && mine && $('#optVoice').checked && !(isMasked() && isRb)) speak(e.text, a ? a.lang : 'fr', isRb);
      // mode guidé : un pilote attend une réponse de ta position
      if (UI.mode === 'guided' && e.who === 'PIL' && mine && e.intent !== 'readback' && a && a.awaiting && a.awaiting.unit === sim.player) {
        const callKey = e.cs + '|' + a.awaiting.t;
        UI.seenCalls[callKey] = true;
        holdFor({ cs: e.cs, why: 'call', intent: e.intent, text: e.text, callKey });
      }
    }
  }
  function speak(text, lang, isRb) {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text.replace(/F-([A-Z]{2})/g, 'F $1'));
    u.lang = lang === 'en' ? 'en-GB' : 'fr-FR'; u.rate = 1.08 * Math.min(1.6, Math.sqrt(UI.speed));
    // uniquement des voix locales : le texte ne doit pas quitter l'appareil (voir confidentialite.html)
    const v = speechSynthesis.getVoices().find(v => v.localService && v.lang && v.lang.toLowerCase().startsWith(u.lang.slice(0, 2)));
    if (!v) { if (!UI._noVoice) { UI._noVoice = true; toast('Aucune voix locale disponible dans ce navigateur : la lecture vocale est désactivée.'); } return; }
    u.voice = v;
    u.onstart = () => { UI._speakingRb = !!isRb; };
    u.onend = u.onerror = () => { UI._speakingRb = false; };
    speechSynthesis.speak(u);
  }
  function trim(log) { while (log.children.length > 400) log.removeChild(log.firstChild); }

  /* ================= TÉLÉPHONE ================= */
  function onPhone(e) {
    if (UI._replaying) return;
    renderPhoneEntry(e, true);
  }
  function renderPhoneEntry(e, live) {
    const sim = UI.sim;
    const maskable = e.dir === 'out' && e.from === sim.player;
    const d = el('div', 'pl ' + e.dir + (e.ask && !e.answered && UI.mode !== 'auto' ? ' ask' : '') + (maskable ? ' maskable' : ''));
    const from = AG.NAMES[e.from] || e.from, to = AG.NAMES[e.to] || e.to;
    d.innerHTML = `<time>${G.hm(e.t)}</time><b>${esc(e.dir === 'in' ? from + ' → ' + to : from + ' → ' + to)}</b><p>${esc(e.text)}</p>`;
    if (maskable) {
      if (isMasked()) d.title = 'Cliquer pour révéler ou masquer';
      d.onclick = () => { if (isMasked()) d.classList.toggle('revealed'); };
    }
    if (e.ask && !e.answered && e.dir === 'in' && e.to === sim.player && UI.mode !== 'auto') {
      const btns = el('div', 'askb');
      e.ask.forEach(o => { const b = el('button', null, esc(o.l)); b.onclick = () => answer(e, o, btns); btns.appendChild(b); });
      d.appendChild(btns); e._btns = btns;
      if (live && UI.mode === 'guided') holdFor({ why: 'ask', e });
    }
    const log = $('#log-phone'); log.appendChild(d); trim(log);
    if (live) {
      log.scrollTop = 1e9;
      if (e.dir === 'in' && e.to === sim.player || e.from === 'CDT') flashTab('phone');
    }
  }
  function answer(e, o, btns) {
    if (e.answered) return;
    const phoneIdx = UI.sim.phoneLog.indexOf(e);
    const optIdx = e.ask ? e.ask.indexOf(o) : 0;
    const grade = UI.mode === 'guided' ? { t: UI.sim.t, ok: !!o.ok, what: 'Téléphone : ' + e.text.slice(0, 60) } : null;
    recordAction({ kind: 'answerAsk', phoneIdx, optIdx, grade });
    UI.sim.answerAsk(e, o, 'player');
    if (btns) btns.remove();
    if (UI.mode === 'guided') {
      const ok = !!o.ok;
      UI.grades.push(grade);
      showFeedback({ ok, title: ok ? 'Réponse conforme' : 'À revoir', lines: ok ? [] : [o.why || 'Ce n’est pas la réponse attendue.'], ref: ok ? null : (e.ask.find(x => x.ok) || {}).say });
    }
  }
  function renderPhonePane() {
    const pane = $('#cPhone'); const sim = UI.sim; if (!sim) return;
    const me = sim.player, other = sim.other(me);
    const dests = [['APP', 'Approche'], ['CDT', 'Chef de Tour'], [other, other === 'SOL' ? 'SOL (coordination)' : 'LOC (coordination)'], ['BNIA', 'BNIA'], ['SIV', 'Bastié Info'], ['COSTES', 'Costes']];
    UI.phoneTo = UI.phoneTo || 'APP';
    if (!dests.some(d => d[0] === UI.phoneTo)) UI.phoneTo = 'APP';
    const kinds = Object.entries(AG.KINDS).filter(([k, K]) => (K.to === 'OTHER' ? other : K.to) === UI.phoneTo);
    UI.phoneKind = kinds.some(([k]) => k === UI.phoneKind) ? UI.phoneKind : (kinds[0] || [])[0];
    const a = UI.sel && sim.get(UI.sel);
    const K = AG.KINDS[UI.phoneKind];
    let txt = '';
    if (K) { try { txt = (!K.need || a) ? K.txt(sim, a, me, { lvl: a && (a.climbFix || a.climbReq), lead: a && (sim.ac.find(o => o !== a && o.kind === 'dep' && o.rules === 'IFR' && !o.gone && (o.ph === 'roll' || o.ph === 'lined' || (o.seq && a.seq && o.seq < a.seq))) || {}).cs }) : '— sélectionne un avion —'; } catch (x) { txt = '— sélectionne un avion —'; } }
    pane.innerHTML = `
      <div class="ph-dest">${dests.map(d => `<button data-to="${d[0]}" class="${d[0] === UI.phoneTo ? 'on' : ''}">${d[1]}</button>`).join('')}</div>
      <div class="ph-kinds">${kinds.map(([k, K]) => `<button data-k="${k}" class="${k === UI.phoneKind ? 'on' : ''}">${esc(K.l)}${K.need ? ' <small>' + esc(a ? (a.abbrOK ? a.abbr : a.cs) : 'avion ?') + '</small>' : ''}</button>`).join('')}</div>
      <textarea id="phTxt" rows="3">${esc(txt)}</textarea>
      <div class="c-actions"><span class="muted">Le texte est modifiable avant l’appel.</span><span class="grow"></span><button class="primary" id="phSend" ${K && (!K.need || a) ? '' : 'disabled'}>Appeler</button></div>`;
    pane.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { UI.phoneTo = b.dataset.to; UI.phoneKind = null; renderPhonePane(); });
    pane.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { UI.phoneKind = b.dataset.k; renderPhonePane(); });
    const sb = $('#phSend'); if (sb) sb.onclick = () => sendPhone();
  }
  function sendPhone() {
    const sim = UI.sim, me = sim.player, k = UI.phoneKind, K = AG.KINDS[k]; if (!K) return;
    const a = UI.sel && sim.get(UI.sel);
    if (K.need && !a) return;
    const to = K.to === 'OTHER' ? sim.other(me) : K.to;
    const data = { cs: a ? a.cs : null, lvl: a && (a.climbFix || a.climbReq), txt: $('#phTxt').value };
    const lead = /derrière ([A-Z0-9]+)|avec ([A-Z0-9]+)/.exec(data.txt); if (lead) data.lead = lead[1] || lead[2];
    if (k === 'coord') { data.start = !!(a && a.ph === 'taxi' && sim.t - (a.times.taxi || 0) < 60 && a.hp && a.hp !== (sim.cfg.qfu === '25' ? 'A2' : 'G2')); }
    const ref = UI.mode === 'guided' ? A.decide(sim, me).find(p => p.phone && (!p.cs || p.cs === data.cs)) : null;
    const expectIdx = ref && ref.expect ? sim.expect.indexOf(ref.expect) : null;
    const rec = recordAction({ kind: 'phone', cs: data.cs, phoneKind: k, to, data: JSON.parse(JSON.stringify(data)), expectIdx: expectIdx >= 0 ? expectIdx : null });
    A.markPhone(sim, a, k, data, to);
    sim.phone(me, to, k, data, data.txt);
    if (UI.mode === 'guided' && UI.guidedHold) {
      const ok = ref ? ref.phone.kind === k : null;
      if (ref && ref.expect) ref.expect.done = true;
      const g = gradePhone(ok, ref, k);
      if (rec) rec.grade = g;
    }
    renderPhonePane();
  }

  /* ================= REMARQUES (moteur de règles) ================= */
  function onIssue(i) {
    if (UI._replaying || !i.mine) return;
    addNote(i.text, i.sev, i.rule, i.cs, i.t, true);
  }
  function addNote(text, kind, rule, cs, t, live) {
    const d = el('div', 'nt ' + (kind || 'info'), `<time>${G.hm(t != null ? t : UI.sim.t)}</time>${rule ? `<span class="rule">${esc(rule)}</span>` : ''}<p>${esc(text)}</p>`);
    if (cs) d.onclick = () => select(cs);
    const log = $('#log-notes'); log.appendChild(d);
    if (live !== false) {
      log.scrollTop = 1e9;
      if (kind === 'err' || kind === 'warn' || kind === 'alarm' || kind === 'cdt') flashTab('notes');
    }
  }
  function flashTab(t) {
    if (UI.tab === t) return;
    UI.unread[t] = (UI.unread[t] || 0) + 1;
    const b = $(t === 'phone' ? '#phoneBadge' : t === 'notes' ? '#noteBadge' : null); if (b) b.textContent = UI.unread[t];
    const tb = document.querySelector(`.tabs [data-tab="${t}"]`); if (tb) tb.classList.add('flash');
  }
  function showAlarm(a) {
    const d = $('#alarm');
    if (a.kind === 'glide' && !a.ok) {
      d.hidden = false;
      d.innerHTML = '<b>ALARME</b> Panne GLIDE 25R <button>Acquitter</button>';
      d.querySelector('button').onclick = () => {
        d.hidden = true;
        UI.sim.glideAlarmOn = false;
        recordAction({ kind: 'alarmAck' });
        UI.sim.note('Alarme GLIDE acquittée : préviens le Chef de Tour et les IFR sur l’ILS.', 'info');
      };
    } else d.hidden = true;
  }
  function updateMet() {
    const c = UI.sim.cfg;
    $('#met').innerHTML = `<span><i>QFU</i>${c.qfu}</span><span><i>ATIS</i>${esc(c.atis)}</span><span><i>QNH</i>${c.qnh}</span><span><i>Vent</i>${String(c.wind.dir).padStart(3, '0')}/${c.wind.spd}</span><span class="${c.met === 'SVFR' ? 'svfr' : ''}"><i>Météo</i>${c.met === 'SVFR' ? 'VFR S ' + c.vis + ' m' : 'VMC'}</span>${c.r4088 ? '<span class="zone">R4088</span>' : ''}${c.wet ? '<span class="zone">Piste mouillée</span>' : ''}${(c.closed || []).length ? '<span class="zone">' + c.closed.join(' ') + ' fermé</span>' : ''}`;
  }

  /* ================= SÉLECTION ================= */
  function select(cs) {
    if (UI.sel !== cs) { UI.items = []; UI.editIdx = -1; }
    UI.sel = cs;
    if (UI.mode !== 'auto') { renderComposer(); renderPhonePane(); }
    ADI.Strips.render(UI.sim, UI.sim.player, $('#board'), UI);
  }
  UI.select = select;
  UI.refreshStrips = () => ADI.Strips.render(UI.sim, UI.sim.player, $('#board'), UI);
  UI.onStripMove = (cs, zone, order) => recordAction({ kind: 'stripMove', cs, zone, order });

  function renderHead() {
    const sim = UI.sim, a = UI.sel && sim.get(UI.sel), h = $('#cHead');
    if (!a) { h.innerHTML = '<p class="muted">Sélectionne un avion ou un véhicule (plateforme, IRMA, strip ou message radio).</p>'; return; }
    const T = a.T, aw = a.awaiting && a.awaiting.unit === sim.player ? AwLabel(a.awaiting.intent) : '';
    const freq = a.freq ? (W.UNIT[a.freq] ? W.UNIT[a.freq].fr : a.freq) : 'pas en contact';
    const route = a.kind === 'dep' ? (a.rules === 'IFR' ? (a.sidGiven || a.sid || '') : (a.route || []).join(' ')) : a.kind === 'tran' ? (a.route || []).join(' ') : a.rules === 'IFR' ? 'ILS/VOR ' + (a.landRwy || '') : (a.entry || '');
    const key = [a.cs, a.ph, freq, aw, a.sq, a.sqAssigned, Math.round(a.alt / 100)].join('|');
    if (h.dataset.key === key) return; h.dataset.key = key;
    h.innerHTML = `<div class="ch-cs"><b>${esc(a.rt)}</b><span>${esc(a.cs)}</span></div>
      <div class="ch-info"><span>${esc(T.fr || a.type)}${a.cat && a.cat !== '-' ? ' · ' + a.cat : ''}</span><span>${a.veh ? 'véhicule' : a.rules}</span><span>${esc(phaseLabel(a))}</span><span class="${a.freq === sim.player ? 'on' : 'off'}">${esc(freq)}</span>${route ? `<span>${esc(route)}</span>` : ''}${a.sqAssigned ? `<span>${a.sq === a.sqAssigned ? 'code ' + a.sq : 'code attribué ' + a.sqAssigned + (a.sq ? ' · affiché ' + a.sq : '')}</span>` : ''}${!a.onGround ? `<span>${Math.round(a.alt)} ft</span>` : ''}</div>
      ${aw ? `<div class="ch-aw">Attend une réponse : ${esc(aw)}</div>` : ''}`;
  }
  function AwLabel(i) { return ADI.Sim.intentLabel(i); }
  function phaseLabel(a) {
    return ({ stand: 'au poste', pushing: 'repoussage', pushed: 'repoussé', taxi: 'roulage', hp: 'point d’attente ' + (a.atHP || ''), lineup: 'alignement', lined: 'aligné', roll: 'décollage', air: 'en vol', pre: 'hors CTR', orbit: 'attente', inb: 'vers ' + (a.clr.limit || ''), circ: a.leg === 'dw' ? 'vent arrière' : a.leg === 'base' ? 'base' : a.leg === 'final' ? 'finale' : 'circuit', final: 'finale', landroll: 'atterrissage', vacating: 'dégagement', vacated: 'piste dégagée', crossing: 'traversée', parked: 'au poste', hover: 'translation', fato: 'sur la FATO', onrwy: 'sur la piste', idle: 'à l’arrêt', tow: 'tractage', held: 'arrêté' }[a.ph]) || a.ph;
  }

  /* ================= COMPOSITEUR ================= */
  const GROUPS = [['base', 'Base'], ['sol', 'Sol'], ['loc', 'Tour'], ['info', 'Info']];
  function renderComposer() {
    const gWrap = $('#cGroups');
    gWrap.innerHTML = GROUPS.map(([g, l]) => `<button data-g="${g}" class="${UI.group === g ? 'on' : ''}">${l}</button>`).join('');
    gWrap.querySelectorAll('button').forEach(b => b.onclick = () => { UI.group = b.dataset.g; renderComposer(); });
    const pal = $('#cPalette'); pal.innerHTML = '';
    Object.entries(P.B).filter(([k, b]) => b.g === UI.group).forEach(([k, b]) => {
      const c = el('button', 'blk', esc(b.l)); c.title = b.p ? 'Paramètres : ' + b.p.join(', ') : '';
      c.onclick = () => addItem(k);
      pal.appendChild(c);
    });
    renderMsg(); renderHead();
  }
  function addItem(k) {
    const a = UI.sel && UI.sim.get(UI.sel);
    const it = Object.assign({ k }, defaults(k, a));
    UI.items.push(it); UI.editIdx = PARAMS(k).length ? UI.items.length - 1 : -1;
    renderMsg();
  }
  function PARAMS(k) {
    const b = P.B[k]; let p = (b.p || []).slice();
    if (k === 'taxiHP' && !p.includes('rwy')) p.push('rwy');
    if (k === 'holdShort' && !p.includes('rwy')) p.push('rwy');
    if (k === 'traffic') p = ['target'];
    return p;
  }
  function defaults(k, a) {
    const sim = UI.sim, q = sim.cfg.qfu, d = {};
    const main = sim.rwyFor('MAIN'), sec = sim.cfg.met === 'SVFR' ? main : sim.rwyFor('SEC'), fato = sim.rwyFor('FATO');
    const others = a ? sim.ac.filter(o => o !== a && !o.gone).sort((x, y) => G.dist(a.pos, x.pos) - G.dist(a.pos, y.pos)) : [];
    PARAMS(k).forEach(p => {
      switch (p) {
        case 'sid': d.sid = a && a.sid || Object.keys(W.SID[q])[0]; break;
        case 'fl': d.fl = a && (a.coordFL || (a.clr && a.clr.fl)) || ''; break;
        case 'code': d.code = ''; break;
        case 'dir': d.dir = q === '25' ? 'E' : 'W'; break;
        case 'rwy': d.rwy = ['lineup', 'lineupWait', 'rwy'].includes(k) ? (a && (a.heli ? fato : a.depRwy || (W.HP[a.atHP] && W.HP[a.atHP].strip === 'SEC' ? sec : a.landRwy || main))) || main : ['joinDW', 'joinBase', 'expect'].includes(k) ? sec : k === 'translate' ? fato : main; break;
        case 'hp': d.hp = a && (a.atHP || a.hp) || (q === '25' ? 'A2' : 'G2'); break;
        case 'stand': d.stand = a && a.stand || ''; break;
        case 'tw': d.tw = []; break;
        case 'dest': d.dest = a && a.dest || 'TWR'; break;
        case 'target': d.target = others[0] ? others[0].cs : ''; break;
        case 'side': d.side = ''; break;
        case 'why': d.why = 'traffic'; break;
        case 'unit': d.unit = sim.player === 'SOL' ? 'LOC' : (a && a.onGround ? 'SOL' : 'APP'); break;
        case 'n': d.n = 1; break;
        case 'pt': d.pt = a && !a.onGround && a.kind !== 'dep' ? (a.ph === 'circ' ? 'finale' : (a.entry === 'W' ? 'WA' : 'EA')) : 'prêt'; break;
        case 'via': d.via = []; break;
        case 'alt': d.alt = 5000; break;
      }
    });
    if (k === 'taxiHP') d.inter = d.hp !== (q === '25' ? 'A2' : 'G2');
    return d;
  }
  function renderMsg() {
    const m = $('#cMsg'); m.innerHTML = '';
    if (!UI.items.length) m.innerHTML = '<span class="muted">Ton message apparaît ici : clique des blocs dans l’ordre où tu les dirais.</span>';
    UI.items.forEach((it, i) => {
      const b = P.B[it.k];
      const c = el('span', 'mi' + (i === UI.editIdx ? ' edit' : ''), `<button class="mv" data-d="-1" title="Avancer">‹</button><span class="lbl">${esc(b.l)}${paramSummary(it)}</span><button class="mv" data-d="1" title="Reculer">›</button><button class="x" title="Retirer">×</button>`);
      c.querySelector('.lbl').onclick = () => { UI.editIdx = PARAMS(it.k).length ? i : -1; renderMsg(); };
      c.querySelectorAll('.mv').forEach(x => x.onclick = () => { const j = i + +x.dataset.d; if (j < 0 || j >= UI.items.length) return; [UI.items[i], UI.items[j]] = [UI.items[j], UI.items[i]]; UI.editIdx = j; renderMsg(); });
      c.querySelector('.x').onclick = () => { UI.items.splice(i, 1); UI.editIdx = -1; renderMsg(); };
      m.appendChild(c);
    });
    renderEdit(); renderPreview();
  }
  function paramSummary(it) {
    const v = [];
    PARAMS(it.k).forEach(p => { const x = it[p]; if (x == null || x === '' || (Array.isArray(x) && !x.length)) return; v.push(Array.isArray(x) ? x.join(' ') : p === 'target' ? (UI.sim.get(x) ? (UI.sim.get(x).abbrOK ? UI.sim.get(x).abbr : x) : x) : x); });
    return v.length ? ` <i>${esc(v.join(' · '))}</i>` : '';
  }
  function renderEdit() {
    const box = $('#cEdit'); const it = UI.items[UI.editIdx];
    if (!it) { box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    const sim = UI.sim, q = sim.cfg.qfu, a = UI.sel && sim.get(UI.sel);
    const rows = [];
    const opt = (name, list, cur, multi) => `<div class="pr"><label>${name}</label><div class="chips" data-p="${multi ? 'm:' : ''}${name}">${list.map(([v, l]) => `<button data-v="${esc(v)}" class="${(multi ? (cur || []).includes(v) : String(cur) === String(v)) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>`;
    const rwys = [sim.rwyFor('MAIN'), sim.rwyFor('SEC'), sim.rwyFor('FATO'), q === '25' ? '07L' : '25R', q === '25' ? '07R' : '25L'].map(r => [r, r]);
    PARAMS(it.k).forEach(p => {
      switch (p) {
        case 'sid': rows.push(opt('sid', Object.keys(W.SID[q]).concat(Object.keys(W.SID[q === '25' ? '07' : '25'])).map(s => [s, s]), it.sid)); break;
        case 'rwy': rows.push(opt('rwy', rwys, it.rwy)); break;
        case 'hp': rows.push(opt('hp', ['A2', 'B2', 'C2', 'D2', 'E2', 'F2', 'G2', 'A3', 'B3', 'D3'].map(x => [x, x]), it.hp)); break;
        case 'dir': rows.push(opt('dir', [['E', 'face à l’est'], ['W', 'face à l’ouest']], it.dir)); break;
        case 'side': rows.push(opt('side', [['', '—'], ['L', 'de votre gauche'], ['R', 'de votre droite']], it.side)); break;
        case 'why': rows.push(opt('why', [['traffic', 'trafic'], ['wake', 'turbulence de sillage'], ['ifr', 'trafic IFR'], ['occupied', 'piste occupée'], ['parallel', 'départ piste parallèle']], it.why)); break;
        case 'unit': rows.push(opt('unit', [['SOL', 'Sol 121.830'], ['LOC', 'Tour 120.455'], ['APP', 'Approche 136.080'], ['SIV', 'Info 135.205']], it.unit)); break;
        case 'n': rows.push(opt('n', [1, 2, 3, 4, 5].map(x => [x, 'n° ' + x]), it.n)); break;
        case 'pt': rows.push(opt('pt', [['vent arrière', 'vent arrière'], ['base', 'base'], ['finale', 'finale'], ['4NM', '4 NM finale'], ['ouverture', 'ouverture'], ['avant SA', 'avant SA'], ['en vue', 'en vue'], ['piste dégagée', 'piste dégagée'], ['prêt', 'prêt'], ['W', 'W'], ['WA', 'WA'], ['EA', 'EA'], ['E', 'E'], ['SA', 'SA']], it.pt)); break;
        case 'via': rows.push(opt('via', ['W', 'WA', 'SA', 'EA', 'E'].map(x => [x, x]), it.via, true)); break;
        case 'tw': rows.push(opt('tw', ['C1', 'D1', 'E1', 'F1', 'J', 'A2', 'B2', 'C2', 'D2', 'E2', 'F2', 'G2'].map(x => [x, x]), it.tw, true)); break;
        case 'dest': rows.push(opt('dest', [['TWR', 'Tour'], ['GLIDE', 'Glide'], ['FOX', 'aire Fox'], ['SSLIA', 'SSLIA'], ['A2', 'P.A. A2'], ['B2', 'B2'], ['D2', 'D2'], ['G2', 'G2'], ['C1', 'taxiway C1'], ['D1', 'D1'], ['E1', 'E1']], it.dest)); break;
        case 'stand': rows.push(opt('stand', Object.keys(W.STANDS).filter(s => !/^S\d/.test(s)).map(x => [x, x]), it.stand)); break;
        case 'target': rows.push(opt('target', sim.ac.filter(o => !o.gone && o !== a && (o.called || o.onGround || o.freq || o.tx)).map(o => [o.cs, (o.abbrOK ? o.abbr : o.cs) + ' · ' + (o.T.fr || o.type)]), it.target)); break;
        case 'code': {
          const sugg = [['SOL', W.SQUAWK.SOL], ['LOC', W.SQUAWK.LOC], ['Hélico', W.SQUAWK.HELO]].map(([l, r]) => { for (let c = r[0]; c <= r[1]; c++) if (!sim.squawksUsed[c] || sim.squawksUsed[c] === (a && a.cs)) return [String(c), l + ' ' + c]; return null; }).filter(Boolean);
          if (a && a.squawk) sugg.unshift([String(a.squawk), 'STPV ' + a.squawk]);
          rows.push(`<div class="pr"><label>code</label><input data-in="code" value="${esc(it.code || '')}" inputmode="numeric" maxlength="4" placeholder="7010"><div class="chips" data-p="code">${sugg.map(([v, l]) => `<button data-v="${v}" class="${it.code === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>`); break;
        }
        case 'fl': rows.push(`<div class="pr"><label>${it.k === 'flBelowTA' ? 'FL demandé' : 'niveau'}</label><input data-in="fl" value="${esc(it.fl || '')}" inputmode="numeric" maxlength="3" placeholder="80"></div>`); break;
        case 'alt': rows.push(`<div class="pr"><label>altitude</label><input data-in="alt" value="${esc(it.alt || '')}" inputmode="numeric" maxlength="5"></div>`); break;
      }
    });
    if (it.k === 'taxiHP') rows.push(`<div class="pr"><label>forme</label><div class="chips" data-p="inter"><button data-v="1" class="${it.inter ? 'on' : ''}">« …, intersection X »</button><button data-v="0" class="${!it.inter ? 'on' : ''}">« point d’attente X »</button></div></div>`);
    box.innerHTML = rows.join('') + '<div class="pr end"><button class="ghost" id="edOk">OK</button></div>';
    box.querySelectorAll('.chips').forEach(ch => ch.querySelectorAll('button').forEach(b => b.onclick = () => {
      let p = ch.dataset.p; const multi = p.startsWith('m:'); if (multi) p = p.slice(2);
      let v = b.dataset.v;
      if (p === 'n') v = +v; if (p === 'inter') v = v === '1';
      if (multi) { const arr = it[p] = (it[p] || []).slice(); const j = arr.indexOf(v); if (j >= 0) arr.splice(j, 1); else arr.push(v); }
      else { it[p] = v; if (p === 'code') { const inp = box.querySelector('[data-in="code"]'); if (inp) inp.value = v; } }
      if (it.k === 'taxiHP' && p === 'hp') it.inter = v !== (q === '25' ? 'A2' : 'G2');
      renderMsg();
    }));
    box.querySelectorAll('[data-in]').forEach(inp => { inp.oninput = () => { const p = inp.dataset.in; it[p] = p === 'fl' || p === 'alt' ? (inp.value.replace(/\D/g, '') ? +inp.value.replace(/\D/g, '') : '') : inp.value.replace(/\D/g, ''); renderPreview(); const s = $('#cMsg .mi.edit i'); if (s) s.textContent = paramSummary(it).replace(/<\/?i>/g, '').trim(); }; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); UI.editIdx = -1; renderMsg(); } }; });
    $('#edOk').onclick = () => { UI.editIdx = -1; renderMsg(); };
  }
  function renderPreview() {
    const pv = $('#cPreview'); const sim = UI.sim; if (!sim) return;
    const a = UI.sel && sim.get(UI.sel);
    if (!a || !UI.items.length) { pv.innerHTML = ''; return; }
    let txt = ''; try { txt = P.render(sim, sim.player, a, UI.items, { full: $('#optFull').checked }); } catch (x) { txt = '…'; }
    const ord = P.orderIssues(UI.items);
    const k = txt + ord.join();
    if (pv.dataset.k === k) return; pv.dataset.k = k;
    pv.innerHTML = `<p>« ${esc(txt)} »</p>${ord.length ? `<p class="warn">${esc(ord[0])}</p>` : ''}`;
  }
  function send() {
    const sim = UI.sim, a = UI.sel && sim.get(UI.sel);
    if (!a || !UI.items.length) return;
    // les paramètres obligatoires
    const miss = UI.items.find(it => PARAMS(it.k).some(p => ['code', 'fl', 'sid', 'stand'].includes(p) && (it[p] == null || it[p] === '')));
    if (miss) { UI.editIdx = UI.items.indexOf(miss); renderMsg(); return; }
    const items = JSON.parse(JSON.stringify(UI.items.map(it => { const c = Object.assign({}, it); if (c.fl !== undefined) c.fl = +c.fl; if (c.k === 'traffic') delete c.txt; return c; })));
    const full = $('#optFull').checked;
    const ref = A.decide(sim, sim.player).find(p => p.cs === a.cs && p.items);
    const rec = recordAction({ kind: 'radio', cs: a.cs, items: JSON.parse(JSON.stringify(items)), full });
    const before = sim.issues.length;
    sim.transmit(sim.player, a.cs, items, { full });
    const iss = sim.issues.slice(before).filter(i => i.mine && i.cs === a.cs);
    UI.items = []; UI.editIdx = -1; renderMsg();
    if (UI.mode === 'guided' && UI.guidedHold) {
      const g = gradeRadio(a, items, ref, iss);
      if (rec) rec.grade = g;
    }
  }

  /* ================= MODE GUIDÉ ================= */
  function holdFor(h) {
    if (UI.ended) return;
    UI.guidedHold = h;
    const sim = UI.sim;
    if (h.cs) select(h.cs);
    let html = '';
    if (h.why === 'call') { const a = sim.get(h.cs); html = `<b>À toi</b><p>${esc(a ? a.rt : h.cs)} t’appelle : <q>${esc(h.text)}</q></p>`; }
    else if (h.why === 'ask') html = `<b>Au téléphone</b><p>${esc(AG.NAMES[h.e.from] || h.e.from)} : <q>${esc(h.e.text)}</q></p><p class="muted">Réponds avec les boutons de l’onglet Téléphone.</p>`;
    else { const a = h.cs && sim.get(h.cs); html = `<b>Une action t’attend</b><p>${a ? 'Concerne ' + esc(a.rt) + '. ' : ''}La situation demande une initiative de ta part (message radio ou téléphone).</p>`; }
    if (h.why === 'ask') { setTab('phone'); }
    const btns = [{ l: 'Indice', fn: hint }, { l: 'Voir la réponse', fn: solution }, { l: 'Laisser passer', fn: () => { const g = { t: sim.t, ok: false, skipped: true, what: h.why === 'call' ? 'Appel de ' + h.cs + ' laissé sans réponse' : 'Action non faite' }; UI.grades.push(g); recordAction({ kind: 'guidedSkip', grade: g, callKey: h.callKey || null, seenKey: h.seenKey || null }); release(); } }];
    showBanner(html, btns);
  }
  function release() { UI.guidedHold = null; UI.cooldown = UI.sim.t + 3; hideBanner(); }
  function refFor() {
    const sim = UI.sim, h = UI.guidedHold;
    const props = A.decide(sim, sim.player);
    if (h && h.prop) return props.find(p => p.why === h.prop.why && p.cs === h.prop.cs) || h.prop;
    if (h && h.cs) return props.find(p => p.cs === h.cs) || props[0];
    return props.find(p => UI.sel && p.cs === UI.sel) || props[0];
  }
  function hint() {
    const p = refFor(); UI.hintsUsed++;
    const t = p ? (p.why + (p.phone ? ' (téléphone : ' + AG.KINDS[p.phone.kind].l + ')' : '')) : 'Rien d’urgent pour l’instant : surveille et tiens ton tableau.';
    toast('Indice : ' + t);
  }
  function solution() {
    const p = refFor(); UI.solUsed++;
    if (!p) { toast('Pas d’action de référence pour l’instant.'); return; }
    if (p.phone) { const K = AG.KINDS[p.phone.kind]; const a = p.cs && UI.sim.get(p.cs); let t = ''; try { t = K.txt(UI.sim, a, UI.sim.player, p.phone.data); } catch (x) { } toast(`Téléphone (${AG.NAMES[K.to === 'OTHER' ? UI.sim.other(UI.sim.player) : K.to] || K.to}) : « ${t} »`, 9000); return; }
    const a = UI.sim.get(p.cs);
    // pré-remplit le compositeur avec la réponse de référence
    select(p.cs); UI.items = JSON.parse(JSON.stringify(p.items)); UI.editIdx = -1; renderMsg();
    toast('Référence : « ' + P.render(UI.sim, UI.sim.player, a, p.items, { full: p.full }) + ' »', 9000);
  }
  function gradeRadio(a, items, ref, iss) {
    const sim = UI.sim;
    const errs = iss.filter(i => i.sev === 'err'), warns = iss.filter(i => i.sev === 'warn');
    const lines = [];
    let ok = !errs.length;
    if (ref && ref.items) {
      const COS = ['station', 'hello', 'goodbye', 'roger', 'breakbreak'];
      const want = ref.items.filter(i => !COS.includes(i.k)), got = items.filter(i => !COS.includes(i.k));
      const missing = want.filter(w => !got.some(g => g.k === w.k));
      const extra = got.filter(g => !want.some(w => w.k === g.k));
      missing.forEach(m => lines.push('Manque : ' + P.B[m.k].l + (m.target ? ' (' + m.target + ')' : '')));
      if (missing.length) ok = false;
      // paramètres décisifs
      want.forEach(w => { const g = got.find(x => x.k === w.k); if (!g) return; ['hp', 'rwy', 'sid', 'dest', 'unit', 'pt', 'stand', 'target', 'dir'].forEach(p => { if (w[p] != null && g[p] != null && String(w[p]) !== String(g[p])) { lines.push(`${P.B[w.k].l} : « ${g[p]} » au lieu de « ${w[p]} »`); ok = false; } }); if (w.fl != null && g.fl != null && +w.fl !== +g.fl) { lines.push(`Niveau ${g.fl} au lieu de ${w.fl}`); ok = false; } });
      extra.filter(x => !['identified', 'traffic', 'callback', 'standby', 'correct', 'qnh', 'wind', 'report', 'reason', 'via', 'expect', 'number', 'listen', 'wake'].includes(x.k)).forEach(x => lines.push('En plus : ' + P.B[x.k].l));
    } else lines.push('Pas de message de référence pour cet avion à cet instant.');
    errs.concat(warns).forEach(i => lines.push((i.sev === 'err' ? '✗ ' : '! ') + i.text + (i.rule ? ' [' + i.rule + ']' : '')));
    const g = { t: sim.t, ok, cs: a.cs, what: ref ? ref.why : 'Message à ' + a.cs };
    UI.grades.push(g);
    showFeedback({ ok, title: ok ? (warns.length ? 'Conforme, avec remarques' : 'Conforme') : 'À revoir', lines, ref: ref && ref.items ? P.render(sim, sim.player, a, ref.items, { full: ref.full }) : null, why: ref ? ref.why : '' });
    return g;
  }
  function gradePhone(ok, ref, k) {
    const g = { t: UI.sim.t, ok: ok !== false, what: 'Téléphone : ' + AG.KINDS[k].l };
    UI.grades.push(g);
    if (ok === null) { showFeedback({ ok: true, title: 'Appel passé', lines: ['Pas d’appel de référence à cet instant.'] }); return g; }
    showFeedback({ ok, title: ok ? 'Bon appel' : 'À revoir', lines: ok ? [] : ['Appel attendu : ' + AG.KINDS[ref.phone.kind].l + ' — ' + ref.why] });
    return g;
  }
  function showFeedback(f) {
    const html = `<b class="${f.ok ? 'ok' : 'ko'}">${esc(f.title)}</b>${f.why ? `<p class="muted">${esc(f.why)}</p>` : ''}${f.lines && f.lines.length ? '<ul>' + f.lines.map(l => `<li>${esc(l)}</li>`).join('') + '</ul>' : ''}${f.ref && !f.ok ? `<p class="ref">Référence : « ${esc(f.ref)} »</p>` : ''}`;
    showBanner(html, [{ l: 'Continuer', primary: true, fn: release }]);
  }

  /* ================= BANDEAU, TOAST, MODALE ================= */
  function showBanner(html, btns, modal) {
    const b = $('#banner'); b.hidden = false; b.innerHTML = `<div class="bn-body">${html}</div><div class="bn-btns"></div>`;
    const w = b.querySelector('.bn-btns');
    (btns || []).forEach(x => { const k = el('button', x.primary ? 'primary' : 'ghost', esc(x.l)); k.onclick = x.fn; w.appendChild(k); });
    UI.bannerModal = !!modal;
  }
  function hideBanner() { $('#banner').hidden = true; UI.bannerModal = false; }
  function toast(t, ms) {
    let d = $('.toast'); if (!d) { d = el('div', 'toast'); document.body.appendChild(d); }
    d.textContent = t; d.classList.add('on'); clearTimeout(UI._toast); UI._toast = setTimeout(() => d.classList.remove('on'), ms || 6000);
  }

  /* ================= FIN ET DÉBRIEFING ================= */
  function finish() {
    if (UI.ended) return; UI.ended = true;
    const sim = UI.sim, scn = UI.scn;
    const mine = sim.issues.filter(i => i.mine);
    const errs = mine.filter(i => i.sev === 'err'), warns = mine.filter(i => i.sev === 'warn');
    const byRule = {}; mine.forEach(i => { const k = i.rule || 'Autre'; (byRule[k] = byRule[k] || []).push(i); });
    const sent = sim.radio.filter(e => e.who === 'ATC' && !e.auto).length;
    const calls = sim.phoneLog.filter(e => e.from === sim.player && e.dir === 'out').length;
    const g = UI.grades, gok = g.filter(x => x.ok).length;
    const m = $('#modal'); m.hidden = false;
    m.innerHTML = `<div class="dlg">
      <p class="kicker">Débriefing · ${esc(scn.title)}</p>
      <h2>${errs.length ? errs.length + ' erreur' + (errs.length > 1 ? 's' : '') : 'Aucune erreur relevée'}${warns.length ? ', ' + warns.length + ' remarque' + (warns.length > 1 ? 's' : '') : ''}</h2>
      <dl class="stats"><div><dt>Durée</dt><dd>${Math.round((sim.t - sim.t0) / 60)} min</dd></div><div><dt>Messages émis</dt><dd>${sent}</dd></div><div><dt>Appels téléphoniques</dt><dd>${calls}</dd></div>${UI.mode === 'guided' ? `<div><dt>Décisions conformes</dt><dd>${gok} / ${g.length}</dd></div><div><dt>Indices · solutions</dt><dd>${UI.hintsUsed} · ${UI.solUsed}</dd></div>` : ''}</dl>
      ${Object.keys(byRule).length ? '<h3>Par règle</h3><div class="rules">' + Object.entries(byRule).sort((x, y) => y[1].length - x[1].length).map(([r, l]) => `<details><summary><b>${esc(r)}</b> <span>${l.length}</span></summary><ul>${l.map(i => `<li class="${i.sev}"><time>${G.hm(i.t).slice(0, 5)}</time> ${esc(i.text)}</li>`).join('')}</ul></details>`).join('') + '</div>' : ''}
      ${UI.mode === 'guided' && g.some(x => !x.ok) ? '<h3>Décisions à revoir</h3><ul class="gl">' + g.filter(x => !x.ok).map(x => `<li><time>${G.hm(x.t).slice(0, 5)}</time> ${esc(x.what || '')}</li>`).join('') + '</ul>' : ''}
      ${scn.debrief ? `<h3>À retenir</h3><p>${esc(scn.debrief)}</p>` : ''}
      <div class="dlg-btns"><button class="ghost" id="dbClose">Revoir la scène</button><button class="ghost" id="dbHome">Autre situation</button><button class="primary" id="dbAgain">Rejouer</button></div>
    </div>`;
    $('#dbAgain').onclick = () => { m.hidden = true; start(scn, sim.player, UI.mode); };
    $('#dbHome').onclick = () => { m.hidden = true; home(); };
    $('#dbClose').onclick = () => { m.hidden = true; };
  }

  /* ================= ÉDITION DE STRIP ================= */
  function editStrip(cs, x, y) {
    const a = UI.sim.get(cs); if (!a) return;
    const st = a.strip, box = $('#stripEdit'); box.hidden = false;
    box.style.left = Math.min(window.innerWidth - 330, x) + 'px'; box.style.top = Math.min(window.innerHeight - 300, y) + 'px';
    box.innerHTML = `<b>${esc(a.cs)}</b>
      <div class="se-grid"><label>Case 1<input data-c="c1" value="${esc(st.c1)}" placeholder="heure prévue…"></label><label>Case 2 (piste)<input data-c="c2" value="${esc(st.c2)}"></label><label>Case 3 (décollage / atterrissage)<input data-c="c3" value="${esc(st.c3)}"></label><label>Case 4 (dernier contact)<input data-c="c4" value="${esc(st.c4)}"></label></div>
      <label class="se-coord">Coordination<input id="seCoord" placeholder="ex. FL80, DJL, BNIA, API, App à vue…"></label>
      <div class="se-list">${(st.coord || []).map((c, i) => `<span data-i="${i}" class="${c.u ? 'u' : ''} ${c.x ? 'x' : ''}">${esc(c.t)} <button data-a="u" title="Souligner (accepté)">_</button><button data-a="x" title="Rayer">—</button></span>`).join('')}</div>
      <div class="c-actions"><span class="grow"></span><button class="primary" id="seOk">Fermer</button></div>`;
    box.querySelectorAll('[data-c]').forEach(inp => inp.oninput = () => { st[inp.dataset.c] = inp.value; recordStripEdit(cs); });
    $('#seCoord').onkeydown = e => { if (e.key === 'Enter' && e.target.value.trim()) { st.coord.push({ t: e.target.value.trim() }); recordStripEdit(cs); editStrip(cs, x, y); } };
    box.querySelectorAll('.se-list span').forEach(s => s.querySelectorAll('button').forEach(b => b.onclick = () => { const c = st.coord[+s.dataset.i]; c[b.dataset.a] = !c[b.dataset.a]; recordStripEdit(cs); editStrip(cs, x, y); }));
    $('#seOk').onclick = () => { box.hidden = true; UI.refreshStrips(); };
  }

  /* ================= COMMANDES ================= */
  function setSpeed(s) { UI.speed = s; document.querySelectorAll('.speed [data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === s)); }
  function setPaused(p) { UI.paused = !!p; $('#btnPause').classList.toggle('on', UI.paused); $('#btnPause').textContent = UI.paused ? '▶' : '❚❚'; }
  function togglePause() { setPaused(!UI.paused); }
  function setTab(t) {
    UI.tab = t;
    document.querySelectorAll('.tabs [data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === t); if (b.dataset.tab === t) b.classList.remove('flash'); });
    ['radio', 'phone', 'book', 'notes'].forEach(x => $('#log-' + x).hidden = x !== t);
    UI.unread[t] = 0; const bd = $(t === 'phone' ? '#phoneBadge' : t === 'notes' ? '#noteBadge' : null); if (bd) bd.textContent = '';
  }
  function bind() {
    $('#btnHome').onclick = () => home();
    $('#btnPause').onclick = togglePause;
    document.querySelectorAll('.speed [data-speed]').forEach(b => b.onclick = () => setSpeed(+b.dataset.speed));
    document.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => UI.field.preset(b.dataset.preset));
    document.querySelectorAll('.tabs [data-tab]').forEach(b => b.onclick = () => setTab(b.dataset.tab));
    document.querySelectorAll('.c-tabs [data-ctab]').forEach(b => b.onclick = () => {
      document.querySelectorAll('.c-tabs [data-ctab]').forEach(x => x.classList.toggle('on', x === b));
      $('#cRadio').hidden = b.dataset.ctab !== 'radio'; $('#cPhone').hidden = b.dataset.ctab !== 'phone';
      if (b.dataset.ctab === 'phone') renderPhonePane();
    });
    $('#btnSend').onclick = send;
    $('#btnClear').onclick = () => { UI.items = []; UI.editIdx = -1; renderMsg(); };
    $('#btnHint').onclick = hint; $('#btnSol').onclick = solution;
    $('#btnEnd').onclick = () => finish();
    $('#optFull').onchange = () => { $('#cPreview').dataset.k = ''; renderPreview(); };
    $('#optAssist').onchange = () => { if (UI.sim) { UI.sim.assistStrips = $('#optAssist').checked; recordAction({ kind: 'assist', on: UI.sim.assistStrips }); } };
    $('#optMask').onchange = () => { pick.mask = $('#optMask').checked; updateMask(); };
    // barre de lecture
    $('#btnRw60').onclick = () => jumpBy(-60);
    $('#btnRw15').onclick = () => jumpBy(-15);
    $('#btnFw15').onclick = () => jumpBy(15);
    $('#btnFw60').onclick = () => jumpBy(60);
    const tlTrack = $('#tlTrack'), tlRange = $('#tlRange'), tlTip = $('#tlTip');
    tlTrack.addEventListener('pointermove', e => {
      const tl = UI.tl; if (!tl) return;
      const r = tlTrack.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
      const sec = tl.scrubbing ? +tlRange.value : Math.round(frac * tl.dur);
      showTlTip(tl.scrubbing ? sec / tl.dur : frac, sec);
    });
    tlTrack.addEventListener('pointerleave', () => { if (!UI.tl || !UI.tl.scrubbing) tlTip.hidden = true; });
    tlRange.addEventListener('pointerdown', () => {
      const tl = UI.tl; if (!tl) return;
      tl.scrubbing = true;
      tl.wasPaused = UI.ended ? true : UI.paused;
    });
    tlRange.addEventListener('input', () => {
      const tl = UI.tl; if (!tl) return;
      if (!tl.scrubbing) { tl.scrubbing = true; tl.wasPaused = UI.ended ? true : UI.paused; }
      const sec = +tlRange.value;
      updateTimeline(sec);
      $('#clock').textContent = G.hm(tl.t0 + sec);
      showTlTip(sec / tl.dur, sec);
      clearTimeout(tl.scrubTimer);
      tl.scrubTimer = setTimeout(() => {
        if (UI.tl === tl && tl.scrubbing) seekTo(Math.round(sec / STEP), { preview: true });
      }, 120);
    });
    const finishScrub = () => {
      const tl = UI.tl; if (!tl || !tl.scrubbing) return;
      clearTimeout(tl.scrubTimer); tl.scrubTimer = null;
      const sec = +tlRange.value;
      const wasEnded = UI.ended;
      tl.scrubbing = false;
      tlTip.hidden = true;
      setPaused(wasEnded && sec < tl.dur ? true : tl.wasPaused);
      seekTo(Math.round(sec / STEP));
    };
    tlRange.addEventListener('change', finishScrub);
    window.addEventListener('pointerup', finishScrub);
    const board = $('#board');
    board.addEventListener('dragstart', () => UI.dragging = true);
    board.addEventListener('dragend', () => { UI.dragging = false; });
    board.addEventListener('drop', () => { UI.dragging = false; });
    board.addEventListener('dblclick', e => { const s = e.target.closest('.strip'); if (s) editStrip(s.dataset.cs, e.clientX + 8, e.clientY - 40); });
    document.addEventListener('keydown', e => {
      if ($('#app').hidden) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === ' ') { e.preventDefault(); togglePause(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); jumpBy(e.shiftKey ? -60 : -15); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); jumpBy(e.shiftKey ? 60 : 15); }
      else if (e.key === 'Enter' && UI.mode !== 'auto') { e.preventDefault(); if (!UI.items.length && !$('#banner').hidden && $('#banner .primary')) $('#banner .primary').click(); else send(); }
      else if (e.key === 'Escape') { if (UI.mode !== 'auto') { UI.items = []; UI.editIdx = -1; renderMsg(); } $('#stripEdit').hidden = true; }
      else if (e.key === 'Backspace' && UI.mode !== 'auto') { UI.items.pop(); UI.editIdx = -1; renderMsg(); }
    });
    window.addEventListener('resize', () => { if (UI.field) { UI.field.apply(); UI.radar.apply(); } });
    if (window.speechSynthesis) speechSynthesis.getVoices();
  }

  bind();
  home();
})();

/* Banc de test sans navigateur : joue chaque situation jusqu'à sa fin, l'automate tenant les deux positions.
   node tools/run-scenarios.js            → toutes les situations, toutes les positions
   node tools/run-scenarios.js L3-1 -v    → une situation, avec la radio, le téléphone et les remarques
   Attendu : « fails 0 » et, hors "warn:strip" (le banc ne range pas les strips du joueur), très peu de remarques. */
const path = require('path');
const dir = path.join(__dirname, '..', 'js');
global.window = globalThis; globalThis.ADI = {};
for (const f of ['world', 'geo', 'phrase', 'sim', 'rules', 'agents', 'auto', 'strips', 'scenarios']) require(path.join(dir, f + '.js'));
const only = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null;
const verbose = process.argv.includes('-v');
const G = ADI.Geo;
let fails = 0;
for (const scn of ADI.SCN) {
  if (only && scn.id !== only) continue;
  for (const pos of scn.positions) {
    let sim;
    try { sim = new ADI.Sim(scn, { player: pos, mode: 'free' }); } catch (e) { console.log('CTOR FAIL', scn.id, pos, e.stack.split('\n').slice(0, 3).join(' | ')); fails++; continue; }
    const end = G.parseT(scn.end) + 120;
    // les questions téléphoniques posées à la position « joueur » reçoivent la bonne réponse
    sim.on('phone', e => { if (e.ask && e.dir === 'in' && e.to === sim.player) sim.after(3, () => sim.answerAsk(e, e.ask.find(x => x.ok) || e.ask[0], 'test')); });
    const log = [];
    if (verbose) { sim.on('radio', e => log.push(`${G.hm(e.t)} ${e.unit} ${e.who === 'ATC' ? '>>' : '<<'} ${e.text}`)); sim.on('phone', e => log.push(`${G.hm(e.t)} TEL ${e.from}->${e.to}: ${e.text}`)); }
    let err = null;
    try { while (sim.t < end) { sim.step(0.25); ADI.Auto.run(sim, 'SOL'); ADI.Auto.run(sim, 'LOC'); } } catch (e) { err = e; }
    const st = sim.ac.map(a => `${a.cs}:${a.ph}${a.gone ? '(gone)' : ''}${a.awaiting ? '[AW ' + a.awaiting.intent + ']' : ''}`).join(' ');
    const iss = {}; sim.issues.forEach(i => { const k = i.sev + ':' + i.code; iss[k] = (iss[k] || 0) + 1; });
    console.log(`${err ? '!! ' : '   '}${scn.id} [${pos}] t=${G.hm(sim.t)} radio=${sim.radio.length} | ${st}`);
    if (Object.keys(iss).length) console.log('      issues:', JSON.stringify(iss));
    if (err) { fails++; console.log('      ERROR', err.stack.split('\n').slice(0, 4).join(' | ')); }
    if (verbose) { console.log(log.join('\n')); sim.issues.forEach(i => console.log('   ISSUE', G.hm(i.t), i.sev, i.code, i.unit, i.text)); }
  }
}
console.log('fails', fails);

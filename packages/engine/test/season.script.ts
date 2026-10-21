import { createWorld, mundoSintetico, simularDias, toISO, groupStandings } from '../src/index';
const t0 = performance.now();
const w = createWorld(mundoSintetico(7));
console.log('criado em', ((performance.now() - t0) / 1000).toFixed(1), 's | jogadores', Object.keys(w.players).length, '| clubes', Object.keys(w.clubs).length, '| comps', Object.keys(w.comps).length, '| jogos', Object.keys(w.fixtures).length);
const dias = Number(process.argv[2] ?? 365);
const t1 = performance.now();
for (let i = 0; i < dias; i++) {
  simularDias(w, 1);
  if (i % 60 === 0) console.log(toISO(w.dia), 'jogos', Object.values(w.fixtures).filter((f) => f.res).length, 'ofertas', Object.keys(w.ofertas).length, 'transf', w.transferencias.length, ((performance.now() - t1) / 1000).toFixed(1) + 's');
}
console.log('simulado em', ((performance.now() - t1) / 1000).toFixed(1), 's; dia', toISO(w.dia));
for (const c of Object.values(w.comps)) {
  const pend = Object.values(w.fixtures).filter((f) => f.comp === c.id && !f.res).length;
  console.log(c.id.padEnd(22), 'enc', String(c.encerrada).padEnd(5), 'fase', c.fases.map((s) => (s.concluida ? 'C' : s.gerada ? 'G' : '_') + s.participantes.length + '/' + s.esperados).join(' '), 'pend', pend, 'camp', c.campeao ?? '-');
}
const A = w.comps['BRA_A-2026'];
if (A) console.log(groupStandings(w, A, 0, 0).slice(0, 5).map((r) => `${w.clubs[r.time].curto} ${r.pts}`).join(' | '));
console.log('participantes prox', w.participantes.ano, w.participantes.serieA.length, w.participantes.serieB.length, w.participantes.serieC.length, w.participantes.serieD.length);
const ricos = Object.values(w.clubs).filter((c) => c.pais === 'BRA').sort((a, b) => b.fin.caixa - a.fin.caixa);
console.log('caixa top', ricos.slice(0, 3).map((c) => c.curto + ' ' + Math.round(c.fin.caixa / 1e6) + 'M d' + Math.round(c.fin.divida / 1e6)).join(', '), '| pior', ricos.slice(-3).map((c) => c.curto + ' ' + Math.round(c.fin.caixa / 1e6) + 'M d' + Math.round(c.fin.divida / 1e6)).join(', '));

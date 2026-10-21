import { createWorld, mundoSintetico, simularDias, toISO, ratingAt } from '../src/index';
const anos = Number(process.argv[2] ?? 3);
const w = createWorld(mundoSintetico(11));
const t1 = performance.now();
for (let a = 0; a < anos; a++) {
  simularDias(w, 365 + (a % 4 === 2 ? 1 : 0));
  const br = Object.values(w.clubs).filter((c) => c.pais === 'BRA');
  const caixa = br.reduce((s, c) => s + c.fin.caixa, 0) / br.length;
  const div = br.reduce((s, c) => s + c.fin.divida, 0) / br.length;
  const jogs = Object.values(w.players).filter((p) => !p.aposentado);
  const ovrMed = jogs.reduce((s, p) => s + ratingAt(p.a, p.pos), 0) / jogs.length;
  const semClube = jogs.filter((p) => !p.clube).length;
  const comps = Object.values(w.comps).filter((c) => c.ano === w.ano);
  const hist = w.historico.temporadas[w.historico.temporadas.length - 1];
  console.log(toISO(w.dia), `t=${((performance.now() - t1) / 1000).toFixed(0)}s jogadores=${jogs.length} livres=${semClube} ovr=${ovrMed.toFixed(1)} caixaMed=${(caixa / 1e6).toFixed(1)}M divMed=${(div / 1e6).toFixed(1)}M comps=${comps.length} fixtures=${Object.keys(w.fixtures).length} campA=${hist?.campeoes.find((c) => c.comp === 'BRA_A')?.campeao} WC=${hist?.campeoes.find((c) => c.comp === 'WC')?.campeao ?? '-'} json=${(JSON.stringify(w).length / 1e6).toFixed(1)}MB`);
}
const nao = Object.values(w.comps).filter((c) => !c.encerrada);
console.log('comps abertas:', nao.map((c) => c.id + ':' + c.fases.map((s) => (s.concluida ? 'C' : s.gerada ? 'G' : '_') + s.participantes.length + '/' + s.esperados).join(',')).join(' '));

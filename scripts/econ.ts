/** Diagnóstico econômico: npx tsx scripts/econ.ts [anos] — receitas/despesas anuais por divisão. */
import { createWorld, simularDias } from '../packages/engine/src/index';
import { construirMundo } from '../packages/data/src/build';
import { lerSeeds } from './seeds';
import { folhaMensal } from '../packages/engine/src/finance/ledger';

const anos = Number(process.argv[2] ?? 2);
const w = createWorld(construirMundo(lerSeeds(), { seed: 2026 }));
const M = 1e6;
for (let i = 0; i < anos; i++) {
  const ano = w.ano;
  while (w.ano === ano) simularDias(w, 7);
  for (const div of ['A', 'B', 'C', 'D', null] as const) {
    const cs = Object.values(w.clubs).filter((c) => c.pais === 'BRA' && (c.divisao ?? null) === div);
    if (!cs.length) continue;
    const rec: Record<string, number> = {}, desp: Record<string, number> = {};
    for (const c of cs) for (const m of c.fin.hist.slice(-12)) {
      for (const [k, v] of Object.entries(m.rec)) rec[k] = (rec[k] ?? 0) + v / cs.length;
      for (const [k, v] of Object.entries(m.desp)) desp[k] = (desp[k] ?? 0) + v / cs.length;
    }
    const f = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / M).toFixed(1)}`).join(', ');
    const caixa = cs.map((c) => c.fin.caixa).sort((a, b) => a - b)[Math.floor(cs.length / 2)];
    const div_ = cs.reduce((s, c) => s + c.fin.divida, 0) / cs.length;
    const folha = cs.reduce((s, c) => s + folhaMensal(w, c), 0) / cs.length;
    const orc = cs.reduce((s, c) => s + c.fin.orcSalarial, 0) / cs.length;
    console.log(`${ano} ${div ?? 'sem'} (${cs.length}) caixa med ${(caixa / M).toFixed(1)} dívida méd ${(div_ / M).toFixed(1)} folha/mês ${(folha / M).toFixed(2)} orç ${(orc / M).toFixed(2)}\n  REC ${f(rec)}\n  DESP ${f(desp)}`);
  }
}

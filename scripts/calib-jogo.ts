/** Calibração do motor de partida com elencos reais: npx tsx scripts/calib-jogo.ts [jogos] */
import { createWorld, montarInput, simularPartida } from '../packages/engine/src/index';
import { construirMundo } from '../packages/data/src/build';
import { lerSeeds } from './seeds';

const N = Number(process.argv[2] ?? 200);
const w = createWorld(construirMundo(lerSeeds(), { seed: 2026 }));
const confrontos: [string, string][] = [
  ['flamengo', 'vasco-da-gama'],
  ['vasco-da-gama', 'flamengo'],
  ['palmeiras', 'mirassol'],
  ['mirassol', 'palmeiras'],
  ['corinthians', 'sao-paulo'],
];
let gTot = 0, jTot = 0;
for (const [casa, fora] of confrontos) {
  const f = Object.values(w.fixtures).find((x) => x.casa === casa && x.fora === fora);
  if (!f) { console.log('sem jogo', casa, fora); continue; }
  const inp = montarInput(w, f);
  const sh = [0, 0], g = [0, 0], v = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    inp.ctx.seed = 's' + i;
    const r = simularPartida(inp).res;
    sh[0] += r.stats.chutes[0]; sh[1] += r.stats.chutes[1]; g[0] += r.gc; g[1] += r.gf;
    v[r.gc > r.gf ? 0 : r.gc === r.gf ? 1 : 2]++;
  }
  gTot += g[0] + g[1]; jTot += N;
  const pct = (x: number) => Math.round((x / N) * 100);
  console.log(`${casa} x ${fora}: chutes ${(sh[0] / N).toFixed(1)}-${(sh[1] / N).toFixed(1)} gols ${(g[0] / N).toFixed(2)}-${(g[1] / N).toFixed(2)} V/E/D ${pct(v[0])}/${pct(v[1])}/${pct(v[2])}%`);
}
console.log('gols/jogo', (gTot / jTot).toFixed(2));

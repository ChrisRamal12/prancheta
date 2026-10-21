import { simularPartida } from '../src/match/engine';
import { inputSintetico, timeSintetico } from './helpers';
const a = timeSintetico('casa', 72).sheet;
const b = timeSintetico('fora', 66).sheet;
const porPos: Record<string, number> = {};
const porJog: Record<string, number> = {};
let tot = 0;
for (let i = 0; i < 400; i++) {
  const o = simularPartida(inputSintetico(a, b, 'g' + i));
  for (const g of o.res.gols) {
    const mp = a.jogadores[g.jogador] ?? b.jogadores[g.jogador];
    porPos[mp.pos] = (porPos[mp.pos] ?? 0) + 1;
    porJog[g.jogador] = (porJog[g.jogador] ?? 0) + 1;
    tot++;
  }
}
console.log('gols', tot, 'por jogo', (tot / 400).toFixed(2));
console.log(Object.entries(porPos).map(([k, v]) => `${k} ${((v / tot) * 100).toFixed(0)}%`).join(' '));
const top = Object.entries(porJog).sort((x, y) => y[1] - x[1]).slice(0, 4);
console.log('top artilheiros (400 jogos):', top.map(([k, v]) => `${a.jogadores[k]?.pos ?? b.jogadores[k]?.pos} ${v} (${(v / 400).toFixed(2)}/j)`).join(' | '));

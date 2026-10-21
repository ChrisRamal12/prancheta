import { simularPartida } from '../src/match/engine';
import { inputSintetico, timeSintetico } from './helpers';
const N = Number(process.argv[2] ?? 1000);
function run(oa: number, ob: number) {
  const a = timeSintetico('casa', oa).sheet; const b = timeSintetico('fora', ob).sheet;
  let g = 0, h = 0, d = 0, aw = 0, pos=0, fal=0, cards=0, inj=0, pas=0, pasOk=0, esc=0;
  const sh = [0, 0], ot = [0, 0], xg = [0, 0];
  const t0 = performance.now();
  for (let i = 0; i < N; i++) {
    const o = simularPartida(inputSintetico(a, b, 's' + i));
    const r = o.res; g += r.gc + r.gf; if (r.gc > r.gf) h++; else if (r.gc === r.gf) d++; else aw++;
    sh[0]+=r.stats.chutes[0]; sh[1]+=r.stats.chutes[1]; ot[0]+=r.stats.noAlvo[0]; ot[1]+=r.stats.noAlvo[1]; xg[0]+=r.stats.xg[0]; xg[1]+=r.stats.xg[1]; pos+=r.stats.posse[0];
    fal += r.stats.faltas[0]+r.stats.faltas[1]; cards += r.cartoes.length; inj += r.lesoes.length; pas += r.stats.passes[0]+r.stats.passes[1]; pasOk += r.stats.passesCertos[0]+r.stats.passesCertos[1]; esc += r.stats.escanteios[0]+r.stats.escanteios[1];
  }
  const ms = (performance.now() - t0) / N;
  console.log(`${oa} x ${ob}: gols/j ${(g/N).toFixed(2)} | V ${(h/N*100).toFixed(0)}% E ${(d/N*100).toFixed(0)}% D ${(aw/N*100).toFixed(0)}% | chutes ${(sh[0]/N).toFixed(1)}-${(sh[1]/N).toFixed(1)} alvo ${(ot[0]/N).toFixed(1)}-${(ot[1]/N).toFixed(1)} xg ${(xg[0]/N).toFixed(2)}-${(xg[1]/N).toFixed(2)} posse ${(pos/N).toFixed(0)} | faltas ${(fal/N).toFixed(1)} cart ${(cards/N).toFixed(1)} les ${(inj/N).toFixed(2)} passes ${(pas/N).toFixed(0)} (${(pasOk/pas*100).toFixed(0)}%) esc ${(esc/N).toFixed(1)} | ${ms.toFixed(2)} ms/jogo`);
}
run(70, 70); run(75, 65); run(80, 60); run(65, 75);

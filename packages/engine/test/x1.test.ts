import { describe, expect, it } from 'vitest';
import { MatchSim, LockstepX1, X1_TRECHO, inputX1, fichaX1, createWorld, mundoSintetico, hashValue, type MatchCommand, type MsgTrecho } from '../src/index';
import { Rng } from '../src/core/rng';
import { timeSintetico } from './helpers';

/** Canal de teste: atrasa, duplica, embaralha e perde mensagens (o reenvio cobre as perdas). */
class Canal {
  fila: { para: 0 | 1; m: MsgTrecho; t: number }[] = [];
  constructor(private rng: Rng) {}
  mandar(para: 0 | 1, m: MsgTrecho, agora: number) {
    if (this.rng.next() < 0.15) return; // perdida
    const n = this.rng.next() < 0.2 ? 2 : 1; // duplicada
    for (let i = 0; i < n; i++) this.fila.push({ para, m: JSON.parse(JSON.stringify(m)), t: agora + this.rng.int(0, 25) });
  }
  entregar(agora: number, lados: LockstepX1[]) {
    const prontas = this.fila.filter((x) => x.t <= agora);
    this.fila = this.fila.filter((x) => x.t > agora);
    // fora de ordem
    for (let i = prontas.length - 1; i > 0; i--) {
      const j = this.rng.int(0, i);
      [prontas[i], prontas[j]] = [prontas[j], prontas[i]];
    }
    for (const x of prontas) lados[x.para].receber(x.m);
  }
}

function jogarX1(seed: string, comandos: boolean) {
  const a = timeSintetico('casa', 72);
  const b = timeSintetico('fora', 70);
  const input = inputX1(a.sheet, b.sheet, seed);
  input.casa.ia = false;
  input.fora.ia = false;
  const sims = [new MatchSim(structuredClone(input)), new MatchSim(structuredClone(input))] as const;
  const rng = new Rng('canal:' + seed);
  const canal = new Canal(rng);
  let agora = 0;
  const lados: LockstepX1[] = [];
  lados[0] = new LockstepX1(sims[0], 0, (m) => canal.mandar(1, m, agora));
  lados[1] = new LockstepX1(sims[1], 1, (m) => canal.mandar(0, m, agora));
  const reservas = [a.sheet.escalacao.reservas, b.sheet.escalacao.reservas];
  const titulares = [a.sheet.escalacao.titulares, b.sheet.escalacao.titulares];
  const subs = [0, 0];
  const espera = [0, 0];
  // cada "tique" um lado anda alguns passos (velocidades diferentes) e às vezes manda um comando
  for (; agora < 200_000 && !(sims[0].terminado && sims[1].terminado); agora++) {
    canal.entregar(agora, lados);
    for (const l of [0, 1] as const) {
      const sim = sims[l];
      const ls = lados[l];
      // quem já terminou segue reenviando até o outro terminar (como a tela do resultado faz)
      if (sim.terminado && !sims[1 - l].terminado && ++espera[l] % 40 === 0) for (const m of ls.reenvio()) canal.mandar((1 - l) as 0 | 1, m, agora);
      if (comandos && rng.next() < 0.004) {
        const cmd: MatchCommand =
          rng.next() < 0.5 && subs[l] < 3
            ? { tipo: 'sub', time: l, sai: titulares[l][10 - subs[l]], entra: reservas[l][subs[l] + 4] }
            : { tipo: 'tatica', time: l, tatica: { mentalidade: (1 + rng.int(0, 4)) as 1 | 2 | 3 | 4 | 5 } };
        if (cmd.tipo === 'sub') subs[l]++;
        // até um comando "falsificado" para o outro lado: o lockstep força o lado de quem mandou
        ls.comando({ ...cmd, time: (1 - l) as 0 | 1 });
      }
      for (let i = 0, n = rng.int(0, l === 0 ? 3 : 2); i < n && !sim.terminado; i++) {
        if (sim.passo >= ls.limite() && !ls.avancar()) {
          espera[l]++;
          if (espera[l] % 40 === 0) for (const m of ls.reenvio()) canal.mandar((1 - l) as 0 | 1, m, agora);
          break;
        }
        sim.step();
      }
    }
  }
  return { sims, lados };
}

describe('X1 em lockstep', () => {
  it('os dois aparelhos veem exatamente o mesmo jogo, com comandos, atraso, perda e duplicação', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      const { sims } = jogarX1(seed, true);
      expect(sims[0].terminado && sims[1].terminado).toBe(true);
      const [o0, o1] = [sims[0].output(), sims[1].output()];
      expect(hashValue(o0)).toBe(hashValue(o1));
      expect(o0.res.gols.length).toBe(o1.res.gols.length);
      // empate no X1 vai para os pênaltis
      if (o0.res.gc === o0.res.gf) expect(o0.res.pc).toBeDefined();
    }
  });

  it('comandos entram na fronteira seguinte à do trecho em que foram feitos', () => {
    const a = timeSintetico('casa', 70);
    const b = timeSintetico('fora', 70);
    const sim = new MatchSim(inputX1(a.sheet, b.sheet, 'z'));
    const enviadas: MsgTrecho[] = [];
    const ls = new LockstepX1(sim, 0, (m) => enviadas.push(m));
    expect(enviadas).toEqual([{ lado: 0, k: 1, cmds: [] }]);
    ls.comando({ tipo: 'tatica', time: 0, tatica: { mentalidade: 5 } });
    while (sim.passo < ls.limite()) sim.step();
    expect(ls.avancar()).toBe(false); // falta o adversário
    expect(ls.esperando).toBe(true);
    expect(enviadas[1]).toMatchObject({ lado: 0, k: 2, cmds: [{ tipo: 'tatica', time: 0 }] });
    ls.receber({ lado: 1, k: 1, cmds: [{ tipo: 'decisao', time: 1, acao: 'chutar' } as MatchCommand] });
    expect(ls.avancar()).toBe(true);
    expect(ls.limite()).toBe(2 * X1_TRECHO);
  });

  it('ficha do X1 sai do mundo-base com a formação escolhida', () => {
    const w = createWorld(mundoSintetico(31));
    const clube = w.participantes.serieA[0];
    const f = fichaX1(w, clube, { formacao: '3-5-2', mentalidade: 4 });
    expect(f.tatica.formacao).toBe('3-5-2');
    expect(f.tatica.mentalidade).toBe(4);
    expect(f.escalacao.titulares).toHaveLength(11);
    expect(Object.keys(f.jogadores).length).toBeGreaterThanOrEqual(14);
  });
});

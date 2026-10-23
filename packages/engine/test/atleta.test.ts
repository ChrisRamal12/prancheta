import { describe, expect, it } from 'vitest';
import { aplicarComando, createWorld, hashValue, isParada, mundoSintetico, processarTurno, ratingAt, type WorldState } from '../src/index';

function novoAtleta(seed: number, divisao: 'serieA' | 'serieC' = 'serieC'): { w: WorldState; pid: string } {
  const w = createWorld(mundoSintetico(seed));
  const clube = w.participantes[divisao][0];
  const r = aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'criar_atleta', atleta: { nome: 'Joãozinho Teste', apelido: 'Joãozinho', pos: 'ATA', pe: 'D', nac: 'BRA', clube, idade: 17, pontoForte: 'finalizacao' } } });
  expect(r.ok, r.msg).toBe(true);
  return { w, pid: w.humans.u1.atleta!.jogador };
}

/** Avança como o solo faz: turnos de até 7 dias, sem comandos. */
function avancar(w: WorldState, dias: number): void {
  const fim = w.dia + dias;
  while (w.dia < fim) processarTurno(w, [], { maxDias: 7 });
}

describe('carreira de jogador (beta)', () => {
  it('cria o atleta no elenco do clube, abaixo do nível do time e com potencial alto', () => {
    const { w, pid } = novoAtleta(21);
    const p = w.players[pid];
    const clube = w.clubs[p.clube!];
    expect(clube.elenco).toContain(pid);
    expect(p.base).toBeUndefined();
    expect(p.pot).toBeGreaterThan(ratingAt(p.a, p.pos) + 15);
    expect(p.confTec).toBe(45);
    expect(w.humans.u1.coach).toBe('');
    // o clube continua com técnico da IA
    expect(w.coaches[clube.tecnico]?.humano).toBeUndefined();
    // uma segunda carreira no mesmo mundo não é criada
    const r = aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'criar_atleta', atleta: { nome: 'Outro', pos: 'ZAG', pe: 'D', nac: 'BRA', clube: clube.id, idade: 17 } } });
    expect(r.ok).toBe(false);
  });

  it('o avanço para nos jogos do clube do atleta e as partidas entram na carreira', () => {
    const { w, pid } = novoAtleta(22);
    const clube = w.players[pid].clube!;
    let paradasComJogo = 0;
    for (let i = 0; i < 14; i++) {
      processarTurno(w, []);
      const hoje = (w.agenda['d' + w.dia] ?? []).map((id) => w.fixtures[id]).some((f) => f && !f.res && !w.comps[f.comp].base && (f.casa === clube || f.fora === clube));
      if (hoje) {
        expect(isParada(w, w.dia)).toBe(true);
        paradasComJogo++;
      }
    }
    expect(paradasComJogo).toBeGreaterThan(1);
    const at = w.humans.u1.atleta!;
    expect(at.jogos.length).toBeGreaterThan(0);
    for (const j of at.jogos) expect([j.time, j.adv]).toContain(clube);
  });

  it('comandos do atleta: treino, conversa (com intervalo) e bloqueio dos comandos de técnico', () => {
    const { w, pid } = novoAtleta(23);
    expect(aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'atleta_treino', foco: 'fisico', intensidade: 3 } }).ok).toBe(true);
    expect(w.players[pid].treino).toBe('fisico');
    expect(w.humans.u1.atleta!.intensidade).toBe(3);
    const c1 = aplicarComando(w, { seq: 3, humano: 'u1', cmd: { tipo: 'atleta_conversa', opcao: 'melhorar' } });
    expect(c1.ok).toBe(true);
    expect(c1.msg).toMatch(/ponto a melhorar/);
    expect(aplicarComando(w, { seq: 4, humano: 'u1', cmd: { tipo: 'atleta_conversa', opcao: 'minutos' } }).ok).toBe(false);
    expect(aplicarComando(w, { seq: 5, humano: 'u1', cmd: { tipo: 'atleta_conversa', opcao: 'ficar' } }).ok).toBe(true);
    expect(aplicarComando(w, { seq: 6, humano: 'u1', cmd: { tipo: 'treino', coletivo: 'fisico' } }).ok).toBe(false);
    expect(aplicarComando(w, { seq: 7, humano: 'u1', cmd: { tipo: 'atleta_aposentar' } }).ok).toBe(false);
  });

  it('é determinístico com o atleta (lockstep e save)', () => {
    const a = novoAtleta(24).w;
    const b = novoAtleta(24).w;
    avancar(a, 30);
    avancar(b, 30);
    expect(hashValue(a)).toBe(hashValue(b));
    const c = JSON.parse(JSON.stringify(a)) as WorldState;
    avancar(a, 10);
    avancar(c, 10);
    expect(hashValue(a)).toBe(hashValue(c));
  });

  it('propostas de clubes esperam a resposta do atleta (e dá para aceitar)', () => {
    const { w, pid } = novoAtleta(25);
    aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'atleta_conversa', opcao: 'negociar' } });
    expect(w.players[pid].listado).toBe('venda');
    let proposta: string | undefined;
    for (let i = 0; i < 260 && !proposta; i++) {
      processarTurno(w, [], { maxDias: 7 });
      proposta = Object.values(w.ofertas).find((o) => o.jogador === pid && o.aguardaHumano === 'jogador' && o.status === 'negociando')?.id;
    }
    expect(proposta, 'nenhum clube fez proposta em ~meio ano listado').toBeDefined();
    const o = w.ofertas[proposta!];
    const r = aplicarComando(w, { seq: 3, humano: 'u1', cmd: { tipo: 'atleta_proposta', oferta: o.id, aceitar: true } });
    expect(r.ok, r.msg).toBe(true);
    if (o.status === 'concluida') expect(w.players[pid].clube).toBe(o.tipo === 'emprestimo' ? o.de : o.de);
    else expect(o.status).toBe('agendada');
  });
});

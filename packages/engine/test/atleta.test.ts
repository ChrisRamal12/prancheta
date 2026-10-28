import { describe, expect, it } from 'vitest';
import { aplicarComando, createWorld, planoAtleta, repDeTecnicoEstreante, overallAt, hashValue, isParada, MatchSim, montarInput, mundoSintetico, processarTurno, ratingAt, type AcaoAtleta, type TimedCommand, type WorldState } from '../src/index';

function novoAtleta(seed: number, divisao: 'serieA' | 'serieC' | 'serieD' = 'serieC'): { w: WorldState; pid: string } {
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
    // todo mundo começa com 58, qualquer que seja o clube
    expect(Math.round(ratingAt(p.a, p.pos))).toBe(58);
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

  it('propostas de clubes esperam a resposta do atleta (e dá para aceitar)', async () => {
    const { w, pid } = novoAtleta(25);
    aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'atleta_conversa', opcao: 'negociar' } });
    expect(w.players[pid].listado).toBe('venda');
    let proposta: string | undefined;
    for (let i = 0; i < 260 && !proposta; i++) {
      processarTurno(w, [], { maxDias: 7 });
      // devolve o controle ao vitest de tempos em tempos (teste longo, CPU-bound)
      if (i % 5 === 0) await new Promise((r) => setTimeout(r, 0));
      proposta = Object.values(w.ofertas).find((o) => o.jogador === pid && o.aguardaHumano === 'jogador' && o.status === 'negociando')?.id;
    }
    expect(proposta, 'nenhum clube fez proposta em ~meio ano listado').toBeDefined();
    const o = w.ofertas[proposta!];
    const r = aplicarComando(w, { seq: 3, humano: 'u1', cmd: { tipo: 'atleta_proposta', oferta: o.id, aceitar: true } });
    expect(r.ok, r.msg).toBe(true);
    if (o.status === 'concluida') expect(w.players[pid].clube).toBe(o.tipo === 'emprestimo' ? o.de : o.de);
    else expect(o.status).toBe('agendada');
  });

  it('momentos de decisão: ao vivo a partida espera a escolha e o replay com os mesmos comandos dá o mesmo jogo', () => {
    const { w, pid } = novoAtleta(26, 'serieD');
    const clube = w.players[pid].clube!;
    // o atleta titular em todo jogo, para ter momentos
    w.players[pid].a = w.players[pid].a.map((v) => Math.max(v, 75));
    let f;
    for (let i = 0; i < 30 && !f; i++) {
      processarTurno(w, [], { maxDias: 7 });
      f = (w.agenda['d' + w.dia] ?? []).map((id) => w.fixtures[id]).find((x) => x && !x.res && !w.comps[x.comp].base && (x.casa === clube || x.fora === clube));
    }
    expect(f).toBeDefined();
    // inteiro para o jogo (o cansaço e as lesões do calendário não são o assunto deste teste)
    delete w.players[pid].lesao;
    w.players[pid].cond = 100;
    w.players[pid].susp = {};
    const input = montarInput(w, f!, true);
    expect(input.ctx.atleta).toBe(pid);
    const lado: 0 | 1 = input.casa.jogadores[pid] ? 0 : 1;
    const sim = new MatchSim(structuredClone(input));
    sim.interativo = true;
    const cmds: TimedCommand[] = [];
    const ordem: AcaoAtleta[] = ['chutar', 'driblar', 'passar', 'auto', 'lancar'];
    let momentos = 0;
    for (let guard = 0; !sim.terminado && guard < 30000; guard++) {
      sim.step();
      if (sim.momento) {
        expect(sim.momento.opcoes.length).toBeGreaterThan(1);
        cmds.push(sim.comando({ tipo: 'decisao', time: lado, acao: ordem[momentos++ % ordem.length] }));
      }
    }
    expect(momentos).toBeGreaterThan(0);
    const ao = sim.output();
    const rep = new MatchSim(structuredClone(input), cmds).runToEnd();
    expect([rep.res.gc, rep.res.gf]).toEqual([ao.res.gc, ao.res.gf]);
    expect(rep.eventos.length).toBe(ao.eventos.length);
    // cada decisão (exceto "deixar fluir") vira um lance avaliado e com desfecho
    const decisoes = cmds.filter((c) => c.cmd.tipo === 'decisao' && c.cmd.acao !== 'auto').length;
    expect(sim.lances.length).toBe(decisoes);
    for (const l of sim.lances) {
      expect(['otima', 'boa', 'arriscada', 'ruim', 'neutra']).toContain(l.avaliacao);
      expect(l.opcoes.length).toBeGreaterThan(1);
      expect(l.motivo.length).toBeGreaterThan(5);
    }
    expect(sim.lances.filter((l) => l.encerrado).length).toBeGreaterThanOrEqual(sim.lances.length - 1);
    const sim2 = new MatchSim(structuredClone(input), cmds);
    sim2.runToEnd();
    expect(sim2.lances.map((l) => [l.minuto, l.acao, l.avaliacao, l.resultado])).toEqual(sim.lances.map((l) => [l.minuto, l.acao, l.avaliacao, l.resultado]));
    // sem os comandos o jogo segue a IA (outro resultado é possível, mas nunca trava)
    const ia = new MatchSim(structuredClone(input)).runToEnd();
    expect(ia.res.notas[pid] ?? 0).toBeGreaterThanOrEqual(0);
  });

  it('modo raiz: Série D aleatória com overall 49; a altura favorece zagueiro alto e ponta baixo', () => {
    const w = createWorld(mundoSintetico(27));
    const r = aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'criar_atleta', atleta: { nome: 'Raiz', pos: 'ZAG', pe: 'D', nac: 'BRA', clube: w.participantes.serieA[0], idade: 17, raiz: true, alt: 180 } } });
    expect(r.ok, r.msg).toBe(true);
    const p = w.players[w.humans.u1.atleta!.jogador];
    expect(w.participantes.serieD).toContain(p.clube);
    expect(Math.round(ratingAt(p.a, p.pos))).toBe(49);
    expect(w.humans.u1.atleta!.raiz).toBe(true);
    const base = { nome: 'Teste', pe: 'D' as const, nac: 'BRA', clube: '', idade: 17, raiz: true };
    const ovr = (pos: 'ZAG' | 'PE', alt: number) => {
      const pl = planoAtleta(w, 'u9', { ...base, pos, alt });
      if ('erro' in pl) throw new Error(pl.erro);
      return overallAt(pl.p, pos);
    };
    expect(ovr('ZAG', 195)).toBeGreaterThan(ovr('ZAG', 165));
    expect(ovr('PE', 165)).toBeGreaterThan(ovr('PE', 195));
  });

  it('vida fora de campo: salário cai na conta todo mês, compras e equipe pessoal, e as escolhas aparecem', () => {
    const { w, pid } = novoAtleta(28);
    const at = w.humans.u1.atleta!;
    expect(at.saldo).toBe(3000);
    expect(aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'atleta_comprar', item: 'mansao' } }).ok).toBe(false);
    expect(aplicarComando(w, { seq: 3, humano: 'u1', cmd: { tipo: 'atleta_comprar', item: 'chuteira' } }).ok).toBe(true);
    expect(at.bens).toContain('chuteira');
    expect(aplicarComando(w, { seq: 4, humano: 'u1', cmd: { tipo: 'atleta_comprar', item: 'chuteira' } }).ok).toBe(false);
    at.saldo = 50_000;
    expect(aplicarComando(w, { seq: 5, humano: 'u1', cmd: { tipo: 'atleta_staff', id: 'nutricionista', contratar: true } }).ok).toBe(true);
    let evento = false;
    for (let i = 0; i < 12; i++) {
      processarTurno(w, [], { maxDias: 7 });
      if (at.evento) {
        evento = true;
        const r = aplicarComando(w, { seq: 10 + i, humano: 'u1', cmd: { tipo: 'atleta_escolha', opcao: 0 } });
        expect(r.ok, r.msg).toBe(true);
        expect(at.evento).toBeUndefined();
      }
    }
    expect(at.extrato!.length).toBeGreaterThan(0);
    const mes = at.extrato![0];
    expect(mes.salario).toBe(Math.round(w.players[pid].contrato.salario * 0.73));
    expect(mes.gastos).toBeGreaterThanOrEqual(4000 + 300 + 250);
    expect(evento, 'nenhuma escolha em ~3 meses').toBe(true);
  });

  it('escolhas da vida: os dilemas novos aparecem, todas as opções resolvem e a carreira segue determinística', () => {
    const vistos = new Set<string>();
    const rodar = (seed: number) => {
      const { w } = novoAtleta(seed);
      const at = w.humans.u1.atleta!;
      at.fama = 40; // libera os dilemas que dependem de fama
      let seq = 10;
      for (let i = 0; i < 45; i++) {
        processarTurno(w, [], { maxDias: 7 });
        if (at.evento) {
          vistos.add(at.evento.id);
          const opcao = (seq++ + at.evento.opcoes.length) % at.evento.opcoes.length;
          const r = aplicarComando(w, { seq, humano: 'u1', cmd: { tipo: 'atleta_escolha', opcao } });
          expect(r.ok, `${at.evento?.id}: ${r.msg}`).toBe(true);
        }
      }
      return hashValue(w);
    };
    const h1 = rodar(32);
    // mesma semente e mesmas escolhas: mesmo mundo
    expect(rodar(32)).toBe(h1);
    const novos = ['capa', 'mentoria', 'arbitro', 'sondagem', 'amigo_lesionado', 'fas', 'comercial', 'penalti_decisivo'];
    expect(novos.filter((id) => vistos.has(id)).length, `dilemas novos vistos: ${[...vistos].join(', ')}`).toBeGreaterThanOrEqual(2);
  }, 180_000);

  it('nível de atividade: Intenso pede mais decisões de lance por jogo que Normal, e o replay continua igual', () => {
    const contar = (nivel: 1 | 2 | 3) => {
      const { w, pid } = novoAtleta(26, 'serieD');
      const clube = w.players[pid].clube!;
      w.players[pid].a = w.players[pid].a.map((v) => Math.max(v, 75));
      expect(aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'atleta_atividade', nivel } }).ok).toBe(true);
      let f;
      for (let i = 0; i < 30 && !f; i++) {
        processarTurno(w, [], { maxDias: 7 });
        f = (w.agenda['d' + w.dia] ?? []).map((id) => w.fixtures[id]).find((x) => x && !x.res && !w.comps[x.comp].base && (x.casa === clube || x.fora === clube));
      }
      delete w.players[pid].lesao;
      w.players[pid].cond = 100;
      w.players[pid].susp = {};
      const input = montarInput(w, f!, true);
      expect(input.ctx.momentos?.max).toBe(nivel === 1 ? undefined : nivel === 2 ? 16 : 26);
      const lado: 0 | 1 = input.casa.jogadores[pid] ? 0 : 1;
      const sim = new MatchSim(structuredClone(input));
      sim.interativo = true;
      const cmds: TimedCommand[] = [];
      let momentos = 0;
      for (let guard = 0; !sim.terminado && guard < 30000; guard++) {
        sim.step();
        if (sim.momento) {
          momentos++;
          cmds.push(sim.comando({ tipo: 'decisao', time: lado, acao: 'passar' }));
        }
      }
      const rep = new MatchSim(structuredClone(input), cmds).runToEnd();
      expect([rep.res.gc, rep.res.gf]).toEqual([sim.output().res.gc, sim.output().res.gf]);
      return momentos;
    };
    const normal = contar(1);
    const intenso = contar(3);
    expect(normal).toBeGreaterThan(0);
    expect(normal).toBeLessThanOrEqual(9);
    expect(intenso).toBeGreaterThan(normal);
    expect(intenso).toBeLessThanOrEqual(26);
    // nível inválido é recusado
    const { w } = novoAtleta(27);
    expect(aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'atleta_atividade', nivel: 9 as never } }).ok).toBe(false);
  });

  it('depois de aposentado o jogador vira técnico: só de clube do seu nível, e a carreira segue como a de treinador', () => {
    const { w, pid } = novoAtleta(51);
    const at = w.humans.u1.atleta!;
    const p = w.players[pid];
    const clubes = Object.values(w.clubs).filter((c) => !c.mercado && c.pais === 'BRA').sort((a, b) => b.rep - a.rep);
    const grande = clubes[0];
    const pequeno = clubes[clubes.length - 1];
    // em campo ainda não pode
    expect(aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'atleta_virar_tecnico', clube: pequeno.id } }).ok).toBe(false);
    at.aposentado = true;
    p.aposentado = true;
    at.fama = 10;
    const limite = repDeTecnicoEstreante(w, at);
    expect(limite).toBeLessThan(grande.rep);
    const r1 = aplicarComando(w, { seq: 3, humano: 'u1', cmd: { tipo: 'atleta_virar_tecnico', clube: grande.id } });
    expect(r1.ok).toBe(false);
    expect(r1.msg).toMatch(/grande demais/);
    const escolhido = clubes.find((c) => c.rep <= limite && !c.mercado)!;
    const r2 = aplicarComando(w, { seq: 4, humano: 'u1', cmd: { tipo: 'atleta_virar_tecnico', clube: escolhido.id } });
    expect(r2.ok, r2.msg).toBe(true);
    const h = w.humans.u1;
    expect(h.atleta).toBeUndefined();
    expect(h.exAtleta?.nome).toBe(p.apelido);
    expect(w.coaches[h.coach].clube).toBe(escolhido.id);
    expect(w.coaches[w.clubs[escolhido.id].tecnico].humano).toBe('u1');
    // vira uma carreira de treinador comum: o mundo continua e o técnico mexe no time
    for (let i = 0; i < 6; i++) processarTurno(w, [], { maxDias: 7 });
    expect(aplicarComando(w, { seq: 5, humano: 'u1', cmd: { tipo: 'tatica', alvo: 'clube', tatica: { ...w.clubs[escolhido.id].tatica, mentalidade: 4 } } }).ok).toBe(true);
  });

  it('pênalti: o atleta cobrador escolhe o canto ao vivo e o replay com a escolha dá o mesmo jogo', () => {
    const { w, pid } = novoAtleta(29, 'serieD');
    const p = w.players[pid];
    p.a = p.a.map((v, i) => (i <= 13 ? 95 : Math.max(v, 70)));
    const clube = p.clube!;
    let f;
    for (let i = 0; i < 30 && !f; i++) {
      processarTurno(w, [], { maxDias: 7 });
      f = (w.agenda['d' + w.dia] ?? []).map((id) => w.fixtures[id]).find((x) => x && !x.res && !w.comps[x.comp].base && (x.casa === clube || x.fora === clube));
    }
    delete p.lesao;
    p.cond = 100;
    p.susp = {};
    const input = montarInput(w, f!, true);
    const lado: 0 | 1 = input.casa.jogadores[pid] ? 0 : 1;
    let achou = false;
    for (let k = 0; k < 120 && !achou; k++) {
      const inp = structuredClone(input);
      inp.ctx.seed = 'pen' + k;
      const sim = new MatchSim(structuredClone(inp));
      sim.interativo = true;
      const cmds: TimedCommand[] = [];
      for (let guard = 0; !sim.terminado && guard < 30000; guard++) {
        sim.step();
        if (sim.momento) {
          if (sim.momento.zona === 'penalti') achou = true;
          cmds.push(sim.comando({ tipo: 'decisao', time: lado, acao: sim.momento.zona === 'penalti' ? 'canto_dir' : 'auto' }));
          sim.momento = null;
        }
      }
      if (!achou) continue;
      const ao = sim.output();
      const rep = new MatchSim(structuredClone(inp), cmds).runToEnd();
      expect([rep.res.gc, rep.res.gf, rep.eventos.length]).toEqual([ao.res.gc, ao.res.gf, ao.eventos.length]);
    }
    expect(achou, 'nenhum pênalti do atleta em 120 jogos').toBe(true);
  });

  it('metas da temporada: o técnico passa 3 metas e a cumprida paga bônus', () => {
    const { w, pid } = novoAtleta(30);
    processarTurno(w, [], { maxDias: 1 });
    const at = w.humans.u1.atleta!;
    expect(at.metas?.ano).toBe(w.ano);
    expect(at.metas!.lista.length).toBe(3);
    const meta = at.metas!.lista[0];
    expect(meta.tipo).toBe('jogos');
    // simula a temporada cheia de jogos
    const comp = Object.keys(w.comps).find((c) => !w.comps[c].selecoes && !w.comps[c].base)!;
    w.players[pid].temp[comp] = { j: meta.alvo, g: 0, a: 0, ca: 0, cv: 0, nota: meta.alvo * 6.5, min: meta.alvo * 90 };
    const saldo = at.saldo!;
    processarTurno(w, [], { maxDias: 1 });
    expect(at.metas!.lista[0].cumprida).toBe(true);
    expect(at.saldo!).toBeGreaterThanOrEqual(saldo + meta.premio - 20_000);
    expect((at.historicoOvr ?? []).length).toBeGreaterThan(0);
  });
});

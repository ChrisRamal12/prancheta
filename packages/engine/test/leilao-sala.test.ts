import { describe, expect, it } from 'vitest';
import { AUSENTE_MS, MatchSim, VAGAS_LEILAO, aplicarAcao, avancarTempo, createWorld, inputsDaRodada, mundoSintetico, novaSala, poolLeilao, privado, publico, type AcaoSala, type ResultadoCamp, type SalaLeilao } from '../src/index';

const pool = poolLeilao(createWorld(mundoSintetico(81)), 'mundo');

/** Como no servidor: o estado vai para o banco (JSON) e volta a cada chamada. */
function servidor(sala: SalaLeilao) {
  let guardado = JSON.stringify(sala);
  let agora = 1_000_000;
  return {
    get agora() {
      return agora;
    },
    passar(ms: number) {
      agora += ms;
    },
    chamar(id: string, token: string, a: AcaoSala): string | null {
      const s = JSON.parse(guardado) as SalaLeilao;
      const erro = aplicarAcao(s, id, token, a, agora);
      avancarTempo(s, agora);
      guardado = JSON.stringify(s);
      return erro;
    },
    get sala(): SalaLeilao {
      return JSON.parse(guardado) as SalaLeilao;
    },
  };
}

function resultadosDa(s: SalaLeilao): Record<string, ResultadoCamp> {
  const out: Record<string, ResultadoCamp> = {};
  for (const { jogo, input } of inputsDaRodada(s)) {
    const r = new MatchSim(input).runToEnd().res;
    out[jogo] = { gc: r.gc, gf: r.gf, ...(r.pc !== undefined ? { pc: r.pc, pf: r.pf ?? 0 } : {}), gols: [] };
  }
  return out;
}

describe('sala do leilão no servidor', () => {
  it('entrada, segredo do aparelho, dono configura e começa; quem chega depois não entra', () => {
    const sv = servidor(novaSala('ABCDE', { id: 'ana', nome: 'Ana', token: 'ta' }, 1_000_000, 's1'));
    expect(sv.chamar('beto', 'tb', { t: 'entrar', nome: 'Beto' })).toBeNull();
    expect(sv.chamar('beto', 'outro', { t: 'entrar', nome: 'Beto' }), 'mesmo id com outro segredo').toMatch(/outro acesso/);
    expect(sv.chamar('beto', 'tb', { t: 'config', cfg: { modo: 'mundo', formato: 'pontos' }, bots: 2 })).toMatch(/dono/);
    expect(sv.chamar('ana', 'errado', { t: 'sinal' })).toMatch(/não está/);
    expect(sv.chamar('ana', 'ta', { t: 'config', cfg: { modo: 'mundo', formato: 'pontos' }, bots: 2 })).toBeNull();
    expect(sv.chamar('ana', 'ta', { t: 'comecar', pool })).toBeNull();
    const p = publico(sv.sala, sv.agora);
    expect(p.fase).toBe('leilao');
    expect(p.participantes.map((x) => x.nome)).toEqual(['Ana', 'Beto', 'Professor Bot', 'Mister Robô']);
    expect(JSON.stringify(p), 'segredos não vazam').not.toMatch(/"token"|"ta"|"tb"/);
    expect(sv.chamar('caio', 'tc', { t: 'entrar', nome: 'Caio' })).toMatch(/já começou/);
    // quem recarrega a página volta com o mesmo segredo
    expect(sv.chamar('beto', 'tb', { t: 'entrar', nome: 'Beto' })).toBeNull();
  });

  it('do leilão ao campeão: lances com o relógio do servidor, bots, rodadas que começam juntas e resultados escondidos até fechar', () => {
    const sv = servidor(novaSala('FGHJK', { id: 'ana', nome: 'Ana', token: 'ta' }, 1_000_000, 's2'));
    sv.chamar('beto', 'tb', { t: 'entrar', nome: 'Beto' });
    sv.chamar('ana', 'ta', { t: 'config', cfg: { modo: 'mundo', formato: 'mata' }, bots: 2 });
    sv.chamar('ana', 'ta', { t: 'comecar', pool });

    // o primeiro lote: Ana dá R$ 3, Beto cobre com R$ 5; o relógio continua correndo
    const n = sv.sala.leilao!.estado.n;
    expect(sv.chamar('ana', 'ta', { t: 'lance', n, valor: 3 })).toBeNull();
    sv.passar(4000);
    expect(sv.chamar('beto', 'tb', { t: 'lance', n, valor: 5 })).toBeNull();
    // 4 s depois do primeiro lance sobram 6 s; fora dos 3 últimos segundos o lance não mexe no relógio
    expect(sv.sala.prazo - sv.agora).toBe(6_000);
    // os bots podem cobrir na mesma hora; Ana não lidera mais
    expect(['beto', 'bot-0', 'bot-1']).toContain(sv.sala.leilao!.estado.lote!.lider);
    expect(sv.sala.leilao!.estado.lote!.lance).toBeGreaterThanOrEqual(5);
    // lance velho (de outro lote) não vale
    expect(sv.chamar('ana', 'ta', { t: 'lance', n: n + 1, valor: 9 })).toBeNull();
    expect(sv.sala.leilao!.estado.lote!.lance).toBeGreaterThanOrEqual(5);

    // daqui em diante os dois humanos passam em tudo: os lotes andam pelos bots e pelo prazo
    for (let i = 0; i < 4000 && sv.sala.fase === 'leilao'; i++) {
      const l = sv.sala.leilao!.estado;
      sv.chamar('ana', 'ta', { t: 'passo', n: l.n });
      sv.chamar('beto', 'tb', { t: 'passo', n: l.n });
      sv.passar(700);
    }
    expect(sv.sala.fase).toBe('ajuste');
    for (const t of sv.sala.leilao!.estado.tecnicos) expect(t.elenco).toHaveLength(VAGAS_LEILAO);
    const beto = sv.sala.leilao!.estado.tecnicos.find((t) => t.id === 'beto')!;
    expect(beto.saldo, 'Beto pagou o que ofereceu, se levou').toBeLessThanOrEqual(100);

    // cada um vê só o próprio elenco completo e manda o ajuste
    const meu = privado(sv.sala, 'ana');
    expect(meu.escolhas).toHaveLength(VAGAS_LEILAO);
    expect(sv.chamar('ana', 'ta', { t: 'ajuste', rodada: -1, ajuste: { ...meu.ajuste!, titulares: [...meu.ajuste!.titulares].reverse() } })).toBeNull();
    expect(sv.chamar('ana', 'ta', { t: 'ajuste', rodada: -1, ajuste: { ...meu.ajuste!, titulares: ['intruso', ...meu.ajuste!.titulares.slice(1)] } })).toMatch(/inválida/);
    sv.chamar('ana', 'ta', { t: 'ajuste', rodada: -1, ajuste: { ...meu.ajuste!, pronto: true } });
    sv.chamar('beto', 'tb', { t: 'ajuste', rodada: -1, ajuste: { ...privado(sv.sala, 'beto').ajuste!, pronto: true } });
    expect(sv.sala.fase).toBe('pre');

    let rodadas = 0;
    while (sv.sala.fase !== 'fim') {
      expect(++rodadas).toBeLessThan(10);
      // pré-rodada: os dois prontos → a rodada abre e as partidas começam juntas daqui a pouco
      const rodada = sv.sala.camp!.atual;
      for (const [id, tk] of [['ana', 'ta'], ['beto', 'tb']]) sv.chamar(id, tk, { t: 'ajuste', rodada, ajuste: { ...privado(sv.sala, id).ajuste!, pronto: true } });
      expect(sv.sala.fase).toBe('jogo');
      const pub = publico(sv.sala, sv.agora);
      expect(pub.inicioJogos! - sv.agora).toBeGreaterThan(0);
      expect(pub.faltamResultados).toBe(true);
      // um aparelho calcula e manda; o placar não aparece antes de a rodada fechar
      sv.chamar('ana', 'ta', { t: 'resultados', rodada, res: resultadosDa(sv.sala) });
      expect(publico(sv.sala, sv.agora).camp!.rodadas[rodada].jogos.every((j) => !j.res)).toBe(true);
      // fecha quando os dois terminam de assistir
      // os dois assistem (cada aparelho dá sinal a cada segundo)
      for (let s = 0; s < 60; s++) {
        sv.passar(1000);
        sv.chamar('ana', 'ta', { t: 'sinal' });
        sv.chamar('beto', 'tb', { t: 'sinal' });
      }
      sv.chamar('ana', 'ta', { t: 'assisti', rodada });
      expect(sv.sala.fase).toBe('jogo');
      sv.chamar('beto', 'tb', { t: 'assisti', rodada });
      expect(sv.sala.camp!.rodadas[rodada].jogos.every((j) => j.res)).toBe(true);
    }
    expect(sv.sala.camp!.campeao).not.toBeNull();
  });

  it('lance no último segundo só soma 3 s ao que resta', () => {
    const sv = servidor(novaSala('RSTVW', { id: 'ana', nome: 'Ana', token: 'ta' }, 1_000_000, 's4'));
    sv.chamar('beto', 'tb', { t: 'entrar', nome: 'Beto' });
    sv.chamar('ana', 'ta', { t: 'config', cfg: { modo: 'mundo', formato: 'mata' }, bots: 0 });
    sv.chamar('ana', 'ta', { t: 'comecar', pool });
    const n = sv.sala.leilao!.estado.n;
    // os dois dão sinal até faltar 1 s (para não contarem como ausentes)
    for (let i = 0; i < 9; i++) {
      sv.passar(1000);
      sv.chamar('ana', 'ta', { t: 'sinal' });
      sv.chamar('beto', 'tb', { t: 'sinal' });
    }
    expect(sv.sala.prazo - sv.agora).toBe(1_000);
    expect(sv.chamar('ana', 'ta', { t: 'lance', n, valor: 2 })).toBeNull();
    expect(sv.sala.prazo - sv.agora, '1 s restante + 3 s').toBe(4_000);
    sv.passar(2000);
    expect(sv.chamar('beto', 'tb', { t: 'lance', n, valor: 3 })).toBeNull();
    expect(sv.sala.prazo - sv.agora, '2 s restantes + 3 s').toBe(5_000);
  });

  it('quem sai da sala não segura o leilão nem a rodada', () => {
    const sv = servidor(novaSala('LMNPQ', { id: 'ana', nome: 'Ana', token: 'ta' }, 1_000_000, 's3'));
    sv.chamar('beto', 'tb', { t: 'entrar', nome: 'Beto' });
    sv.chamar('ana', 'ta', { t: 'config', cfg: { modo: 'mundo', formato: 'mata' }, bots: 0 });
    sv.chamar('ana', 'ta', { t: 'comecar', pool });
    const n = sv.sala.leilao!.estado.n;
    sv.chamar('ana', 'ta', { t: 'lance', n, valor: 1 });
    // Beto some: o lote fecha no prazo e, depois de AUSENTE_MS, ele desiste sozinho dos lotes seguintes
    sv.passar(AUSENTE_MS + 100);
    sv.chamar('ana', 'ta', { t: 'sinal' });
    sv.passar(1000);
    sv.chamar('ana', 'ta', { t: 'sinal' });
    expect(sv.sala.leilao!.estado.n).toBeGreaterThan(n);
    expect(sv.sala.leilao!.estado.tecnicos.find((t) => t.id === 'ana')!.saldo).toBe(99);
  });
});

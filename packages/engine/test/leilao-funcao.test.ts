import { describe, expect, it } from 'vitest';
import { createWorld, mundoSintetico, poolLeilao, recortarPool } from '../src/index';
// a função publicada usa este núcleo com o motor empacotado (npm run build:funcao-leilao)
import { armazemMemoria, tratar, type Armazem } from '../../../supabase/functions/leilao/nucleo';

const pool = recortarPool(poolLeilao(createWorld(mundoSintetico(91)), 'mundo'), 4);

describe('função leilao (núcleo)', () => {
  it('cria a sala, recusa pedido sem segredo e devolve só ao dono o que é dele', async () => {
    const arm = armazemMemoria();
    let agora = 5_000_000;
    const relogio = () => agora;
    const criada = await tratar({ id: 'ana', token: 'ta', acao: { t: 'criar', nome: 'Ana' } }, arm, relogio);
    expect(criada.status).toBe(200);
    const codigo = (criada.corpo.publico as { codigo: string }).codigo;
    expect(codigo).toMatch(/^[A-Z2-9]{5}$/);
    expect((await tratar({ codigo, id: 'beto', acao: { t: 'entrar', nome: 'Beto' } }, arm, relogio)).status).toBe(400);
    expect((await tratar({ codigo: 'ZZZZZ', id: 'beto', token: 'tb', acao: { t: 'sinal' } }, arm, relogio)).status).toBe(404);
    expect((await tratar({ codigo, id: 'beto', token: 'tb', acao: { t: 'entrar', nome: 'Beto' } }, arm, relogio)).corpo.erro).toBeNull();
    await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'config', cfg: { modo: 'mundo', formato: 'mata' }, bots: 2 } }, arm, relogio);
    const r = await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'comecar', pool } }, arm, relogio);
    expect(r.corpo.erro).toBeNull();
    expect((r.corpo.publico as { fase: string }).fase).toBe('leilao');
    expect(JSON.stringify(r.corpo)).not.toMatch(/"token"/);
    // o prazo é o do relógio do servidor
    agora += 10_001;
    const depois = await tratar({ codigo, id: 'beto', token: 'tb', acao: { t: 'sinal' } }, arm, relogio);
    expect((depois.corpo.publico as { leilao: { n: number } }).leilao.n).toBeGreaterThan(1);
  });

  it('duas chamadas ao mesmo tempo: as duas valem (a segunda refaz em cima da primeira)', async () => {
    const base = armazemMemoria();
    // atrasa a gravação para as duas lerem a mesma versão
    const arm: Armazem = { ...base, gravar: async (c, e, v) => (await new Promise((ok) => setTimeout(ok, 5)), base.gravar(c, e, v)) };
    const relogio = () => 7_000_000;
    const codigo = ((await tratar({ id: 'ana', token: 'ta', acao: { t: 'criar', nome: 'Ana' } }, arm, relogio)).corpo.publico as { codigo: string }).codigo;
    await Promise.all([
      tratar({ codigo, id: 'beto', token: 'tb', acao: { t: 'entrar', nome: 'Beto' } }, arm, relogio),
      tratar({ codigo, id: 'caio', token: 'tc', acao: { t: 'entrar', nome: 'Caio' } }, arm, relogio),
    ]);
    const r = await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'sinal' } }, arm, relogio);
    expect((r.corpo.publico as { participantes: { nome: string }[] }).participantes.map((p) => p.nome).sort()).toEqual(['Ana', 'Beto', 'Caio']);
  });

  it('lista de salas abertas: só públicas, ainda na espera e com o dono por perto; nada de segredos', async () => {
    const arm = armazemMemoria();
    let agora = 9_000_000;
    const relogio = () => agora;
    const criar = async (id: string, nome: string, publica: boolean) => ((await tratar({ id, token: 't-' + id, acao: { t: 'criar', nome, publica } }, arm, relogio)).corpo.publico as { codigo: string }).codigo;
    const listar = async () => ((await tratar({ id: 'visitante', token: 'tv', acao: { t: 'listar' } }, arm, relogio)).corpo.salas as { codigo: string; dono: string; jogadores: number; maximo: number }[]);
    const aberta = await criar('ana', 'Ana', true);
    const fechada = await criar('beto', 'Beto', false);
    const lista = await listar();
    expect(lista.map((x) => x.codigo)).toEqual([aberta]);
    expect(lista[0]).toMatchObject({ dono: 'Ana', jogadores: 1, maximo: 16 });
    expect(JSON.stringify(lista), 'sem tokens nem ids').not.toMatch(/token|t-ana|t-beto/);
    // alguém entra: a contagem sobe
    await tratar({ codigo: aberta, id: 'caio', token: 'tc', acao: { t: 'entrar', nome: 'Caio' } }, arm, relogio);
    expect((await listar())[0].jogadores).toBe(2);
    // o dono torna a sala privada: some da lista; torna pública de novo: volta
    await tratar({ codigo: aberta, id: 'ana', token: 't-ana', acao: { t: 'config', cfg: { modo: 'mundo', formato: 'mata', publica: false }, bots: 0 } }, arm, relogio);
    expect(await listar()).toEqual([]);
    await tratar({ codigo: aberta, id: 'ana', token: 't-ana', acao: { t: 'config', cfg: { modo: 'mundo', formato: 'mata', publica: true }, bots: 0 } }, arm, relogio);
    expect((await listar()).map((x) => x.codigo)).toEqual([aberta]);
    // o dono fecha a aba (sem sinal): sai da lista; a privada nunca esteve nela
    agora += 20_000;
    expect(await listar()).toEqual([]);
    expect(fechada).toMatch(/^[A-Z2-9]{5}$/);
    // a config sem 'publica' mantém o que a sala já tinha
    await tratar({ codigo: aberta, id: 'ana', token: 't-ana', acao: { t: 'config', cfg: { modo: 'brasileirao', formato: 'pontos' }, bots: 0 } }, arm, relogio);
    expect((await listar()).map((x) => x.codigo)).toEqual([aberta]);
  });
});

describe('função leilao com a sala cheia', () => {
  it('8 técnicos mandando sinal ao mesmo tempo: o lance de um deles vale, sem erro de conflito', async () => {
    const base = armazemMemoria();
    // gravação lenta: todos leem a mesma versão e disputam a gravação
    const arm: Armazem = { ...base, gravar: async (c, e, v) => (await new Promise((ok) => setTimeout(ok, 4)), base.gravar(c, e, v)) };
    let agora = 9_000_000;
    const relogio = () => agora;
    const ids = ['ana', 'beto', 'caio', 'duda', 'eva', 'fabi', 'gil', 'hugo'];
    const codigo = ((await tratar({ id: 'ana', token: 't-ana', acao: { t: 'criar', nome: 'Ana' } }, arm, relogio)).corpo.publico as { codigo: string }).codigo;
    for (const id of ids.slice(1)) await tratar({ codigo, id, token: 't-' + id, acao: { t: 'entrar', nome: id } }, arm, relogio);
    const pool8 = recortarPool(poolLeilao(createWorld(mundoSintetico(92)), 'mundo'), 8);
    const ok = await tratar({ codigo, id: 'ana', token: 't-ana', acao: { t: 'comecar', pool: pool8 } }, arm, relogio);
    expect(ok.corpo.erro).toBeNull();
    const n = (ok.corpo.publico as { leilao: { n: number } }).leilao.n;
    // várias voltas: a cada 6 s, todos mandam sinal (a presença é regravada) e o Beto dá um lance no meio
    for (let volta = 0; volta < 3; volta++) {
      agora += 6000;
      const r = await Promise.all([
        ...ids.map((id) => tratar({ codigo, id, token: 't-' + id, acao: { t: 'sinal' } }, arm, relogio)),
        tratar({ codigo, id: 'beto', token: 't-beto', acao: { t: 'lance', n, valor: 1 + volta * 0 } }, arm, relogio),
      ]);
      expect(r.map((x) => x.status)).toEqual(r.map(() => 200));
      if (volta === 0) expect((r.at(-1)!.corpo.publico as { leilao: { lote: { lider: string } } }).leilao.lote.lider).toBe('beto');
    }
  });

  it('sala sem bots: sinal sem novidade não regrava a sala (só a presença, de 5 em 5 s)', async () => {
    const base = armazemMemoria();
    let gravacoes = 0;
    const arm: Armazem = { ...base, gravar: async (c, e, v) => (gravacoes++, base.gravar(c, e, v)) };
    let agora = 13_000_000;
    const relogio = () => agora;
    const codigo = ((await tratar({ id: 'ana', token: 'ta', acao: { t: 'criar', nome: 'Ana' } }, arm, relogio)).corpo.publico as { codigo: string }).codigo;
    await tratar({ codigo, id: 'beto', token: 'tb', acao: { t: 'entrar', nome: 'Beto' } }, arm, relogio);
    await tratar({ codigo, id: 'caio', token: 'tc', acao: { t: 'entrar', nome: 'Caio' } }, arm, relogio);
    await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'comecar', pool } }, arm, relogio);
    gravacoes = 0;
    // 4 s de sinais dos três, um por segundo cada: nada muda (lote parado, presença ainda recente)
    for (let i = 0; i < 4; i++) {
      agora += 1000;
      for (const [id, token] of [['ana', 'ta'], ['beto', 'tb'], ['caio', 'tc']]) await tratar({ codigo, id, token, acao: { t: 'sinal' } }, arm, relogio);
    }
    expect(gravacoes).toBe(0);
  });

  it('quem fica 10 s sem sinal (rede ruim) não vira ausente nem passa sozinho', async () => {
    const arm = armazemMemoria();
    let agora = 11_000_000;
    const relogio = () => agora;
    const codigo = ((await tratar({ id: 'ana', token: 'ta', acao: { t: 'criar', nome: 'Ana' } }, arm, relogio)).corpo.publico as { codigo: string }).codigo;
    await tratar({ codigo, id: 'beto', token: 'tb', acao: { t: 'entrar', nome: 'Beto' } }, arm, relogio);
    await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'comecar', pool } }, arm, relogio);
    // Beto fica 9 s sem conseguir mandar sinal; a Ana continua
    for (let i = 0; i < 9; i++) {
      agora += 1000;
      await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'sinal' } }, arm, relogio);
    }
    const r = await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'sinal' } }, arm, relogio);
    const lote = (r.corpo.publico as { leilao: { lote: { passaram: string[] } } }).leilao.lote;
    expect(lote.passaram).not.toContain('beto');
  });
});

describe('função leilao: formação', () => {
  it('o técnico troca a formação durante o leilão; formação inválida dá erro', async () => {
    const arm = armazemMemoria();
    const relogio = () => 15_000_000;
    const codigo = ((await tratar({ id: 'ana', token: 'ta', acao: { t: 'criar', nome: 'Ana' } }, arm, relogio)).corpo.publico as { codigo: string }).codigo;
    await tratar({ codigo, id: 'beto', token: 'tb', acao: { t: 'entrar', nome: 'Beto' } }, arm, relogio);
    await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'comecar', pool } }, arm, relogio);
    const r = await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'formacao', f: '3-5-2' } }, arm, relogio);
    expect(r.corpo.erro).toBeNull();
    const tecnicos = (r.corpo.publico as { leilao: { tecnicos: { id: string; formacao?: string }[] } }).leilao.tecnicos;
    expect(tecnicos.find((t) => t.id === 'ana')!.formacao).toBe('3-5-2');
    expect(tecnicos.find((t) => t.id === 'beto')!.formacao).toBeUndefined();
    expect((await tratar({ codigo, id: 'ana', token: 'ta', acao: { t: 'formacao', f: '9-9-9' } }, arm, relogio)).corpo.erro).toBe('Formação inválida.');
  });
});

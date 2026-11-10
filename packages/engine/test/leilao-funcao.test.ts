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

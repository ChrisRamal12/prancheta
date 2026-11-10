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
});

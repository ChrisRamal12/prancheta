/**
 * Gera um save solo (o mesmo formato do backup do site, .json.gz) com um atleta recém-vendido para o clube mais
 * fraco do Paraguai, parado logo antes do primeiro jogo dele na liga paraguaia. Usado pelo E2E
 * e2e/atleta-exterior.spec.ts para conferir no navegador a carreira de jogador numa liga estrangeira.
 *
 *   npx tsx scripts/save-atleta-exterior.ts [saída]      (padrão: e2e/.saves/atleta-exterior.json.gz)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { aplicarComando, createWorld, criarOferta, processarTurno, propostaParaAtleta } from '../packages/engine/src/index';
import { construirMundo } from '../packages/data/src/build';
import { lerSeeds } from './seeds';

const saida = process.argv[2] ?? join(import.meta.dirname, '..', 'e2e', '.saves', 'atleta-exterior.json.gz');
const w = createWorld(construirMundo(lerSeeds(), { seed: 2026 }));
const H = 'solo';
const ok = (r: { ok: boolean; msg: string }) => {
  if (!r.ok) throw new Error(r.msg);
};

// --proposta: atleta já evoluído (~74) no Avaí, pedindo para ser negociado, em 01/jan: as propostas do exterior
// chegam sozinhas no navegador. Grava também a lista de clubes de ligas estrangeiras (nomes curtos) ao lado do save.
if (process.argv.includes('--proposta')) {
  ok(aplicarComando(w, { seq: 1, humano: H, cmd: { tipo: 'criar_atleta', atleta: { nome: 'Craque Teste', apelido: 'Craque', pos: 'ATA', pe: 'D', nac: 'BRA', clube: 'avai', idade: 21 } } }));
  const p = w.players[w.humans[H].atleta!.jogador];
  for (let i = 0; i < p.a.length; i++) p.a[i] = Math.min(99, p.a[i] + 16);
  ok(aplicarComando(w, { seq: 2, humano: H, cmd: { tipo: 'atleta_conversa', opcao: 'negociar' } }));
  mkdirSync(dirname(saida), { recursive: true });
  writeFileSync(saida, gzipSync(JSON.stringify({ estado: w, log: [] })));
  const estrangeiros = Object.values(w.clubs).filter((c) => c.liga).map((c) => c.curto);
  writeFileSync(saida.replace(/\.json\.gz$/, '.clubes.json'), JSON.stringify(estrangeiros));
  console.log(JSON.stringify({ saida, clube: w.clubs[p.clube!].curto, estrangeiros: estrangeiros.length }));
  process.exit(0);
}
ok(aplicarComando(w, { seq: 1, humano: H, cmd: { tipo: 'criar_atleta', atleta: { nome: 'Teste Exterior', apelido: 'Exterior', pos: 'ATA', pe: 'D', nac: 'BRA', clube: w.participantes.serieC[0], idade: 19 } } }));
const pid = w.humans[H].atleta!.jogador;
const liga = (w.ligas ?? []).find((l) => l.id === 'PAR1')!;
const destino = [...liga.times].sort((a, b) => w.clubs[a].rep - w.clubs[b].rep)[0];
w.clubs[destino].fin.caixa += 50_000_000;
const of = criarOferta(w, { jogador: pid, de: destino, tipo: 'compra', valor: w.players[pid].valor * 2 });
ok(of);
propostaParaAtleta(w, H, of.oferta!);
ok(aplicarComando(w, { seq: 2, humano: H, cmd: { tipo: 'atleta_proposta', oferta: of.oferta!.id, aceitar: true } }));

// até ele estar no clube novo, com jogo da liga nos próximos dias
const comp = Object.values(w.comps).find((c) => c.tipo === 'LIGA_PAR1' && c.ano === w.ano)!;
const proximo = () => comp.fases[0].jogos.map((id) => w.fixtures[id]).filter((f) => !f.res && (f.casa === destino || f.fora === destino)).sort((a, b) => a.dia - b.dia)[0];
while (w.dia < 200 && (w.players[pid].clube !== destino || proximo().dia - w.dia > 6)) processarTurno(w, [], { maxDias: 1 });
if (w.players[pid].clube !== destino) throw new Error('a transferência não saiu');

mkdirSync(dirname(saida), { recursive: true });
writeFileSync(saida, gzipSync(JSON.stringify({ estado: w, log: [] })));
console.log(JSON.stringify({ saida, clube: w.clubs[destino].curto, liga: comp.curto, dia: w.dia, proximoJogo: proximo().dia }));

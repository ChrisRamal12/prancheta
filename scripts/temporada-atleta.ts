/**
 * Carreira de jogador (beta) sem navegador: 3 atletas (Série A, C e D) jogam a temporada 2026 inteira.
 * Aceitam toda proposta e renovação, como um jogador "ambicioso", e no fim mostra minutos, evolução e mudanças de clube.
 *   npx tsx scripts/temporada-atleta.ts
 */
import { createWorld, processarTurno, ratingAt, toISO, type ComandoEnviado, type WorldState } from '../packages/engine/src/index';
import { construirMundo } from '../packages/data/src/build';
import { lerOverrides, lerSeeds } from './seeds';

const w: WorldState = createWorld(construirMundo(lerSeeds(), { seed: 2026, overrides: lerOverrides() }));
let seq = 0;
const cmd = (humano: string, c: ComandoEnviado['cmd']): ComandoEnviado => ({ seq: ++seq, humano, cmd: c });
const ATLETAS = [
  { id: 'u1', nome: 'Atacante Série A', pos: 'ATA', clube: w.participantes.serieA[5] },
  { id: 'u2', nome: 'Meia Série C', pos: 'MEI', clube: w.participantes.serieC[3] },
  { id: 'u3', nome: 'Zagueiro Série D', pos: 'ZAG', clube: w.participantes.serieD[10] },
  { id: 'u4', nome: 'Raiz Centroavante', pos: 'ATA', clube: '', raiz: true },
] as const;
const r0 = processarTurno(
  w,
  ATLETAS.map((a) => cmd(a.id, { tipo: 'criar_atleta', atleta: { nome: a.nome, pos: a.pos, pe: 'D', nac: 'BRA', clube: a.clube, idade: 17, alt: a.pos === 'ATA' ? 188 : 180, raiz: 'raiz' in a } })),
  { maxDias: 1 },
);
for (const x of r0.resultados) if (!x.ok) console.log('falha', x.humano, x.msg);
const inicio = Object.fromEntries(ATLETAS.map((a) => {
  const p = w.players[w.humans[a.id].atleta!.jogador];
  return [a.id, { ovr: ratingAt(p.a, p.pos), pot: p.pot, clube: p.clube }];
}));
const propostas: Record<string, number> = {};
const escolhas: Record<string, number> = {};
const t0 = performance.now();
let turnos = 0;
while (w.ano === 2026 && turnos < 600) {
  const cmds: ComandoEnviado[] = [];
  for (const a of ATLETAS) {
    const at = w.humans[a.id].atleta!;
    const pid = at.jogador;
    for (const o of Object.values(w.ofertas)) {
      if (o.jogador === pid && o.aguardaHumano === 'jogador' && o.status === 'negociando') {
        propostas[a.id] = (propostas[a.id] ?? 0) + 1;
        cmds.push(cmd(a.id, { tipo: 'atleta_proposta', oferta: o.id, aceitar: true }));
      }
    }
    if (at.renovacao) cmds.push(cmd(a.id, { tipo: 'atleta_renovacao', acao: 'aceitar' }));
    if (at.evento) {
      escolhas[a.id] = (escolhas[a.id] ?? 0) + 1;
      cmds.push(cmd(a.id, { tipo: 'atleta_escolha', opcao: 0 }));
    }
  }
  const r = processarTurno(w, cmds);
  for (const x of r.resultados) if (!x.ok) console.log(toISO(w.dia), 'comando falhou', x.humano, x.tipo, x.msg);
  turnos++;
}
console.log(`temporada em ${((performance.now() - t0) / 1000).toFixed(0)} s, ${turnos} turnos, dia ${toISO(w.dia)}`);
for (const a of ATLETAS) {
  const at = w.humans[a.id].atleta!;
  const p = w.players[at.jogador];
  const jogou = at.jogos.filter((j) => j.min > 0);
  const notas = jogou.filter((j) => j.nota !== undefined).map((j) => j.nota!);
  const media = notas.length ? notas.reduce((x, y) => x + y, 0) / notas.length : 0;
  const clubes = [...new Set(at.jogos.map((j) => j.time))].map((c) => w.clubs[c]?.curto ?? w.nations[c]?.nome ?? c);
  console.log(
    `\n${a.nome} (${w.clubs[inicio[a.id].clube!]?.curto}): ovr ${inicio[a.id].ovr.toFixed(1)} → ${ratingAt(p.a, p.pos).toFixed(1)} (pot ${p.pot.toFixed(0)})`,
    `\n  relacionado ${at.jogos.length} · jogou ${jogou.length} · titular ${at.jogos.filter((j) => j.titular).length} · minutos ${at.jogos.reduce((x, j) => x + j.min, 0)}`,
    `\n  gols ${p.car.g} · assist ${p.car.a} · nota média ${media.toFixed(2)} · confiança do técnico ${p.confTec?.toFixed(0)}`,
    `\n  clube agora ${p.clube ? w.clubs[p.clube].curto : 'livre'}${p.emp ? ` (emprestado pelo ${w.clubs[p.emp.de]?.curto})` : ''} · times na temporada: ${clubes.join(', ')}`,
    `\n  propostas recebidas ${propostas[a.id] ?? 0} · contrato até ${toISO(p.contrato.fim)} · salário ${p.contrato.salario}`,
    `\n  marcos: ${at.marcos.join(', ') || '—'}`,
    `\n  saldo ${at.saldo} · fama ${at.fama} · patrocínios ${at.patrocinios?.map((x) => x.marca + ' ' + x.valorMes).join(', ') || '—'} · escolhas ${escolhas[a.id] ?? 0}`,
  );
}

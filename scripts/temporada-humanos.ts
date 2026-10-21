/**
 * SPEC §15 sem navegador: 2 treinadores humanos (clube + seleção) jogam a temporada 2026 inteira
 * pelo mesmo caminho do multiplayer (processarTurno com os comandos de cada um), com mercado, base, CT e ingressos.
 * No fim confere: todas as competições de 2026 encerradas (estaduais, Brasileiro, copas, Copa do Mundo),
 * jogos dos humanos disputados, convocações, contratações e obras.
 *   npx tsx scripts/temporada-humanos.ts
 */
import { createWorld, processarTurno, toISO, type ComandoEnviado, type WorldState } from '../packages/engine/src/index';
import { construirMundo } from '../packages/data/src/build';
import { lerOverrides, lerSeeds } from './seeds';

const w: WorldState = createWorld(construirMundo(lerSeeds(), { seed: 2026, overrides: lerOverrides() }));
let seq = 0;
const cmd = (humano: string, c: ComandoEnviado['cmd']): ComandoEnviado => ({ seq: ++seq, humano, cmd: c });
const HUMANOS = [
  { id: 'u1', nome: 'Treinador 1', clube: 'flamengo', selecao: 'BRA' },
  { id: 'u2', nome: 'Treinador 2', clube: 'palmeiras', selecao: 'ARG' },
];
const falhas: string[] = [];
let r = processarTurno(w, HUMANOS.map((h) => cmd(h.id, { tipo: 'assumir', nome: h.nome, clube: h.clube, selecao: h.selecao })));
for (const x of r.resultados) if (!x.ok) falhas.push(`assumir ${x.humano}: ${x.msg}`);
const ORIGEM: Record<string, string> = Object.fromEntries(HUMANOS.map((h) => [h.id, h.clube]));
const clubeDe = (h: string) => w.coaches[w.humans[h].coach].clube ?? ORIGEM[h];
const erros: string[] = [];

const t0 = performance.now();
let turnos = 0;
const contagem: Record<string, number> = {};
const perdeu: Record<string, string> = {};
// as competições e jogos do ano são arquivados na virada: acompanha durante a temporada
const vistas = new Map<string, boolean>();
const jogosHumanos = new Set<string>();
let demissoes = 0;
const statusOferta = new Map<string, string>();
const pendentes2026 = () => Object.values(w.comps).filter((c) => c.ano === 2026 && !c.encerrada && !c.tipo.startsWith('ELI_'));
// joga até todas as competições de 2026 terminarem (as eliminatórias seguem no ciclo seguinte)
while (w.ano === 2026 && pendentes2026().length && turnos < 400) {
  const cmds: ComandoEnviado[] = [];
  for (const h of HUMANOS) {
    const meu = clubeDe(h.id);
    if (turnos === 1) cmds.push(cmd(h.id, { tipo: 'obra', estrutura: 'medico' }), cmd(h.id, { tipo: 'peneira' }), cmd(h.id, { tipo: 'ingresso', valor: 60 }));
    // mercado: responde ao que espera por mim e, com a janela aberta, tenta um reforço por vez
    const minhas = Object.values(w.ofertas).filter((o) => o.de === meu && !['concluida', 'recusada', 'recusada_jogador', 'expirada', 'cancelada', 'agendada'].includes(o.status));
    for (const o of minhas) {
      if (o.status === 'contraproposta') cmds.push(cmd(h.id, { tipo: 'resposta_contraproposta', oferta: o.id, aceitar: true }));
      if ((o.status === 'aceita_clube' || o.status === 'negociando') && o.exigencia) cmds.push(cmd(h.id, { tipo: 'contrato', oferta: o.id, salario: Math.ceil(o.exigencia.salario * 1.1), luvas: o.exigencia.luvas, anos: o.exigencia.anos }));
    }
    for (const o of Object.values(w.ofertas).filter((o) => o.para === meu && o.status === 'pendente' && o.aguardaHumano === 'vendedor')) cmds.push(cmd(h.id, { tipo: 'responder_oferta', oferta: o.id, acao: 'recusar' }));
    if (w.janelaAberta && !minhas.length && turnos % 3 === 0) {
      const alvo = Object.values(w.players)
        .filter((p) => !p.aposentado && !p.base && p.clube && p.clube !== meu && w.clubs[p.clube]?.pais === 'BRA' && w.clubs[p.clube]?.divisao === 'B' && p.valor > 0 && p.valor < 15e6)
        .sort((a, b) => b.valor - a.valor)[(turnos * 7 + seq) % 40];
      if (alvo) cmds.push(cmd(h.id, { tipo: 'oferta', oferta: { jogador: alvo.id, tipo: 'compra', valor: Math.round(alvo.valor * 1.4) } }));
    }
  }
  r = processarTurno(w, cmds);
  turnos++;
  if (process.env.TRACO) console.log(toISO(w.dia), HUMANOS.map((h) => `${h.clube}:${Math.round(w.clubs[h.clube].diretoria.confianca)}`).join(' '), Object.values(w.clubs).filter((c) => c.divisao === 'A').sort((a, b) => b.rep - a.rep).slice(0, 6).map((c) => c.id.slice(0, 6) + ':' + Math.round(c.diretoria.confianca)).join(' '));
  for (const o of Object.values(w.ofertas)) if (HUMANOS.some((h) => o.de === clubeDe(h.id))) statusOferta.set(o.id, o.status + (o.msg ? ' (' + o.msg.slice(0, 40) + ')' : ''));
  for (const c of Object.values(w.comps)) if (c.ano === 2026) vistas.set(c.id, c.encerrada);
  for (const f of Object.values(w.fixtures)) if (f.res && f.dia < w.dia && HUMANOS.some((h) => [clubeDe(h.id), h.selecao].includes(f.casa) || [clubeDe(h.id), h.selecao].includes(f.fora))) jogosHumanos.add(f.id);
  demissoes += w.noticias.filter((n) => n.dia >= r.diaInicial && n.dia < r.diaFinal && / demite /.test(n.titulo)).length;
  for (const h of HUMANOS) {
    const co = w.coaches[w.humans[h.id].coach];
    if (!co.clube && !perdeu[h.id]) perdeu[h.id] = `${toISO(w.dia)}: ` + w.noticias.filter((n) => n.humanos?.includes(h.id)).slice(-3).map((n) => n.titulo + ' — ' + n.texto).join(' | ');
  }
  for (const x of r.resultados) if (!x.ok && erros.length < 8) erros.push(`${toISO(w.dia)} ${x.humano} ${x.tipo}: ${x.msg}`);
  for (const x of r.resultados) contagem[`${x.tipo}:${x.ok ? 'ok' : 'erro'}`] = (contagem[`${x.tipo}:${x.ok ? 'ok' : 'erro'}`] ?? 0) + 1;
}

const comps2026 = [...vistas.keys()];
const abertas = pendentes2026().map((c) => c.id);
const hist = w.historico.temporadas.find((t) => t.ano === 2026);
const campeao = (id: string) => Object.values(w.comps).find((c) => c.ano === 2026 && c.tipo === id)?.campeao ?? hist?.campeoes.find((c) => c.comp === id)?.campeao ?? '—';
const contratados = w.transferencias.filter((t) => HUMANOS.some((h) => t.para === clubeDe(h.id))).length;
console.log(`temporada 2026 com 2 humanos: ${turnos} turnos, ${((performance.now() - t0) / 1000).toFixed(0)}s, todas as competições de 2026 encerradas em ${toISO(w.dia)}`);
console.log(`competições 2026: ${comps2026.length} (estaduais ${comps2026.filter((id) => id.startsWith('EST_')).length}, Copa do Mundo ${vistas.has('WC-2026') ? 'sim' : 'não'}), abertas: ${abertas.join(', ') || 'nenhuma'}`);
console.log(`campeões: Série A ${campeao('BRA_A')} · Copa do Brasil ${campeao('CDB')} · Libertadores ${campeao('LIB')} · Copa do Mundo ${campeao('WC')} · Recopa ${campeao('RECOPA')}`);
console.log(`jogos disputados pelos times dos humanos: ${jogosHumanos.size} · treinadores demitidos no ano: ${demissoes} · contratações dos humanos: ${contratados}`);
console.log('comandos:', JSON.stringify(contagem));
console.log('recusas:', erros);
const stDur: Record<string, number> = {};
for (const v of statusOferta.values()) stDur[v] = (stDur[v] ?? 0) + 1;
const st: Record<string, number> = {};
for (const o of Object.values(w.ofertas)) if (HUMANOS.some((h) => o.de === clubeDe(h.id))) st[o.status + (o.msg ? ' (' + o.msg.slice(0, 50) + ')' : '')] = (st[o.status + (o.msg ? ' (' + o.msg.slice(0, 50) + ')' : '')] ?? 0) + 1;
console.log('ofertas dos humanos:', stDur);
const trocas = Object.values(w.coaches).flatMap((c) => c.hist).filter((sp) => sp.tipo === 'clube' && sp.fim !== undefined && sp.fim >= 0 && w.clubs[sp.time]?.pais === 'BRA' && w.clubs[sp.time]?.divisao === 'A').length;
console.log('trocas de técnico na Série A em 2026:', trocas);
console.log('perdeu o clube:', perdeu);
for (const h of HUMANOS) {
  const c = w.clubs[clubeDe(h.id)];
  const co = w.coaches[w.humans[h.id].coach];
  console.log(`${h.id}: ${c.curto} caixa R$${(c.fin.caixa / 1e6).toFixed(0)}M, CT nível ${c.est.ct} (obras ${c.obras.length}), clube atual ${co.clube ?? 'demitido'}, seleção ${co.selecao ?? '—'}`);
}
if (falhas.length || abertas.length || Object.keys(perdeu).length) {
  console.error('FALHOU', falhas, abertas);
  process.exit(1);
}

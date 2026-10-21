import type { Club, Fixture, WorldState } from '../types';
import { toCivil, yearOf } from '../core/date';
import { rngFor } from '../core/rng';
import { clamp } from '../core/math';
import { instalarHooks } from './hooks';
import { jogarPartida } from './matchday';
import type { TimedCommand } from '../match/types';
import { moveFixture, finalizeComp, generateStage } from '../competition/progress';
import { pausasClubes, emPausa, datasFifa, periodoTorneioSelecoes } from '../season/calendar';
import { startSeason } from '../season/season';
import { endSeason } from '../season/end';
import { agendarAmistosos, convocarTodas, desconvocarTodas, recalcularPosicoesRanking } from '../nations/nations';
import { atualizacaoDiaria, evolucaoMensal, riscoTreino } from '../player/development';
import { chanceLesaoTreino, gerarLesao } from '../player/injury';
import { fechamentoMensal, planejarTemporada, processarObras } from '../finance/finance';
import { mercadoIADiario, processarContratos, processarOfertas, renovacoesIA } from '../market/market';
import { scoutingDiario } from '../market/scouting';
import { avaliarDiretorias, definirMetas, isClubHuman, propostasParaHumanos } from '../career/career';
import { checarMarcos } from './achievements';
import { atualizarBase, peneiraAnual } from '../youth/youth';
import { noticia, humanosDoTime } from '../news/news';
import { elencoProfissional } from '../ai/lineup';
import { ratingAt } from '../player/attributes';

instalarHooks();

// ───────────── conflitos de datas ─────────────

function categoria(w: WorldState, f: Fixture): string {
  const c = w.comps[f.comp];
  return c?.selecoes ? 's' : c?.base ? 'b' : 'p';
}

function ocupado(w: WorldState, time: string, cat: string, dia: number, exceto?: string): boolean {
  for (const d of [dia - 1, dia, dia + 1]) {
    for (const id of w.agenda['d' + d] ?? []) {
      if (id === exceto) continue;
      const f = w.fixtures[id];
      if (!f || f.res) continue;
      if ((f.casa === time || f.fora === time) && categoria(w, f) === cat) return true;
    }
  }
  return false;
}

/** Adia jogos de menor prioridade quando um time tem dois compromissos no mesmo dia. */
export function resolverConflitos(w: WorldState, dia: number): void {
  const ids = w.agenda['d' + dia];
  if (!ids || ids.length < 2) return;
  const porTime: Record<string, Fixture[]> = {};
  for (const id of ids) {
    const f = w.fixtures[id];
    if (!f || f.res) continue;
    const cat = categoria(w, f);
    for (const t of [f.casa, f.fora]) (porTime[t + '|' + cat] ??= []).push(f);
  }
  const pausas = pausasClubes(yearOf(dia));
  for (const lista of Object.values(porTime)) {
    if (lista.length < 2) continue;
    lista.sort((a, b) => (w.comps[b.comp]?.prioridade ?? 0) - (w.comps[a.comp]?.prioridade ?? 0) || (a.id < b.id ? -1 : 1));
    for (const f of lista.slice(1)) {
      if (f.dia !== dia || f.res) continue;
      const cat = categoria(w, f);
      let novo = dia + 2;
      for (let k = 0; k < 40; k++, novo++) {
        if (cat === 'p' && emPausa(novo, pausas)) continue;
        if (ocupado(w, f.casa, cat, novo, f.id) || ocupado(w, f.fora, cat, novo, f.id)) continue;
        break;
      }
      moveFixture(w, f, novo);
      f.adiado = (f.adiado ?? 0) + 1;
      // jogo de ida adiado para depois da volta: empurra a volta
      if (f.tie && f.jogo === 1) {
        const comp = w.comps[f.comp];
        const tie = comp.fases[f.fase].ties.find((t) => t.id === f.tie);
        const volta = tie ? w.fixtures[tie.jogos[1]] : undefined;
        if (volta && !volta.res && volta.dia <= novo + 2) moveFixture(w, volta, novo + 3);
      }
    }
  }
}

// ───────────── marcos ─────────────

function torneioDoAno(w: WorldState): Set<string> {
  const s = new Set<string>();
  for (const c of Object.values(w.comps)) {
    if (!c.selecoes || c.ano !== w.ano || c.tipo === 'AMI' || c.tipo.startsWith('ELI_') || c.encerrada) continue;
    for (const t of c.fases[0].participantes) s.add(t);
  }
  return s;
}

function aplicarMarco(w: WorldState, m: string): void {
  if (m === 'janela_abre') {
    w.janelaAberta = true;
    noticia(w, 'mercado', 'Janela de transferências aberta', 'Os clubes já podem registrar novas contratações.');
  } else if (m === 'janela_fecha') {
    w.janelaAberta = false;
    noticia(w, 'mercado', 'Janela de transferências fechada', 'Agora, só jogadores livres podem ser contratados.');
  } else if (m.startsWith('convocacao:')) {
    const idx = m.split(':')[1];
    const torneio = torneioDoAno(w);
    if (idx === 'torneio') return;
    const i = Number(idx);
    agendarAmistosos(w, i);
    const j = datasFifa(w.ano)[i];
    // seleções com jogos nesta data FIFA
    const comJogos = new Set<string>();
    for (let d = j.inicio; d <= j.fim; d++) {
      for (const id of w.agenda['d' + d] ?? []) {
        const f = w.fixtures[id];
        if (w.comps[f.comp]?.selecoes) {
          comJogos.add(f.casa);
          comJogos.add(f.fora);
        }
      }
    }
    const tamTorneio = i === 1 && torneio.size > 0;
    if (tamTorneio) {
      convocarTodas(w, 26, new Set([...comJogos].filter((t) => torneio.has(t))));
      convocarTodas(w, 23, new Set([...comJogos].filter((t) => !torneio.has(t))));
    } else convocarTodas(w, 23, comJogos);
  } else if (m.startsWith('fifa_inicio:')) {
    const i = Number(m.split(':')[1]);
    const j = datasFifa(w.ano)[i];
    w.dataFifa = { inicio: j.inicio, fim: j.fim };
  } else if (m === 'fifa_fim') {
    const torneio = torneioDoAno(w);
    if (torneio.size) {
      for (const n of Object.values(w.nations)) {
        if (torneio.has(n.id)) continue;
        for (const id of n.convocados) if (w.players[id]?.convocado === n.id) delete w.players[id].convocado;
        if (!w.coaches[n.tecnico]?.humano) n.convocados = [];
      }
    } else desconvocarTodas(w);
    w.dataFifa = undefined;
    recalcularPosicoesRanking(w);
  } else if (m === 'torneio_inicio') {
    const p = periodoTorneioSelecoes(w.ano);
    // garante convocação de quem joga o torneio
    const torneio = torneioDoAno(w);
    const faltam = new Set([...torneio].filter((t) => !w.nations[t]?.convocados.length));
    if (faltam.size) convocarTodas(w, 26, faltam);
    if (p) w.dataFifa = { inicio: p.inicio, fim: p.fim, copa: true };
  } else if (m === 'torneio_fim') {
    desconvocarTodas(w);
    w.dataFifa = undefined;
    recalcularPosicoesRanking(w);
  } else if (m === 'fim_temporada') {
    endSeason(w);
  }
}

// ───────────── temporada ─────────────

/** Arquiva competições encerradas de anos anteriores. */
function arquivar(w: WorldState, novoAno: number): void {
  for (const c of Object.values(w.comps)) {
    if (c.ano >= novoAno) continue;
    if (!c.encerrada && !c.tipo.startsWith('ELI_')) {
      // força encerramento (não deveria acontecer)
      finalizeComp(w, c);
    }
    if (!c.encerrada) continue;
    for (const s of c.fases) for (const id of s.jogos) delete w.fixtures[id];
    delete w.comps[c.id];
  }
  for (const k of Object.keys(w.agenda)) {
    const d = Number(k.slice(1));
    if (d < w.dia) delete w.agenda[k];
  }
  for (const k of Object.keys(w.marcos)) {
    const d = Number(k.slice(1));
    if (d < w.dia) delete w.marcos[k];
  }
  // replays antigos
  for (const f of Object.values(w.fixtures)) if (f.replay && w.dia - f.dia > 45) delete f.replay;
}

export function iniciarTemporada(w: WorldState, ano: number): void {
  arquivar(w, ano);
  for (const p of Object.values(w.players)) {
    p.temp = {};
    p.cart = {};
    p.susp = {};
  }
  peneiraAnual(w);
  atualizarBase(w);
  recalcularElencos(w);
  startSeason(w, ano);
  prepararClubes(w);
  noticia(w, 'geral', `Começa a temporada ${ano}`, `Estaduais, Copinha e o novo calendário do futebol brasileiro estão de volta.`);
}

/** Pós-criação das competições: orçamento, metas, inscrições. */
export function prepararClubes(w: WorldState): void {
  for (const c of Object.values(w.clubs)) {
    planejarTemporada(w, c);
    if (c.pais === 'BRA') definirMetas(w, c);
    inscreverContinentais(w, c);
  }
}

export function inscreverContinentais(w: WorldState, c: Club): void {
  for (const comp of Object.values(w.comps)) {
    if (!comp.continental || comp.encerrada) continue;
    if (!comp.fases.some((s) => s.participantes.includes(c.id))) continue;
    if (c.inscritos[comp.id]?.length) continue;
    const el = elencoProfissional(w, c.id).sort((a, b) => ratingAt(b.a, b.pos) - ratingAt(a.a, a.pos));
    c.inscritos[comp.id] = el.slice(0, 50).map((p) => p.id);
  }
}

export function recalcularElencos(w: WorldState): void {
  for (const c of Object.values(w.clubs)) {
    c.elenco = [];
    c.baseIds = [];
  }
  for (const p of Object.values(w.players)) {
    if (p.aposentado || !p.clube) continue;
    const c = w.clubs[p.clube];
    if (!c) {
      p.clube = null;
      continue;
    }
    if (p.base) c.baseIds.push(p.id);
    else c.elenco.push(p.id);
  }
}

// ───────────── dia ─────────────

/** Etapa 1 do dia: virada de ano, marcos e conflitos. */
export function inicioDoDia(w: WorldState): void {
  const ano = yearOf(w.dia);
  if (ano > w.ano) iniciarTemporada(w, ano);
  for (const m of w.marcos['d' + w.dia] ?? []) aplicarMarco(w, m);
  resolverConflitos(w, w.dia);
  // fases cujas datas já passaram são regeneradas para frente
  garantirDatasFuturas(w);
}

function garantirDatasFuturas(w: WorldState): void {
  for (const id of w.agenda['d' + (w.dia - 1)] ?? []) {
    const f = w.fixtures[id];
    if (f && !f.res && f.dia < w.dia) moveFixture(w, f, w.dia + 1);
  }
}

/** Etapa 2: partidas do dia. */
export function partidasDoDia(w: WorldState, comandos: Record<string, TimedCommand[]> = {}): void {
  const ids = [...(w.agenda['d' + w.dia] ?? [])];
  for (const id of ids) {
    const f = w.fixtures[id];
    if (!f || f.res || f.dia !== w.dia) continue;
    jogarPartida(w, f, comandos[id] ?? []);
  }
}

/** Etapa 3: rotinas do fim do dia e avanço da data. */
export function fimDoDia(w: WorldState): void {
  const rng = rngFor(w.seed, 'dia', w.dia);
  atualizacaoDiaria(w, rng);
  lesoesTreino(w, rng);
  for (const c of Object.values(w.clubs)) if (c.obras.length) processarObras(w, c);
  processarContratos(w);
  processarOfertas(w);
  mercadoIADiario(w);
  scoutingDiario(w);
  checarMarcos(w);
  w.dia++;
  if (toCivil(w.dia).d === 1) inicioDoMes(w);
}

function lesoesTreino(w: WorldState, rng: ReturnType<typeof rngFor>): void {
  for (const c of Object.values(w.clubs)) {
    if (c.pais !== 'BRA') continue;
    const risco = riscoTreino(c);
    for (const id of c.elenco) {
      const p = w.players[id];
      if (!p || p.lesao || p.convocado) continue;
      if (rng.chance(chanceLesaoTreino(p.cond, c.est.medico, risco))) {
        p.lesao = gerarLesao(rng, c.est.medico, true);
        const hs = humanosDoTime(w, c.id);
        if (hs.length && p.lesao.dias >= 7) noticia(w, 'lesao', `${p.apelido} se lesiona no treino`, `${p.lesao.tipo}: cerca de ${p.lesao.dias} dias fora.`, { humanos: hs });
      }
    }
  }
}

function inicioDoMes(w: WorldState): void {
  fechamentoMensal(w);
  evolucaoMensal(w);
  renovacoesIA(w);
  avaliarDiretorias(w);
  propostasParaHumanos(w);
  insatisfacao(w);
  propostasSAF(w);
  saidaDoRadar(w);
}

/** Livres há muito tempo deixam o futebol simulado (vão para ligas menores/exterior). */
function saidaDoRadar(w: WorldState): void {
  for (const p of Object.values(w.players)) {
    if (p.aposentado || p.clube) continue;
    if (w.dia - p.contrato.fim > 150) p.aposentado = true;
  }
}

function insatisfacao(w: WorldState): void {
  for (const c of Object.values(w.clubs)) {
    if (c.pais !== 'BRA') continue;
    const el = elencoProfissional(w, c.id).sort((a, b) => ratingAt(b.a, b.pos) - ratingAt(a.a, a.pos));
    el.forEach((p, i) => {
      if (i >= 16 || p.lesao) return;
      if (p.ritmo < 40) {
        p.moral = clamp(p.moral - 6, 5, 100);
        if (p.moral < 25 && p.pers.amb > 12 && !p.insatisfeito) {
          p.insatisfeito = true;
          const hs = humanosDoTime(w, c.id);
          if (hs.length) noticia(w, 'mercado', `${p.apelido} está insatisfeito`, `Sem espaço no time, ${p.apelido} pediu para ser negociado.`, { humanos: hs });
        }
      }
    });
  }
}

/** Investidores sondam clubes humanos não-SAF (raro). */
function propostasSAF(w: WorldState): void {
  const rng = rngFor(w.seed, 'saf', w.dia);
  for (const c of Object.values(w.clubs)) {
    if (c.saf || c.pais !== 'BRA' || !isClubHuman(w, c.id) || c.propostaSAF) continue;
    if (c.fin.divida > c.fin.caixa && rng.chance(0.08)) {
      c.propostaSAF = { valor: Math.round(c.rep * c.rep * c.torcida * 3), prazo: w.dia + 30 };
      noticia(w, 'diretoria', 'Proposta de SAF', `Um grupo de investidores quer comprar o futebol do ${c.curto}. A decisão está com você e o conselho.`, { humanos: humanosDoTime(w, c.id) });
    }
    if (c.propostaSAF && w.dia > c.propostaSAF.prazo) c.propostaSAF = undefined;
  }
}

/** Dia completo (sem comandos humanos). */
export function processarDia(w: WorldState): void {
  inicioDoDia(w);
  partidasDoDia(w);
  fimDoDia(w);
}

export { generateStage };

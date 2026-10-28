import type { Club, Competition, Escalacao, Fixture, Formacao, Nation, Player, Tatica, WorldState } from '../types';
import { slotsDe } from '../match/formations';
import { atletasAtivos, timesDosAtletas } from '../career/atleta-base';
import { aposPartidaAtleta, NIVEIS_ATIVIDADE } from '../career/atleta';
import { MatchSim } from '../match/engine';
import type { MatchInput, MatchOutput, TeamSheet, TimedCommand } from '../match/types';
import {
  elegivel,
  elencoBase,
  elencoProfissional,
  escalarAuto,
  forcaElenco,
  formacaoIA,
  sheetBase,
  taticaIA,
  validarEscalacao,
} from '../ai/lineup';
import { agregadoPara, nextId, onFixturePlayed } from '../competition/progress';
import { gerarJogador } from '../player/generate';
import { clamp } from '../core/math';
import { rngFor } from '../core/rng';
import { gerarLesao } from '../player/injury';
import { receita } from '../finance/ledger';
import { aposPartidaCarreira } from '../career/career';
import { atualizarRankingFifa } from '../nations/nations';
import { noticiaResultado } from '../news/matchnews';

export function isHumanTeam(w: WorldState, time: string): boolean {
  for (const h of Object.values(w.humans)) {
    if (!h.ativo) continue;
    const c = w.coaches[h.coach];
    if (c && (c.clube === time || c.selecao === time)) return true;
  }
  return false;
}

/** Jogadores disponíveis para um time numa competição. */
export function disponiveis(w: WorldState, time: string, comp: Competition, dia: number): Player[] {
  if (comp.selecoes) {
    const n = w.nations[time];
    if (!n) return [];
    return n.convocados.map((id) => w.players[id]).filter((p) => p && elegivel(w, p, { comp, selecao: time, dia }));
  }
  const base = comp.base;
  let lista = base ? elencoBase(w, time) : elencoProfissional(w, time);
  lista = lista.filter((p) => elegivel(w, p, { comp, dia }, time));
  if (!base && lista.length < 14) {
    // completa com a base
    const extra = elencoBase(w, time).filter((p) => elegivel(w, p, { comp, dia }, time));
    lista = [...lista, ...extra.sort((a, b) => b.pot - a.pot).slice(0, 16 - lista.length)];
  }
  if (base && lista.length < 14) {
    const extra = elencoProfissional(w, time).filter((p) => elegivel(w, p, { comp, dia }, time));
    lista = [...lista, ...extra.slice(0, 16 - lista.length)];
  }
  return lista;
}

function taticaDoTime(w: WorldState, time: string): { tatica: Tatica; esc?: Escalacao; cores: [string, string]; nome: string; sigla: string; coach?: string } {
  const c = w.clubs[time];
  if (c) return { tatica: c.tatica, esc: c.escalacao, cores: [c.cores[0], c.cores[1]], nome: c.curto, sigla: c.sigla, coach: c.tecnico };
  const n = w.nations[time] as Nation;
  return { tatica: n.tatica, esc: n.escalacao, cores: n.cores, nome: n.nome, sigla: n.id, coach: n.tecnico };
}

/** Monta a ficha de um time para a partida. */
export function montarFicha(w: WorldState, f: Fixture, time: string, casa: boolean, adversario: string, somenteLeitura = false): TeamSheet {
  const comp = w.comps[f.comp];
  const info = taticaDoTime(w, time);
  let jogadores = disponiveis(w, time, comp, f.dia);
  if (jogadores.length < 14) jogadores = [...jogadores, ...emergencia(w, time, comp, f, 14 - jogadores.length, jogadores)];
  const humano = isHumanTeam(w, time) && !comp.base;
  let tatica: Tatica;
  let esc: Escalacao;
  if (humano) {
    tatica = { ...info.tatica };
    esc = validarEscalacao(info.esc, jogadores, slotsDe(tatica));
  } else {
    const coach = info.coach ? w.coaches[info.coach] : undefined;
    const pref = coach?.estilo ?? info.tatica.formacao;
    // avaliar todas as formações custa caro: a escolha fica guardada no time e é refeita a cada 7 dias
    const ent = w.clubs[time] ?? w.nations[time];
    let form: Formacao;
    if (ent?.formacaoIA && f.dia - ent.formacaoIA.dia < 7) form = ent.formacaoIA.f;
    else {
      form = formacaoIA(pref, jogadores);
      // em modo leitura (prévias na interface) nada é gravado: o estado do mundo precisa ficar idêntico entre clientes
      if (ent && !somenteLeitura) ent.formacaoIA = { f: form, dia: f.dia };
    }
    const advJog = disponiveis(w, adversario, comp, f.dia);
    tatica = taticaIA(info.tatica, forcaElenco(jogadores), forcaElenco(advJog), casa, form);
    const poupar = comp.importancia <= 2 ? 0.8 : comp.importancia === 3 ? 0.3 : 0;
    esc = escalarAuto(jogadores, form, poupar);
  }
  const entrosamento = comp.selecoes ? 0.85 : 1;
  return sheetBase(time, info.nome, info.sigla, info.cores, tatica, esc, jogadores, !humano, entrosamento, f.dia);
}

export function montarInput(w: WorldState, f: Fixture, eventos = false, somenteLeitura = false): MatchInput {
  const comp = w.comps[f.comp];
  const stage = comp.fases[f.fase];
  const casa = montarFicha(w, f, f.casa, true, f.fora, somenteLeitura);
  const fora = montarFicha(w, f, f.fora, false, f.casa, somenteLeitura);
  const clubCasa = w.clubs[f.casa];
  // fator casa calibrado pelo Brasileirão real (mandante vence ~47%, visitante ~26%)
  const mando = f.neutro ? 0 : 0.024 + (clubCasa ? clamp(clubCasa.torcida / 40000, 0, 1) * 0.012 : 0.006);
  // carreira de jogador: o atleta relacionado ganha momentos de decisão na partida
  const dono = atletasAtivos(w).find(({ p }) => casa.jogadores[p.id] || fora.jogadores[p.id]);
  const atleta = dono?.p.id;
  const nivel = NIVEIS_ATIVIDADE[dono?.at.atividade ?? 1];
  return {
    casa,
    fora,
    ctx: {
      seed: `${w.seed}:${f.id}`,
      neutro: !!f.neutro,
      decisivo: !!f.decisivo,
      prorrogacao: !!stage?.prorrogacao && !!f.decisivo,
      agregado: agregadoPara(w, f),
      mando,
      classico: !!f.classico,
      maxSubs: 5,
      eventos,
      ...(atleta ? { atleta, ...(nivel.max !== 9 ? { momentos: { max: nivel.max, intervalo: nivel.intervalo } } : {}) } : {}),
    },
  };
}

/** Público estimado e renda. */
export function publicoRenda(w: WorldState, f: Fixture): { publico: number; renda: number } {
  const comp = w.comps[f.comp];
  const c = w.clubs[f.casa];
  if (comp.selecoes) {
    const base = 20000 + comp.importancia * 9000;
    return { publico: Math.round(base * (0.8 + rngFor(f.id, 'pub').next() * 0.4)), renda: 0 };
  }
  if (!c) return { publico: 5000, renda: 0 };
  const torcidaAbs = c.torcida * 1000;
  let pub = Math.sqrt(torcidaAbs) * 9;
  pub *= 0.55 + comp.importancia * 0.15;
  if (comp.base) pub *= 0.08;
  if (f.classico) pub *= 1.35;
  const elenco = elencoProfissional(w, c.id);
  const moral = elenco.length ? elenco.reduce((a, p) => a + p.moral, 0) / elenco.length : 60;
  pub *= 0.75 + moral / 200;
  pub *= 0.85 + c.organizada.humor / 500;
  const ref = precoReferencia(c);
  pub *= clamp(1.25 - (c.fin.ingresso / ref - 1) * 0.6, 0.35, 1.4);
  pub *= 0.9 + rngFor(f.id, 'pub').next() * 0.2;
  const publico = Math.round(clamp(pub, 300, c.estadio.cap));
  const renda = Math.round(publico * c.fin.ingresso * (0.82 + c.est.estadio * 0.012));
  return { publico, renda };
}

export function precoReferencia(c: Club): number {
  switch (c.divisao) {
    case 'A':
      return 60;
    case 'B':
      return 40;
    case 'C':
      return 25;
    case 'D':
      return 18;
    default:
      return c.pais === 'BRA' ? 15 : 40;
  }
}

/** Simula e aplica uma partida ao mundo. */
export function jogarPartida(w: WorldState, f: Fixture, comandos: TimedCommand[] = []): MatchOutput {
  const input = montarInput(w, f);
  const sim = new MatchSim(input, comandos);
  const out = sim.runToEnd();
  aplicarResultado(w, f, input, out);
  const atletas = timesDosAtletas(w);
  if (atletas.has(f.casa) || atletas.has(f.fora)) aposPartidaAtleta(w, f, input, out);
  if (isHumanTeam(w, f.casa) || isHumanTeam(w, f.fora) || atletas.has(f.casa) || atletas.has(f.fora)) {
    f.replay = { input, comandos };
  } else if (f.res) {
    // economiza espaço: notas e números individuais só para jogos com humanos
    f.res.notas = {};
    delete f.res.estat;
  }
  return out;
}

export function aplicarResultado(w: WorldState, f: Fixture, input: MatchInput, out: MatchOutput): void {
  const comp = w.comps[f.comp];
  const { publico, renda } = publicoRenda(w, f);
  out.res.publico = publico;
  out.res.renda = renda;
  f.res = out.res;
  const casaC = w.clubs[f.casa];
  if (casaC && renda > 0) {
    if (f.neutro) {
      receita(w, casaC, 'bilheteria', renda * 0.4);
      const fc = w.clubs[f.fora];
      if (fc) receita(w, fc, 'bilheteria', renda * 0.4);
    } else receita(w, casaC, 'bilheteria', renda);
  }
  // suspensões cumpridas (quem estava suspenso nesta competição)
  for (const time of [f.casa, f.fora]) cumprirSuspensoes(w, time, comp);
  const rng = rngFor(w.seed, f.id, 'pos');
  const participantes = new Set([...out.participantes[0], ...out.participantes[1]]);
  const gols: Record<string, number> = {};
  const assists: Record<string, number> = {};
  for (const g of out.res.gols) {
    gols[g.jogador] = (gols[g.jogador] ?? 0) + 1;
    if (g.assist) assists[g.assist] = (assists[g.assist] ?? 0) + 1;
    comp.artilharia[g.jogador] = (comp.artilharia[g.jogador] ?? 0) + 1;
  }
  const amarelos: Record<string, number> = {};
  const vermelhos = new Set<string>();
  for (const c of out.res.cartoes) {
    if (c.vermelho) vermelhos.add(c.jogador);
    else amarelos[c.jogador] = (amarelos[c.jogador] ?? 0) + 1;
  }
  const lesionados = new Set(out.res.lesoes.map((l) => l.jogador));
  const venc = out.res.gc === out.res.gf ? -1 : out.res.gc > out.res.gf ? 0 : 1;
  for (const side of [0, 1] as const) {
    const time = side === 0 ? f.casa : f.fora;
    const sheet = side === 0 ? input.casa : input.fora;
    const resultado = venc === -1 ? 0 : venc === side ? 1 : -1;
    for (const pid of Object.keys(sheet.jogadores)) {
      const p = w.players[pid];
      if (!p) continue;
      if (participantes.has(pid)) {
        const st = (p.temp[comp.id] ??= { j: 0, g: 0, a: 0, ca: 0, cv: 0, nota: 0, min: 0 });
        const nota = out.res.notas[pid] ?? 6;
        st.j++;
        st.min += out.minutos[pid] ?? 0;
        st.nota = Math.round((st.nota + nota) * 10) / 10;
        st.g += gols[pid] ?? 0;
        st.a += assists[pid] ?? 0;
        // goleiro em campo por ao menos meio jogo: gols sofridos / jogo sem sofrer gol
        if (p.pos === 'GOL' && (out.minutos[pid] ?? 0) >= 45) {
          const sofridos = side === 0 ? out.res.gf : out.res.gc;
          st.gs = (st.gs ?? 0) + sofridos;
          if (sofridos === 0) st.sg = (st.sg ?? 0) + 1;
        }
        if (comp.selecoes) {
          p.sel.j++;
          p.sel.g += gols[pid] ?? 0;
        } else if (!comp.base) {
          p.car.j++;
          p.car.g += gols[pid] ?? 0;
          p.car.a += assists[pid] ?? 0;
        }
        if (gols[pid] && !comp.base) {
          const at = (w.historico.artilheirosTodos[pid] ??= { nome: p.apelido, gols: 0, ultimoTime: time });
          at.gols += gols[pid];
          at.ultimoTime = time;
        }
        p.cond = out.condFinal[pid] ?? p.cond;
        p.ritmo = clamp(p.ritmo + (out.minutos[pid] ?? 0) / 5, 0, 100);
        p.forma = clamp(p.forma * 0.65 + (50 + (nota - 6.3) * 16) * 0.35, 0, 100);
        p.moral = clamp(p.moral + resultado * (f.classico ? 4 : 2.5) + (nota - 6.5) * 1.5, 5, 100);
        p.semJogar = 0;
        if (amarelos[pid]) {
          st.ca += amarelos[pid];
          if (!vermelhos.has(pid)) {
            p.cart[comp.tipo] = (p.cart[comp.tipo] ?? 0) + amarelos[pid];
            if ((p.cart[comp.tipo] ?? 0) >= 3) {
              p.susp[comp.tipo] = (p.susp[comp.tipo] ?? 0) + 1;
              p.cart[comp.tipo] = 0;
            }
          }
        }
        if (vermelhos.has(pid)) {
          st.cv++;
          const direto = !amarelos[pid] || amarelos[pid] < 2;
          p.susp[comp.tipo] = (p.susp[comp.tipo] ?? 0) + (direto && rng.chance(0.4) ? 2 : 1);
        }
        if (lesionados.has(pid)) {
          const club = p.clube ? w.clubs[p.clube] : undefined;
          p.lesao = gerarLesao(rng, club?.est.medico ?? 5);
        }
      } else if (!comp.base) {
        p.moral = clamp(p.moral + resultado * 1 - 0.3, 5, 100);
      }
    }
    if (!comp.base) aposPartidaCarreira(w, f, time, resultado, side);
  }
  if (comp.selecoes) atualizarRankingFifa(w, f, comp);
  if (!comp.base) noticiaResultado(w, f, comp);
  onFixturePlayed(w, f);
}

function cumprirSuspensoes(w: WorldState, time: string, comp: Competition): void {
  const lista: string[] = comp.selecoes ? (w.nations[time]?.convocados ?? []) : (w.clubs[time]?.elenco ?? []).concat(comp.base ? (w.clubs[time]?.baseIds ?? []) : []);
  for (const id of lista) {
    const p = w.players[id];
    if (p && (p.susp[comp.tipo] ?? 0) > 0) {
      p.susp[comp.tipo]--;
      if (p.susp[comp.tipo] <= 0) delete p.susp[comp.tipo];
    }
  }
}

const POS_EMERG: import('../types').Pos[] = ['GOL', 'ZAG', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA', 'ATA', 'MC', 'ZAG'];

/** Completa o elenco com jogadores de emergência (garotos promovidos às pressas / convocados extras). */
function emergencia(w: WorldState, time: string, comp: Competition, f: Fixture, n: number, ja: Player[]): Player[] {
  const rng = rngFor(w.seed, f.id, 'emerg', time);
  const out: Player[] = [];
  const temGol = ja.some((p) => p.pos === 'GOL');
  const club = w.clubs[time];
  const nation = w.nations[time];
  for (let i = 0; i < n; i++) {
    const pos = i === 0 && !temGol ? 'GOL' : POS_EMERG[(i + 1) % POS_EMERG.length];
    const id = nextId(w, 'pe');
    const nivel = club ? 30 + club.rep * 0.3 : 40 + (nation?.rep ?? 40) * 0.3;
    const p = gerarJogador(rng, {
      id,
      nac: club ? (club.pais === 'BRA' ? 'BRA' : club.pais) : time,
      pos,
      ovr: Math.round(nivel),
      idade: club ? rng.int(18, 21) : rng.int(22, 30),
      dia: w.dia,
      clube: club ? time : null,
      repClube: club?.rep ?? 40,
      agente: Object.keys(w.agentes)[0] ?? 'ag0',
    });
    w.players[id] = p;
    if (club) club.elenco.push(id);
    if (nation) {
      nation.convocados.push(id);
      p.convocado = time;
    }
    out.push(p);
  }
  void comp;
  return out;
}

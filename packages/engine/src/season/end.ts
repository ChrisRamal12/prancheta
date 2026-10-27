import type { Club, Competition, Player, TemporadaHist, WorldState } from '../types';
import { ehAtletaHumano, humanoDoAtleta } from '../career/atleta-base';
import { atualizarLigas, calcularParticipantes } from './qualification';
import { premiarLiga } from '../finance/finance';
import { avaliarMetas, coachDoTime, demitir, isClubHuman } from '../career/career';
import { ageAt } from '../core/date';
import { clamp } from '../core/math';
import { rngFor } from '../core/rng';
import { groupStandings } from '../competition/progress';
import { noticia, humanosDoTime, nomeTime } from '../news/news';
import { ratingAt } from '../player/attributes';
import { gerarJogador } from '../player/generate';
import { agenteAleatorio } from '../youth/youth';
import { nextId } from '../competition/progress';
import { limparScouting } from '../market/scouting';
import { premiosDaTemporada } from './premios';
import type { Pos } from '../types';

function artilheiro(w: WorldState, c: Competition): TemporadaHist['artilheiros'][number] | null {
  let best: string | null = null;
  let g = 0;
  for (const [pid, n] of Object.entries(c.artilharia)) {
    if (n > g) {
      g = n;
      best = pid;
    }
  }
  if (!best) return null;
  const p = w.players[best];
  return { comp: c.tipo, jogador: best, nome: p?.apelido ?? '?', time: p?.clube ?? '', gols: g };
}

/** Fim de temporada (20/dez). */
export function endSeason(w: WorldState): void {
  const ano = w.ano;
  const comps = Object.values(w.comps).filter((c) => c.ano === ano);
  for (const c of comps) if (c.divisao) premiarLiga(w, c);

  // histórico
  const hist: TemporadaHist = { ano, campeoes: [], artilheiros: [] };
  for (const c of comps) {
    if (c.campeao) hist.campeoes.push({ comp: c.tipo, nome: c.nome, campeao: c.campeao, vice: c.vice });
    const a = artilheiro(w, c);
    if (a && !c.base) hist.artilheiros.push(a);
  }
  // bola de ouro: melhor média na Série A (mín. 15 jogos)
  const serieA = w.comps[`BRA_A-${ano}`];
  if (serieA) {
    let best: Player | null = null;
    let bm = 0;
    for (const p of Object.values(w.players)) {
      const st = p.temp[serieA.id];
      if (!st || st.j < 15) continue;
      const m = st.nota / st.j + st.g * 0.01;
      if (m > bm) {
        bm = m;
        best = p;
      }
    }
    if (best) {
      hist.bolaDeOuro = { jogador: best.id, nome: best.apelido, time: best.clube ?? '' };
      noticia(w, 'geral', `${best.apelido} é o craque do Brasileirão ${ano}`, `Com média ${bm.toFixed(2)}, ${best.apelido} (${nomeTime(w, best.clube ?? '')}) foi eleito o melhor jogador da Série A.`);
      if (best.car.g >= 0) w.historico.hallDaFama.push({ jogador: best.id, nome: best.apelido, motivo: `Craque do Brasileirão ${ano}`, ano });
    }
  }
  hist.premios = premiosDaTemporada(w, ano);
  const bo = hist.premios.find((p) => p.id === 'bola_de_ouro');
  if (bo?.jogador) w.historico.hallDaFama.push({ jogador: bo.jogador, nome: bo.nomeJogador ?? '', motivo: `Bola de Ouro ${ano}`, ano });
  w.historico.temporadas.push(hist);

  // metas e reputação dos clubes
  for (const club of Object.values(w.clubs)) {
    if (club.pais !== 'BRA') continue;
    const saldo = avaliarMetas(w, club);
    club.diretoria.confianca = clamp(club.diretoria.confianca + saldo * 18, 0, 100);
    const coach = coachDoTime(w, club.id);
    if (coach) coach.rep = clamp(coach.rep + saldo * 3, 1, 99);
    if (coach?.humano) {
      noticia(w, 'diretoria', 'Balanço da temporada', saldo >= 0.3 ? 'A diretoria está satisfeita com o cumprimento das metas.' : saldo <= -0.3 ? 'A diretoria ficou decepcionada com a temporada.' : 'Temporada dentro do esperado, segundo a diretoria.', { humanos: [coach.humano] });
    } else if (club.diretoria.confianca < 30 && !isClubHuman(w, club.id)) {
      demitir(w, club.id, 'Temporada abaixo das expectativas.');
    }
  }
  atualizarReputacoes(w, ano);

  // próxima temporada
  const { sobem, caem } = atualizarLigas(w, ano);
  for (const id of [...sobem, ...caem]) {
    const hs = humanosDoTime(w, id);
    if (hs.length) noticia(w, 'geral', sobem.includes(id) ? `${nomeTime(w, id)} conquista o acesso!` : `${nomeTime(w, id)} é rebaixado`, sobem.includes(id) ? 'O clube sobe para a primeira divisão do país.' : 'O clube cai para a segunda divisão do país.', { humanos: hs });
  }
  w.participantes = calcularParticipantes(w, ano);

  // jogadores: histórico, aposentadorias
  aposentadorias(w);
  reporElencosEstrangeiros(w);
  limparScouting(w);
}

function atualizarReputacoes(w: WorldState, ano: number): void {
  const pesoTitulo: Record<string, number> = { LIB: 6, BRA_A: 4, CDB: 3, SUL: 3, BRA_B: 2, SUPER: 1, RECOPA: 1, NE: 1, BRA_C: 1, BRA_D: 1 };
  for (const c of Object.values(w.comps)) {
    if (c.ano !== ano || !c.campeao) continue;
    const club = w.clubs[c.campeao];
    if (!club) continue;
    const p = pesoTitulo[c.tipo] ?? (c.tipo.startsWith('EST_') ? 0.5 : 0);
    club.rep = clamp(club.rep + p, 5, 99);
    if (p >= 2) club.torcida = Math.round(club.torcida * 1.01);
  }
  const A = w.comps[`BRA_A-${ano}`];
  if (A) {
    const tab = groupStandings(w, A, 0, 0).map((r) => r.time);
    tab.slice(-4).forEach((t) => {
      if (w.clubs[t]) w.clubs[t].rep = clamp(w.clubs[t].rep - 3, 5, 99);
    });
  }
  // deriva para a base da divisão
  const baseDiv: Record<string, number> = { A: 68, B: 52, C: 40, D: 30 };
  for (const c of Object.values(w.clubs)) {
    if (c.pais !== 'BRA') continue;
    const alvo = c.divisao ? baseDiv[c.divisao] : 22;
    c.rep = clamp(Math.round((c.rep + (alvo - c.rep) * 0.04) * 10) / 10, 5, 99);
  }
}

function aposentadorias(w: WorldState): void {
  const rng = rngFor(w.seed, 'aposent', w.ano);
  for (const p of Object.values(w.players)) {
    if (p.aposentado) continue;
    // histórico da temporada
    let j = 0;
    let g = 0;
    for (const [cid, st] of Object.entries(p.temp)) {
      const c = w.comps[cid];
      // como o total da carreira (p.car): base e seleção não entram
      if (c && !c.selecoes && !c.base) {
        j += st.j;
        g += st.g;
      }
    }
    if (j > 0) {
      const last = p.hist[p.hist.length - 1];
      if (last && last.ano === w.ano && last.clube === p.clube) {
        last.j += j;
        last.g += g;
      } else p.hist.push({ ano: w.ano, clube: p.clube ?? '', j, g });
      if (p.hist.length > 25) p.hist.splice(0, p.hist.length - 25);
    }
    const idade = ageAt(p.nasc, w.dia);
    const o = ratingAt(p.a, p.pos);
    let chance = 0;
    if (idade >= 41) chance = 1;
    else if (idade >= 38) chance = 0.6;
    else if (idade >= 35) chance = 0.25 + (idade - 35) * 0.1;
    else if (idade >= 33 && o < 55) chance = 0.25;
    if (!p.clube && idade >= 31) chance += 0.35;
    if (!p.clube && p.gerado && idade >= 27) chance += 0.2;
    // carreira de jogador: o humano decide quando parar (até os 40)
    const atleta = humanoDoAtleta(w, p.id);
    if (atleta) {
      if (idade >= 40) {
        aposentar(w, p);
        w.humans[atleta].atleta!.aposentado = true;
        noticia(w, 'carreira', `${p.apelido} encerra a carreira`, `Aos ${idade} anos, ${p.apelido} se despede dos gramados: ${p.car.j} jogos e ${p.car.g} gols.`, { humanos: [atleta] });
      }
      continue;
    }
    if (rng.chance(chance)) aposentar(w, p);
  }
  // remove aposentados sem relevância histórica
  for (const [id, p] of Object.entries(w.players)) {
    if (!p.aposentado) continue;
    const notavel = p.car.g >= 100 || p.sel.j >= 50 || w.historico.hallDaFama.some((h) => h.jogador === id) || ehAtletaHumano(w, id);
    if (!notavel) delete w.players[id];
  }
}

export function aposentar(w: WorldState, p: Player): void {
  const c = p.clube ? w.clubs[p.clube] : undefined;
  if (c) {
    c.elenco = c.elenco.filter((x) => x !== p.id);
    c.baseIds = c.baseIds.filter((x) => x !== p.id);
    const hs = humanosDoTime(w, c.id);
    if (hs.length) noticia(w, 'geral', `${p.apelido} anuncia aposentadoria`, `Aos ${ageAt(p.nasc, w.dia)} anos, ${p.apelido} pendura as chuteiras.`, { humanos: hs });
  }
  p.aposentado = true;
  p.clube = null;
  if (p.car.g >= 150 || p.sel.j >= 80) w.historico.hallDaFama.push({ jogador: p.id, nome: p.apelido, motivo: `${p.car.g} gols na carreira, ${p.sel.j} jogos pela seleção`, ano: w.ano });
}

const POS_REPOR: Pos[] = ['GOL', 'ZAG', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MC', 'MEI', 'PD', 'PE', 'ATA', 'ATA'];

/** Clubes estrangeiros repõem elenco com jogadores gerados (mercado global). */
function reporElencosEstrangeiros(w: WorldState): void {
  for (const c of Object.values(w.clubs)) {
    if (c.pais === 'BRA') continue;
    const rng = rngFor(w.seed, 'repor', c.id, w.ano);
    let n = c.elenco.filter((id) => w.players[id]?.clube === c.id).length;
    while (n < 24) {
      const pos = rng.pick(POS_REPOR);
      const ovr = Math.round(clamp(rng.gauss(40 + c.rep * 0.42, 4), 35, 90));
      const id = nextId(w, 'pg');
      const idade = rng.int(18, 30);
      const p = gerarJogador(rng, { id, nac: c.pais === 'ENG' ? 'ENG' : c.pais, pos, ovr, idade, dia: w.dia, clube: c.id, repClube: c.rep, agente: agenteAleatorio(w, rng) });
      w.players[id] = p;
      c.elenco.push(id);
      n++;
    }
  }
}

export type { Club };

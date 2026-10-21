import type { Competition, Player, Pos, Premio, StatLinha, WorldState } from '../types';
import { ageAt } from '../core/date';
import { ratingAt } from '../player/attributes';
import { noticia, nomeTime } from '../news/news';

/** Líderes estatísticos de uma competição (artilharia, assistências, goleiros), a partir de `p.temp`. */
export interface LiderStat {
  jogador: string;
  nome: string;
  pos: Pos;
  time: string;
  j: number;
  g: number;
  a: number;
  nota: number;
  gs: number;
  sg: number;
}

export function lideresDaCompeticao(w: WorldState, compId: string): LiderStat[] {
  const out: LiderStat[] = [];
  for (const p of Object.values(w.players)) {
    const st: StatLinha | undefined = p.temp[compId];
    if (!st || !st.j) continue;
    out.push({ jogador: p.id, nome: p.apelido, pos: p.pos, time: p.clube ?? p.nac, j: st.j, g: st.g, a: st.a, nota: st.nota / st.j, gs: st.gs ?? 0, sg: st.sg ?? 0 });
  }
  return out;
}

const ordenar = <T,>(xs: T[], ...chaves: ((x: T) => number)[]) =>
  [...xs].sort((a, b) => {
    for (const k of chaves) {
      const d = k(b) - k(a);
      if (d) return d;
    }
    return 0;
  });

/** Seleção do campeonato (4-3-3): melhor média por posição, com mínimo de jogos. */
function selecaoDoCampeonato(ls: LiderStat[], minJogos: number): LiderStat[] {
  const vagas: [Pos[], number][] = [[['GOL'], 1], [['LD'], 1], [['ZAG'], 2], [['LE'], 1], [['VOL', 'MC'], 2], [['MEI'], 1], [['PD', 'PE'], 2], [['ATA'], 1]];
  const usados = new Set<string>();
  const xi: LiderStat[] = [];
  for (const [pos, n] of vagas) {
    const c = ordenar(ls.filter((l) => pos.includes(l.pos) && l.j >= minJogos && !usados.has(l.jogador)), (l) => l.nota + l.g * 0.004 + l.a * 0.003);
    for (const l of c.slice(0, n)) {
      usados.add(l.jogador);
      xi.push(l);
    }
  }
  return xi;
}

function registrar(w: WorldState, prem: Premio[], p: Omit<Premio, 'ano'>, ano: number): void {
  const item = { ano, ...p };
  prem.push(item);
  const jog = p.jogador ? w.players[p.jogador] : undefined;
  if (jog) (jog.premios ??= []).push({ ano, nome: p.nome });
}

/** Prêmios de uma competição de pontos corridos ou torneio (craque, artilheiro, garçom, luva, revelação, seleção). */
function premiosDaCompeticao(w: WorldState, c: Competition, rotulo: string, ano: number, prem: Premio[]): void {
  const ls = lideresDaCompeticao(w, c.id);
  if (!ls.length) return;
  const maxJ = Math.max(...ls.map((l) => l.j));
  const minJ = Math.max(3, Math.round(maxJ * 0.45));
  const regulares = ls.filter((l) => l.j >= minJ);
  const craque = ordenar(regulares, (l) => l.nota + l.g * 0.006 + l.a * 0.004)[0];
  if (craque) registrar(w, prem, { id: `craque_${c.tipo}`, nome: `Craque ${rotulo}`, jogador: craque.jogador, nomeJogador: craque.nome, time: craque.time, valor: `média ${craque.nota.toFixed(2)}` }, ano);
  const art = ordenar(ls, (l) => l.g, (l) => -l.j)[0];
  if (art?.g) registrar(w, prem, { id: `artilheiro_${c.tipo}`, nome: `Artilheiro ${rotulo}`, jogador: art.jogador, nomeJogador: art.nome, time: art.time, valor: `${art.g} gols` }, ano);
  const gar = ordenar(ls, (l) => l.a, (l) => -l.j)[0];
  if (gar?.a) registrar(w, prem, { id: `garcom_${c.tipo}`, nome: `Rei das assistências ${rotulo}`, jogador: gar.jogador, nomeJogador: gar.nome, time: gar.time, valor: `${gar.a} assistências` }, ano);
  const luva = ordenar(ls.filter((l) => l.pos === 'GOL' && l.j >= minJ), (l) => -(l.gs / l.j), (l) => l.sg)[0];
  if (luva) registrar(w, prem, { id: `luva_${c.tipo}`, nome: `Luva de Ouro ${rotulo}`, jogador: luva.jogador, nomeJogador: luva.nome, time: luva.time, valor: `${(luva.gs / luva.j).toFixed(2)} gols sofridos/jogo · ${luva.sg} jogos sem sofrer gol` }, ano);
  const rev = ordenar(regulares.filter((l) => ageAt(w.players[l.jogador].nasc, w.dia) <= 21), (l) => l.nota + l.g * 0.006)[0];
  if (rev) registrar(w, prem, { id: `revelacao_${c.tipo}`, nome: `Revelação ${rotulo}`, jogador: rev.jogador, nomeJogador: rev.nome, time: rev.time, valor: `${ageAt(w.players[rev.jogador].nasc, w.dia)} anos · média ${rev.nota.toFixed(2)}` }, ano);
  for (const l of selecaoDoCampeonato(ls, minJ)) registrar(w, prem, { id: `selecao_${c.tipo}`, nome: `Seleção ${rotulo}`, jogador: l.jogador, nomeJogador: l.nome, time: l.time, valor: l.pos }, ano);
}

/**
 * Bola de Ouro do mundo do jogo: desempenho do ano inteiro (clubes, continentais e seleções),
 * ponderado pela importância das competições, mais um peso pelo nível do jogador.
 */
function bolaDeOuro(w: WorldState, ano: number): Player | null {
  const comps = Object.values(w.comps).filter((c) => c.ano === ano && !c.base);
  let melhor: Player | null = null;
  let ms = -Infinity;
  for (const p of Object.values(w.players)) {
    if (p.aposentado) continue;
    let jogos = 0;
    let pontos = 0;
    for (const c of comps) {
      const st = p.temp[c.id];
      if (!st?.j) continue;
      const peso = c.tipo === 'WC' ? 3 : c.continental ? 1.8 : c.tipo === 'BRA_A' ? 1.4 : (c.importancia ?? 2) / 3;
      jogos += st.j;
      pontos += ((st.nota / st.j - 6.2) * st.j + st.g * 0.35 + st.a * 0.2) * peso;
    }
    if (jogos < 20) continue;
    const s = pontos / Math.sqrt(jogos) + ratingAt(p.a, p.pos) * 0.08;
    if (s > ms) {
      ms = s;
      melhor = p;
    }
  }
  return melhor;
}

/** Calcula e registra todos os prêmios da temporada `ano` (chamado no fim da temporada). */
export function premiosDaTemporada(w: WorldState, ano: number): Premio[] {
  const prem: Premio[] = [];
  const bo = bolaDeOuro(w, ano);
  if (bo) {
    registrar(w, prem, { id: 'bola_de_ouro', nome: 'Bola de Ouro', jogador: bo.id, nomeJogador: bo.apelido, time: bo.clube ?? bo.nac }, ano);
    noticia(w, 'geral', `${bo.apelido} ganha a Bola de Ouro ${ano}`, `${bo.apelido} (${nomeTime(w, bo.clube ?? bo.nac)}) foi eleito o melhor jogador do mundo na temporada ${ano}.`);
  }
  const alvo: [string, string][] = [
    [`BRA_A-${ano}`, 'do Brasileirão'],
    [`BRA_B-${ano}`, 'da Série B'],
    [`CDB-${ano}`, 'da Copa do Brasil'],
    [`LIB-${ano}`, 'da Libertadores'],
    [`SUL-${ano}`, 'da Sul-Americana'],
    [`WC-${ano}`, 'da Copa do Mundo'],
  ];
  for (const [id, rotulo] of alvo) {
    const c = w.comps[id];
    if (c) premiosDaCompeticao(w, c, rotulo, ano, prem);
  }
  return prem;
}

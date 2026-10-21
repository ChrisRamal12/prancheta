import type { Competition, Fixture, Nation, Player, Pos, WorldState } from '../types';
import { ratingAt } from '../player/attributes';
import { ageAt } from '../core/date';
import { clamp, dpow } from '../core/math';
import { addFixture, nextId } from '../competition/progress';
import { rngFor } from '../core/rng';
import { datasFifa } from '../season/calendar';
import { humanosDoTime, noticia } from '../news/news';

const GRUPOS_POS: Record<string, Pos[]> = {
  GOL: ['GOL'],
  DEF: ['ZAG', 'LD', 'LE'],
  MEI: ['VOL', 'MC', 'MEI'],
  ATA: ['PD', 'PE', 'ATA'],
};

/** Índice de jogadores elegíveis por nacionalidade. */
export function indicePorNacao(w: WorldState): Record<string, Player[]> {
  const idx: Record<string, Player[]> = {};
  for (const p of Object.values(w.players)) {
    if (p.aposentado) continue;
    if (!w.nations[p.nac]) continue;
    (idx[p.nac] ??= []).push(p);
  }
  return idx;
}

function scoreConvocacao(p: Player, dia: number): number {
  const ovr = ratingAt(p.a, p.pos);
  const idade = ageAt(p.nasc, dia);
  if (idade < 17) return -1;
  let s = ovr + (p.forma - 50) * 0.08 + Math.min(p.sel.j, 60) * 0.03;
  if (idade >= 34) s -= (idade - 33) * 1.5;
  if (p.lesao && p.lesao.dias > 10) s -= 50;
  return s;
}

/** Convocação automática (IA): 3 goleiros, 8-9 defensores, 8 meias, 6-7 atacantes. */
export function convocarIA(w: WorldState, nation: Nation, pool: Player[], tamanho: number): string[] {
  const dia = w.dia;
  const quotas = tamanho >= 26 ? { GOL: 3, DEF: 9, MEI: 8, ATA: 6 } : { GOL: 3, DEF: 8, MEI: 7, ATA: 5 };
  const escolhidos: string[] = [];
  const ordenados = [...pool].sort((a, b) => scoreConvocacao(b, dia) - scoreConvocacao(a, dia));
  for (const [g, n] of Object.entries(quotas)) {
    const lista = ordenados.filter((p) => GRUPOS_POS[g].includes(p.pos) && !escolhidos.includes(p.id) && scoreConvocacao(p, dia) > 0);
    escolhidos.push(...lista.slice(0, n).map((p) => p.id));
  }
  for (const p of ordenados) {
    if (escolhidos.length >= tamanho) break;
    if (!escolhidos.includes(p.id) && scoreConvocacao(p, dia) > 0) escolhidos.push(p.id);
  }
  return escolhidos.slice(0, tamanho);
}

/** Aplica convocação de todas as seleções (liberação obrigatória dos clubes). */
export function convocarTodas(w: WorldState, tamanho: number, somente?: Set<string>): void {
  const idx = indicePorNacao(w);
  for (const n of Object.values(w.nations)) {
    if (somente && !somente.has(n.id)) continue;
    const pool = idx[n.id] ?? [];
    const humano = !!w.coaches[n.tecnico]?.humano;
    let lista: string[];
    if (humano && n.convocados.length >= 18) {
      // valida lista do humano (jogadores existentes da nacionalidade)
      lista = n.convocados.filter((id) => w.players[id] && w.players[id].nac === n.id && !w.players[id].aposentado).slice(0, tamanho);
      const comp = convocarIA(w, n, pool.filter((p) => !lista.includes(p.id)), tamanho - lista.length);
      if (lista.length < 18) lista = [...lista, ...comp];
    } else {
      lista = convocarIA(w, n, pool, tamanho);
    }
    // lesionados graves são cortados e substituídos
    lista = lista.filter((id) => !(w.players[id].lesao && w.players[id].lesao!.dias > 7));
    if (lista.length < tamanho) {
      const extra = convocarIA(w, n, pool.filter((p) => !lista.includes(p.id) && !p.lesao), tamanho - lista.length);
      lista.push(...extra);
    }
    n.convocados = lista;
    for (const id of lista) w.players[id].convocado = n.id;
    if (humano) {
      const h = w.coaches[n.tecnico].humano!;
      noticia(w, 'selecao', `Convocação de ${n.nome}`, `${lista.length} jogadores à disposição para a data FIFA.`, { humanos: [h] });
    }
    // humanos de clube são avisados sobre jogadores convocados
  }
  avisarClubesHumanos(w);
}

function avisarClubesHumanos(w: WorldState): void {
  for (const h of Object.values(w.humans)) {
    const c = w.coaches[h.coach];
    if (!c?.clube) continue;
    const club = w.clubs[c.clube];
    const conv = club.elenco.filter((id) => w.players[id]?.convocado);
    if (conv.length) {
      const nomes = conv.slice(0, 6).map((id) => `${w.players[id].apelido} (${w.players[id].convocado})`).join(', ');
      noticia(w, 'selecao', 'Jogadores convocados', `Liberação obrigatória: ${nomes}${conv.length > 6 ? ` e mais ${conv.length - 6}` : ''}.`, { humanos: [h.id] });
    }
  }
}

export function desconvocarTodas(w: WorldState): void {
  for (const n of Object.values(w.nations)) {
    n.convocados = n.convocados.filter((id) => w.players[id] && !w.players[id].aposentado);
    for (const id of n.convocados) {
      const p = w.players[id];
      if (p && p.convocado === n.id) delete p.convocado;
    }
    if (!w.coaches[n.tecnico]?.humano) n.convocados = [];
  }
}

/** Seleções que já têm jogos oficiais no período. */
function selecoesComJogos(w: WorldState, ini: number, fim: number): Set<string> {
  const s = new Set<string>();
  for (let d = ini; d <= fim; d++) {
    for (const id of w.agenda['d' + d] ?? []) {
      const f = w.fixtures[id];
      if (w.comps[f.comp]?.selecoes) {
        s.add(f.casa);
        s.add(f.fora);
      }
    }
  }
  return s;
}

/** Marca amistosos para seleções sem jogos oficiais na data FIFA. */
export function agendarAmistosos(w: WorldState, janelaIdx: number): void {
  const j = datasFifa(w.ano)[janelaIdx];
  if (!j) return;
  const comp = w.comps[`AMI-${w.ano}`];
  if (!comp) return;
  const ocupadas = selecoesComJogos(w, j.inicio, j.fim);
  const livres = Object.values(w.nations).filter((n) => !ocupadas.has(n.id)).sort((a, b) => b.pontos - a.pontos);
  const rng = rngFor(w.seed, 'amistosos', w.ano, janelaIdx);
  for (const dia of [j.inicio + 3, j.inicio + 7]) {
    const pool = [...livres];
    while (pool.length >= 2) {
      const a = pool.shift()!;
      // adversário de força parecida (entre os próximos 6)
      const k = Math.min(pool.length - 1, rng.int(0, 5));
      const b = pool.splice(k, 1)[0];
      const casa = rng.chance(0.5) ? a : b;
      const f: Fixture = { id: nextId(w, 'f'), comp: comp.id, fase: 0, rodada: 1, dia, casa: casa.id, fora: casa === a ? b.id : a.id };
      addFixture(w, f);
      comp.fases[0].jogos.push(f.id);
    }
  }
}

const PESO_JOGO: Record<string, number> = { AMI: 10, ELI: 25, CONT: 40, WC_G: 50, WC_K: 60 };

/** Ranking FIFA (método SUM). */
export function atualizarRankingFifa(w: WorldState, f: Fixture, comp: Competition): void {
  const a = w.nations[f.casa];
  const b = w.nations[f.fora];
  if (!a || !b || !f.res) return;
  let I = PESO_JOGO.AMI;
  if (comp.tipo.startsWith('ELI_')) I = PESO_JOGO.ELI;
  else if (comp.tipo === 'WC') I = f.fase === 0 ? PESO_JOGO.WC_G : PESO_JOGO.WC_K;
  else if (comp.tipo !== 'AMI') I = PESO_JOGO.CONT;
  const dr = a.pontos - b.pontos;
  const we = 1 / (dpow(10, -dr / 600) + 1);
  let wa: number;
  if (f.res.gc > f.res.gf) wa = 1;
  else if (f.res.gc < f.res.gf) wa = 0;
  else if (f.res.pc !== undefined) wa = (f.res.pc ?? 0) > (f.res.pf ?? 0) ? 0.75 : 0.5;
  else wa = 0.5;
  let da = I * (wa - we);
  // fases eliminatórias: derrota não tira pontos
  if (comp.tipo === 'WC' && f.fase > 0 && da < 0) da = 0;
  a.pontos = Math.round((a.pontos + da) * 100) / 100;
  let db = I * (1 - wa - (1 - we));
  if (comp.tipo === 'WC' && f.fase > 0 && db < 0) db = 0;
  b.pontos = Math.round((b.pontos + db) * 100) / 100;
}

export function recalcularPosicoesRanking(w: WorldState): void {
  const ord = Object.values(w.nations).sort((x, y) => y.pontos - x.pontos);
  ord.forEach((n, i) => (n.posRanking = i + 1));
  for (const n of ord) n.rep = clamp(Math.round(40 + (n.pontos - 1100) / 12), 20, 99);
}

/** Ao fim das eliminatórias: guarda classificados para a Copa. */
export function registrarClassificadosCopa(w: WorldState, comp: Competition): void {
  const meta = comp.meta as { anoCopa: number } | undefined;
  if (!meta) return;
  const k = String(meta.anoCopa);
  const s = comp.fases[0];
  const lista = (w.historico.classificadosCopa[k] ??= []);
  for (const t of s.saida ?? []) if (!lista.includes(t)) lista.push(t);
  for (const t of s.saida ?? []) {
    const hs = humanosDoTime(w, t);
    if (hs.length) noticia(w, 'selecao', `${w.nations[t].nome} classificada para a Copa ${meta.anoCopa}!`, 'Vaga garantida no Mundial.', { humanos: hs });
  }
}

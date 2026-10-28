import type { Club, Player, WorldState } from '../types';
import { gerarJogador, categoriaPorIdade } from '../player/generate';
import { ageAt } from '../core/date';
import { clamp } from '../core/math';
import { rngFor, type Rng } from '../core/rng';
import { nextId } from '../competition/progress';
import { ratingAt, salarioJusto, calcValor } from '../player/attributes';
import { noticia, humanosDoTime, fmtDinheiro } from '../news/news';
import { despesa } from '../finance/ledger';
import { elencoProfissional } from '../ai/lineup';
import type { Pos } from '../types';

const POS_PESOS: [Pos, number][] = [
  ['GOL', 1],
  ['ZAG', 2],
  ['LD', 1],
  ['LE', 1],
  ['VOL', 1.2],
  ['MC', 1.4],
  ['MEI', 1.1],
  ['PD', 1],
  ['PE', 1],
  ['ATA', 1.6],
];

export function agenteAleatorio(w: WorldState, rng: Rng): string {
  const ids = Object.keys(w.agentes);
  return ids.length ? rng.pick(ids) : 'ag0';
}

/** Gera uma promessa para a base do clube. */
export function gerarPromessa(w: WorldState, club: Club, rng: Rng, idade = 15, bonusQualidade = 0): Player {
  const pos = POS_PESOS[rng.weightedIndex(POS_PESOS.map((x) => x[1]))][0];
  const nivelBase = club.est.base;
  const ovr = Math.round(clamp(rng.gauss(24 + nivelBase * 1.5 + club.rep * 0.08 + (idade - 15) * 3.5 + bonusQualidade, 5), 16, 60));
  const pot = Math.round(clamp(ovr + rng.gauss(22, 8) + nivelBase * 0.8 + bonusQualidade, ovr + 3, 92));
  const id = nextId(w, 'pg');
  const p = gerarJogador(rng, {
    id,
    nac: club.pais,
    pos,
    ovr,
    pot,
    idade,
    dia: w.dia,
    clube: club.id,
    repClube: club.rep,
    agente: agenteAleatorio(w, rng),
    base: categoriaPorIdade(idade) ?? 'S20',
  });
  p.contrato.salario = idade <= 16 ? 1_200 : idade <= 18 ? 2_500 : 4_500;
  p.contrato.fim = w.dia + 365 * 3;
  w.players[id] = p;
  club.baseIds.push(id);
  return p;
}

/** Peneira anual automática (início da temporada). */
export function peneiraAnual(w: WorldState): void {
  for (const club of Object.values(w.clubs)) {
    if (!club.temBase || club.pais !== 'BRA') continue;
    const rng = rngFor(w.seed, 'peneira', club.id, w.ano);
    const n = 2 + Math.floor(club.est.base / 3) + (club.rep > 70 ? 1 : 0);
    for (let i = 0; i < n; i++) gerarPromessa(w, club, rng, rng.chance(0.7) ? 15 : 16);
  }
}

/** Peneira extra (comando humano): custa e traz 2-4 jogadores de 15-17 anos. */
export function peneiraExtra(w: WorldState, club: Club): { ok: boolean; msg: string; novos: string[] } {
  const custo = 40_000 * club.est.base;
  if (club.fin.caixa < custo) return { ok: false, msg: `Caixa insuficiente (${fmtDinheiro(custo)}).`, novos: [] };
  const ultima = club.ultimaPeneira ?? -999;
  if (w.dia - ultima < 60) return { ok: false, msg: 'Só é possível fazer uma peneira a cada 60 dias.', novos: [] };
  club.ultimaPeneira = w.dia;
  despesa(w, club, 'base', custo);
  const rng = rngFor(w.seed, 'peneira-extra', club.id, w.dia);
  const n = rng.int(2, 4);
  const novos: string[] = [];
  for (let i = 0; i < n; i++) novos.push(gerarPromessa(w, club, rng, rng.int(15, 17), rng.range(-3, 4)).id);
  return { ok: true, msg: `Peneira realizada: ${n} garotos aprovados.`, novos };
}

/** Promove jogador da base ao profissional. */
export function promover(w: WorldState, club: Club, pid: string): boolean {
  const p = w.players[pid];
  if (!p || p.clube !== club.id || !p.base) return false;
  delete p.base;
  club.baseIds = club.baseIds.filter((x) => x !== pid);
  if (!club.elenco.includes(pid)) club.elenco.push(pid);
  p.contrato.salario = Math.max(p.contrato.salario, salarioJusto(p, w.dia, club.rep));
  p.contrato.fim = Math.max(p.contrato.fim, w.dia + 365 * 3);
  p.valor = calcValor(p, w.dia);
  return true;
}

export function dispensar(w: WorldState, club: Club, pid: string): void {
  const p = w.players[pid];
  if (!p) return;
  if (p.base && ratingAt(p.a, p.pos) < 45) p.aposentado = true;
  club.baseIds = club.baseIds.filter((x) => x !== pid);
  club.elenco = club.elenco.filter((x) => x !== pid);
  p.clube = null;
  delete p.base;
  p.contrato = { salario: 0, fim: w.dia, multa: 0, est: true };
  delete p.emp;
}

/** Atualiza categorias por idade e decide promoções aos 20/21 anos (início de temporada). */
export function atualizarBase(w: WorldState): void {
  for (const club of Object.values(w.clubs)) {
    if (!club.baseIds.length) continue;
    const humano = !!w.coaches[club.tecnico]?.humano;
    const pro = elencoProfissional(w, club.id).map((p) => ratingAt(p.a, p.pos)).sort((a, b) => b - a);
    const corte = pro[Math.min(pro.length - 1, 24)] ?? 40;
    for (const pid of [...club.baseIds]) {
      const p = w.players[pid];
      if (!p || p.clube !== club.id) {
        club.baseIds = club.baseIds.filter((x) => x !== pid);
        continue;
      }
      const idade = ageAt(p.nasc, w.dia);
      const cat = categoriaPorIdade(idade);
      if (cat) {
        p.base = cat;
        continue;
      }
      // 21+: promover ou dispensar
      const ovr = ratingAt(p.a, p.pos);
      if (humano || ovr >= corte - 4 || p.pot >= corte + 6) {
        promover(w, club, pid);
        if (humano) noticia(w, 'base', `${p.apelido} sobe ao profissional`, `Aos ${idade} anos, ${p.apelido} estourou a idade da base e foi integrado ao elenco principal.`, { humanos: humanosDoTime(w, club.id), jogador: p.id });
      } else dispensar(w, club, pid);
    }
    // limite de 32 na base: dispensa os piores
    if (club.baseIds.length > 32) {
      const ord = club.baseIds.map((id) => w.players[id]).sort((a, b) => b.pot + ratingAt(b.a, b.pos) - (a.pot + ratingAt(a.a, a.pos)));
      for (const p of ord.slice(32)) if (!humano) dispensar(w, club, p.id);
    }
  }
}

/** Jogador da base com idade (para UI). */
export function categoriaAtual(p: Player, dia: number) {
  return categoriaPorIdade(ageAt(p.nasc, dia));
}

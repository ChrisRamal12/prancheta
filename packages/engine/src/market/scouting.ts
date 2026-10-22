import type { Club, Player, WorldState } from '../types';
import { N_ATTR } from '../types';
import { rngFor, hashString } from '../core/rng';
import { clamp } from '../core/math';
import { ratingAt } from '../player/attributes';
import { isClubHuman } from '../career/career';
import { ageAt } from '../core/date';
import { humanosDoTime, noticia } from '../news/news';

export type Regiao = 'BR' | 'AMS' | 'EUR' | 'OUT';
export const NOMES_REGIAO: Record<Regiao, string> = { BR: 'Brasil', AMS: 'América do Sul', EUR: 'Europa', OUT: 'Resto do mundo' };
const AMS = new Set(['ARG', 'URU', 'PAR', 'CHI', 'COL', 'ECU', 'PER', 'BOL', 'VEN']);
const EUR = new Set(['POR', 'ESP', 'ENG', 'FRA', 'GER', 'ITA', 'NED', 'BEL', 'SUI', 'AUT', 'TUR', 'GRE', 'SCO', 'RUS', 'UKR', 'CRO', 'SRB', 'CZE', 'POL', 'DEN', 'SWE', 'NOR']);

export function regiaoJogador(w: WorldState, p: Player): Regiao {
  const pais = p.clube ? (w.clubs[p.clube]?.pais ?? p.nac) : p.nac;
  if (pais === 'BRA') return 'BR';
  if (AMS.has(pais)) return 'AMS';
  if (EUR.has(pais)) return 'EUR';
  return 'OUT';
}

/** Estrelas do departamento de scouting (1–5), a partir do nível 1–10 do CT. */
export function estrelasScout(club: Club): number {
  return clamp(Math.ceil(club.est.scout / 2), 1, 5);
}

/** Conhecimento que uma observação revela, conforme as estrelas (5★ = tudo exato). */
export const NIVEL_OBSERVACAO = [0, 62, 72, 82, 92, 100];

/** País de referência do jogador (onde joga; livre = nacionalidade). */
const paisDe = (w: WorldState, p: Player) => (p.clube ? (w.clubs[p.clube]?.pais ?? p.nac) : p.nac);

/**
 * Conhecimento (0-100) que o clube tem do jogador: do mesmo país, uma ideia razoável (faixa curta);
 * de fora, quase nada — até pedir observação ou mandar olheiros.
 */
export function conhecimento(w: WorldState, club: Club, p: Player): number {
  if (p.clube === club.id) return 100;
  const k = club.scoutInfo[p.id] ?? 0;
  const outro = p.clube ? w.clubs[p.clube] : undefined;
  const base = outro && outro.divisao && outro.divisao === club.divisao ? 62 : paisDe(w, p) === club.pais ? 55 : 10;
  return Math.max(k, base);
}

/** Dias até o relatório: 3 para jogadores do país do clube, 7 para os de fora. */
export function prazoObservacao(w: WorldState, club: Club, p: Player): number {
  return paisDe(w, p) === club.pais ? 3 : 7;
}

/** Quantas observações o departamento faz ao mesmo tempo. */
export const maxObservacoes = (club: Club) => 2 + estrelasScout(club) * 2;

export function pedirObservacao(w: WorldState, club: Club, jogador: string): { ok: boolean; msg: string } {
  const p = w.players[jogador];
  if (!p || p.aposentado) return { ok: false, msg: 'Jogador não encontrado.' };
  if (p.clube === club.id) return { ok: false, msg: 'Ele já é do seu elenco.' };
  const obs = (club.observacoes ??= []);
  if (obs.some((o) => o.jogador === jogador)) return { ok: false, msg: 'Os olheiros já estão observando esse jogador.' };
  const nivel = NIVEL_OBSERVACAO[estrelasScout(club)];
  if ((club.scoutInfo[jogador] ?? 0) >= nivel) return { ok: false, msg: 'Seu departamento já sabe tudo o que consegue sobre ele. Melhore o scouting no CT para saber mais.' };
  if (obs.length >= maxObservacoes(club)) return { ok: false, msg: `O departamento já está com ${obs.length} observações em andamento.` };
  const dias = prazoObservacao(w, club, p);
  obs.push({ jogador, pronto: w.dia + dias, nivel });
  return { ok: true, msg: `Olheiro a caminho: relatório de ${p.apelido} em ${dias} dias.` };
}

export interface Relatorio {
  conhecimento: number;
  /** atributos estimados: [mín, máx] */
  attrs: [number, number][];
  overall: [number, number];
  potencial: [number, number] | null;
  texto: string;
}

export function relatorio(w: WorldState, club: Club, p: Player): Relatorio {
  const k = conhecimento(w, club, p);
  const erro = Math.round((100 - k) / 6);
  const rng = rngFor(hashString(club.id + p.id), 'rel');
  const attrs: [number, number][] = [];
  for (let i = 0; i < N_ATTR; i++) {
    const v = p.a[i];
    const off = rng.int(-erro, erro);
    const c = clamp(Math.round(v + off * 0.5), 1, 99);
    attrs.push([clamp(c - erro, 1, 99), clamp(c + erro, 1, 99)]);
  }
  const o = ratingAt(p.a, p.pos);
  // a estimativa também erra o centro (some com o conhecimento): o meio da faixa não entrega o valor real
  const oc = o + rng.int(-erro, erro) * 0.45;
  const overall: [number, number] = [Math.round(clamp(oc - erro * 0.7, 1, 99)), Math.round(clamp(oc + erro * 0.7, 1, 99))];
  // potencial: sempre para quem tem até 23 anos (faixa larga sem informação); para os outros, com conhecimento razoável
  const jovem = ageAt(p.nasc, w.dia) <= 23;
  let potencial: [number, number] | null = null;
  if (k >= 40 || jovem) {
    const pe = Math.round((100 - k) / 5) + (k < 40 ? 4 : 0);
    const centro = p.pot + rng.int(-pe, pe) * 0.4;
    potencial = [Math.round(clamp(centro - pe, o, 99)), Math.round(clamp(centro + pe, o, 99))];
  }
  let texto: string;
  if (k < 30) texto = 'Quase nenhuma informação. Peça uma observação aos olheiros.';
  else if (k < 100 && !potencial) texto = 'Relatório parcial: atributos aproximados.';
  else if (potencial && potencial[1] - o >= 15) texto = 'Promessa: pode evoluir muito nos próximos anos.';
  else if (potencial && potencial[1] - o >= 6) texto = 'Ainda tem margem de evolução.';
  else texto = 'Jogador pronto, próximo do auge.';
  return { conhecimento: k, attrs, overall, potencial, texto };
}

/** Atualização diária do scouting dos clubes humanos. */
export function scoutingDiario(w: WorldState): void {
  const humanos = Object.values(w.clubs).filter((c) => isClubHuman(w, c.id));
  if (!humanos.length) return;
  const todos = Object.values(w.players).filter((p) => !p.aposentado);
  for (const club of humanos) {
    // relatórios de observação que chegaram hoje
    if (club.observacoes?.length) {
      const prontos = club.observacoes.filter((o) => o.pronto <= w.dia);
      club.observacoes = club.observacoes.filter((o) => o.pronto > w.dia);
      for (const o of prontos) {
        const p = w.players[o.jogador];
        if (!p) continue;
        club.scoutInfo[o.jogador] = Math.max(club.scoutInfo[o.jogador] ?? 0, o.nivel);
        noticia(w, 'mercado', `Relatório do olheiro: ${p.apelido}`, o.nivel >= 100 ? `O departamento de scouting entregou o relatório completo de ${p.apelido}.` : `O departamento de scouting entregou o relatório de ${p.apelido}. Com mais estrelas no scouting, a avaliação fica mais precisa.`, { humanos: humanosDoTime(w, club.id) });
      }
    }
    const rng = rngFor(w.seed, 'scout', club.id, w.dia);
    for (const id of club.shortlist) {
      const p = w.players[id];
      if (p) club.scoutInfo[id] = clamp((club.scoutInfo[id] ?? 0) + 2 + club.est.scout * 0.6, 0, 100);
    }
    if (!club.olheiros.length) continue;
    const n = club.est.scout * 2 * club.olheiros.length;
    for (let i = 0; i < n; i++) {
      const p = todos[rng.int(0, todos.length - 1)];
      if (!club.olheiros.includes(regiaoJogador(w, p))) continue;
      club.scoutInfo[p.id] = clamp((club.scoutInfo[p.id] ?? 0) + rng.int(8, 20) + club.est.scout, 0, 100);
    }
  }
}

/** Limpa conhecimento de jogadores aposentados/removidos (fim de temporada). */
export function limparScouting(w: WorldState): void {
  for (const c of Object.values(w.clubs)) {
    if (!Object.keys(c.scoutInfo).length) continue;
    for (const id of Object.keys(c.scoutInfo)) if (!w.players[id] || w.players[id].aposentado) delete c.scoutInfo[id];
  }
}

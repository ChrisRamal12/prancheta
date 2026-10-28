import type { Club, Fixture, Player, WorldState } from '../types';
import { clamp } from '../core/math';
import { elencoProfissional, forcaElenco } from '../ai/lineup';
import { humanosDoTime, noticia } from '../news/news';
import { coachDoTime } from './career';

/**
 * Vestiário do técnico humano: preleção antes do jogo e conversas individuais.
 * Tudo determinístico (sem sorteio): o efeito vem do contexto e da personalidade de cada jogador.
 * A moral mexe no rendimento em campo (fatorRendimento), então a conversa certa na hora certa faz diferença.
 */
export type TomPrelecao = 'motivar' | 'tranquilizar' | 'cobrar';
export type TipoConversa = 'elogiar' | 'cobrar' | 'prometer';

/** dias entre duas conversas com o mesmo jogador */
export const INTERVALO_CONVERSA_TECNICO = 14;
/** prazo para cumprir a promessa de mais minutos, e quantos jogos ela vale */
export const PRAZO_PROMESSA = 35;
export const JOGOS_PROMETIDOS = 3;

export interface ContextoPrelecao {
  /** força do meu time menos a do adversário (titulares prováveis) */
  diferenca: number;
  favorito: boolean;
  azarao: boolean;
  /** clássico, mata-mata decisivo ou competição importante */
  grande: boolean;
  /** moral média do elenco baixa */
  abalado: boolean;
  ultimo: 'V' | 'E' | 'D' | null;
}

function ultimoResultado(w: WorldState, time: string): 'V' | 'E' | 'D' | null {
  let ult: Fixture | null = null;
  for (const f of Object.values(w.fixtures)) if (f.res && (f.casa === time || f.fora === time) && f.dia < w.dia && (!ult || f.dia > ult.dia)) ult = f;
  if (!ult?.res) return null;
  const casa = ult.casa === time;
  const [a, b] = casa ? [ult.res.gc, ult.res.gf] : [ult.res.gf, ult.res.gc];
  if (a === b && ult.res.pc !== undefined) return (casa ? ult.res.pc > (ult.res.pf ?? 0) : (ult.res.pf ?? 0) > ult.res.pc) ? 'V' : 'D';
  return a > b ? 'V' : a < b ? 'D' : 'E';
}

export function contextoPrelecao(w: WorldState, club: Club, f: Fixture): ContextoPrelecao {
  const adv = f.casa === club.id ? f.fora : f.casa;
  const meus = elencoProfissional(w, club.id).filter((p) => !p.lesao);
  const deles = elencoProfissional(w, adv).filter((p) => !p.lesao);
  const diferenca = Math.round((forcaElenco(meus) - forcaElenco(deles)) * 10) / 10;
  const comp = w.comps[f.comp];
  const moral = meus.length ? meus.reduce((s, p) => s + p.moral, 0) / meus.length : 60;
  return {
    diferenca,
    favorito: diferenca >= 3,
    azarao: diferenca <= -3,
    grande: !!f.classico || !!f.decisivo || (comp?.importancia ?? 0) >= 4,
    abalado: moral < 48,
    ultimo: ultimoResultado(w, club.id),
  };
}

/** Jogo do clube hoje, ainda não disputado (só nele cabe a preleção). */
export function jogoDeHoje(w: WorldState, club: Club): Fixture | undefined {
  return Object.values(w.fixtures).find((f) => f.dia === w.dia && !f.res && (f.casa === club.id || f.fora === club.id) && !w.comps[f.comp]?.base);
}

/**
 * Preleção: uma por jogo. Motivar rende no jogo grande ou contra time mais forte; tranquilizar, com o elenco
 * abalado ou sob pressão; cobrar, depois de derrota (profissionais respondem, os de cabeça quente se irritam).
 */
export function prelecao(w: WorldState, club: Club, fixture: string, tom: TomPrelecao): { ok: boolean; msg: string } {
  const f = w.fixtures[fixture];
  if (!f || f.res || f.dia !== w.dia || (f.casa !== club.id && f.fora !== club.id)) return { ok: false, msg: 'A preleção é no dia do jogo, antes de a bola rolar.' };
  club.prelecoes ??= {};
  if (club.prelecoes[fixture]) return { ok: false, msg: 'Você já falou com o elenco antes deste jogo.' };
  const ctx = contextoPrelecao(w, club, f);
  const el = elencoProfissional(w, club.id);
  let base: number;
  let msg: string;
  if (tom === 'motivar') {
    base = ctx.grande || ctx.azarao ? 8 : ctx.favorito ? 1 : 4;
    msg = base >= 8 ? 'O elenco entrou mordido: o discurso pegou.' : base <= 1 ? 'Favoritos, os jogadores acharam o discurso exagerado.' : 'O grupo ouviu com atenção.';
  } else if (tom === 'tranquilizar') {
    base = ctx.abalado || (ctx.grande && ctx.ultimo === 'D') ? 8 : ctx.grande ? 4 : 1;
    msg = base >= 8 ? 'A conversa tirou o peso das costas do grupo.' : base >= 4 ? 'O elenco entrou mais leve.' : 'Ninguém estava nervoso: a conversa passou batida.';
  } else {
    base = ctx.ultimo === 'D' ? 5 : ctx.ultimo === 'V' ? -4 : 0;
    msg = ctx.ultimo === 'D' ? 'A cobrança mexeu com os brios do grupo.' : ctx.ultimo === 'V' ? 'Depois de uma vitória, o grupo não entendeu a bronca.' : 'A cobrança dividiu o vestiário.';
  }
  for (const p of el) {
    // cobrança: o profissional responde, o de cabeça quente se irrita
    const ajuste = tom === 'cobrar' ? (p.pers.prof >= 13 ? 3 : 0) - (p.pers.temp >= 15 ? 4 : 0) : 0;
    p.moral = clamp(p.moral + base + ajuste, 5, 100);
  }
  // só guarda as preleções de jogos que ainda não aconteceram
  for (const k of Object.keys(club.prelecoes)) if (!w.fixtures[k] || w.fixtures[k].res) delete club.prelecoes[k];
  club.prelecoes[fixture] = tom;
  return { ok: true, msg };
}

export function podeConversar(w: WorldState, p: Player): number {
  return Math.max(0, (p.conversa ?? -Infinity) + INTERVALO_CONVERSA_TECNICO - w.dia);
}

/** Conversa individual com um jogador do próprio elenco (uma a cada 14 dias com cada um). */
export function conversa(w: WorldState, club: Club, jogador: string, tipo: TipoConversa): { ok: boolean; msg: string } {
  const p = w.players[jogador];
  if (!p || p.clube !== club.id || p.base) return { ok: false, msg: 'Só dá para conversar com jogadores do seu elenco.' };
  const espera = podeConversar(w, p);
  if (espera > 0) return { ok: false, msg: `Você conversou com ${p.apelido} há pouco. Espere mais ${espera} dia(s).` };
  if (tipo === 'prometer' && p.promessa) return { ok: false, msg: `${p.apelido} ainda espera a promessa anterior.` };
  p.conversa = w.dia;
  let msg: string;
  if (tipo === 'elogiar') {
    const merece = p.forma >= 55 || p.moral < 45;
    p.moral = clamp(p.moral + (merece ? 8 : 2), 5, 100);
    msg = merece ? `${p.apelido} gostou de ser reconhecido.` : `${p.apelido} achou o elogio exagerado para o momento.`;
  } else if (tipo === 'cobrar') {
    if (p.pers.prof >= 13) {
      p.forma = clamp(p.forma + 8, 0, 100);
      p.moral = clamp(p.moral - 2, 5, 100);
      msg = `${p.apelido} aceitou a cobrança e prometeu mais empenho nos treinos.`;
    } else {
      p.forma = clamp(p.forma + 2, 0, 100);
      p.moral = clamp(p.moral - (p.pers.temp >= 15 ? 12 : 8), 5, 100);
      msg = `${p.apelido} não gostou da cobrança.`;
    }
  } else {
    p.moral = clamp(p.moral + 12, 5, 100);
    p.insatisfeito = false;
    p.promessa = { ate: w.dia + PRAZO_PROMESSA, base: p.car.j };
    msg = `${p.apelido} ficou animado: espera jogar pelo menos ${JOGOS_PROMETIDOS} partidas nos próximos ${PRAZO_PROMESSA} dias.`;
  }
  return { ok: true, msg };
}

/** Todo dia: promessas que venceram (cumpridas ou não) nos clubes dos humanos. */
export function verificarPromessas(w: WorldState): void {
  for (const c of Object.values(w.clubs)) {
    const coach = c.tecnico ? w.coaches[c.tecnico] : undefined;
    if (!coach?.humano) continue;
    for (const id of c.elenco) {
      const p = w.players[id];
      if (!p?.promessa || w.dia < p.promessa.ate) continue;
      const jogou = p.car.j - p.promessa.base;
      const hs = humanosDoTime(w, c.id);
      if (jogou >= JOGOS_PROMETIDOS) {
        p.moral = clamp(p.moral + 5, 5, 100);
        if (hs.length) noticia(w, 'geral', `${p.apelido} elogia o técnico`, `Com a promessa cumprida (${jogou} jogos), ${p.apelido} diz estar feliz no ${c.curto}.`, { humanos: hs });
      } else {
        p.moral = clamp(p.moral - 20, 5, 100);
        if (p.pers.amb > 8) p.insatisfeito = true;
        const tec = coachDoTime(w, c.id);
        if (tec) tec.rel.elenco = clamp(tec.rel.elenco - 4, 0, 100);
        if (hs.length) noticia(w, 'mercado', `${p.apelido} se diz enganado`, `O técnico prometeu mais minutos e ${p.apelido} jogou só ${jogou} vez(es). O vestiário sentiu.`, { humanos: hs });
      }
      p.promessa = undefined;
    }
  }
}

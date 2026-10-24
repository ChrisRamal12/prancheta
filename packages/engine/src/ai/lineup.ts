import type { Club, Competition, Escalacao, Formacao, Nation, Player, Pos, Tatica, WorldState } from '../types';
import { A } from '../types';
import { FORMACOES, taticaPadrao, type Slot } from '../match/formations';
import { overallAt, ratingAt } from '../player/attributes';
import { ageAt } from '../core/date';
import type { MatchPlayer, TeamSheet } from '../match/types';

export interface CtxEleg {
  comp?: Competition;
  /** escalação para seleção */
  selecao?: string;
  dia: number;
}

/** Jogadores profissionais do clube. */
export function elencoProfissional(w: WorldState, clubId: string): Player[] {
  const c = w.clubs[clubId];
  if (!c) return [];
  return c.elenco.map((id) => w.players[id]).filter((p) => p && !p.aposentado && p.clube === clubId && !p.base);
}

/** Jogadores da base (sub-17 e sub-20). */
export function elencoBase(w: WorldState, clubId: string): Player[] {
  const c = w.clubs[clubId];
  if (!c) return [];
  return c.baseIds.map((id) => w.players[id]).filter((p) => p && !p.aposentado && p.clube === clubId && p.base && p.base !== 'S15');
}

export function elegivel(w: WorldState, p: Player, ctx: CtxEleg, clubId?: string): boolean {
  if (p.aposentado) return false;
  if (p.lesao) return false;
  const comp = ctx.comp;
  if (comp && (p.susp[comp.tipo] ?? 0) > 0) return false;
  if (ctx.selecao) return p.convocado === ctx.selecao;
  if (p.convocado) return false;
  if (comp?.continental && clubId) {
    const insc = w.clubs[clubId]?.inscritos[comp.id];
    if (insc && insc.length && !insc.includes(p.id)) return false;
  }
  if (comp?.base) {
    const idade = ageAt(p.nasc, ctx.dia);
    if (idade > 21) return false;
  }
  return true;
}

function fatorCond(cond: number): number {
  if (cond >= 88) return 1;
  return Math.max(0.35, 1 - (88 - cond) / 55);
}

const ORDEM_SLOTS: Pos[] = ['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'ATA', 'MC', 'MEI', 'PD', 'PE'];

/** Escalação automática para uma formação. `poupar` (0-1) aumenta o peso da condição física. */
export function escalarAuto(jogadores: Player[], formacao: Formacao | Slot[], poupar = 0, otimizar = true): Escalacao {
  const slots = Array.isArray(formacao) ? formacao : FORMACOES[formacao];
  const titulares: (string | null)[] = slots.map(() => null);
  const usados = new Set<string>();
  const memo = new Map<Player, Partial<Record<Pos, number>>>();
  const score = (p: Player, pos: Pos) => {
    let mp = memo.get(p);
    if (!mp) memo.set(p, (mp = {}));
    const m = mp[pos];
    if (m !== undefined) return m;
    const cf = fatorCond(p.cond);
    const fc = poupar > 0 ? cf * cf : cf;
    // confTec só existe no atleta humano (carreira de jogador): a confiança do técnico pesa até ±6%
    const conf = p.confTec === undefined ? 1 : 1 + (p.confTec - 50) / 750;
    const v = overallAt(p, pos) * (poupar > 0.5 && p.cond < 92 ? fc * 0.92 : fc) * (0.97 + 0.06 * (p.forma / 100)) * conf;
    mp[pos] = v;
    return v;
  };
  const idxPorOrdem = slots.map((s, i) => ({ s, i })).sort((a, b) => ORDEM_SLOTS.indexOf(a.s.pos) - ORDEM_SLOTS.indexOf(b.s.pos));
  for (const { s, i } of idxPorOrdem) {
    let best: Player | null = null;
    let bs = -1;
    for (const p of jogadores) {
      if (usados.has(p.id)) continue;
      const sc = score(p, s.pos);
      if (sc > bs) {
        bs = sc;
        best = p;
      }
    }
    if (best) {
      titulares[i] = best.id;
      usados.add(best.id);
    }
  }
  // otimização local: o preenchimento vaga a vaga pode deixar um craque no banco (ex.: dois meias para uma vaga);
  // troca titular↔reserva e titular↔titular enquanto o total melhorar
  const porId = new Map(jogadores.map((p) => [p.id, p]));
  const topBanco = () => jogadores.filter((p) => !usados.has(p.id)).sort((a, b) => score(b, b.pos) - score(a, a.pos)).slice(0, 6);
  for (let rodada = 0; otimizar && rodada < 4; rodada++) {
    let melhorou = false;
    let banco = topBanco();
    for (let i = 0; i < slots.length; i++) {
      const ai = titulares[i];
      if (!ai) continue;
      const pa = porId.get(ai)!;
      for (let k = i + 1; k < slots.length; k++) {
        const ak = titulares[k];
        if (!ak) continue;
        const pk = porId.get(ak)!;
        if (score(pa, slots[k].pos) + score(pk, slots[i].pos) > score(pa, slots[i].pos) + score(pk, slots[k].pos) + 0.01) {
          titulares[i] = ak;
          titulares[k] = ai;
          melhorou = true;
          break;
        }
      }
      const atual = porId.get(titulares[i]!)!;
      let troca: Player | null = null;
      let ganho = 0.01;
      for (const p of jogadores) {
        if (usados.has(p.id)) continue;
        const g = score(p, slots[i].pos) - score(atual, slots[i].pos);
        if (g > ganho) {
          ganho = g;
          troca = p;
        }
      }
      if (troca) {
        usados.delete(atual.id);
        usados.add(troca.id);
        titulares[i] = troca.id;
        melhorou = true;
        banco = topBanco();
        continue;
      }
      // troca em cadeia: reserva entra na vaga i, o titular de i vai para k e o de k sai
      const ti = porId.get(titulares[i]!)!;
      let cadeia: { p: Player; k: number; g: number } | null = null;
      for (let k = 0; k < slots.length; k++) {
        const ak = titulares[k];
        if (k === i || !ak) continue;
        const tk = porId.get(ak)!;
        const base = score(ti, slots[i].pos) + score(tk, slots[k].pos);
        const ganhoMov = score(ti, slots[k].pos);
        for (const p of banco) {
          const g = score(p, slots[i].pos) + ganhoMov - base;
          if (g > (cadeia?.g ?? 0.01)) cadeia = { p, k, g };
        }
      }
      if (cadeia) {
        const sai = titulares[cadeia.k]!;
        usados.delete(sai);
        usados.add(cadeia.p.id);
        titulares[cadeia.k] = ti.id;
        titulares[i] = cadeia.p.id;
        melhorou = true;
        banco = topBanco();
      }
    }
    if (!melhorou) break;
  }
  const tit = titulares.filter((x): x is string => !!x);
  // banco: 1 goleiro + melhores restantes, buscando cobrir posições
  const resto = jogadores.filter((p) => !usados.has(p.id)).sort((a, b) => ratingAt(b.a, b.pos) * fatorCond(b.cond) - ratingAt(a.a, a.pos) * fatorCond(a.cond));
  const reservas: string[] = [];
  const gk = resto.find((p) => p.pos === 'GOL');
  if (gk) reservas.push(gk.id);
  const posCobertas = new Set<Pos>();
  for (const p of resto) {
    if (reservas.length >= 9) break;
    if (p.pos === 'GOL' || reservas.includes(p.id)) continue;
    if (!posCobertas.has(p.pos) || reservas.length >= 6) {
      reservas.push(p.id);
      posCobertas.add(p.pos);
    }
  }
  for (const p of resto) {
    if (reservas.length >= 9) break;
    if (!reservas.includes(p.id) && p.pos !== 'GOL') reservas.push(p.id);
  }
  return { titulares: tit, reservas, ...cobradores(jogadores.filter((p) => tit.includes(p.id))) };
}

export function cobradores(tit: Player[]): Pick<Escalacao, 'capitao' | 'penalti' | 'falta' | 'escanteio'> {
  if (!tit.length) return {};
  const best = (f: (p: Player) => number) => tit.reduce((a, b) => (f(b) > f(a) ? b : a)).id;
  return {
    capitao: best((p) => p.a[A.LID] * 2 + p.a[A.CMP] + (p.pos === 'GOL' ? 0 : 5)),
    penalti: best((p) => (p.pos === 'GOL' ? 0 : p.a[A.FIN] + p.a[A.CMP])),
    falta: best((p) => (p.pos === 'GOL' ? 0 : p.a[A.FIN] * 0.6 + p.a[A.CRU] * 0.6 + p.a[A.CON] * 0.4)),
    escanteio: best((p) => (p.pos === 'GOL' ? 0 : p.a[A.CRU] * 1.2 + p.a[A.PAS] * 0.4)),
  };
}

/** Valida uma escalação humana; corrige ausências com o melhor disponível. */
export function validarEscalacao(esc: Escalacao | undefined, disponiveis: Player[], formacao: Formacao | Slot[]): Escalacao {
  const slots = Array.isArray(formacao) ? formacao : FORMACOES[formacao];
  const auto = escalarAuto(disponiveis, slots);
  if (!esc || esc.titulares.length !== slots.length) return auto;
  const ok = new Set(disponiveis.map((p) => p.id));
  const usados = new Set<string>();
  const tit: string[] = [];
  esc.titulares.forEach((id, i) => {
    if (ok.has(id) && !usados.has(id)) {
      tit.push(id);
      usados.add(id);
    } else {
      // melhor substituto disponível para a posição
      const pos = slots[i].pos;
      const cand = disponiveis.filter((p) => !usados.has(p.id) && !esc.titulares.includes(p.id)).sort((a, b) => overallAt(b, pos) * fatorCond(b.cond) - overallAt(a, pos) * fatorCond(a.cond))[0];
      if (cand) {
        tit.push(cand.id);
        usados.add(cand.id);
      }
    }
  });
  const res = esc.reservas.filter((id) => ok.has(id) && !usados.has(id));
  for (const id of auto.reservas) if (res.length < 9 && !usados.has(id) && !res.includes(id)) res.push(id);
  for (const id of res) usados.add(id);
  const titP = disponiveis.filter((p) => tit.includes(p.id));
  const cob = cobradores(titP);
  const manter = (x?: string) => (x && tit.includes(x) ? x : undefined);
  return {
    titulares: tit,
    reservas: res.slice(0, 12),
    capitao: manter(esc.capitao) ?? cob.capitao,
    penalti: manter(esc.penalti) ?? cob.penalti,
    falta: manter(esc.falta) ?? cob.falta,
    escanteio: manter(esc.escanteio) ?? cob.escanteio,
  };
}

/** Média dos titulares na posição em que jogariam, para cada formação. */
export function avaliarFormacoes(jogadores: Player[]): { formacao: Formacao; media: number }[] {
  const porId = new Map(jogadores.map((p) => [p.id, p]));
  // os 4 melhores do elenco (na posição deles) não dependem da formação
  const craques = [...jogadores].sort((a, b) => ratingAt(b.a, b.pos) - ratingAt(a.a, a.pos)).slice(0, 4);
  return (Object.keys(FORMACOES) as Formacao[])
    .map((f) => {
      const esc = escalarAuto(jogadores, f);
      const slots = FORMACOES[f];
      const soma = esc.titulares.reduce((s, id, i) => s + overallAt(porId.get(id)!, slots[i].pos), 0);
      const media = esc.titulares.length ? soma / 11 : 0;
      // deixar um dos 4 melhores do elenco (na posição dele) fora do time custa caro
      const penal = craques.filter((p) => !esc.titulares.includes(p.id)).reduce((s, p) => s + Math.max(0, ratingAt(p.a, p.pos) - media) * 0.15, 0);
      return { formacao: f, media: media - penal };
    })
    .sort((a, b) => b.media - a.media);
}

/** Formação que melhor aproveita o elenco. */
export function melhorFormacao(jogadores: Player[]): Formacao {
  return avaliarFormacoes(jogadores)[0]?.formacao ?? '4-4-2';
}

/** Formação da IA: mantém o estilo do treinador, salvo quando outra aproveita claramente melhor o elenco. */
export function formacaoIA(preferida: Formacao, jogadores: Player[]): Formacao {
  const notas = avaliarFormacoes(jogadores);
  const pref = notas.find((n) => n.formacao === preferida);
  return pref && notas[0].media - pref.media < 0.8 ? preferida : notas[0].formacao;
}

export function taticaIA(base: Tatica, forcaPropria: number, forcaAdv: number, casa: boolean, formacao: Formacao): Tatica {
  const diff = forcaPropria - forcaAdv + (casa ? 2 : -2);
  let ment: Tatica['mentalidade'] = 3;
  if (diff > 12) ment = 4;
  else if (diff < -14) ment = 2;
  const t = base.formacao === formacao ? { ...base } : taticaPadrao(formacao);
  t.mentalidade = ment;
  t.pressao = diff > 9 ? 3 : 2;
  t.linha = diff > 11 ? 3 : diff < -14 ? 1 : 2;
  t.contraAtaque = diff < -4;
  t.subsAuto = true;
  return t;
}

/** Força média dos 11 melhores (para IA e prognósticos). */
export function forcaElenco(jogadores: Player[]): number {
  const top = [...jogadores].map((p) => ratingAt(p.a, p.pos)).sort((a, b) => b - a).slice(0, 14);
  if (!top.length) return 30;
  return top.reduce((a, b) => a + b, 0) / top.length;
}

export function matchPlayer(p: Player, num: number, dia?: number): MatchPlayer {
  return {
    ...(dia !== undefined ? { idade: ageAt(p.nasc, dia) } : {}),
    id: p.id,
    nome: p.apelido,
    num,
    pos: p.pos,
    posSec: p.posSec,
    a: p.a,
    cond: Math.round(p.cond),
    moral: Math.round(p.moral),
    forma: Math.round(p.forma),
    temp: p.pers.temp,
    pres: p.pers.pres,
    gk: p.pos === 'GOL',
  };
}

export function sheetBase(id: string, nome: string, sigla: string, cores: [string, string], tatica: Tatica, esc: Escalacao, jogadores: Player[], ia: boolean, entrosamento: number, dia?: number): TeamSheet {
  const js: Record<string, MatchPlayer> = {};
  const ordem = [...esc.titulares, ...esc.reservas];
  ordem.forEach((pid, i) => {
    const p = jogadores.find((x) => x.id === pid);
    if (p) js[pid] = matchPlayer(p, i + 1, dia);
  });
  return { id, nome, sigla, cores, tatica, escalacao: esc, jogadores: js, ia, entrosamento };
}

export type TimeRef = { tipo: 'clube'; club: Club } | { tipo: 'selecao'; nation: Nation };

import {
  ATTR_NOMES,
  INTERVALO_CONVERSA,
  NOMES_FOCO,
  ageAt,
  elencoProfissional,
  fmtDate,
  montarInput,
  overallAt,
  ratingAt,
  type Fixture,
  type Player,
  type Pos,
  type TreinoIndividual,
  type WorldState,
} from '@prancheta/engine';
import { fixtureView, linhaJogador, nomeTime, timeRef } from './views';

/**
 * Views da carreira de jogador (beta): o painel do atleta, propostas, renovação, disputa por posição
 * e a situação no próximo jogo (titular, reserva ou fora), calculada com a mesma escalação da IA.
 */

const ovr = (p: Player) => Math.round(ratingAt(p.a, p.pos));

const GRUPO_POS: Record<Pos, Pos[]> = {
  GOL: ['GOL'],
  ZAG: ['ZAG'],
  LD: ['LD', 'LE'],
  LE: ['LE', 'LD'],
  VOL: ['VOL', 'MC'],
  MC: ['MC', 'VOL', 'MEI'],
  MEI: ['MEI', 'MC'],
  PD: ['PD', 'PE'],
  PE: ['PE', 'PD'],
  ATA: ['ATA'],
};

/** Próximo jogo do clube ou da seleção do atleta (sem a base). */
function proximoJogo(w: WorldState, p: Player): Fixture | undefined {
  const meus = new Set([p.clube, p.convocado].filter(Boolean) as string[]);
  if (!meus.size) return undefined;
  const dias = Object.keys(w.agenda)
    .map((k) => Number(k.slice(1)))
    .filter((d) => d >= w.dia)
    .sort((a, b) => a - b);
  for (const d of dias) {
    for (const id of w.agenda['d' + d]) {
      const f = w.fixtures[id];
      if (!f || f.res || w.comps[f.comp]?.base) continue;
      if (meus.has(f.casa) || meus.has(f.fora)) return f;
    }
  }
  return undefined;
}

export type SituacaoJogo = { tipo: 'titular' | 'reserva' | 'fora'; motivo?: string };

/** Titular, reserva ou fora no jogo — a mesma escalação que a IA vai usar (sem gravar nada no mundo). */
function situacaoNoJogo(w: WorldState, p: Player, f: Fixture): SituacaoJogo {
  const comp = w.comps[f.comp];
  if (p.lesao) return { tipo: 'fora', motivo: `lesionado (${p.lesao.dias} dias)` };
  if (comp && (p.susp[comp.tipo] ?? 0) > 0) return { tipo: 'fora', motivo: 'suspenso' };
  if (comp && !comp.selecoes && p.convocado) return { tipo: 'fora', motivo: 'servindo a seleção' };
  try {
    const input = montarInput(w, f, false, true);
    const ficha = input.casa.jogadores[p.id] ? input.casa : input.fora.jogadores[p.id] ? input.fora : null;
    if (!ficha) return { tipo: 'fora', motivo: comp?.continental ? 'não inscrito' : 'não relacionado' };
    if (ficha.escalacao.titulares.includes(p.id)) return { tipo: 'titular' };
    if (ficha.escalacao.reservas.includes(p.id)) return { tipo: 'reserva' };
    return { tipo: 'fora', motivo: 'não relacionado' };
  } catch {
    return { tipo: 'fora', motivo: 'indefinido' };
  }
}

export function atleta(w: WorldState, h: string) {
  const hu = w.humans[h];
  const at = hu?.atleta;
  const p = at ? w.players[at.jogador] : undefined;
  if (!hu || !at || !p) return null;
  const club = p.clube ? w.clubs[p.clube] : undefined;
  const idade = ageAt(p.nasc, w.dia);
  const o = ovr(p);
  const prox = proximoJogo(w, p);
  // disputa por posição: quem do elenco joga na mesma faixa do campo
  const grupo = GRUPO_POS[p.pos];
  const disputa = club
    ? elencoProfissional(w, club.id)
        .filter((x) => grupo.includes(x.pos))
        .map((x) => ({ id: x.id, apelido: x.apelido, pos: x.pos, idade: ageAt(x.nasc, w.dia), ovr: Math.round(overallAt(x, p.pos)), eu: x.id === p.id, lesao: !!x.lesao }))
        .sort((a, b) => b.ovr - a.ovr)
        .slice(0, 7)
    : [];
  const posicaoNaDisputa = disputa.findIndex((x) => x.eu) + 1;
  // temporada: clube e seleção separados
  let tj = 0;
  let tg = 0;
  let ta = 0;
  let tn = 0;
  let tm = 0;
  const porComp = Object.entries(p.temp).map(([cid, st]) => {
    const sel = !!w.comps[cid]?.selecoes;
    if (!sel) {
      tj += st.j;
      tg += st.g;
      ta += st.a;
      tn += st.nota;
      tm += st.min;
    }
    return { comp: w.comps[cid]?.curto ?? cid, selecao: sel, j: st.j, g: st.g, a: st.a, min: st.min, media: st.j ? Math.round((st.nota / st.j) * 10) / 10 : 0, ca: st.ca, cv: st.cv };
  });
  const jogos = at.jogos
    .slice(-12)
    .reverse()
    .map((j) => ({ ...j, data: fmtDate(j.dia, { ano: false }), adv: timeRef(w, j.adv), timeNome: nomeTime(w, j.time) }));
  const notas = at.jogos.filter((j) => j.nota !== undefined).slice(-5);
  const propostas = Object.values(w.ofertas)
    .filter((x) => x.jogador === p.id && x.aguardaHumano === 'jogador' && x.status === 'negociando')
    .map((x) => {
      const c = w.clubs[x.de];
      return {
        id: x.id,
        clube: timeRef(w, x.de),
        divisao: c?.divisao ?? null,
        pais: c?.pais ?? 'BRA',
        rep: Math.round(c?.rep ?? 0),
        tipo: x.tipo,
        valor: x.valor,
        salario: x.salario ?? p.contrato.salario,
        luvas: x.luvas ?? 0,
        anos: x.anos ?? 0,
        meses: x.duracaoEmp ?? 12,
        prazo: Math.max(0, x.prazo - w.dia),
      };
    });
  // negociações entre clubes que ainda não chegaram ao atleta
  const sondagens = Object.values(w.ofertas)
    .filter((x) => x.jogador === p.id && ['pendente', 'contraproposta', 'agendada'].includes(x.status))
    .map((x) => ({ id: x.id, clube: nomeTime(w, x.de), tipo: x.tipo, status: x.status }));
  const ren = at.renovacao;
  const proximaConversa = at.ultimaConversa === undefined ? 0 : Math.max(0, INTERVALO_CONVERSA - (w.dia - at.ultimaConversa));
  return {
    linha: linhaJogador(w, p),
    asset: p.asset,
    idade,
    nasc: fmtDate(p.nasc),
    alt: p.alt,
    pe: p.pe,
    ovr: o,
    ovrInicial: at.ovrInicial,
    // o próprio atleta sabe do seu teto só por alto (faixa de 6 pontos)
    potencial: idade <= 27 ? ([Math.max(o, Math.round(p.pot) - 3), Math.min(99, Math.round(p.pot) + 3)] as [number, number]) : null,
    attrs: ATTR_NOMES.map((nome, i) => ({ nome, v: Math.round(p.a[i]) })),
    posicoes: (['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'] as Pos[]).map((pos) => ({ pos, v: Math.round(overallAt(p, pos)) })),
    confTec: Math.round(p.confTec ?? 50),
    moral: Math.round(p.moral),
    forma: Math.round(p.forma),
    cond: Math.round(p.cond),
    ritmo: Math.round(p.ritmo),
    lesao: p.lesao ? { ...p.lesao } : null,
    convocado: p.convocado ? nomeTime(w, p.convocado) : null,
    clube: club ? { ...timeRef(w, club.id), asset: club.asset, divisao: club.divisao, rep: Math.round(club.rep) } : null,
    emprestimo: p.emp ? { de: nomeTime(w, p.emp.de), fim: fmtDate(p.emp.fim) } : null,
    contrato: { salario: p.contrato.salario, fim: fmtDate(p.contrato.fim), multa: p.contrato.multa, diasRestantes: Math.max(0, p.contrato.fim - w.dia) },
    valor: p.valor,
    listado: p.listado ?? null,
    treino: { foco: (p.treino ?? null) as TreinoIndividual | null, intensidade: at.intensidade },
    nomesFoco: NOMES_FOCO,
    proximaConversa,
    renovacao: ren ? { ...ren, clubeNome: nomeTime(w, ren.clube), prazo: Math.max(0, ren.prazo - w.dia) } : null,
    propostas,
    sondagens,
    janelaAberta: w.janelaAberta,
    proximo: prox ? { jogo: fixtureView(w, prox), situacao: situacaoNoJogo(w, p, prox), hoje: prox.dia === w.dia, emDias: prox.dia - w.dia } : null,
    disputa,
    posicaoNaDisputa,
    temporada: { j: tj, g: tg, a: ta, min: tm, media: tj ? Math.round((tn / tj) * 100) / 100 : 0, porComp },
    ultimasNotas: notas.map((j) => j.nota!),
    jogos,
    carreira: { ...p.car, selecao: p.sel, inicio: fmtDate(at.inicio), anos: Math.max(0, Math.floor((w.dia - at.inicio) / 365)) },
    hist: p.hist.slice(-15).map((x) => ({ ...x, clubeNome: x.clube ? nomeTime(w, x.clube) : '—' })),
    premios: (p.premios ?? []).slice().reverse(),
    conquistas: hu.conquistas.slice().reverse().map((c) => ({ ...c, data: fmtDate(c.dia) })),
    aposentado: !!at.aposentado || !!p.aposentado,
    podeAposentar: idade >= 32,
  };
}
export type AtletaView = NonNullable<ReturnType<typeof atleta>>;

/** Criação do atleta: com que overall ele começaria no clube e quantos estão à frente na posição. */
export function novoAtletaInfo(w: WorldState, _h: string, a: { clube?: string; pos?: Pos; idade?: number }) {
  const c = a.clube ? w.clubs[a.clube] : undefined;
  if (!c || !a.pos) return null;
  const el = elencoProfissional(w, c.id);
  const top = el
    .map((p) => ratingAt(p.a, p.pos))
    .sort((x, y) => y - x)
    .slice(0, 14);
  const nivel = top.length ? top.reduce((x, y) => x + y, 0) / top.length : 50;
  // mesma conta do motor (criarAtleta): começa ~9 pontos abaixo do nível do elenco
  const inicial = Math.round(Math.min(60, Math.max(42, nivel - 9 + ((a.idade ?? 17) - 16))));
  const pos = a.pos;
  const aFrente = el.filter((p) => GRUPO_POS[pos].includes(p.pos) && overallAt(p, pos) > inicial).length;
  return { inicial, nivel: Math.round(nivel), aFrente, divisao: c.divisao, rep: Math.round(c.rep) };
}

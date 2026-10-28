import {
  A,
  ATTR_NOMES,
  slotsDe,
  MatchSim,
  ageAt,
  calcValor,
  conhecimento,
  custoObra,
  duracaoObra,
  EFEITO_ESTRUTURA,
  elegivel,
  exigenciaRenovacao,
  faseAlcancada,
  fmtDate,
  groupStandings,
  isClubHuman,
  interesseEmClube,
  avaliarFormacoes,
  lideresDaCompeticao,
  mediaMoralClube,
  isNationHuman,
  montarInput,
  NOMES_ESTRUTURA,
  NOMES_DESPESA,
  NOMES_RECEITA,
  overallAt,
  contextoPrelecao,
  podeConversar,
  JOGOS_PROMETIDOS,
  fatorRendimento,
  verbaTransferencias,
  lancamentosRanking,
  precoMinimo,
  ratingAt,
  regiaoJogador,
  relatorio,
  clamp,
  estrelasScout,
  prazoObservacao,
  maxObservacoes,
  NIVEL_OBSERVACAO,
  timesHumanos,
  validarEscalacao,
  toCivil,
  folhaMensal,
  estimarReceitaAnual,
  receitaTV,
  receitaPatrocinio,
  custoManutencao,
  alvoSocios,
  type Club,
  type Competition,
  type Fixture,
  type Player,
  type TipoEstrutura,
  type WorldState,
  type Pos,
} from '@prancheta/engine';
import { atleta, novoAtletaInfo } from './views-atleta';

// ───────────── utilidades ─────────────

export function nomeTime(w: WorldState, id: string): string {
  return w.clubs[id]?.curto ?? w.nations[id]?.nome ?? id;
}

function siglaTime(w: WorldState, id: string): string {
  return w.clubs[id]?.sigla ?? w.nations[id]?.id ?? id.slice(0, 3).toUpperCase();
}

function coresTime(w: WorldState, id: string): [string, string] {
  const c = w.clubs[id];
  if (c) return [c.cores[0], c.cores[1]];
  return w.nations[id]?.cores ?? ['#ffffff', '#000000'];
}

export interface TimeRef {
  id: string;
  nome: string;
  sigla: string;
  cores: [string, string];
  tipo: 'clube' | 'selecao';
  humano: boolean;
}

export function timeRef(w: WorldState, id: string): TimeRef {
  return { id, nome: nomeTime(w, id), sigla: siglaTime(w, id), cores: coresTime(w, id), tipo: w.clubs[id] ? 'clube' : 'selecao', humano: isClubHuman(w, id) || isNationHuman(w, id) };
}

function meuCoach(w: WorldState, h: string) {
  const hu = w.humans[h];
  return hu ? w.coaches[hu.coach] : undefined;
}

/** Clube e seleção do humano: do treinador ou, na carreira de jogador, do atleta (clube atual e seleção que convocou). */
function meusIds(w: WorldState, h: string): { clube?: string; selecao?: string } {
  const at = w.humans[h]?.atleta;
  if (at) {
    const p = w.players[at.jogador];
    return { clube: p?.clube ?? undefined, selecao: p?.convocado };
  }
  const c = meuCoach(w, h);
  return { clube: c?.clube, selecao: c?.selecao };
}

const POSICOES_TODAS: Pos[] = ['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'];

function ovr(p: Player): number {
  return Math.round(ratingAt(p.a, p.pos));
}

export interface LinhaJogador {
  id: string;
  nome: string;
  apelido: string;
  pos: Pos;
  posSec: Pos[];
  idade: number;
  ovr: number;
  pot?: [number, number] | null;
  nac: string;
  clube: string | null;
  clubeNome: string;
  cond: number;
  moral: number;
  forma: number;
  /** só do próprio clube: fator do dia (condição × moral × forma); rendimento = overall na posição × fator */
  fator?: number;
  lesao?: { tipo: string; dias: number };
  suspenso: boolean;
  convocado?: string;
  salario: number;
  contratoFim: string;
  valor: number;
  emprestado?: string;
  base?: string;
  listado?: string;
  insatisfeito?: boolean;
  gerado?: boolean;
  jogos: number;
  gols: number;
  notaMedia: number;
  asset: string;
  conhecimento: number;
  pe: string;
  /** só na busca do mercado: interesse em vir para o meu clube e cores da seleção (bandeira) */
  interesse?: 'alto' | 'medio' | 'baixo' | 'nenhum';
  nacCores?: [string, string];
}

/** Potencial para filtrar/ordenar: o meio da faixa estimada (sem estimativa, o overall). */
const potMeio = (l: LinhaJogador) => (l.pot ? (l.pot[0] + l.pot[1]) / 2 : l.ovr);

export function linhaJogador(w: WorldState, p: Player, meuClube?: Club): LinhaJogador {
  const idade = ageAt(p.nasc, w.dia);
  let j = 0;
  let g = 0;
  let n = 0;
  for (const [cid, st] of Object.entries(p.temp)) {
    if (w.comps[cid]?.selecoes) continue;
    j += st.j;
    g += st.g;
    n += st.nota;
  }
  const k = meuClube ? conhecimento(w, meuClube, p) : 100;
  const proprio = !meuClube || p.clube === meuClube.id;
  let o = ovr(p);
  let pot: [number, number] | null = null;
  if (proprio) {
    // o próprio clube vê uma estimativa do potencial conforme o scouting
    const margem = Math.max(2, 12 - (meuClube?.est.scout ?? 5));
    // o atleta humano (carreira de jogador) não vê o próprio teto: descobre jogando
    pot = idade <= 25 && p.confTec === undefined ? [Math.round(Math.max(o, p.pot - margem)), Math.round(Math.min(99, p.pot + margem / 2))] : null;
  } else if (meuClube) {
    const r = relatorio(w, meuClube, p);
    o = Math.round((r.overall[0] + r.overall[1]) / 2);
    pot = r.potencial;
  }
  return {
    id: p.id,
    nome: p.nome,
    apelido: p.apelido,
    pos: p.pos,
    posSec: p.posSec,
    idade,
    ovr: o,
    pot,
    nac: p.nac,
    clube: p.clube,
    clubeNome: p.clube ? nomeTime(w, p.clube) : 'Livre',
    cond: Math.round(p.cond),
    moral: Math.round(p.moral),
    forma: Math.round(p.forma),
    fator: proprio ? Math.round(fatorRendimento(p) * 1000) / 1000 : undefined,
    lesao: p.lesao ? { ...p.lesao } : undefined,
    suspenso: Object.values(p.susp).some((x) => x > 0),
    convocado: p.convocado,
    salario: p.contrato.salario,
    contratoFim: p.clube ? fmtDate(p.contrato.fim) : '-',
    valor: p.valor,
    emprestado: p.emp ? nomeTime(w, p.emp.de) : undefined,
    base: p.base,
    listado: p.listado,
    insatisfeito: p.insatisfeito,
    gerado: p.gerado,
    jogos: j,
    gols: g,
    notaMedia: j ? Math.round((n / j) * 10) / 10 : 0,
    asset: p.asset,
    conhecimento: k,
    pe: p.pe,
  };
}

export function fixtureView(w: WorldState, f: Fixture) {
  const comp = w.comps[f.comp];
  const stage = comp?.fases[f.fase];
  return {
    id: f.id,
    comp: f.comp,
    compNome: comp?.curto ?? f.comp,
    fase: stage?.nome ?? '',
    grupo: f.grupo !== undefined && stage && stage.grupos.length > 1 ? stage.grupos[f.grupo]?.nome : undefined,
    rodada: f.rodada,
    dia: f.dia,
    data: fmtDate(f.dia, { semana: true }),
    casa: timeRef(w, f.casa),
    fora: timeRef(w, f.fora),
    neutro: !!f.neutro,
    classico: !!f.classico,
    res: f.res ? { gc: f.res.gc, gf: f.res.gf, pc: f.res.pc, pf: f.res.pf, publico: f.res.publico } : undefined,
    temReplay: !!f.replay,
    jogo: f.jogo,
    adiado: f.adiado,
  };
}
export type FixtureView = ReturnType<typeof fixtureView>;

// ───────────── views ─────────────

function resumo(w: WorldState, h: string) {
  const coach = meuCoach(w, h);
  // carreira de jogador: "meus times" são o clube do atleta e a seleção que o convocou
  const at = w.humans[h]?.atleta;
  const atl = at ? w.players[at.jogador] : undefined;
  const clubId = atl ? atl.clube : coach?.clube;
  const nationId = atl ? atl.convocado : coach?.selecao;
  const club = clubId ? w.clubs[clubId] : undefined;
  const nation = nationId ? w.nations[nationId] : undefined;
  const meus = new Set([club?.id, nation?.id].filter(Boolean) as string[]);
  // próximo jogo (clube ou seleção)
  let proximo: Fixture | undefined;
  const dias = Object.keys(w.agenda)
    .map((k) => Number(k.slice(1)))
    .filter((d) => d >= w.dia)
    .sort((a, b) => a - b);
  outer: for (const d of dias) {
    for (const id of w.agenda['d' + d]) {
      const f = w.fixtures[id];
      if (!f || f.res || w.comps[f.comp]?.base) continue;
      if (meus.has(f.casa) || meus.has(f.fora)) {
        proximo = f;
        break outer;
      }
    }
  }
  const jogoHoje = proximo && proximo.dia === w.dia ? proximo.id : undefined;
  // forma recente do meu time principal (últimos 5 jogos já disputados)
  const alvoForma = club?.id ?? nation?.id;
  const forma: ('V' | 'E' | 'D')[] = [];
  if (alvoForma) {
    const jogados = Object.values(w.fixtures)
      .filter((f) => f.res && (f.casa === alvoForma || f.fora === alvoForma) && !w.comps[f.comp]?.base)
      .sort((a, b) => b.dia - a.dia)
      .slice(0, 5);
    for (const f of jogados.reverse()) {
      const meus = f.casa === alvoForma ? f.res!.gc : f.res!.gf;
      const deles = f.casa === alvoForma ? f.res!.gf : f.res!.gc;
      forma.push(meus > deles ? 'V' : meus === deles ? 'E' : 'D');
    }
  }
  const naoLidas = w.noticias.filter((n) => n.humanos?.includes(h) && n.dia >= w.dia - 7).length;
  const pendencias = {
    ofertasRecebidas: Object.values(w.ofertas).filter((o) => o.aguardaHumano === 'vendedor' && o.para === club?.id).length,
    negociacoes: Object.values(w.ofertas).filter((o) => o.aguardaHumano === 'comprador' && o.de === club?.id).length,
    entrevistas: w.entrevistas.filter((e) => e.humano === h && e.respondida === undefined).length,
    empregos: w.empregos.filter((e) => e.humano === h && e.status === 'pendente').length,
    saf: !atl && club?.propostaSAF ? 1 : 0,
    propostasAtleta: atl ? Object.values(w.ofertas).filter((o) => o.jogador === atl.id && o.aguardaHumano === 'jogador' && o.status === 'negociando').length + (at?.renovacao ? 1 : 0) + (at?.evento ? 1 : 0) : 0,
  };
  if (atl) {
    pendencias.ofertasRecebidas = 0;
    pendencias.negociacoes = 0;
  }
  return {
    dia: w.dia,
    data: fmtDate(w.dia, { semana: true }),
    ano: w.ano,
    turno: w.turno,
    humano: h,
    temHumano: !!w.humans[h],
    coach: coach ? { id: coach.id, nome: coach.nome, rep: Math.round(coach.rep), rel: coach.rel } : null,
    atleta:
      at && atl
        ? {
            id: atl.id,
            nome: atl.nome,
            apelido: atl.apelido,
            pos: atl.pos,
            idade: ageAt(atl.nasc, w.dia),
            ovr: ovr(atl),
            confTec: Math.round(atl.confTec ?? 50),
            aposentado: !!at.aposentado || !!atl.aposentado,
            emprestado: atl.emp ? nomeTime(w, atl.emp.de) : null,
            livre: !atl.clube,
          }
        : null,
    clube: club
      ? {
          id: club.id,
          nome: club.nome,
          curto: club.curto,
          sigla: club.sigla,
          cores: [club.cores[0], club.cores[1]] as [string, string],
          divisao: club.divisao,
          caixa: club.fin.caixa,
          divida: club.fin.divida,
          /** verba de contratação liberada pela diretoria (o que ainda dá para gastar em compras) */
          verba: verbaTransferencias(club).disponivel,
          confianca: Math.round(club.diretoria.confianca),
          humorTorcida: Math.round(club.organizada.humor),
          moral: Math.round(mediaMoralClube(w, club)),
          estadio: club.estadio.nome,
          asset: club.asset,
        }
      : null,
    selecao: nation ? { id: nation.id, nome: nation.nome, cores: nation.cores, ranking: nation.posRanking, confianca: Math.round(nation.confianca) } : null,
    proximo: proximo ? fixtureView(w, proximo) : null,
    jogoHoje,
    forma,
    naoLidas,
    pendencias,
    janelaAberta: w.janelaAberta,
    dataFifa: !!w.dataFifa,
    modo: w.settings.modo,
    fonte: w.fonte,
  };
}
export type Resumo = ReturnType<typeof resumo>;

function elenco(w: WorldState, h: string, a: { clube?: string; base?: boolean }) {
  const coach = meuCoach(w, h);
  const id = a.clube ?? meusIds(w, h).clube;
  if (!id) return null;
  const club = w.clubs[id];
  const meu = coach?.clube ? w.clubs[coach.clube] : undefined;
  const ids = a.base ? club.baseIds : club.elenco;
  const lista = ids
    .map((x) => w.players[x])
    .filter((p) => p && p.clube === id)
    .map((p) => linhaJogador(w, p, meu));
  const ordem: Pos[] = ['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'];
  lista.sort((x, y) => ordem.indexOf(x.pos) - ordem.indexOf(y.pos) || y.ovr - x.ovr);
  return { clube: timeRef(w, id), jogadores: lista, folha: folhaMensal(w, club), proprio: meu?.id === id };
}

function jogador(w: WorldState, h: string, a: { id: string }) {
  const p = w.players[a.id];
  if (!p) return null;
  const coach = meuCoach(w, h);
  const meu = coach?.clube ? w.clubs[coach.clube] : undefined;
  const proprio = !!meu && p.clube === meu.id;
  const rel = meu && !proprio ? relatorio(w, meu, p) : null;
  const attrs = ATTR_NOMES.map((nome, i) => ({ nome, v: proprio || !rel ? Math.round(p.a[i]) : null, faixa: rel ? rel.attrs[i] : null }));
  // de outro clube: a estimativa dos olheiros (o mesmo desvio do overall estimado), não o valor real
  const desvio = rel && rel.conhecimento < 100 ? (rel.overall[0] + rel.overall[1]) / 2 - ovr(p) : 0;
  const posicoes = (['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'] as Pos[]).map((pos) => ({ pos, v: Math.round(clamp(overallAt(p, pos) + desvio, 1, 99)) }));
  const temporada = Object.entries(p.temp).map(([cid, st]) => ({ comp: w.comps[cid]?.curto ?? cid, ...st, media: st.j ? Math.round((st.nota / st.j) * 10) / 10 : 0 }));
  return {
    linha: linhaJogador(w, p, meu),
    attrs,
    posicoes,
    pers: proprio || (rel && rel.conhecimento >= 60) ? p.pers : null,
    relatorio: rel ? { conhecimento: rel.conhecimento, texto: rel.texto, potencial: rel.potencial, overall: rel.overall } : null,
    // olheiros: estrelas do departamento, pedido em andamento e quanto uma observação ainda revela
    scout:
      meu && !proprio
        ? (() => {
            const obs = meu.observacoes?.find((o) => o.jogador === p.id);
            const estrelas = estrelasScout(meu);
            return {
              estrelas,
              prazo: prazoObservacao(w, meu, p),
              emAndamento: obs ? { dias: Math.max(0, obs.pronto - w.dia), data: fmtDate(obs.pronto) } : null,
              revelaMais: (meu.scoutInfo[p.id] ?? 0) < NIVEL_OBSERVACAO[estrelas] && (rel?.conhecimento ?? 0) < NIVEL_OBSERVACAO[estrelas],
              ocupados: meu.observacoes?.length ?? 0,
              maximo: maxObservacoes(meu),
            };
          })()
        : null,
    temporada,
    carreira: p.car,
    premios: (p.premios ?? []).slice().reverse(),
    selecao: p.sel,
    hist: p.hist.slice(-12).map((x) => ({ ...x, clubeNome: x.clube ? nomeTime(w, x.clube) : '—' })),
    contrato: p.contrato,
    emprestimo: p.emp ? { de: nomeTime(w, p.emp.de), fim: fmtDate(p.emp.fim), opcao: p.emp.opcao } : null,
    proprio,
    noMeuShortlist: !!meu?.shortlist.includes(p.id),
    precoPedido: p.clube && !proprio && w.clubs[p.clube] && !w.clubs[p.clube].mercado ? precoMinimo(w, w.clubs[p.clube], p) : p.clube && w.clubs[p.clube]?.mercado ? Math.round(p.valor * 1.3) : 0,
    multa: p.contrato.multa,
    renovacao: proprio && !p.emp ? exigenciaRenovacao(w, p) : null,
    treino: p.treino ?? null,
    alt: p.alt,
    nasc: fmtDate(p.nasc),
    regiao: regiaoJogador(w, p),
    agente: w.agentes[p.agente]?.nome ?? '—',
    wd: p.wd,
    valorAtual: calcValor(p, w.dia),
  };
}

/**
 * Comparação lado a lado: overall na posição escolhida e atributos.
 * Jogadores de outros clubes aparecem como os olheiros os enxergam (faixas), igual à ficha.
 */
function comparar(w: WorldState, h: string, a: { ids: string[]; pos?: Pos }) {
  const coach = meuCoach(w, h);
  const meu = coach?.clube ? w.clubs[coach.clube] : undefined;
  const ps = a.ids.map((id) => w.players[id]).filter((p): p is Player => !!p).slice(0, 4);
  if (!ps.length) return null;
  const pos = a.pos ?? ps[0].pos;
  const jogadores = ps.map((p) => {
    const proprio = !meu || p.clube === meu.id;
    const rel = meu && !proprio ? relatorio(w, meu, p) : null;
    const real = overallAt(p, pos);
    // estimativa dos olheiros: mesma diferença entre o overall estimado e o real, aplicada à posição
    const desvio = rel ? (rel.overall[0] + rel.overall[1]) / 2 - ovr(p) : 0;
    const meia = rel ? (rel.overall[1] - rel.overall[0]) / 2 : 0;
    const naPos = Math.round(clamp(real + desvio, 1, 99));
    return {
      linha: linhaJogador(w, p, meu),
      proprio,
      naPos,
      naPosFaixa: rel ? ([Math.round(clamp(naPos - meia, 1, 99)), Math.round(clamp(naPos + meia, 1, 99))] as [number, number]) : null,
      attrs: ATTR_NOMES.map((nome, i) => ({ nome, v: proprio || !rel ? Math.round(p.a[i]) : null, faixa: rel ? rel.attrs[i] : null })),
      conhecimento: rel?.conhecimento ?? 100,
    };
  });
  // do meu elenco, os melhores para a posição (para entrar na comparação com um toque)
  const sugestoes = meu
    ? Object.values(w.players)
        .filter((p) => p.clube === meu.id && !p.base && !p.aposentado && !a.ids.includes(p.id))
        .map((p) => ({ id: p.id, apelido: p.apelido, pos: p.pos, ovrPos: Math.round(overallAt(p, pos)), asset: p.asset, nac: p.nac }))
        .sort((x, y) => y.ovrPos - x.ovrPos)
        .slice(0, 12)
    : [];
  return { pos, jogadores, sugestoes };
}

function tatica(w: WorldState, h: string, a: { alvo: 'clube' | 'selecao' }) {
  const coach = meuCoach(w, h);
  const tid = a.alvo === 'clube' ? coach?.clube : coach?.selecao;
  if (!tid) return null;
  const team = a.alvo === 'clube' ? w.clubs[tid] : w.nations[tid];
  const meu = coach?.clube ? w.clubs[coach.clube] : undefined;
  const jogadores = (a.alvo === 'clube' ? (team as Club).elenco : w.nations[tid].convocados)
    .map((id) => w.players[id])
    .filter((p): p is Player => !!p && !p.aposentado && (a.alvo === 'selecao' || p.clube === tid));
  const disponiveis = jogadores.filter((p) => !p.lesao && !(a.alvo === 'clube' && p.convocado));
  const esc = validarEscalacao(team.escalacao, disponiveis, team.tatica.formacao);
  const formacoes = avaliarFormacoes(disponiveis).map((x) => ({ formacao: x.formacao, media: Math.round(x.media * 10) / 10 }));
  return {
    formacoes,
    time: timeRef(w, tid),
    tatica: team.tatica,
    escalacao: esc,
    // overall em todas as posições: com posições livres, qualquer função pode aparecer no campinho
    jogadores: jogadores.map((p) => ({ ...linhaJogador(w, p, meu), porPos: Object.fromEntries(POSICOES_TODAS.map((pos) => [pos, Math.round(overallAt(p, pos))])) })),
    slots: slotsDe(team.tatica),
  };
}

/** Prévia da minha situação numa competição: trecho da tabela do meu grupo ou meu confronto de mata-mata. */
function previaCompeticao(w: WorldState, c: WorldState['comps'][string], meus: string[]) {
  if (!meus.some((t) => c.fases.some((s) => s.participantes.includes(t)))) return null;
  // última fase em que estou
  for (let fi = c.fases.length - 1; fi >= 0; fi--) {
    const s = c.fases[fi];
    if (!s.gerada) continue;
    const eu = meus.find((t) => s.participantes.includes(t));
    if (!eu) continue;
    if (s.tipo === 'mata') {
      const t = s.ties.find((x) => x.a === eu || x.b === eu);
      if (!t) continue;
      const jogos = t.jogos.map((id) => w.fixtures[id]).filter(Boolean);
      let gEu = 0;
      let gAdv = 0;
      for (const f of jogos) {
        if (!f.res) continue;
        gEu += f.casa === eu ? f.res.gc : f.res.gf;
        gAdv += f.casa === eu ? f.res.gf : f.res.gc;
      }
      const adv = t.a === eu ? t.b : t.a;
      const situacao = t.vencedor ? (t.vencedor === eu ? (c.campeao === eu ? 'Campeão' : 'Classificado') : 'Eliminado') : jogos.some((f) => f.res) ? 'Em disputa' : 'A disputar';
      return { tipo: 'mata' as const, fase: s.nome, adversario: adv ? timeRef(w, adv) : null, eu: timeRef(w, eu), placar: jogos.some((f) => f.res) ? `${gEu}–${gAdv}` : null, situacao };
    }
    const gi = s.grupos.findIndex((g) => g.times.includes(eu));
    if (gi < 0) continue;
    const linhas = groupStandings(w, c, fi, gi);
    const pos = linhas.findIndex((r) => r.time === eu);
    const ini = Math.max(0, Math.min(pos - 2, linhas.length - 5));
    return {
      tipo: 'tabela' as const,
      fase: s.nome + (s.grupos.length > 1 ? ` · ${s.grupos[gi].nome}` : ''),
      posicao: pos + 1,
      total: linhas.length,
      linhas: linhas.slice(ini, ini + 5).map((r) => ({ pos: linhas.indexOf(r) + 1, time: timeRef(w, r.time), j: r.j, pts: r.pts, sg: r.gp - r.gc, meu: r.time === eu })),
      faixas: faixasDe(c, fi),
    };
  }
  return null;
}

function competicoes(w: WorldState, h: string) {
  const eu = meusIds(w, h);
  const meus = [eu.clube, eu.selecao].filter(Boolean) as string[];
  const lista = Object.values(w.comps)
    .filter((c) => c.tipo !== 'AMI')
    .map((c) => ({
      id: c.id,
      nome: c.nome,
      curto: c.curto,
      tipo: c.tipo,
      ano: c.ano,
      selecoes: c.selecoes,
      base: c.base,
      encerrada: c.encerrada,
      campeao: c.campeao ? nomeTime(w, c.campeao) : undefined,
      minha: meus.some((t) => c.fases.some((s) => s.participantes.includes(t))),
      importancia: c.importancia,
      previa: c.ano === w.ano ? previaCompeticao(w, c, meus) : null,
    }))
    .sort((a, b) => Number(b.minha) - Number(a.minha) || b.importancia - a.importancia || a.nome.localeCompare(b.nome));
  return lista;
}

function competicao(w: WorldState, h: string, a: { id: string }) {
  const c = w.comps[a.id];
  if (!c) return null;
  const coach = meuCoach(w, h);
  const meus = new Set([coach?.clube, coach?.selecao].filter(Boolean) as string[]);
  const fases = c.fases.map((s, i) => {
    const grupos = s.tipo !== 'mata' ? s.grupos.map((g, gi) => ({ nome: g.nome, linhas: groupStandings(w, c, i, gi).map((r) => ({ ...r, time: timeRef(w, r.time) })) })) : [];
    const ties = s.ties.map((t) => ({
      id: t.id,
      a: timeRef(w, t.a),
      b: timeRef(w, t.b),
      jogos: t.jogos.map((id) => (w.fixtures[id] ? fixtureView(w, w.fixtures[id]) : null)).filter(Boolean) as FixtureView[],
      vencedor: t.vencedor,
    }));
    const jogos = s.jogos.map((id) => w.fixtures[id]).filter(Boolean).map((f) => fixtureView(w, f));
    return { nome: s.nome, tipo: s.tipo, gerada: s.gerada, concluida: s.concluida, grupos, ties, jogos, participantes: s.participantes.length, esperados: s.esperados, faixas: faixasDe(c, i) };
  });
  const art = Object.entries(c.artilharia)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 20)
    .map(([pid, g]) => ({ id: pid, nome: w.players[pid]?.apelido ?? '?', time: w.players[pid]?.clube ? nomeTime(w, w.players[pid].clube!) : '', gols: g }));
  // líderes estatísticos (artilharia, assistências, goleiros menos vazados)
  const ls = c.base ? [] : lideresDaCompeticao(w, c.id);
  const linha = (l: (typeof ls)[number]) => ({ id: l.jogador, nome: l.nome, pos: l.pos, time: timeRef(w, l.time), j: l.j, g: l.g, a: l.a, nota: Math.round(l.nota * 100) / 100, gs: l.gs, sg: l.sg, mediaGs: l.j ? Math.round((l.gs / l.j) * 100) / 100 : 0 });
  const maxJ = ls.reduce((m, l) => Math.max(m, l.j), 0);
  const minGol = Math.max(1, Math.round(maxJ * 0.45));
  const estatisticas = {
    gols: [...ls].filter((l) => l.g > 0).sort((x, y) => y.g - x.g || x.j - y.j).slice(0, 15).map(linha),
    assistencias: [...ls].filter((l) => l.a > 0).sort((x, y) => y.a - x.a || x.j - y.j).slice(0, 15).map(linha),
    goleiros: [...ls].filter((l) => l.pos === 'GOL' && l.j >= minGol && l.gs + l.sg > 0).sort((x, y) => x.gs / x.j - y.gs / y.j || y.sg - x.sg).slice(0, 10).map(linha),
    notas: [...ls].filter((l) => l.j >= minGol).sort((x, y) => y.nota - x.nota).slice(0, 10).map(linha),
  };
  const temporada = w.historico.temporadas.find((t) => t.ano === c.ano);
  const premios = (temporada?.premios ?? []).filter((p) => p.id.endsWith('_' + c.tipo)).map((p) => ({ ...p, timeRef: p.time ? timeRef(w, p.time) : null }));
  return { id: c.id, nome: c.nome, curto: c.curto, ano: c.ano, encerrada: c.encerrada, campeao: c.campeao ? timeRef(w, c.campeao) : null, vice: c.vice ? timeRef(w, c.vice) : null, fases, artilharia: art, estatisticas, premios, meus: [...meus], faseAtual: Math.max(0, c.fases.findIndex((s) => !s.concluida)) };
}

/** Zonas coloridas na tabela (acesso, rebaixamento, classificação). */
function faixasDe(c: Competition, fase: number): { de: number; ate: number; cor: string; rotulo: string }[] {
  const s = c.fases[fase];
  if (s.tipo === 'mata') return [];
  if (c.tipo === 'BRA_A') return [
    { de: 1, ate: 4, cor: '#4fd18b', rotulo: 'Libertadores' },
    { de: 5, ate: 6, cor: '#7cc6ff', rotulo: 'Pré-Libertadores' },
    { de: 7, ate: 12, cor: '#c9d3c4', rotulo: 'Sul-Americana' },
    { de: 17, ate: 20, cor: '#ff6b4a', rotulo: 'Rebaixamento' },
  ];
  if (c.tipo === 'BRA_B') return [
    { de: 1, ate: 2, cor: '#4fd18b', rotulo: 'Acesso' },
    { de: 3, ate: 6, cor: '#7cc6ff', rotulo: 'Playoff' },
    { de: 17, ate: 20, cor: '#ff6b4a', rotulo: 'Rebaixamento' },
  ];
  const k = s.classificam ?? 0;
  const out = k ? [{ de: 1, ate: k, cor: '#4fd18b', rotulo: 'Classificação' }] : [];
  if (c.tipo === 'BRA_C' && fase === 0) out.push({ de: 19, ate: 20, cor: '#ff6b4a', rotulo: 'Rebaixamento' });
  return out;
}

function calendario(w: WorldState, h: string, a: { time?: string }) {
  const eu = meusIds(w, h);
  const ids = a.time ? [a.time] : ([eu.clube, eu.selecao].filter(Boolean) as string[]);
  const out = Object.values(w.fixtures)
    .filter((f) => ids.includes(f.casa) || ids.includes(f.fora))
    .filter((f) => !w.comps[f.comp]?.base)
    .sort((x, y) => x.dia - y.dia)
    .map((f) => fixtureView(w, f));
  return out;
}

function hojeNoMundo(w: WorldState) {
  const ids = w.agenda['d' + (w.dia - 1)] ?? [];
  return ids.map((id) => w.fixtures[id]).filter((f) => f?.res && w.comps[f.comp]?.importancia >= 3).slice(0, 30).map((f) => fixtureView(w, f));
}

function noticias(w: WorldState, h: string, a: { todas?: boolean; limite?: number; polemicas?: boolean }) {
  const lista = w.noticias.filter((n) => (a.polemicas ? n.tipo === 'polemica' : a.todas || !n.humanos || n.humanos.includes(h) || n.tipo === 'titulo'));
  return lista
    .slice(-(a.limite ?? 80))
    .reverse()
    .map((n) => {
      // imagem da notícia: a foto do jogador em destaque e o escudo do clube
      const p = n.jogador ? w.players[n.jogador] : undefined;
      const c = n.times?.map((t) => w.clubs[t]).find(Boolean) ?? (p?.clube ? w.clubs[p.clube] : undefined);
      return {
        ...n,
        data: fmtDate(n.dia, { ano: false }),
        minha: !!n.humanos?.includes(h),
        foto: p ? { id: p.asset, nac: p.nac } : null,
        clube: c ? { asset: c.asset, cores: c.cores, sigla: c.sigla, curto: c.curto } : null,
      };
    });
}

/** Resumo dia a dia de um avanço (tela "Passando os dias"): meus jogos, movimento do mundo, notícias e transferências. */
function resumoDias(w: WorldState, h: string, a: { de: number; ate: number }) {
  const eu = meusIds(w, h);
  const meus = new Set([eu.clube, eu.selecao].filter(Boolean) as string[]);
  const out = [];
  for (let d = a.de; d < a.ate && out.length < 14; d++) {
    const ids = w.agenda['d' + d] ?? [];
    const jogos = ids.map((id) => w.fixtures[id]).filter((f) => f?.res && !w.comps[f.comp]?.base);
    const meusJogos = jogos.filter((f) => meus.has(f.casa) || meus.has(f.fora)).map((f) => fixtureView(w, f));
    const noticiasDia = w.noticias
      .filter((n) => n.dia === d && (n.humanos?.includes(h) || n.tipo === 'titulo' || n.tipo === 'geral'))
      .slice(-4)
      .map((n) => ({ id: n.id, tipo: n.tipo, titulo: n.titulo, minha: !!n.humanos?.includes(h) }));
    const transf = w.transferencias
      .filter((t) => t.dia === d && (meus.has(t.para) || (t.de && meus.has(t.de)) || t.valor >= 15_000_000))
      .slice(-3)
      .map((t) => ({ nome: t.nome, de: t.de ? nomeTime(w, t.de) : 'sem clube', para: nomeTime(w, t.para), valor: t.valor, minha: meus.has(t.para) || (!!t.de && meus.has(t.de)) }));
    out.push({ dia: d, data: fmtDate(d, { semana: true }), jogosNoMundo: jogos.length, meusJogos, noticias: noticiasDia, transferencias: transf });
  }
  return out;
}

/**
 * Cartão do dia (painel): o que aconteceu ou vai acontecer num dia — meus jogos, o jogo de ontem,
 * a próxima partida, o treino e a manchete do dia. `dia` ausente = hoje.
 */
function diaAgenda(w: WorldState, h: string, a: { dia?: number }) {
  const eu = meusIds(w, h);
  const club = eu.clube ? w.clubs[eu.clube] : undefined;
  const meus = new Set([eu.clube, eu.selecao].filter(Boolean) as string[]);
  const meusJogos = Object.values(w.fixtures)
    .filter((f) => (meus.has(f.casa) || meus.has(f.fora)) && !w.comps[f.comp]?.base && w.comps[f.comp]?.ano === w.ano)
    .sort((x, y) => x.dia - y.dia);
  const inicio = Math.min(w.dia, meusJogos[0]?.dia ?? w.dia);
  const fim = Math.max(w.dia, meusJogos[meusJogos.length - 1]?.dia ?? w.dia);
  const dia = Math.max(inicio, Math.min(fim, a.dia ?? w.dia));
  const doDia = meusJogos.filter((f) => f.dia === dia);
  const ontem = meusJogos.filter((f) => f.dia === dia - 1 && f.res).at(-1);
  const prox = meusJogos.find((f) => f.dia > dia || (f.dia === dia && !f.res));
  const civ = toCivil(dia);
  const lado = (f: Fixture) => (meus.has(f.casa) ? 0 : 1);
  const resultado = (f: Fixture): 'vitoria' | 'empate' | 'derrota' | null => {
    if (!f.res) return null;
    const [eu, eles] = lado(f) === 0 ? [f.res.gc, f.res.gf] : [f.res.gf, f.res.gc];
    if (eu === eles && f.res.pc !== undefined) {
      const [pe, pd] = lado(f) === 0 ? [f.res.pc, f.res.pf ?? 0] : [f.res.pf ?? 0, f.res.pc];
      return pe > pd ? 'vitoria' : 'derrota';
    }
    return eu > eles ? 'vitoria' : eu < eles ? 'derrota' : 'empate';
  };
  const jogoComResultado = (f: Fixture) => ({ f: fixtureView(w, f), lado: lado(f), resultado: resultado(f) });
  // manchete do dia: minha primeiro; senão, a maior transferência ou notícia geral
  const noticias = w.noticias.filter((n) => n.dia === dia);
  const minha = noticias.filter((n) => n.humanos?.includes(h) && n.tipo !== 'diretoria').at(-1);
  const transf = w.transferencias.filter((t) => t.dia === dia).sort((x, y) => (meus.has(y.para) ? 1e12 : y.valor) - (meus.has(x.para) ? 1e12 : x.valor))[0];
  const geral = noticias.filter((n) => n.tipo === 'titulo' || n.tipo === 'geral').at(-1);
  const manchete = minha
    ? { tipo: minha.tipo, titulo: minha.titulo, texto: minha.texto, minha: true }
    : transf && (transf.valor >= 20_000_000 || meus.has(transf.para))
      ? { tipo: 'mercado', titulo: `${transf.para ? nomeTime(w, transf.para) : ''} fecha com ${transf.nome}`, texto: `${transf.de ? `Sai do ${nomeTime(w, transf.de)}` : 'Chega sem clube'}${transf.valor ? ` por ${fmtDinheiroCurto(transf.valor)}` : ''}.`, minha: meus.has(transf.para) }
      : geral
        ? { tipo: geral.tipo, titulo: geral.titulo, texto: geral.texto, minha: false }
        : null;
  const jogados = meusJogos.filter((f) => f.dia <= dia).length;
  return {
    dia,
    hoje: w.dia,
    inicio,
    fim,
    d: civ.d,
    mes: civ.m,
    ano: civ.y,
    semana: fmtDate(dia, { semana: true }).split(',')[0],
    jogos: doDia.map(jogoComResultado),
    ontem: ontem ? jogoComResultado(ontem) : null,
    proximo: prox ? { ...jogoComResultado(prox), dias: prox.dia - dia } : null,
    manchete,
    treino: club?.treino ?? null,
    jogados,
    total: meusJogos.length,
  };
}

/** "R$ 35 mi" para manchetes. */
function fmtDinheiroCurto(v: number): string {
  return v >= 1_000_000 ? `R$ ${Math.round(v / 100_000) / 10} mi` : `R$ ${Math.round(v / 1000)} mil`;
}

function caixaEntrada(w: WorldState, h: string) {
  const coach = meuCoach(w, h);
  const club = coach?.clube ? w.clubs[coach.clube] : undefined;
  const ofertas = Object.values(w.ofertas)
    .filter((o) => club && (o.de === club.id || o.para === club.id))
    .filter((o) => !['cancelada', 'expirada'].includes(o.status) || w.dia - o.criada < 10)
    .map((o) => ({
      ...o,
      jogadorNome: w.players[o.jogador]?.apelido ?? '?',
      jogadorPos: w.players[o.jogador]?.pos,
      jogadorOvr: w.players[o.jogador] ? ovr(w.players[o.jogador]) : 0,
      deNome: nomeTime(w, o.de),
      paraNome: o.para ? nomeTime(w, o.para) : 'Livre',
      recebida: o.para === club?.id,
      trocaNome: o.trocaJogador ? w.players[o.trocaJogador]?.apelido : undefined,
    }))
    .sort((x, y) => y.criada - x.criada);
  return {
    ofertas,
    entrevistas: w.entrevistas
      .filter((e) => e.humano === h)
      .slice(-12)
      .reverse()
      .map((e) => ({ ...e, jogadorNome: e.jogador ? (w.players[e.jogador]?.apelido ?? null) : null, data: fmtDate(e.dia, { ano: false }) })),
    empregos: w.empregos.filter((e) => e.humano === h).slice(-10).reverse().map((e) => ({ ...e, timeNome: nomeTime(w, e.time), rep: w.clubs[e.time]?.rep ?? w.nations[e.time]?.rep ?? 0 })),
    saf: club?.propostaSAF ?? null,
  };
}

export type OrdemMercado = 'ovr' | 'pot' | 'valor' | 'idade' | 'salario';

export interface FiltroMercado {
  texto?: string;
  /** uma posição (compatibilidade) ou várias */
  pos?: Pos | '';
  posicoes?: Pos[];
  /** conta também quem joga a posição como secundária */
  posSecundaria?: boolean;
  idadeMin?: number;
  idadeMax?: number;
  ovrMin?: number;
  potMin?: number;
  valorMax?: number;
  salarioMax?: number;
  nac?: string;
  regiao?: string;
  livres?: boolean;
  listados?: boolean;
  /** contrato termina em até 6 meses (chega livre ou barato) */
  contratoAcabando?: boolean;
  shortlist?: boolean;
  ordem?: OrdemMercado;
  limite?: number;
}

function mercadoBusca(w: WorldState, h: string, a: FiltroMercado) {
  const coach = meuCoach(w, h);
  const meu = coach?.clube ? w.clubs[coach.clube] : undefined;
  const txt = (a.texto ?? '').trim().toLowerCase();
  const nac = (a.nac ?? '').trim().toUpperCase();
  const posicoes = new Set<Pos>(a.posicoes?.length ? a.posicoes : a.pos ? [a.pos] : []);
  const out: LinhaJogador[] = [];
  for (const p of Object.values(w.players)) {
    if (p.aposentado || (p.base && p.base !== 'S20')) continue;
    if (meu && p.clube === meu.id) continue;
    if (a.shortlist && !meu?.shortlist.includes(p.id)) continue;
    if (posicoes.size && !posicoes.has(p.pos) && !(a.posSecundaria && p.posSec.some((x) => posicoes.has(x)))) continue;
    if (a.livres && p.clube) continue;
    if (a.listados && !p.listado) continue;
    if (nac && p.nac !== nac) continue;
    if (txt && !p.apelido.toLowerCase().includes(txt) && !p.nome.toLowerCase().includes(txt) && !(p.clube && nomeTime(w, p.clube).toLowerCase().includes(txt))) continue;
    const idade = ageAt(p.nasc, w.dia);
    if (a.idadeMin && idade < a.idadeMin) continue;
    if (a.idadeMax && idade > a.idadeMax) continue;
    if (a.valorMax && p.valor > a.valorMax) continue;
    if (a.salarioMax && p.contrato.salario > a.salarioMax) continue;
    if (a.contratoAcabando && (!p.clube || p.contrato.fim - w.dia > 183)) continue;
    if (a.regiao && regiaoJogador(w, p) !== a.regiao) continue;
    const l = linhaJogador(w, p, meu);
    if (a.ovrMin && l.ovr < a.ovrMin) continue;
    if (a.potMin && potMeio(l) < a.potMin) continue;
    if (meu) l.interesse = interesseEmClube(w, p, meu);
    const n = w.nations[p.nac];
    if (n) l.nacCores = [n.cores[0], n.cores[1]];
    out.push(l);
  }
  // ordena antes de cortar, para o limite não esconder quem deveria aparecer
  const ordem: Record<OrdemMercado, (x: LinhaJogador, y: LinhaJogador) => number> = {
    ovr: (x, y) => y.ovr - x.ovr,
    pot: (x, y) => potMeio(y) - potMeio(x) || y.ovr - x.ovr,
    valor: (x, y) => x.valor - y.valor || y.ovr - x.ovr,
    idade: (x, y) => x.idade - y.idade || y.ovr - x.ovr,
    salario: (x, y) => x.salario - y.salario || y.ovr - x.ovr,
  };
  out.sort(ordem[a.ordem ?? 'ovr']);
  const limite = a.limite ?? 150;
  return { lista: out.slice(0, limite), total: out.length };
}

function base(w: WorldState, h: string) {
  const coach = meuCoach(w, h);
  const club = coach?.clube ? w.clubs[coach.clube] : undefined;
  if (!club) return null;
  const jogadores = club.baseIds.map((id) => w.players[id]).filter((p) => p && p.clube === club.id).map((p) => linhaJogador(w, p, club));
  return {
    nivel: club.est.base,
    jogadores: jogadores.sort((x, y) => (y.pot?.[1] ?? 0) - (x.pot?.[1] ?? 0)),
    custoPeneira: 40_000 * club.est.base,
    ultimaPeneira: club.ultimaPeneira ?? null,
    podePeneira: w.dia - (club.ultimaPeneira ?? -999) >= 60,
  };
}

function estrutura(w: WorldState, h: string) {
  const coach = meuCoach(w, h);
  const club = coach?.clube ? w.clubs[coach.clube] : undefined;
  if (!club) return null;
  const tipos = Object.keys(club.est) as TipoEstrutura[];
  return {
    itens: tipos.map((t) => ({
      tipo: t,
      nome: NOMES_ESTRUTURA[t],
      efeito: EFEITO_ESTRUTURA[t],
      nivel: club.est[t],
      custo: custoObra(club, t),
      dias: duracaoObra(t, club.est[t]),
      obra: club.obras.find((o) => o.tipo === t) ? fmtDate(club.obras.find((o) => o.tipo === t)!.fim) : null,
      manutencao: club.est[t] * club.est[t] * 5_000,
    })),
    estadio: club.estadio,
    caixa: club.fin.caixa,
  };
}

function financas(w: WorldState, h: string) {
  const coach = meuCoach(w, h);
  const club = coach?.clube ? w.clubs[coach.clube] : undefined;
  if (!club) return null;
  const meses = [...club.fin.hist.slice(-12), club.fin.mes].map((m) => ({
    mes: m.mes,
    rec: m.rec,
    desp: m.desp,
    totalRec: Object.values(m.rec).reduce((a, b) => a + b, 0),
    totalDesp: Object.values(m.desp).reduce((a, b) => a + b, 0),
  }));
  return {
    caixa: club.fin.caixa,
    divida: club.fin.divida,
    orcSalarial: club.fin.orcSalarial,
    orcTransf: club.fin.orcTransf,
    verba: verbaTransferencias(club),
    confianca: Math.round(club.diretoria.confianca),
    folha: folhaMensal(w, club),
    socios: club.fin.socios,
    alvoSocios: alvoSocios(club),
    precoSocio: club.fin.precoSocio,
    ingresso: club.fin.ingresso,
    saf: club.saf,
    propostaSAF: club.propostaSAF ?? null,
    organizada: club.organizada,
    diretoria: { confianca: Math.round(club.diretoria.confianca), metas: club.diretoria.metas, paciencia: club.diretoria.paciencia },
    receitaAnualEstimada: estimarReceitaAnual(club),
    tvMensal: receitaTV(club),
    patrocinioMensal: receitaPatrocinio(club),
    manutencao: custoManutencao(club),
    meses,
    nomesRec: NOMES_RECEITA,
    nomesDesp: NOMES_DESPESA,
  };
}

function selecao(w: WorldState, h: string) {
  const coach = meuCoach(w, h);
  const n = coach?.selecao ? w.nations[coach.selecao] : undefined;
  if (!n) return null;
  const meu = coach?.clube ? w.clubs[coach.clube] : undefined;
  const elegiveis = Object.values(w.players)
    .filter((p) => p.nac === n.id && !p.aposentado && ageAt(p.nasc, w.dia) >= 17)
    .map((p) => ({ ...linhaJogador(w, p, meu), caps: p.sel.j, golsSel: p.sel.g }))
    .sort((x, y) => y.ovr - x.ovr)
    .slice(0, 120);
  const proximos = Object.values(w.fixtures)
    .filter((f) => (f.casa === n.id || f.fora === n.id) && f.dia >= w.dia - 30)
    .sort((x, y) => x.dia - y.dia)
    .slice(0, 12)
    .map((f) => fixtureView(w, f));
  return {
    time: timeRef(w, n.id),
    ranking: n.posRanking,
    pontos: Math.round(n.pontos),
    confianca: Math.round(n.confianca),
    convocados: n.convocados,
    elegiveis,
    proximos,
    emDataFifa: !!w.dataFifa,
    conquistas: n.conquistas,
  };
}

function rankingFifa(w: WorldState) {
  return Object.values(w.nations)
    .sort((a, b) => b.pontos - a.pontos)
    .map((n, i) => ({ pos: i + 1, id: n.id, nome: n.nome, pontos: Math.round(n.pontos), confed: n.confed, cores: n.cores, humano: isNationHuman(w, n.id) }));
}

/** Preleção do jogo de hoje: se já foi feita e o contexto (favorito, jogo grande, elenco abalado, último resultado). */
function prelecaoJogo(w: WorldState, h: string, a: { fixture: string }) {
  const coach = meuCoach(w, h);
  const club = coach?.clube ? w.clubs[coach.clube] : undefined;
  const f = w.fixtures[a.fixture];
  if (!club || !f || (f.casa !== club.id && f.fora !== club.id)) return null;
  return { feita: club.prelecoes?.[f.id] ?? null, ctx: contextoPrelecao(w, club, f) };
}

/** Conversa com um jogador do próprio elenco: quando dá para falar de novo e a promessa em andamento. */
function vestiarioJogador(w: WorldState, h: string, a: { id: string }) {
  const coach = meuCoach(w, h);
  const p = w.players[a.id];
  if (!coach?.clube || !p || p.clube !== coach.clube || p.base) return null;
  return {
    espera: podeConversar(w, p),
    promessa: p.promessa ? { dias: Math.max(0, p.promessa.ate - w.dia), jogou: p.car.j - p.promessa.base, precisa: JOGOS_PROMETIDOS } : null,
    insatisfeito: !!p.insatisfeito,
  };
}

/** Lançamentos do ranking por jogo (jogos e títulos do técnico humano), enviados ao servidor junto com o resumo. */
function rankingJogos(w: WorldState, h: string) {
  const coach = meuCoach(w, h);
  if (!coach || w.humans[h]?.atleta) return [];
  return lancamentosRanking(w, coach);
}

function carreira(w: WorldState, h: string) {
  const coach = meuCoach(w, h);
  if (!coach) return null;
  const hu = w.humans[h];
  return {
    nome: coach.nome,
    rep: Math.round(coach.rep),
    rel: coach.rel,
    hist: coach.hist.map((s) => ({ ...s, timeNome: nomeTime(w, s.time), inicioFmt: fmtDate(s.inicio), fimFmt: s.fim !== undefined ? fmtDate(s.fim) : 'atual' })),
    conquistasTitulos: coach.conquistas,
    trofeus: hu?.conquistas ?? [],
    pontos: hu?.pontos ?? 0,
  };
}

function rankingTreinadores(w: WorldState) {
  return Object.values(w.humans)
    .map((h) => {
      const c = w.coaches[h.coach];
      const j = c.hist.reduce((a, s) => a + s.j, 0);
      const v = c.hist.reduce((a, s) => a + s.v, 0);
      const e = c.hist.reduce((a, s) => a + s.e, 0);
      return {
        id: h.id,
        nome: c.nome,
        pontos: h.pontos + v * 0.5 + e * 0.15,
        titulos: c.conquistas.length,
        jogos: j,
        aproveitamento: j ? Math.round(((v * 3 + e) / (j * 3)) * 100) : 0,
        rep: Math.round(c.rep),
        clube: c.clube ? nomeTime(w, c.clube) : null,
        selecao: c.selecao ? nomeTime(w, c.selecao) : null,
        clubeRef: c.clube ? timeRef(w, c.clube) : null,
        selecaoRef: c.selecao ? timeRef(w, c.selecao) : null,
        trofeus: h.conquistas.length,
        ativo: h.ativo,
      };
    })
    .sort((a, b) => b.pontos - a.pontos);
}

/** Disputa entre os amigos da liga: confronto direto (clube contra clube de dois humanos) e os últimos jogos de cada um. */
function disputaLiga(w: WorldState) {
  const donos = new Map<string, { humano: string; nome: string }>();
  for (const h of Object.values(w.humans)) {
    const c = w.coaches[h.coach];
    if (!c || h.atleta) continue;
    if (c.clube) donos.set(c.clube, { humano: h.id, nome: c.nome });
    if (c.selecao) donos.set(c.selecao, { humano: h.id, nome: c.nome });
  }
  const dupla = new Map<string, { a: string; b: string; nomeA: string; nomeB: string; vA: number; vB: number; e: number; golsA: number; golsB: number; ultimo?: { dia: number; txt: string } }>();
  const recentes: { dia: number; data: string; txt: string; humanos: string[] }[] = [];
  for (const f of Object.values(w.fixtures)) {
    if (!f.res) continue;
    const dc = donos.get(f.casa);
    const df = donos.get(f.fora);
    if (!dc && !df) continue;
    const txt = `${nomeTime(w, f.casa)} ${f.res.gc} × ${f.res.gf} ${nomeTime(w, f.fora)}`;
    recentes.push({ dia: f.dia, data: fmtDate(f.dia, { ano: false }), txt, humanos: [dc?.humano, df?.humano].filter((x): x is string => !!x) });
    if (!dc || !df || dc.humano === df.humano) continue;
    // o par é sempre guardado na mesma ordem (pelo id do humano)
    const [A, B] = dc.humano < df.humano ? [dc, df] : [df, dc];
    const chave = `${A.humano}|${B.humano}`;
    const d = dupla.get(chave) ?? { a: A.humano, b: B.humano, nomeA: A.nome, nomeB: B.nome, vA: 0, vB: 0, e: 0, golsA: 0, golsB: 0 };
    const golsDoA = A.humano === dc.humano ? f.res.gc : f.res.gf;
    const golsDoB = A.humano === dc.humano ? f.res.gf : f.res.gc;
    d.golsA += golsDoA;
    d.golsB += golsDoB;
    if (golsDoA > golsDoB) d.vA++;
    else if (golsDoB > golsDoA) d.vB++;
    else d.e++;
    if (!d.ultimo || f.dia >= d.ultimo.dia) d.ultimo = { dia: f.dia, txt: `${txt}${f.res.pc !== undefined ? ` (pên. ${f.res.pc}–${f.res.pf})` : ''}` };
    dupla.set(chave, d);
  }
  return {
    confrontos: [...dupla.values()].sort((x, y) => x.nomeA.localeCompare(y.nomeA)),
    recentes: recentes.sort((x, y) => y.dia - x.dia).slice(0, 12),
  };
}

function historico(w: WorldState) {
  const art = Object.entries(w.historico.artilheirosTodos)
    .sort((a, b) => b[1].gols - a[1].gols)
    .slice(0, 30)
    .map(([id, x]) => ({ id, ...x, time: nomeTime(w, x.ultimoTime) }));
  return {
    temporadas: w.historico.temporadas
      .slice()
      .reverse()
      .map((t) => ({ ...t, campeoes: t.campeoes.map((c) => ({ ...c, campeaoNome: nomeTime(w, c.campeao), viceNome: c.vice ? nomeTime(w, c.vice) : undefined })), artilheiros: t.artilheiros.map((a) => ({ ...a, timeNome: a.time ? nomeTime(w, a.time) : '' })) })),
    artilheiros: art,
    hallDaFama: w.historico.hallDaFama.slice().reverse(),
    recordes: w.historico.transferenciasRecorde.map((t) => ({ ...t, deNome: t.de ? nomeTime(w, t.de) : 'Livre', paraNome: nomeTime(w, t.para), data: fmtDate(t.dia) })),
    titulos: Object.fromEntries(Object.entries(w.historico.titulos).map(([k, v]) => [k, v.map((x) => ({ ...x, nome: nomeTime(w, x.time) }))])),
  };
}

function transferencias(w: WorldState) {
  return w.transferencias
    .slice(-150)
    .reverse()
    .map((t) => ({ ...t, deNome: t.de ? nomeTime(w, t.de) : 'Livre', paraNome: t.para ? nomeTime(w, t.para) : '—', data: fmtDate(t.dia, { ano: false }) }));
}

function clubes(w: WorldState, _h: string, a: { pais?: string; divisao?: string; texto?: string; jogaveis?: boolean; exterior?: boolean }) {
  const nomeLiga = Object.fromEntries((w.ligas ?? []).map((l) => [l.id, l.curto]));
  const txt = (a.texto ?? '').toLowerCase();
  const humanos = timesHumanos(w);
  return Object.values(w.clubs)
    .filter((c) => (a.jogaveis ? (!c.mercado && c.pais === 'BRA') || (!!a.exterior && !!c.liga) : true))
    .filter((c) => !a.pais || c.pais === a.pais)
    .filter((c) => !a.divisao || (a.divisao === 'X' ? !c.divisao : c.divisao === a.divisao))
    .filter((c) => !txt || c.nome.toLowerCase().includes(txt) || c.curto.toLowerCase().includes(txt) || (c.uf ?? '').toLowerCase() === txt)
    .map((c) => {
      const el = c.elenco.map((id) => w.players[id]).filter(Boolean);
      const top = el.map((p) => ratingAt(p.a, p.pos)).sort((x, y) => y - x).slice(0, 11);
      return {
        id: c.id,
        nome: c.nome,
        curto: c.curto,
        sigla: c.sigla,
        uf: c.uf,
        pais: c.pais,
        divisao: c.divisao,
        rep: Math.round(c.rep),
        cores: [c.cores[0], c.cores[1]] as [string, string],
        forca: top.length ? Math.round(top.reduce((s, x) => s + x, 0) / top.length) : 0,
        caixa: c.fin.caixa,
        torcida: c.torcida,
        estadio: c.estadio.nome,
        humano: humanos.has(c.id),
        asset: c.asset,
        mercado: !!c.mercado,
        liga: c.liga ?? null,
        ligaNome: c.liga ? (nomeLiga[c.liga] ?? c.liga) : null,
      };
    })
    .sort((x, y) => y.rep - x.rep);
}

function selecoesLista(w: WorldState) {
  return Object.values(w.nations)
    .map((n) => ({ id: n.id, nome: n.nome, confed: n.confed, pontos: Math.round(n.pontos), cores: n.cores, humano: isNationHuman(w, n.id), naCopa: !!w.copa2026?.flat().includes(n.id) }))
    .sort((a, b) => b.pontos - a.pontos);
}

function partida(w: WorldState, _h: string, a: { id: string }) {
  const f = w.fixtures[a.id];
  if (!f) return null;
  const nomes = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, w.players[id]?.apelido ?? '?']));
  const r = f.res;
  return {
    fixture: fixtureView(w, f),
    res: r ? { ...r, nomes: nomes([...Object.keys(r.notas), ...r.gols.flatMap((g) => (g.assist ? [g.jogador, g.assist] : [g.jogador])), ...r.cartoes.map((c) => c.jogador), ...r.lesoes.map((l) => l.jogador), ...(r.mvp ? [r.mvp] : [])]) } : null,
    temReplay: !!f.replay,
    // estádio do mandante (em campo neutro não há "casa")
    estadio: !f.neutro && w.clubs[f.casa] ? { nome: w.clubs[f.casa].estadio.nome, cap: w.clubs[f.casa].estadio.cap, cidade: w.clubs[f.casa].cidade } : null,
  };
}

/** Prévia de uma partida: força estimada dos titulares, forma recente e posição na tabela de cada time. */
function previaPartida(w: WorldState, _h: string, a: { id: string }) {
  const f = w.fixtures[a.id];
  if (!f || f.res) return null;
  const input = montarInput(w, f, false, true);
  const comp = w.comps[f.comp];
  const lado = (time: string, sheet: typeof input.casa) => {
    const tit = sheet.escalacao.titulares.map((id) => sheet.jogadores[id]).filter(Boolean);
    const forca = tit.length ? tit.reduce((acc, p) => acc + ratingAt(p.a, p.pos), 0) / tit.length : 0;
    const destaque = [...tit].sort((x, y) => ratingAt(y.a, y.pos) - ratingAt(x.a, x.pos))[0];
    const forma: ('V' | 'E' | 'D')[] = Object.values(w.fixtures)
      .filter((x) => x.res && (x.casa === time || x.fora === time) && !w.comps[x.comp]?.base)
      .sort((x, y) => y.dia - x.dia)
      .slice(0, 5)
      .reverse()
      .map((x) => {
        const m = x.casa === time ? x.res!.gc : x.res!.gf;
        const o = x.casa === time ? x.res!.gf : x.res!.gc;
        return m > o ? 'V' : m === o ? 'E' : 'D';
      });
    let posicao: { pos: number; total: number } | null = null;
    const st = comp?.fases[f.fase];
    if (st && st.tipo !== 'mata') {
      const gi = st.grupos.findIndex((g) => g.times.includes(time));
      if (gi >= 0) {
        const tab = groupStandings(w, comp, f.fase, gi);
        posicao = { pos: tab.findIndex((r) => r.time === time) + 1, total: tab.length };
      }
    }
    return { forca: Math.round(forca * 10) / 10, formacao: sheet.tatica.formacao, destaque: destaque ? { nome: destaque.nome, ovr: Math.round(ratingAt(destaque.a, destaque.pos)) } : null, forma, posicao };
  };
  return { casa: lado(f.casa, input.casa), fora: lado(f.fora, input.fora), classico: !!f.classico, decisivo: !!f.decisivo };
}

/** Re-simula uma partida já jogada (com eventos) para o replay 2D. */
function replay(w: WorldState, _h: string, a: { id: string }) {
  const f = w.fixtures[a.id];
  if (!f?.replay) return null;
  const input = structuredClone(f.replay.input) as ReturnType<typeof montarInput>;
  input.ctx.eventos = true;
  const sim = new MatchSim(input, f.replay.comandos as never[]);
  const out = sim.runToEnd();
  return { input, eventos: out.eventos, res: out.res, minutos: out.minutos, lances: sim.lances };
}

function disponibilidade(w: WorldState, h: string, a: { fixture: string }) {
  const f = w.fixtures[a.fixture];
  if (!f) return null;
  const coach = meuCoach(w, h);
  const comp = w.comps[f.comp];
  const time = coach?.clube === f.casa || coach?.clube === f.fora ? coach.clube : coach?.selecao;
  if (!time) return null;
  const lista = comp.selecoes ? w.nations[time].convocados : w.clubs[time].elenco;
  return lista.map((id) => w.players[id]).filter(Boolean).map((p) => ({ id: p.id, ok: elegivel(w, p, { comp, selecao: comp.selecoes ? time : undefined, dia: f.dia }, time) }));
}

function editorBusca(w: WorldState, _h: string, a: { texto: string; clube?: string }) {
  const t = a.texto.toLowerCase();
  return Object.values(w.players)
    .filter((p) => !p.aposentado && (!a.clube || p.clube === a.clube) && (!t || p.apelido.toLowerCase().includes(t) || p.nome.toLowerCase().includes(t)))
    .slice(0, 80)
    .map((p) => ({ id: p.id, nome: p.nome, apelido: p.apelido, pos: p.pos, nac: p.nac, clube: p.clube, clubeNome: p.clube ? nomeTime(w, p.clube) : 'Livre', a: p.a.map((x) => Math.round(x)), pot: Math.round(p.pot), ovr: ovr(p), gerado: !!p.gerado, idade: ageAt(p.nasc, w.dia), salario: p.contrato.salario }));
}

function diaInfo(w: WorldState) {
  const { y, m, d } = toCivil(w.dia);
  return { y, m, d, ano: w.ano };
}

void A;
void faseAlcancada;

export const VIEWS = {
  resumo,
  rankingJogos,
  prelecaoJogo,
  vestiarioJogador,
  atleta,
  novoAtletaInfo,
  resumoDias,
  diaAgenda,
  elenco,
  jogador,
  comparar,
  tatica,
  competicoes,
  competicao,
  calendario,
  hojeNoMundo,
  noticias,
  caixaEntrada,
  mercadoBusca,
  base,
  estrutura,
  financas,
  selecao,
  rankingFifa,
  carreira,
  rankingTreinadores,
  disputaLiga,
  historico,
  transferencias,
  clubes,
  selecoesLista,
  partida,
  previaPartida,
  replay,
  disponibilidade,
  editorBusca,
  diaInfo,
};
export type NomeView = keyof typeof VIEWS;
export type ViewData<N extends NomeView> = ReturnType<(typeof VIEWS)[N]>;

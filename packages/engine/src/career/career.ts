import type { Club, Coach, Competition, Entrevista, Fixture, Meta, Nation, OfertaEmprego, WorldState } from '../types';
import { clamp, sigmoid } from '../core/math';
import { rngFor, type Rng } from '../core/rng';
import { nextId, groupStandings, faseAlcancada } from '../competition/progress';
import { humanosDoTime, noticia, nomeTime } from '../news/news';
import { gerarNomeTreinador } from '../player/names';
import { taticaPadrao } from '../match/formations';
import type { Formacao } from '../types';
import { elencoProfissional, forcaElenco, melhorFormacao } from '../ai/lineup';

export function coachDoTime(w: WorldState, time: string): Coach | undefined {
  const id = w.clubs[time]?.tecnico ?? w.nations[time]?.tecnico;
  return id ? w.coaches[id] : undefined;
}

function spellAtual(c: Coach, time: string) {
  for (let i = c.hist.length - 1; i >= 0; i--) if (c.hist[i].time === time && c.hist[i].fim === undefined) return c.hist[i];
  return undefined;
}

export function aposPartidaCarreira(w: WorldState, f: Fixture, time: string, resultado: number, side: 0 | 1): void {
  const coach = coachDoTime(w, time);
  const adv = side === 0 ? f.fora : f.casa;
  if (coach) {
    const sp = spellAtual(coach, time);
    if (sp) {
      sp.j++;
      if (resultado > 0) sp.v++;
      else if (resultado === 0) sp.e++;
      else sp.d++;
    }
  }
  const comp = w.comps[f.comp];
  const club = w.clubs[time];
  if (club) {
    const repAdv = w.clubs[adv]?.rep ?? 50;
    // esperado em 0,15–0,82: nem o favorito absoluto vence sempre; sem isso, empates e derrotas eventuais
    // derrubavam a confiança de qualquer time grande até a demissão, mesmo campeão
    const esperado = 0.15 + 0.67 * sigmoid((club.rep - repAdv + (side === 0 && !f.neutro ? 5 : -2)) / 9);
    const real = resultado > 0 ? 1 : resultado === 0 ? 0.45 : 0;
    const peso = 1.2 + comp.importancia * 0.5 + (f.classico ? 1.5 : 0);
    // volta lenta ao neutro (60): a confiança reflete a fase recente, não o acumulado do ano
    club.diretoria.confianca = clamp(club.diretoria.confianca + (real - esperado) * peso * 2.4 + (60 - club.diretoria.confianca) * 0.006, 0, 100);
    const org = club.organizada;
    org.humor = clamp(org.humor + (real - esperado) * (f.classico ? 14 : 6) * (0.5 + org.forca / 100), 0, 100);
    org.humor += (50 - org.humor) * 0.03;
    if (coach) coach.rep = clamp(coach.rep + (real - esperado) * 0.25 * (1 + comp.importancia / 5), 1, 99);
    if (org.humor < 15 && f.classico && resultado < 0) {
      noticia(w, 'torcida', `Organizada protesta após derrota no clássico`, `Torcedores do ${club.curto} cobram elenco e comissão técnica depois do revés para o ${nomeTime(w, adv)}.`, { times: [time], humanos: humanosDoTime(w, time) });
      club.diretoria.confianca = clamp(club.diretoria.confianca - 4, 0, 100);
      for (const p of elencoProfissional(w, time)) p.moral = clamp(p.moral - 3, 5, 100);
    }
    // relacionamentos do humano
    if (coach?.humano) {
      const moralMedia = mediaMoral(w, club);
      coach.rel.elenco = clamp(coach.rel.elenco * 0.9 + moralMedia * 0.1, 0, 100);
      coach.rel.torcida = clamp(coach.rel.torcida * 0.8 + org.humor * 0.2, 0, 100);
      coach.rel.diretoria = clamp(club.diretoria.confianca, 0, 100);
      gerarEntrevistaTalvez(w, coach, f, time, resultado);
    }
  } else {
    const n = w.nations[time];
    if (n) {
      const ptsAdv = w.nations[adv]?.pontos ?? 1500;
      const esperado = 0.2 + 0.55 * sigmoid((n.pontos - ptsAdv) / 150);
      const real = resultado > 0 ? 1 : resultado === 0 ? 0.45 : 0;
      n.confianca = clamp(n.confianca + (real - esperado) * (2 + comp.importancia) + (60 - n.confianca) * 0.02, 0, 100);
      if (coach) coach.rep = clamp(coach.rep + (real - esperado) * 0.3, 1, 99);
      if (coach?.humano) gerarEntrevistaTalvez(w, coach, f, time, resultado);
    }
  }
}

function mediaMoral(w: WorldState, club: Club): number {
  const el = elencoProfissional(w, club.id);
  return el.length ? el.reduce((a, p) => a + p.moral, 0) / el.length : 60;
}

// ───────────── metas ─────────────

const DESC_META: Record<Meta, string> = {
  titulo: 'Ser campeão',
  final: 'Chegar à final',
  semi: 'Chegar à semifinal',
  g4: 'Terminar no G-4',
  g6: 'Terminar entre os 6 primeiros',
  classificar: 'Classificar para a fase seguinte',
  meio: 'Fazer campanha segura no meio da tabela',
  evitar_queda: 'Evitar o rebaixamento',
  acesso: 'Conquistar o acesso',
  fase: 'Passar de fase',
};

/** Define metas da diretoria no início da temporada conforme a força relativa do elenco. */
export function definirMetas(w: WorldState, club: Club): void {
  const metas: Club['diretoria']['metas'] = [];
  const liga = Object.values(w.comps).find((c) => c.ano === w.ano && c.divisao && c.fases[0].participantes.includes(club.id));
  if (liga) {
    const forcas = liga.fases[0].participantes.map((id) => ({ id, f: forcaElenco(elencoProfissional(w, id)) + (w.clubs[id]?.rep ?? 0) * 0.15 })).sort((a, b) => b.f - a.f);
    const pos = forcas.findIndex((x) => x.id === club.id) + 1;
    const n = forcas.length;
    let meta: Meta;
    if (liga.divisao === 'A') meta = pos <= 2 ? 'titulo' : pos <= 5 ? 'g4' : pos <= 9 ? 'g6' : pos <= 15 ? 'meio' : 'evitar_queda';
    else if (liga.divisao === 'D') meta = pos <= n / 6 ? 'acesso' : 'classificar';
    else meta = pos <= 3 ? 'acesso' : pos <= n * 0.6 ? 'meio' : 'evitar_queda';
    metas.push({ comp: liga.id, meta, desc: DESC_META[meta] });
  }
  for (const c of Object.values(w.comps)) {
    if (c.ano !== w.ano || c.divisao || c.base || c.selecoes) continue;
    if (!c.fases.some((s) => s.participantes.includes(club.id))) continue;
    if (c.tipo.startsWith('EST_')) {
      const forte = club.rep >= 70;
      metas.push({ comp: c.id, meta: forte ? 'final' : 'classificar', desc: DESC_META[forte ? 'final' : 'classificar'] });
    } else if (c.tipo === 'LIB' || c.tipo === 'SUL' || c.tipo === 'CDB') {
      const meta: Meta = club.rep >= 82 ? 'semi' : club.rep >= 70 ? 'fase' : 'fase';
      metas.push({ comp: c.id, meta, desc: DESC_META[meta] });
    }
  }
  club.diretoria.metas = metas;
}

/** Avalia metas ao fim da temporada; retorna saldo (-1..1). */
export function avaliarMetas(w: WorldState, club: Club): number {
  let saldo = 0;
  let n = 0;
  for (const m of club.diretoria.metas) {
    const c = w.comps[m.comp];
    if (!c) continue;
    n++;
    saldo += cumpriuMeta(w, c, club.id, m.meta) ? 1 : -0.8;
  }
  return n ? saldo / n : 0;
}

export function cumpriuMeta(w: WorldState, c: Competition, time: string, meta: Meta): boolean {
  if (c.divisao) {
    const tab = groupStandings(w, c, 0, 0).map((r) => r.time);
    const pos = tab.indexOf(time) + 1;
    const n = tab.length;
    switch (meta) {
      case 'titulo':
        return c.campeao === time;
      case 'g4':
        return pos > 0 && pos <= 4;
      case 'g6':
        return pos > 0 && pos <= 6;
      case 'meio':
        return pos > 0 && pos <= Math.ceil(n * 0.65);
      case 'evitar_queda':
        return pos > 0 && pos <= n - 4;
      case 'acesso':
        return w.participantes.ano > c.ano && (c.divisao === 'B' ? w.participantes.serieA : c.divisao === 'C' ? w.participantes.serieB : w.participantes.serieC).includes(time);
      case 'classificar':
        return c.fases.length > 1 && c.fases[1].participantes.includes(time);
      default:
        return pos <= n / 2;
    }
  }
  const fase = faseAlcancada(c, time);
  switch (meta) {
    case 'titulo':
      return c.campeao === time;
    case 'final':
      return c.campeao === time || c.vice === time;
    case 'semi':
      return fase >= c.fases.length - 2;
    case 'classificar':
    case 'fase':
      return fase >= 1;
    default:
      return fase >= 1;
  }
}

// ───────────── demissões e contratações ─────────────

export function novoTreinador(w: WorldState, rep: number, nac = 'BRA'): Coach {
  const id = nextId(w, 'co');
  const rng = rngFor(w.seed, id);
  const estilos: Formacao[] = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '4-1-4-1', '5-3-2'];
  const c: Coach = {
    id,
    nome: gerarNomeTreinador(rng, nac),
    nac,
    nasc: w.dia - rng.int(36, 66) * 365,
    rep: clamp(Math.round(rep), 5, 95),
    estilo: rng.pick(estilos),
    mentalidade: rng.pick([2, 3, 3, 3, 4] as const),
    hist: [],
    conquistas: [],
    rel: { elenco: 60, diretoria: 60, torcida: 60, imprensa: 60 },
  };
  w.coaches[id] = c;
  return c;
}

export function assumirTime(w: WorldState, coach: Coach, tipo: 'clube' | 'selecao', time: string): void {
  if (tipo === 'clube') {
    const club = w.clubs[time];
    const ant = club.tecnico ? w.coaches[club.tecnico] : undefined;
    if (ant && ant.id !== coach.id) desligar(w, ant, 'clube');
    club.tecnico = coach.id;
    coach.clube = time;
    club.diretoria.confianca = 60;
    if (!coach.humano) club.tatica = { ...taticaPadrao(coach.estilo, coach.mentalidade) };
    // humano chega com a formação que melhor aproveita o elenco atual (pode mudar na tela de Tática)
    else club.tatica = { ...taticaPadrao(melhorFormacao(elencoProfissional(w, time)), club.tatica.mentalidade) };
  } else {
    const n = w.nations[time];
    const ant = n.tecnico ? w.coaches[n.tecnico] : undefined;
    if (ant && ant.id !== coach.id) desligar(w, ant, 'selecao');
    n.tecnico = coach.id;
    coach.selecao = time;
    n.confianca = 60;
    if (!coach.humano) n.tatica = { ...taticaPadrao(coach.estilo, coach.mentalidade) };
  }
  coach.desempregadoDesde = undefined;
  coach.hist.push({ tipo, time, inicio: w.dia, j: 0, v: 0, e: 0, d: 0, titulos: [] });
}

export function desligar(w: WorldState, coach: Coach, tipo: 'clube' | 'selecao'): void {
  const time = tipo === 'clube' ? coach.clube : coach.selecao;
  if (!time) return;
  const sp = spellAtual(coach, time);
  if (sp) sp.fim = w.dia;
  if (tipo === 'clube') coach.clube = undefined;
  else coach.selecao = undefined;
  if (!coach.clube && !coach.selecao) coach.desempregadoDesde = w.dia;
}

export function demitir(w: WorldState, clubId: string, motivo: string): void {
  const club = w.clubs[clubId];
  const coach = club.tecnico ? w.coaches[club.tecnico] : undefined;
  if (!coach) return;
  desligar(w, coach, 'clube');
  coach.rep = clamp(coach.rep - 3, 1, 99);
  noticia(w, 'carreira', `${club.curto} demite ${coach.nome}`, `${motivo} A diretoria do ${club.curto} anunciou a saída do treinador.`, { times: [clubId], humanos: coach.humano ? [coach.humano] : humanosDoTime(w, clubId) });
  contratarSubstituto(w, clubId);
}

/** IA escolhe novo treinador; pode oferecer o cargo a humanos desempregados. */
export function contratarSubstituto(w: WorldState, clubId: string): void {
  const club = w.clubs[clubId];
  // ofertas a humanos desempregados com reputação compatível
  for (const h of Object.values(w.humans)) {
    if (!h.ativo) continue;
    const c = w.coaches[h.coach];
    if (!c || c.clube) continue;
    if (c.rep + 15 >= club.rep && !w.empregos.some((e) => e.humano === h.id && e.time === clubId && e.status === 'pendente')) {
      w.empregos.push({ id: nextId(w, 'emp'), humano: h.id, tipo: 'clube', time: clubId, dia: w.dia, prazo: w.dia + 10, salario: Math.round(club.rep * club.rep * 40), status: 'pendente' });
      noticia(w, 'carreira', `Proposta do ${club.curto}`, `O ${club.curto} procurou você para assumir o comando técnico.`, { humanos: [h.id] });
    }
  }
  const livres = Object.values(w.coaches).filter((c) => !c.humano && !c.clube && !c.selecao);
  livres.sort((a, b) => Math.abs(a.rep - club.rep) - Math.abs(b.rep - club.rep));
  const escolhido = livres[0] && Math.abs(livres[0].rep - club.rep) < 15 ? livres[0] : novoTreinador(w, club.rep - 5 + rngFor(w.seed, clubId, w.dia).int(-5, 5));
  assumirTime(w, escolhido, 'clube', clubId);
}

/** Avalia diretorias (chamado periodicamente). */
export function avaliarDiretorias(w: WorldState): void {
  for (const club of Object.values(w.clubs)) {
    if (club.mercado) continue;
    const coach = club.tecnico ? w.coaches[club.tecnico] : undefined;
    if (!coach) {
      contratarSubstituto(w, club.id);
      continue;
    }
    const sp = spellAtual(coach, club.id);
    if (!sp || sp.j < 6) continue;
    const limite = 8 + (20 - club.diretoria.paciencia) * 0.6;
    // aproveitamento de 60% ou mais segura o cargo (a confiança baixa vira só pressão)
    const aproveitamento = (sp.v * 3 + sp.e) / (sp.j * 3);
    const garantido = sp.j >= 10 && aproveitamento >= 0.6;
    if (club.diretoria.confianca < limite && !garantido) {
      if (coach.humano && !w.settings.demissoes) continue;
      demitir(w, club.id, `Sequência ruim e confiança da diretoria em ${Math.round(club.diretoria.confianca)}%.`);
    } else if (coach.humano && club.diretoria.confianca < limite + 12) {
      // aviso de risco
      const h = coach.humano;
      const jaAvisou = w.noticias.some((n) => n.humanos?.includes(h) && n.tipo === 'diretoria' && w.dia - n.dia < 30);
      if (!jaAvisou) noticia(w, 'diretoria', 'Diretoria pressiona', `A diretoria do ${club.curto} está insatisfeita. A confiança está em ${Math.round(club.diretoria.confianca)}% — risco de demissão.`, { humanos: [h] });
    }
  }
}

/** Propostas espontâneas de clubes maiores a humanos bem-sucedidos (mensal). */
export function propostasParaHumanos(w: WorldState): void {
  const rng = rngFor(w.seed, 'propostas', w.dia);
  for (const h of Object.values(w.humans)) {
    if (!h.ativo) continue;
    const c = w.coaches[h.coach];
    if (!c) continue;
    if (w.empregos.some((e) => e.humano === h.id && e.status === 'pendente')) continue;
    const atual = c.clube ? w.clubs[c.clube] : undefined;
    if (rng.chance(0.25)) {
      const alvos = Object.values(w.clubs).filter(
        (x) => x.pais === 'BRA' && !x.mercado && x.id !== c.clube && x.rep > (atual?.rep ?? 0) && x.rep <= c.rep + 12 && !isClubHuman(w, x.id) && x.diretoria.confianca < 45,
      );
      if (alvos.length) {
        const alvo = rng.pick(alvos);
        w.empregos.push({ id: nextId(w, 'emp'), humano: h.id, tipo: 'clube', time: alvo.id, dia: w.dia, prazo: w.dia + 10, salario: Math.round(alvo.rep * alvo.rep * 40), status: 'pendente' });
        noticia(w, 'carreira', `Sondagem do ${alvo.curto}`, `O ${alvo.curto} fez uma proposta para você assumir o clube.`, { humanos: [h.id] });
      }
    }
    // convite de seleção: depende do trabalho no clube (aproveitamento, títulos, reputação)
    if (!c.selecao && w.settings.modo === 'acumula') {
      const conviteSelecao = conviteDeSelecao(w, c, rng);
      if (conviteSelecao) {
        const n = conviteSelecao;
        w.empregos.push({ id: nextId(w, 'emp'), humano: h.id, tipo: 'selecao', time: n.id, dia: w.dia, prazo: w.dia + 10, salario: 0, status: 'pendente' });
        noticia(w, 'selecao', `Convite da seleção: ${n.nome}`, `Seu trabalho no clube chamou a atenção: a federação de ${n.nome} quer você no comando da seleção.`, { humanos: [h.id] });
      }
    }
  }
  for (const e of w.empregos) if (e.status === 'pendente' && w.dia > e.prazo) e.status = 'expirada';
  if (w.empregos.length > 60) w.empregos.splice(0, w.empregos.length - 60);
}

/**
 * Desempenho do treinador para as federações (0-100): reputação, aproveitamento na passagem atual
 * (com peso pelo número de jogos) e títulos recentes.
 */
export function desempenhoTreinador(c: Coach, dia: number): number {
  const sp = c.clube ? spellAtual(c, c.clube) : undefined;
  const jogos = sp?.j ?? 0;
  const aprov = jogos ? (sp!.v * 3 + sp!.e) / (jogos * 3) : 0.4;
  const confiabilidade = Math.min(1, jogos / 20);
  const titulos = c.hist.filter((s) => s.fim === undefined || dia - s.fim < 730).reduce((a, s) => a + s.titulos.length, 0);
  return c.rep * 0.55 + (aprov * 100) * 0.35 * confiabilidade + 0.35 * 40 * (1 - confiabilidade) + Math.min(15, titulos * 5);
}

/** Seleção que convidaria o treinador agora (ou nenhuma). Seleções fortes exigem mais desempenho. */
function conviteDeSelecao(w: WorldState, c: Coach, rng: Rng): Nation | null {
  const nota = desempenhoTreinador(c, w.dia);
  if (nota < 45 || !rng.chance(0.12 + Math.max(0, nota - 55) * 0.006)) return null;
  const candidatas = Object.values(w.nations).filter((n) => {
    if (isNationHuman(w, n.id)) return false;
    const atual = w.coaches[n.tecnico];
    // a federação só troca se o treinador atual for pior ou estiver pressionado
    if (atual && atual.rep >= nota - 4 && n.confianca >= 45) return false;
    return n.rep <= nota + 8;
  });
  if (!candidatas.length) return null;
  // preferência: seleção do país do treinador e as mais fortes que ele alcança
  const pesos = candidatas.map((n) => (n.id === c.nac ? 4 : 1) * (0.5 + n.rep / 100));
  return candidatas[rng.weightedIndex(pesos)];
}

export function isClubHuman(w: WorldState, id: string): boolean {
  const c = w.clubs[id];
  return !!c && !!w.coaches[c.tecnico]?.humano;
}

export function isNationHuman(w: WorldState, id: string): boolean {
  const n = w.nations[id];
  return !!n && !!w.coaches[n.tecnico]?.humano;
}

// ───────────── imprensa ─────────────

function gerarEntrevistaTalvez(w: WorldState, coach: Coach, f: Fixture, time: string, resultado: number): void {
  const rng = rngFor(w.seed, f.id, 'entrevista', time);
  const comp = w.comps[f.comp];
  const relevante = f.classico || comp.importancia >= 4 || rng.chance(0.18);
  if (!relevante || !coach.humano) return;
  if (w.entrevistas.some((e) => e.humano === coach.humano && e.respondida === undefined)) return;
  const adv = nomeTime(w, f.casa === time ? f.fora : f.casa);
  let pergunta: string;
  let opcoes: Entrevista['opcoes'];
  if (resultado > 0) {
    pergunta = `Professor, a vitória sobre o ${adv} muda o patamar do time?`;
    opcoes = [
      { texto: 'O grupo merece todos os elogios. Trabalho de todos.', efeito: { elenco: 4, torcida: 1, diretoria: 1, imprensa: 2, rep: 0.2 } },
      { texto: 'Ainda não fizemos nada. Pés no chão.', efeito: { elenco: 1, torcida: 0, diretoria: 2, imprensa: 1, rep: 0.1 } },
      { texto: 'Somos favoritos ao título, sem dúvida.', efeito: { elenco: 2, torcida: 4, diretoria: -1, imprensa: -2, rep: 0.3 } },
    ];
  } else if (resultado < 0) {
    pergunta = `A derrota para o ${adv} preocupa? O seu cargo está ameaçado?`;
    opcoes = [
      { texto: 'Assumo a responsabilidade. A culpa é minha.', efeito: { elenco: 3, torcida: 1, diretoria: 0, imprensa: 2, rep: 0 } },
      { texto: 'Alguns jogadores precisam render mais.', efeito: { elenco: -5, torcida: 2, diretoria: 1, imprensa: 0, rep: -0.1 } },
      { texto: 'A arbitragem decidiu o jogo.', efeito: { elenco: 1, torcida: 3, diretoria: -1, imprensa: -4, rep: -0.2 } },
    ];
  } else {
    pergunta = `Empate com o ${adv}: resultado justo?`;
    opcoes = [
      { texto: 'Faltou capricho na finalização, vamos corrigir.', efeito: { elenco: 1, torcida: 1, diretoria: 1, imprensa: 1, rep: 0 } },
      { texto: 'Ponto importante fora de casa / contra time forte.', efeito: { elenco: 2, torcida: -1, diretoria: 1, imprensa: 0, rep: 0 } },
      { texto: 'Prefiro não comentar.', efeito: { elenco: 0, torcida: -1, diretoria: 0, imprensa: -3, rep: -0.1 } },
    ];
  }
  w.entrevistas.push({ id: nextId(w, 'ent'), humano: coach.humano, dia: w.dia, pergunta, opcoes });
  if (w.entrevistas.length > 80) w.entrevistas.splice(0, w.entrevistas.length - 80);
}

export function responderEntrevista(w: WorldState, humano: string, id: string, opcao: number): boolean {
  const e = w.entrevistas.find((x) => x.id === id && x.humano === humano);
  if (!e || e.respondida !== undefined || !e.opcoes[opcao]) return false;
  e.respondida = opcao;
  const h = w.humans[humano];
  const coach = w.coaches[h.coach];
  const ef = e.opcoes[opcao].efeito;
  coach.rel.elenco = clamp(coach.rel.elenco + ef.elenco, 0, 100);
  coach.rel.torcida = clamp(coach.rel.torcida + ef.torcida, 0, 100);
  coach.rel.diretoria = clamp(coach.rel.diretoria + ef.diretoria, 0, 100);
  coach.rel.imprensa = clamp(coach.rel.imprensa + ef.imprensa, 0, 100);
  coach.rep = clamp(coach.rep + ef.rep, 1, 99);
  const club = coach.clube ? w.clubs[coach.clube] : undefined;
  if (club) {
    club.diretoria.confianca = clamp(club.diretoria.confianca + ef.diretoria, 0, 100);
    club.organizada.humor = clamp(club.organizada.humor + ef.torcida * 1.5, 0, 100);
    for (const p of elencoProfissional(w, club.id)) p.moral = clamp(p.moral + ef.elenco * 0.6, 5, 100);
  }
  return true;
}

export function aceitarEmprego(w: WorldState, humano: string, id: string): boolean {
  const e = w.empregos.find((x) => x.id === id && x.humano === humano && x.status === 'pendente');
  if (!e) return false;
  const h = w.humans[humano];
  const coach = w.coaches[h.coach];
  if (e.tipo === 'clube') {
    if (isClubHuman(w, e.time)) return false;
    if (w.settings.modo === 'exclusivo' && coach.selecao) return false;
    if (coach.clube) desligar(w, coach, 'clube');
    assumirTime(w, coach, 'clube', e.time);
    noticia(w, 'carreira', `${coach.nome} é o novo técnico do ${w.clubs[e.time].curto}`, `O treinador acertou com o ${w.clubs[e.time].curto}.`, { times: [e.time] });
  } else {
    if (isNationHuman(w, e.time)) return false;
    if (w.settings.modo === 'exclusivo' && coach.clube) return false;
    if (coach.selecao) desligar(w, coach, 'selecao');
    assumirTime(w, coach, 'selecao', e.time);
    noticia(w, 'selecao', `${coach.nome} assume a seleção de ${w.nations[e.time].nome}`, 'Novo comandante da seleção.', { times: [e.time] });
  }
  e.status = 'aceita';
  return true;
}

export function recusarEmprego(w: WorldState, humano: string, id: string): boolean {
  const e = w.empregos.find((x) => x.id === id && x.humano === humano && x.status === 'pendente');
  if (!e) return false;
  e.status = 'recusada';
  return true;
}

export type { OfertaEmprego };

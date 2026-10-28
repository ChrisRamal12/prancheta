import type { CarreiraAtleta, Club, Fixture, Human, JogoAtleta, Pe, Player, Pos, TreinoIndividual, WorldState } from '../types';
import { A, ATTR_NOMES, POSICOES } from '../types';
import { comprar, contratarStaff, diarioVida, escolher, mensalAtleta, talvezEvento, temStaff } from './atleta-vida';
import { diarioMetas } from './atleta-metas';
import type { MatchInput, MatchOutput } from '../match/types';
import { clamp } from '../core/math';
import { ageAt, yearOf } from '../core/date';
import { rngFor } from '../core/rng';
import { PESOS_VET, ajustarOverall, calcValor, posicoesSecundarias, ratingAt, roundSalario, roundValor, salarioJusto } from '../player/attributes';
import { gerarJogador, multaPadrao } from '../player/generate';
import { FOCO } from '../player/development';
import { gerarLesao } from '../player/injury';
import { elencoProfissional } from '../ai/lineup';
import { noticia, fmtDinheiro } from '../news/news';
import { adicionarAoClube, criarOferta, executarEmprestimo, exigenciaRenovacao, fimContrato, finalizarOuAgendar } from '../market/market';
import { aposentar } from '../season/end';
import { conquista } from '../world/achievements';
import { isClubHuman } from './career';
import { atletasAtivos, humanoDoAtleta } from './atleta-base';

/**
 * Carreira de jogador (beta). O humano é um atleta do mundo: o clube continua com a IA (técnico escala,
 * diretoria negocia), e o humano decide treino, conversas com o técnico, propostas e renovações.
 */

export const IDADE_MIN_ATLETA = 16;
export const IDADE_MAX_ATLETA = 19;
export const NOMES_FOCO: Record<TreinoIndividual, string> = {
  finalizacao: 'Finalização',
  passe: 'Passe e visão',
  fisico: 'Físico',
  defesa: 'Defesa',
  tecnica: 'Técnica e drible',
  goleiro: 'Goleiro',
  mental: 'Mental',
};

export interface NovoAtleta {
  nome: string;
  apelido?: string;
  pos: Pos;
  pe: Pe;
  nac: string;
  clube: string;
  idade: number;
  alt?: number;
  pontoForte?: TreinoIndividual;
  /** modo raiz: clube aleatório da Série D e overall 49 (o clube escolhido é ignorado) */
  raiz?: boolean;
  /** rosto montado no editor ("face:p3c1e2b0m1") */
  face?: string;
}

export const OVR_RAIZ = 49;
export const OVR_INICIAL = 58;
export const ALTURA_PADRAO = 180;

type Res = { ok: boolean; msg: string };
const OK = (msg: string): Res => ({ ok: true, msg });
const ERRO = (msg: string): Res => ({ ok: false, msg });

export const idAtleta = (humano: string) => `atl-${humano}`;

function carreira(w: WorldState, humano: string): { h: Human; at: CarreiraAtleta; p: Player } | null {
  const h = w.humans[humano];
  const at = h?.atleta;
  const p = at ? w.players[at.jogador] : undefined;
  if (!h || !at || !p || at.aposentado) return null;
  return { h, at, p };
}

const ovrDe = (p: Player) => ratingAt(p.a, p.pos);

/** Média dos 14 melhores do elenco (nível do clube para o atleta). */
function nivelElenco(w: WorldState, clube: string, exceto?: string): number {
  const ovrs = elencoProfissional(w, clube)
    .filter((p) => p.id !== exceto)
    .map(ovrDe)
    .sort((a, b) => b - a)
    .slice(0, 14);
  return ovrs.length ? ovrs.reduce((a, b) => a + b, 0) / ovrs.length : 50;
}

// ───────────── criação ─────────────

/** Clube (raiz: sorteado na Série D), overall e atributos do atleta — a criação e a prévia da tela usam a mesma conta. */
export function planoAtleta(w: WorldState, humano: string, o: NovoAtleta): { club: Club; p: Player; idade: number } | { erro: string } {
  let club = w.clubs[o.clube];
  if (o.raiz) {
    const serieD = w.participantes.serieD.filter((id) => w.clubs[id] && !isClubHuman(w, id));
    if (!serieD.length) return { erro: 'Nenhum clube da Série D disponível.' };
    club = w.clubs[rngFor(w.seed, 'atleta-raiz', humano).pick(serieD)];
  }
  if (!club || club.pais !== 'BRA' || club.mercado) return { erro: 'Escolha um clube brasileiro.' };
  if (!POSICOES.includes(o.pos)) return { erro: 'Posição inválida.' };
  const nome = o.nome.trim().slice(0, 40);
  if (!nome) return { erro: 'Dê um nome ao seu jogador.' };
  const idade = clamp(Math.round(o.idade), IDADE_MIN_ATLETA, IDADE_MAX_ATLETA);
  const nac = w.nations[o.nac] ? o.nac : 'BRA';
  const rng = rngFor(w.seed, 'atleta', humano);
  // começa abaixo do nível do elenco: precisa crescer (ou buscar minutos) para virar titular
  // todo mundo começa igual (o clube escolhido muda o desafio, não o jogador); no raiz, 49
  const ovr = o.raiz ? OVR_RAIZ : OVR_INICIAL;
  const pot = clamp(Math.round(ovr + rng.range(20, 28)), 72, 90);
  const id = idAtleta(humano);
  const agente = Object.values(w.agentes).sort((a, b) => a.ganancia - b.ganancia)[0]?.id ?? 'ag0';
  const p = gerarJogador(rng, { id, nac, pos: o.pos, ovr, pot, idade, dia: w.dia, clube: club.id, repClube: club.rep, agente, nome, apelido: (o.apelido ?? '').trim().slice(0, 24) || nome.split(' ')[0] });
  p.pe = o.pe;
  p.alt = clamp(Math.round(o.alt ?? ALTURA_PADRAO), 155, 205);
  if (o.pontoForte && FOCO[o.pontoForte]) {
    for (const i of FOCO[o.pontoForte]) p.a[i] = clamp(p.a[i] + 8, 5, 99);
    ajustarOverall(p, ovr - ovrDe(p));
  }
  // altura: alto ganha cabeceio e força (zagueiro, centroavante, goleiro); baixo ganha agilidade e drible (pontas, meias)
  const d = (p.alt - ALTURA_PADRAO) / 10;
  const efeito: [number, number][] =
    o.pos === 'GOL'
      ? [
          [A.SAI, 4],
          [A.MAO, 3],
          [A.REF, 1.5],
          [A.AGI, -2],
        ]
      : [
          [A.CAB, 6],
          [A.FOR, 5],
          [A.AGI, -5],
          [A.VEL, -3],
          [A.DRI, -3],
          [A.CON, -1.5],
        ];
  for (const [i, k] of efeito) p.a[i] = clamp(p.a[i] + k * d, 5, 99);
  for (let i = 0; i < p.a.length; i++) p.a[i] = Math.round(p.a[i]);
  if (o.face && /^face:[a-z0-9]{1,24}$/.test(o.face)) p.asset = o.face;
  return { club, p, idade };
}

export function criarAtleta(w: WorldState, humano: string, o: NovoAtleta): Res {
  if (w.humans[humano]) return ERRO('Você já tem uma carreira neste mundo.');
  const plano = planoAtleta(w, humano, o);
  if ('erro' in plano) return ERRO(plano.erro);
  const { club, p, idade } = plano;
  const id = p.id;
  const ovr = ovrDe(p);
  p.posSec = posicoesSecundarias(p.a, o.pos);
  p.pers = { prof: 15, amb: 15, leal: 11, temp: 9, pres: 12 };
  p.moral = 72;
  p.forma = 55;
  p.ritmo = 50;
  p.treino = o.pontoForte ?? (o.pos === 'GOL' ? 'goleiro' : undefined);
  p.confTec = 45;
  delete p.base;
  p.valor = calcValor(p, w.dia);
  p.contrato = { salario: salarioJusto(p, w.dia, club.rep), fim: fimContrato(w.dia, 3), multa: multaPadrao(p.valor, idade) };
  p.hist = [{ ano: w.ano, clube: club.id, j: 0, g: 0 }];
  w.players[id] = p;
  adicionarAoClube(w, p, club);
  w.humans[humano] = {
    id: humano,
    nome: p.apelido,
    coach: '',
    ativo: true,
    pontos: 0,
    conquistas: [],
    atleta: { jogador: id, inicio: w.dia, ovrInicial: Math.round(ovr), intensidade: 2, jogos: [], marcos: [], raiz: o.raiz || undefined, saldo: 3_000, fama: o.raiz ? 2 : 5, bens: [], staff: [], patrocinios: [], extrato: [], extrasMes: 0 },
  };
  noticia(w, 'carreira', `${p.apelido} assina o primeiro contrato profissional`, `${o.raiz ? 'Começo raiz: ' : ''}Aos ${idade} anos, ${p.apelido} (${o.pos}) é do elenco principal do ${club.curto} até ${yearOf(p.contrato.fim)}. Agora é treinar e conquistar o técnico.`, {
    times: [club.id],
    humanos: [humano],
  });
  conquista(w, humano, 'atleta_contrato', 'Primeiro contrato', `Assinou o primeiro contrato profissional com o ${club.curto}.`);
  return OK(`Bem-vindo ao ${club.curto}, ${p.apelido}!`);
}

// ───────────── depois de cada partida ─────────────

const MARCOS_GOLS: [number, string][] = [
  [1, 'Primeiro gol'],
  [10, '10 gols'],
  [50, '50 gols'],
  [100, '100 gols'],
  [200, '200 gols'],
];
const MARCOS_JOGOS: [number, string][] = [
  [50, '50 jogos'],
  [100, '100 jogos'],
  [300, '300 jogos'],
];

/** Registra a partida do atleta (se ele foi relacionado), ajusta a confiança do técnico e anuncia marcos. */
export function aposPartidaAtleta(w: WorldState, f: Fixture, input: MatchInput, out: MatchOutput): void {
  for (const { h, at, p } of atletasAtivos(w)) {
    const lado: 0 | 1 | null = input.casa.jogadores[p.id] ? 0 : input.fora.jogadores[p.id] ? 1 : null;
    if (lado === null) continue;
    const ficha = lado === 0 ? input.casa : input.fora;
    const titular = ficha.escalacao.titulares.includes(p.id);
    if (!titular && !ficha.escalacao.reservas.includes(p.id)) continue;
    const comp = w.comps[f.comp];
    const res = out.res;
    const meus = lado === 0 ? res.gc : res.gf;
    const deles = lado === 0 ? res.gf : res.gc;
    let resultado: JogoAtleta['resultado'] = meus > deles ? 'V' : meus < deles ? 'D' : 'E';
    if (meus === deles && res.pc !== undefined) resultado = (lado === 0 ? res.pc > (res.pf ?? 0) : (res.pf ?? 0) > res.pc) ? 'V' : 'D';
    const min = out.minutos[p.id] ?? 0;
    const nota = min > 0 ? res.notas[p.id] : undefined;
    const g = res.gols.filter((x) => x.jogador === p.id && !x.contra).length;
    const a = res.gols.filter((x) => x.assist === p.id).length;
    const j: JogoAtleta = {
      f: f.id,
      dia: f.dia,
      comp: comp?.curto ?? f.comp,
      time: lado === 0 ? f.casa : f.fora,
      adv: lado === 0 ? f.fora : f.casa,
      placar: `${meus}–${deles}`,
      resultado,
      titular,
      min,
      nota,
      g,
      a,
      mvp: res.mvp === p.id || undefined,
    };
    at.jogos.push(j);
    if (at.jogos.length > 60) at.jogos.splice(0, at.jogos.length - 60);
    // técnico do clube (seleção não mexe na confiança do clube)
    if (!comp?.selecoes) {
      const atual = p.confTec ?? 50;
      const delta = nota !== undefined ? (nota - 6.6) * 4.5 + (j.mvp ? 3 : 0) : -0.6;
      p.confTec = Math.round(clamp(atual + delta, 5, 95) * 10) / 10;
      j.conf = Math.round((p.confTec - atual) * 10) / 10;
    }
    marcos(w, h, at, p, j, !!comp?.selecoes);
  }
}

function marcar(w: WorldState, h: Human, at: CarreiraAtleta, id: string, titulo: string, texto: string): void {
  if (at.marcos.includes(id)) return;
  at.marcos.push(id);
  noticia(w, 'carreira', titulo, texto, { humanos: [h.id] });
  conquista(w, h.id, `atleta_${id}`, titulo, texto);
}

function marcos(w: WorldState, h: Human, at: CarreiraAtleta, p: Player, j: JogoAtleta, selecao: boolean): void {
  const adv = w.clubs[j.adv]?.curto ?? w.nations[j.adv]?.nome ?? j.adv;
  if (j.min > 0) {
    if (selecao) marcar(w, h, at, 'estreia_selecao', 'Estreia pela seleção', `${p.apelido} vestiu a camisa da seleção pela primeira vez, contra ${adv}.`);
    else marcar(w, h, at, 'estreia', 'Estreia como profissional', `${p.apelido} estreou contra o ${adv} (${j.min} minutos, nota ${j.nota?.toFixed(1) ?? '—'}).`);
    if (j.titular && !selecao) marcar(w, h, at, 'titular', 'Primeira vez titular', `${p.apelido} começou jogando contra o ${adv}.`);
  }
  if (j.g > 0 && selecao) marcar(w, h, at, 'gol_selecao', 'Primeiro gol pela seleção', `${p.apelido} balançou a rede contra ${adv}.`);
  if (j.g >= 3) marcar(w, h, at, 'hat_trick', 'Hat-trick!', `${p.apelido} marcou ${j.g} gols contra o ${adv}.`);
  if (j.mvp) marcar(w, h, at, 'mvp', 'Craque do jogo', `${p.apelido} foi eleito o melhor em campo contra o ${adv}.`);
  for (const [n, nome] of MARCOS_GOLS) if (p.car.g >= n) marcar(w, h, at, `gols_${n}`, nome, n === 1 ? `${p.apelido} marcou o primeiro gol como profissional, contra o ${adv}.` : `${p.apelido} chegou a ${n} gols na carreira.`);
  for (const [n, nome] of MARCOS_JOGOS) if (p.car.j >= n) marcar(w, h, at, `jogos_${n}`, nome, `${p.apelido} completou ${n} jogos como profissional.`);
}

// ───────────── rotina diária ─────────────

/** Chamado no fim de cada dia: treino, convocação, prazos e propostas de clubes. */
export function diarioAtleta(w: WorldState): void {
  for (const { h, at, p } of atletasAtivos(w)) {
    const rng = rngFor(w.seed, 'atleta-dia', h.id, w.dia);
    const club = p.clube ? w.clubs[p.clube] : undefined;
    // intensidade: treino forte cansa e machuca mais; leve recupera
    if (!p.lesao && !p.convocado && club) {
      if (at.intensidade === 3) {
        p.cond = Math.max(40, p.cond - 3);
        if (rng.chance(temStaff(at, 'personal') ? 0.0026 : 0.0035)) {
          p.lesao = gerarLesao(rng, club.pais === 'BRA' ? club.est.medico : 6, true);
          noticia(w, 'lesao', `${p.apelido} se machuca no treino`, `${p.lesao.tipo}: cerca de ${p.lesao.dias} dias fora. O treino forte cobra seu preço.`, { humanos: [h.id] });
        }
      } else if (at.intensidade === 1) p.cond = Math.min(100, p.cond + 3);
    }
    // o técnico "esquece" aos poucos: sem jogar bem, a confiança volta para o meio
    if (p.confTec !== undefined) p.confTec = Math.round((p.confTec + (50 - p.confTec) * 0.004) * 100) / 100;
    // convocação nova
    if (p.convocado && at.convocadoPor !== p.convocado) {
      const n = w.nations[p.convocado];
      if (n) {
        noticia(w, 'selecao', `${p.apelido} convocado!`, `${p.apelido} está na lista da seleção ${n.nome === 'Brasil' ? 'brasileira' : `de ${n.nome}`} para a próxima data FIFA.`, { humanos: [h.id] });
        marcar(w, h, at, `convocado_${n.id}`, 'Primeira convocação', `${p.apelido} foi chamado pela seleção de ${n.nome} pela primeira vez.`);
      }
    }
    at.convocadoPor = p.convocado;
    // proposta de renovação vencida
    if (at.renovacao && w.dia > at.renovacao.prazo) {
      const c = w.clubs[at.renovacao.clube];
      delete at.renovacao;
      noticia(w, 'mercado', 'Proposta de renovação retirada', `Sem resposta, o ${c?.curto ?? 'clube'} retirou a proposta de renovação. O contrato termina em ${yearOf(p.contrato.fim)}.`, { humanos: [h.id] });
    }
    diarioVida(at, p, rng);
    diarioMetas(w, h, at, p);
    talvezEvento(w, h, at, p);
    if (w.dia % 7 === 0) gerarInteresse(w, h, p);
  }
}

/** Início do mês: salário, patrocínios, custos e fama de cada atleta. */
export function mensalAtletas(w: WorldState): void {
  for (const { h, at, p } of atletasAtivos(w)) mensalAtleta(w, h, at, p);
}

const ABERTAS = new Set(['pendente', 'contraproposta', 'aceita_clube', 'negociando', 'agendada']);

/** Clubes da IA sondam o atleta: na janela (ou a qualquer momento, se estiver sem clube). */
function gerarInteresse(w: WorldState, h: Human, p: Player): void {
  if (p.clube && !w.janelaAberta) return;
  const abertas = Object.values(w.ofertas).filter((o) => o.jogador === p.id && ABERTAS.has(o.status));
  if (abertas.length >= 2) return;
  const rng = rngFor(w.seed, 'atleta-interesse', h.id, w.dia);
  const at = h.atleta!;
  const recentes = at.jogos.filter((j) => j.nota !== undefined).slice(-8);
  const media = recentes.length ? recentes.reduce((a, j) => a + (j.nota ?? 0), 0) / recentes.length : 6.3;
  const chance = 0.18 + (temStaff(at, 'empresario') ? 0.15 : 0) + clamp((at.fama ?? 0) / 400, 0, 0.15) + (p.listado ? 0.35 : 0) + (!p.clube ? 0.5 : 0) + clamp((p.forma - 50) / 120, -0.1, 0.2) + clamp((media - 6.6) * 0.25, -0.15, 0.3);
  if (!rng.chance(chance)) return;
  const ovr = ovrDe(p);
  const atual = p.clube ? w.clubs[p.clube] : undefined;
  const dono = p.emp ? w.clubs[p.emp.de] : atual;
  // amostra de clubes (avaliar o elenco de todos custaria caro toda semana)
  const todos = Object.values(w.clubs).filter((c) => c.id !== p.clube && c.id !== p.emp?.de && !isClubHuman(w, c.id) && (c.pais === 'BRA' ? !c.mercado : ovr >= 68 && (!!c.liga || !!c.continental)));
  const amostra = rng.shuffle([...todos]).slice(0, 36);
  const candidatos: { id: string; nivel: number; peso: number }[] = [];
  for (const c of amostra) {
    const nivel = nivelElenco(w, c.id);
    // útil para o elenco, mas sem ser bom demais para o clube
    if (ovr < nivel - 5 || ovr > nivel + 12) continue;
    const subida = c.rep - (atual?.rep ?? 30);
    candidatos.push({ id: c.id, nivel, peso: clamp(1 + subida / 20, 0.3, 3) * (c.pais === 'BRA' ? 1 : 0.6) });
  }
  if (!candidatos.length) return;
  const esc = candidatos[rng.weightedIndex(candidatos.map((c) => c.peso))];
  const comprador = w.clubs[esc.id];
  // reserva num clube grande: clube menor pede emprestado para dar minutos
  const nivelAtual = atual ? nivelElenco(w, atual.id, p.id) : 0;
  const emprestar = !!atual && !p.emp && ovr < nivelAtual - 3 && comprador.rep < (dono?.rep ?? 0) && (p.listado === 'emprestimo' || rng.chance(0.55));
  let r;
  if (emprestar) r = criarOferta(w, { jogador: p.id, de: comprador.id, tipo: 'emprestimo', valor: 0, duracaoEmp: 12, salarioPctOrigem: 0 });
  else {
    const valor = p.clube ? roundValor(p.valor * rng.range(0.95, 1.45)) : 0;
    if (valor > comprador.fin.caixa) return;
    r = criarOferta(w, { jogador: p.id, de: comprador.id, tipo: 'compra', valor });
  }
  if (r.ok && r.oferta && atual && r.oferta.status === 'pendente')
    noticia(w, 'mercado', `${comprador.curto} quer ${p.apelido}`, `O ${comprador.curto} procurou o ${atual.curto} ${emprestar ? 'pedindo seu empréstimo' : `oferecendo ${fmtDinheiro(r.oferta.valor)}`}. Se os clubes se acertarem, a decisão final é sua.`, { humanos: [h.id] });
}

/** O mercado chama quando o clube vendedor aceita (ou o atleta está livre): os termos esperam a resposta do humano. */
export function propostaParaAtleta(w: WorldState, humano: string, o: import('../types').Oferta): void {
  const p = w.players[o.jogador];
  const comprador = w.clubs[o.de];
  if (o.tipo !== 'emprestimo') {
    const idade = ageAt(p.nasc, w.dia);
    const hAt = w.humans[humano].atleta;
    const salario = roundSalario(Math.max(p.contrato.salario * 1.15, salarioJusto(p, w.dia, comprador.rep)) * (hAt && temStaff(hAt, 'empresario') ? 1.1 : 1));
    o.salario = salario;
    o.luvas = roundSalario(salario * 2);
    o.anos = idade < 24 ? 5 : idade < 30 ? 3 : 2;
    o.exigencia = { salario, luvas: o.luvas, anos: o.anos };
  }
  o.status = 'negociando';
  o.aguardaHumano = 'jogador';
  o.prazo = w.dia + 7;
  const termos = o.tipo === 'emprestimo' ? `empréstimo de ${o.duracaoEmp ?? 12} meses` : `salário de ${fmtDinheiro(o.salario ?? 0)}/mês por ${o.anos} anos (luvas de ${fmtDinheiro(o.luvas ?? 0)})`;
  noticia(w, 'mercado', `Proposta do ${comprador.curto}`, `${o.para ? 'Os clubes se acertaram. ' : ''}O ${comprador.curto} oferece ${termos}. Você tem 7 dias para responder.`, { humanos: [humano] });
}

/** Renovação: o clube (IA) propõe e o atleta decide. Devolve true se tratou o jogador. */
export function renovacaoAtleta(w: WorldState, clube: string, p: Player, manter: boolean): boolean {
  const hid = humanoDoAtleta(w, p.id);
  if (!hid) return false;
  const at = w.humans[hid].atleta!;
  if (!manter || at.renovacao) return true;
  const ex = exigenciaRenovacao(w, p);
  at.renovacao = { clube, salario: ex.salario, anos: ex.anos, luvas: ex.luvas, prazo: w.dia + 21 };
  noticia(w, 'mercado', 'Proposta de renovação', `O ${w.clubs[clube]?.curto ?? 'clube'} quer renovar: ${fmtDinheiro(ex.salario)}/mês por ${ex.anos} anos e ${fmtDinheiro(ex.luvas)} de luvas. Responda em até 21 dias.`, { humanos: [hid] });
  return true;
}

// ───────────── comandos ─────────────

export type ComandoAtleta =
  | { tipo: 'criar_atleta'; atleta: NovoAtleta }
  | { tipo: 'atleta_treino'; foco?: TreinoIndividual | null; intensidade?: 1 | 2 | 3 }
  | { tipo: 'atleta_conversa'; opcao: 'minutos' | 'melhorar' | 'negociar' | 'emprestimo' | 'ficar' }
  | { tipo: 'atleta_proposta'; oferta: string; aceitar: boolean }
  | { tipo: 'atleta_renovacao'; acao: 'aceitar' | 'recusar' | 'pedir_mais' }
  | { tipo: 'atleta_aposentar' }
  | { tipo: 'atleta_atividade'; nivel: 1 | 2 | 3 }
  | { tipo: 'atleta_virar_tecnico'; clube: string }
  | { tipo: 'atleta_escolha'; opcao: number }
  | { tipo: 'atleta_comprar'; item: string }
  | { tipo: 'atleta_staff'; id: string; contratar: boolean };

export const INTERVALO_CONVERSA = 10;

/** Quantas decisões de lance a partida ao vivo pede ao atleta (por jogo e com que intervalo mínimo, em segundos de jogo). */
export const NIVEIS_ATIVIDADE: Record<1 | 2 | 3, { nome: string; max: number; intervalo: number; desc: string }> = {
  1: { nome: 'Normal', max: 9, intervalo: 300, desc: 'Até 9 decisões por jogo, no máximo uma a cada 5 minutos.' },
  2: { nome: 'Ativo', max: 16, intervalo: 180, desc: 'Até 16 decisões por jogo, uma a cada 3 minutos.' },
  3: { nome: 'Intenso', max: 26, intervalo: 100, desc: 'Até 26 decisões por jogo: quase toda vez que a bola chega em você.' },
};

export function comandoAtleta(w: WorldState, humano: string, cmd: ComandoAtleta): Res {
  if (cmd.tipo === 'criar_atleta') return criarAtleta(w, humano, cmd.atleta);
  const c = carreira(w, humano);
  if (!c) return ERRO('Você não tem uma carreira de jogador ativa.');
  const { h, at, p } = c;
  switch (cmd.tipo) {
    case 'atleta_treino': {
      if (cmd.foco !== undefined) {
        if (cmd.foco === null) delete p.treino;
        else if (FOCO[cmd.foco]) p.treino = cmd.foco;
        else return ERRO('Foco de treino inválido.');
      }
      if (cmd.intensidade) at.intensidade = cmd.intensidade;
      return OK('Treino atualizado.');
    }
    case 'atleta_conversa':
      return conversa(w, h, at, p, cmd.opcao);
    case 'atleta_proposta':
      return responderProposta(w, p, cmd.oferta, cmd.aceitar);
    case 'atleta_renovacao':
      return responderRenovacao(w, h, at, p, cmd.acao);
    case 'atleta_escolha':
      return escolher(w, h, p, cmd.opcao);
    case 'atleta_comprar':
      return comprar(w, h, p, cmd.item);
    case 'atleta_staff':
      return contratarStaff(w, h, p, cmd.id, cmd.contratar);
    case 'atleta_aposentar': {
      const idade = ageAt(p.nasc, w.dia);
      if (idade < 32) return ERRO('Ainda é cedo: a aposentadoria fica liberada a partir dos 32 anos.');
      aposentar(w, p);
      at.aposentado = true;
      noticia(w, 'carreira', `${p.apelido} pendura as chuteiras`, `Fim de carreira aos ${idade} anos: ${p.car.j} jogos, ${p.car.g} gols e ${p.car.titulos} títulos.`, { humanos: [h.id] });
      return OK('Carreira encerrada. Obrigado pelos serviços prestados ao futebol!');
    }
    case 'atleta_atividade':
      if (![1, 2, 3].includes(cmd.nivel)) return ERRO('Nível inválido.');
      at.atividade = cmd.nivel;
      return OK(`Decisões em campo: ${NIVEIS_ATIVIDADE[cmd.nivel].nome}. ${NIVEIS_ATIVIDADE[cmd.nivel].desc}`);
    case 'atleta_virar_tecnico':
      // tratado em commands.ts (vira técnico: sai da carreira de jogador)
      return ERRO('Você ainda está em campo: aposente-se primeiro.');
  }
}

function conversa(w: WorldState, h: Human, at: CarreiraAtleta, p: Player, opcao: Extract<ComandoAtleta, { tipo: 'atleta_conversa' }>['opcao']): Res {
  if (!p.clube) return ERRO('Você está sem clube.');
  if (opcao !== 'ficar' && at.ultimaConversa !== undefined && w.dia - at.ultimaConversa < INTERVALO_CONVERSA) return ERRO(`O técnico já conversou com você há pouco. Tente de novo em ${INTERVALO_CONVERSA - (w.dia - at.ultimaConversa)} dias.`);
  const club = w.clubs[p.clube];
  const conf = p.confTec ?? 50;
  const rng = rngFor(w.seed, 'atleta-conversa', h.id, w.dia);
  const ajustar = (dc: number, dm: number) => {
    p.confTec = clamp(conf + dc, 5, 95);
    p.moral = clamp(p.moral + dm, 5, 100);
  };
  let msg: string;
  if (opcao === 'minutos') {
    const nivel = nivelElenco(w, club.id, p.id);
    const perto = ovrDe(p) >= nivel - 2;
    if (conf >= 62 || (perto && conf >= 45)) {
      ajustar(3, 6);
      msg = '“Você está no caminho certo. Continue assim que as oportunidades vão aparecer.”';
    } else if (conf >= 38 && rng.chance(0.6)) {
      ajustar(1, 1);
      msg = '“Treine forte e aproveite os minutos que tiver. Quem decide é o campo.”';
    } else {
      ajustar(-4, -5);
      msg = '“Não gosto de cobrança. Mostre no treino e nos jogos antes de pedir espaço.”';
    }
  } else if (opcao === 'melhorar') {
    const pesos = PESOS_VET[p.pos];
    let melhor = 0;
    let alvo = 0;
    for (let i = 0; i < p.a.length; i++) {
      const v = pesos[i] * (99 - p.a[i]);
      if (v > melhor) {
        melhor = v;
        alvo = i;
      }
    }
    const foco = (Object.keys(FOCO) as TreinoIndividual[]).find((k) => FOCO[k].includes(alvo) && (k !== 'goleiro' || p.pos === 'GOL')) ?? 'tecnica';
    ajustar(2, 2);
    msg = `“Seu ponto a melhorar é ${ATTR_NOMES[alvo].toLowerCase()}. Eu focaria o treino em ${NOMES_FOCO[foco].toLowerCase()}.”`;
  } else if (opcao === 'negociar') {
    p.listado = 'venda';
    ajustar(-8, -3);
    msg = `“Entendido. O ${club.curto} vai ouvir propostas por você na janela.”`;
  } else if (opcao === 'emprestimo') {
    if (p.emp) return ERRO('Você já está emprestado.');
    p.listado = 'emprestimo';
    ajustar(-2, 0);
    msg = '“Um empréstimo pode te dar minutos. Vamos ouvir quem aparecer na janela.”';
  } else {
    delete p.listado;
    ajustar(3, 3);
    msg = '“Ótimo. Quero você aqui brigando por posição.”';
  }
  if (opcao !== 'ficar') at.ultimaConversa = w.dia;
  noticia(w, 'carreira', `Conversa com o técnico do ${club.curto}`, msg, { humanos: [h.id] });
  return OK(`O técnico: ${msg}`);
}

function responderProposta(w: WorldState, p: Player, ofertaId: string, aceitar: boolean): Res {
  const o = w.ofertas[ofertaId];
  if (!o || o.jogador !== p.id || o.aguardaHumano !== 'jogador' || o.status !== 'negociando') return ERRO('Esta proposta não está mais disponível.');
  const comprador = w.clubs[o.de];
  o.aguardaHumano = undefined;
  if (!aceitar) {
    o.status = 'recusada_jogador';
    return OK(`Você recusou a proposta do ${comprador?.curto ?? 'clube'}.`);
  }
  if (o.tipo === 'emprestimo') {
    if (w.janelaAberta) {
      o.status = 'concluida';
      executarEmprestimo(w, o);
      return OK(`Emprestado ao ${comprador.curto}!`);
    }
    o.status = 'agendada';
    return OK('Empréstimo acertado: você se apresenta quando a janela abrir.');
  }
  finalizarOuAgendar(w, o);
  return (o.status as string) === 'concluida' ? OK(`Você é jogador do ${comprador.curto}!`) : OK('Acordo fechado: a transferência sai quando a janela abrir.');
}

function responderRenovacao(w: WorldState, h: Human, at: CarreiraAtleta, p: Player, acao: Extract<ComandoAtleta, { tipo: 'atleta_renovacao' }>['acao']): Res {
  const r = at.renovacao;
  if (!r || p.clube !== r.clube || p.emp) return ERRO('Não há proposta de renovação.');
  const club = w.clubs[r.clube];
  if (acao === 'recusar') {
    delete at.renovacao;
    p.confTec = clamp((p.confTec ?? 50) - 5, 5, 95);
    return OK(`Você recusou. O contrato com o ${club.curto} termina em ${yearOf(p.contrato.fim)} e aí você fica livre.`);
  }
  if (acao === 'pedir_mais') {
    if (r.pediuMais) return ERRO('Você já pediu mais uma vez: agora é aceitar ou recusar.');
    r.pediuMais = true;
    const rng = rngFor(w.seed, 'atleta-renov', h.id, w.dia);
    const chance = 0.35 + ((p.confTec ?? 50) - 50) / 100 + (p.forma - 50) / 150;
    if (rng.chance(clamp(chance, 0.1, 0.85))) {
      r.salario = roundSalario(r.salario * 1.15);
      r.luvas = roundSalario(r.luvas * 1.25);
      return OK(`O ${club.curto} melhorou: ${fmtDinheiro(r.salario)}/mês e ${fmtDinheiro(r.luvas)} de luvas.`);
    }
    p.confTec = clamp((p.confTec ?? 50) - 3, 5, 95);
    return OK(`O ${club.curto} não vai além da proposta inicial.`);
  }
  p.contrato.salario = r.salario;
  p.contrato.fim = fimContrato(w.dia, r.anos);
  p.contrato.multa = Math.max(p.contrato.multa, multaPadrao(p.valor, ageAt(p.nasc, w.dia)));
  p.contrato.est = false;
  p.moral = clamp(p.moral + 6, 5, 100);
  delete at.renovacao;
  noticia(w, 'mercado', `${p.apelido} renova com o ${club.curto}`, `Novo contrato até ${yearOf(p.contrato.fim)}, com salário de ${fmtDinheiro(r.salario)}/mês.`, { humanos: [h.id], times: [club.id] });
  return OK(`Renovado até ${yearOf(p.contrato.fim)}!`);
}

/**
 * Reputação com que o ex-jogador começa como técnico: a fama e o auge da carreira abrem portas.
 * Só clubes até esse nível o contratam como técnico estreante.
 */
export function repDeTecnicoEstreante(w: WorldState, at: CarreiraAtleta): number {
  const p = w.players[at.jogador];
  const pico = Math.max(at.ovrInicial, ...(at.historicoOvr ?? []).map((x) => x.ovr), p ? ratingAt(p.a, p.pos) : 0);
  return Math.round(clamp(30 + (at.fama ?? 5) * 0.3 + (pico - 55) * 0.9, 30, 82));
}

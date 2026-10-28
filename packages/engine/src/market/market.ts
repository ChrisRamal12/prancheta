import type { Club, Oferta, Player, Pos, TipoOferta, Transferencia, WorldState } from '../types';
import { humanoDoAtleta } from '../career/atleta-base';
import { propostaParaAtleta, renovacaoAtleta } from '../career/atleta';
import { calcValor, ratingAt, roundSalario, salarioJusto } from '../player/attributes';
import { multaPadrao } from '../player/generate';
import { ageAt, ymd, yearOf } from '../core/date';
import { clamp } from '../core/math';
import { rngFor, type Rng } from '../core/rng';
import { nextId } from '../competition/progress';
import { despesa, folhaMensal, receita } from '../finance/ledger';
import { verbaTransferencias } from '../finance/finance';
import { fmtDinheiro, humanosDoTime, noticia } from '../news/news';
import { elencoProfissional, forcaElenco } from '../ai/lineup';
import { isClubHuman } from '../career/career';

// ───────────── utilidades ─────────────

export function clubeDo(w: WorldState, p: Player): Club | undefined {
  return p.clube ? w.clubs[p.clube] : undefined;
}

export function janelaAberta(w: WorldState): boolean {
  return w.janelaAberta;
}

export function ovr(p: Player): number {
  return ratingAt(p.a, p.pos);
}

/** Fim de contrato alinhado a 31/dez. */
export function fimContrato(dia: number, anos: number): number {
  return ymd(yearOf(dia) + anos - 1, 12, 31);
}

function agenteGanancia(w: WorldState, p: Player): number {
  return w.agentes[p.agente]?.ganancia ?? 1;
}

/** Preço mínimo que o clube vendedor (IA) aceita. */
export function precoMinimo(w: WorldState, seller: Club, p: Player): number {
  let v = Math.max(p.valor, 50_000);
  const elenco = elencoProfissional(w, seller.id).sort((a, b) => ovr(b) - ovr(a));
  const rank = elenco.findIndex((x) => x.id === p.id);
  if (rank >= 0 && rank < 11) v *= 1.5;
  else if (rank >= 0 && rank < 16) v *= 1.2;
  else v *= 0.9;
  const restante = p.contrato.fim - w.dia;
  if (restante < 365) v *= 0.8;
  if (seller.fin.caixa < 0 || seller.fin.divida > seller.fin.caixa * 3) v *= 0.85;
  if (p.insatisfeito) v *= 0.8;
  const idade = ageAt(p.nasc, w.dia);
  if (idade <= 21 && p.pot - ovr(p) >= 10) v *= 1.4;
  if (seller.mercado) v *= 1.15;
  if (p.contrato.multa > 0) v = Math.min(v, p.contrato.multa);
  return Math.round(v);
}

/** Exigências salariais do jogador para assinar com o clube comprador. */
export function exigencias(w: WorldState, p: Player, comprador: Club, valorTransf: number): { salario: number; luvas: number; anos: number } | { recusa: string } {
  const atual = clubeDo(w, p);
  const idade = ageAt(p.nasc, w.dia);
  const repAtual = atual?.rep ?? 0;
  if (atual && !p.insatisfeito && comprador.rep + 22 < repAtual && p.pers.amb > 9 && idade < 31) {
    return { recusa: `${p.apelido} não aceita trocar o ${atual.curto} por um clube de menor expressão.` };
  }
  if (atual && atual.pais !== 'BRA' && repAtual >= 80 && comprador.pais === 'BRA' && comprador.rep < 70 && idade < 30) {
    return { recusa: `${p.apelido} não tem interesse em voltar ao futebol brasileiro neste momento.` };
  }
  // craques jovens em clubes de ponta no exterior não trocam a Europa pelo Brasil
  if (atual && atual.pais !== 'BRA' && comprador.pais === 'BRA' && repAtual >= 85 && idade < 30 && ratingAt(p.a, p.pos) >= 84 && !p.insatisfeito) {
    return { recusa: `${p.apelido} quer seguir no futebol europeu no auge da carreira.` };
  }
  let mult = 1 + (p.pers.amb - 10) / 40;
  if (comprador.rep < repAtual - 5) mult += (repAtual - comprador.rep) / 60;
  if (!atual) mult *= 1.1;
  const base = Math.max(salarioJusto(p, w.dia, comprador.rep), p.contrato.salario * (atual ? 1.1 : 0.8));
  const salario = roundSalario(base * clamp(mult, 0.8, 1.8));
  const g = agenteGanancia(w, p);
  const luvas = Math.round((atual ? salario * 2 + valorTransf * 0.03 : salario * 6) * g);
  const anos = idade < 24 ? 5 : idade < 29 ? 4 : idade < 32 ? 2 : 1;
  return { salario, luvas, anos };
}

/** Interesse do jogador em se transferir para `comprador` (mesmas regras de recusa de `exigencias`). */
export function interesseEmClube(w: WorldState, p: Player, comprador: Club): 'alto' | 'medio' | 'baixo' | 'nenhum' {
  const ex = exigencias(w, p, comprador, p.valor);
  if ('recusa' in ex) return 'nenhum';
  const atual = clubeDo(w, p);
  const idade = ageAt(p.nasc, w.dia);
  // sair de uma liga de ponta para o Brasil pesa mais para quem é jovem e de alto nível
  const saidaExterior = atual && atual.pais !== 'BRA' && comprador.pais === 'BRA' ? Math.max(0, atual.rep - 72) * (idade < 30 ? 1.2 : 0.5) + Math.max(0, ratingAt(p.a, p.pos) - 80) * 1.5 : 0;
  const s = comprador.rep - (atual?.rep ?? comprador.rep - 10) + (p.insatisfeito ? 15 : 0) + (p.listado ? 10 : 0) + (atual ? 0 : 10) - (p.pers.amb - 10) * 0.5 - saidaExterior;
  return s >= 5 ? 'alto' : s >= -8 ? 'medio' : s >= -24 ? 'baixo' : 'nenhum';
}

/** O jogador aceita os termos? */
export function aceitaTermos(ex: { salario: number; luvas: number }, salario: number, luvas: number): boolean {
  const total = salario * 24 + luvas;
  const exigido = ex.salario * 24 + ex.luvas;
  return salario >= ex.salario * 0.9 && total >= exigido * 0.97;
}

// ───────────── criação de propostas ─────────────

export interface NovaOferta {
  jogador: string;
  de: string;
  tipo: TipoOferta;
  valor: number;
  revendaPct?: number;
  opcaoCompra?: number;
  salarioPctOrigem?: number;
  duracaoEmp?: number;
  trocaJogador?: string;
  salario?: number;
  luvas?: number;
  anos?: number;
}

export function criarOferta(w: WorldState, n: NovaOferta): { ok: boolean; msg: string; oferta?: Oferta } {
  const p = w.players[n.jogador];
  const comprador = w.clubs[n.de];
  if (!p || !comprador || p.aposentado) return { ok: false, msg: 'Jogador ou clube inválido.' };
  if (p.clube === n.de) return { ok: false, msg: 'O jogador já é do seu clube.' };
  if (p.base && p.clube && !(p.base === 'S20')) return { ok: false, msg: 'Jogadores de base abaixo do sub-20 não podem ser negociados.' };
  if (p.emp && n.tipo !== 'multa') return { ok: false, msg: 'Jogador emprestado: negocie quando ele retornar ao clube dono.' };
  if (p.ultimaTransf !== undefined && w.dia - p.ultimaTransf < 60 && p.clube) return { ok: false, msg: 'Jogador transferido recentemente.' };
  if (w.ofertas && Object.values(w.ofertas).some((o) => o.jogador === p.id && o.de === n.de && ['pendente', 'contraproposta', 'aceita_clube', 'negociando', 'agendada'].includes(o.status)))
    return { ok: false, msg: 'Já existe uma negociação em andamento por este jogador.' };
  const livre = !p.clube;
  const humano = isClubHuman(w, n.de);
  if (!livre && n.tipo !== 'emprestimo') {
    // o técnico humano gasta a verba que a diretoria libera; a IA, o caixa
    const pedido = n.tipo === 'multa' ? p.contrato.multa : n.valor;
    if (humano) {
      const verba = verbaTransferencias(comprador).disponivel;
      if (pedido > verba) return { ok: false, msg: `Acima da verba liberada pela diretoria (${fmtDinheiro(verba)}).` };
    } else if (n.valor > comprador.fin.caixa + Math.max(0, comprador.fin.orcTransf * 0.2)) return { ok: false, msg: `Caixa insuficiente (${fmtDinheiro(comprador.fin.caixa)}).` };
  }
  if (n.tipo === 'troca') {
    const t = n.trocaJogador ? w.players[n.trocaJogador] : undefined;
    if (!t || t.clube !== n.de) return { ok: false, msg: 'Jogador de troca inválido.' };
  }
  const valor = n.tipo === 'multa' ? p.contrato.multa : livre ? 0 : Math.max(0, Math.round(n.valor));
  if (n.tipo === 'multa' && valor > comprador.fin.caixa) return { ok: false, msg: `A multa (${fmtDinheiro(valor)}) é maior que o caixa.` };
  const vendedorHumano = !!p.clube && isClubHuman(w, p.clube);
  const o: Oferta = {
    id: nextId(w, 'of'),
    jogador: p.id,
    de: n.de,
    para: p.clube,
    tipo: livre ? 'compra' : n.tipo,
    valor,
    revendaPct: n.revendaPct,
    opcaoCompra: n.opcaoCompra,
    salarioPctOrigem: n.salarioPctOrigem ?? (n.tipo === 'emprestimo' ? 0 : undefined),
    duracaoEmp: n.duracaoEmp ?? (n.tipo === 'emprestimo' ? 12 : undefined),
    trocaJogador: n.trocaJogador,
    salario: n.salario,
    luvas: n.luvas,
    anos: n.anos,
    status: livre || n.tipo === 'multa' ? 'aceita_clube' : 'pendente',
    criada: w.dia,
    prazo: w.dia + 7,
  };
  if (o.status === 'pendente' && vendedorHumano) o.aguardaHumano = 'vendedor';
  w.ofertas[o.id] = o;
  if (vendedorHumano) {
    const club = w.clubs[p.clube!];
    noticia(w, 'mercado', `Proposta por ${p.apelido}`, `O ${comprador.curto} ofereceu ${fmtDinheiro(o.valor)} (${o.tipo}) por ${p.apelido}. Responda na central de mercado.`, { humanos: humanosDoTime(w, club.id) });
  }
  return { ok: true, msg: o.status === 'aceita_clube' ? 'Proposta aceita pelo clube; negocie com o jogador.' : 'Proposta enviada.', oferta: o };
}

// ───────────── avaliação da IA vendedora ─────────────

function avaliarVendaIA(w: WorldState, o: Oferta): void {
  const p = w.players[o.jogador];
  const seller = o.para ? w.clubs[o.para] : undefined;
  if (!p || !seller || p.clube !== seller.id) {
    o.status = 'cancelada';
    return;
  }
  const min = precoMinimo(w, seller, p);
  let valorEfetivo = o.valor;
  if (o.tipo === 'troca' && o.trocaJogador) valorEfetivo += (w.players[o.trocaJogador]?.valor ?? 0) * 0.85;
  if (o.revendaPct) valorEfetivo *= 1 + o.revendaPct / 200;
  if (o.tipo === 'emprestimo') {
    const elenco = elencoProfissional(w, seller.id).sort((a, b) => ovr(b) - ovr(a));
    const rank = elenco.findIndex((x) => x.id === p.id);
    const titular = rank >= 0 && rank < 14;
    if (titular || elenco.length < 22) {
      o.status = 'recusada';
      o.msg = `${seller.curto} não libera ${p.apelido} por empréstimo.`;
    } else o.status = 'aceita_clube';
    return;
  }
  if (valorEfetivo >= min) o.status = 'aceita_clube';
  else if (valorEfetivo >= min * 0.7) {
    o.status = 'contraproposta';
    o.contra = { valor: Math.round(min / 10_000) * 10_000 };
    o.prazo = w.dia + 5;
    o.msg = `${seller.curto} pede ${fmtDinheiro(o.contra.valor)}.`;
  } else {
    o.status = 'recusada';
    o.msg = `${seller.curto} recusou: valor muito abaixo do esperado.`;
  }
}

/** Resposta do vendedor humano. */
export function responderOfertaVendedor(w: WorldState, ofertaId: string, acao: 'aceitar' | 'recusar' | 'contraproposta', valor?: number): { ok: boolean; msg: string } {
  const o = w.ofertas[ofertaId];
  if (!o || o.status !== 'pendente') return { ok: false, msg: 'Proposta não está pendente.' };
  if (acao === 'aceitar') {
    o.status = 'aceita_clube';
    o.aguardaHumano = undefined;
  } else if (acao === 'recusar') {
    o.status = 'recusada';
    o.aguardaHumano = undefined;
  } else {
    o.status = 'contraproposta';
    o.contra = { valor: Math.round(valor ?? o.valor * 1.3) };
    o.aguardaHumano = isClubHuman(w, o.de) ? 'comprador' : undefined;
    o.prazo = w.dia + 5;
  }
  return { ok: true, msg: 'Resposta enviada.' };
}

/** Resposta do comprador humano à contraproposta. */
export function responderContraproposta(w: WorldState, ofertaId: string, aceitar: boolean): { ok: boolean; msg: string } {
  const o = w.ofertas[ofertaId];
  if (!o || o.status !== 'contraproposta' || !o.contra) return { ok: false, msg: 'Sem contraproposta ativa.' };
  if (!aceitar) {
    o.status = 'cancelada';
    return { ok: true, msg: 'Negociação encerrada.' };
  }
  const comprador = w.clubs[o.de];
  if (isClubHuman(w, comprador.id) ? o.contra.valor > verbaTransferencias(comprador).disponivel : o.contra.valor > comprador.fin.caixa + comprador.fin.orcTransf * 0.2)
    return { ok: false, msg: `A contraproposta passa da verba liberada pela diretoria (${fmtDinheiro(verbaTransferencias(comprador).disponivel)}).` };
  o.valor = o.contra.valor;
  o.status = 'aceita_clube';
  o.aguardaHumano = undefined;
  return { ok: true, msg: 'Valor acertado com o clube. Agora negocie com o jogador.' };
}

/** Clube aceitou: inicia negociação com o jogador. */
function negociarJogador(w: WorldState, o: Oferta): void {
  const p = w.players[o.jogador];
  const comprador = w.clubs[o.de];
  // carreira de jogador: quem decide os termos (e se vai) é o humano
  const atleta = humanoDoAtleta(w, p.id);
  if (atleta) {
    propostaParaAtleta(w, atleta, o);
    return;
  }
  if (o.tipo === 'emprestimo') {
    o.status = w.janelaAberta ? 'concluida' : 'agendada';
    if (o.status === 'concluida') executarEmprestimo(w, o);
    return;
  }
  const ex = exigencias(w, p, comprador, o.valor);
  if ('recusa' in ex) {
    o.status = 'recusada_jogador';
    o.msg = ex.recusa;
    avisarComprador(w, o, ex.recusa);
    return;
  }
  o.exigencia = ex;
  const humano = isClubHuman(w, o.de);
  if (humano) {
    if (o.salario !== undefined && aceitaTermos(ex, o.salario, o.luvas ?? 0)) {
      finalizarOuAgendar(w, o);
    } else {
      o.status = 'negociando';
      o.aguardaHumano = 'comprador';
      o.prazo = w.dia + 7;
      avisarComprador(w, o, `${p.apelido} pede salário de ${fmtDinheiro(ex.salario)}/mês, luvas de ${fmtDinheiro(ex.luvas)} e contrato de ${ex.anos} anos.`);
    }
    return;
  }
  // IA aceita se cabe na folha
  const folha = folhaMensal(w, comprador);
  if (comprador.pais === 'BRA' && folha + ex.salario > comprador.fin.orcSalarial * 1.08 && ex.salario > p.contrato.salario * 1.5) {
    o.status = 'cancelada';
    return;
  }
  o.salario = ex.salario;
  o.luvas = ex.luvas;
  o.anos = ex.anos;
  finalizarOuAgendar(w, o);
}

function avisarComprador(w: WorldState, o: Oferta, texto: string): void {
  const hs = humanosDoTime(w, o.de);
  if (hs.length) noticia(w, 'mercado', `Negociação: ${w.players[o.jogador]?.apelido}`, texto, { humanos: hs });
}

/** Comprador humano propõe termos ao jogador. */
export function proporContrato(w: WorldState, ofertaId: string, salario: number, luvas: number, anos: number): { ok: boolean; msg: string } {
  const o = w.ofertas[ofertaId];
  if (!o || (o.status !== 'negociando' && o.status !== 'aceita_clube')) return { ok: false, msg: 'Negociação não está na fase de contrato.' };
  const p = w.players[o.jogador];
  const comprador = w.clubs[o.de];
  const ex = o.exigencia ?? exigencias(w, p, comprador, o.valor);
  if ('recusa' in ex) {
    o.status = 'recusada_jogador';
    return { ok: false, msg: ex.recusa };
  }
  o.exigencia = ex;
  o.salario = Math.round(salario);
  o.luvas = Math.round(luvas);
  o.anos = clamp(Math.round(anos), 1, 5);
  if (!aceitaTermos(ex, o.salario, o.luvas)) {
    const tentativas = (o.tentativas ?? 0) + 1;
    o.tentativas = tentativas;
    if (tentativas >= 3) {
      o.status = 'recusada_jogador';
      return { ok: false, msg: `${p.apelido} encerrou as conversas.` };
    }
    o.status = 'negociando';
    return { ok: false, msg: `${p.apelido} recusou. Ele quer ao menos ${fmtDinheiro(ex.salario)}/mês e ${fmtDinheiro(ex.luvas)} de luvas.` };
  }
  if (o.luvas > comprador.fin.caixa) return { ok: false, msg: 'Caixa insuficiente para as luvas.' };
  finalizarOuAgendar(w, o);
  return { ok: true, msg: (o.status as string) === 'concluida' ? `${p.apelido} é jogador do ${comprador.curto}!` : 'Acordo fechado; a transferência será concluída na abertura da janela.' };
}

/** Pacote que o jogador livre recebe do clube: salário durante o contrato mais as luvas (decide o leilão). */
export function pacoteLeilao(o: Oferta): number {
  return (o.salario ?? 0) * (o.anos ?? 1) * 12 + (o.luvas ?? 0);
}

/** Há mais de um clube humano no mundo? (liga entre amigos: só aí a disputa por livres vira leilão) */
function haDisputaHumana(w: WorldState): boolean {
  let n = 0;
  for (const c of Object.values(w.clubs)) if (isClubHuman(w, c.id) && ++n >= 2) return true;
  return false;
}

export function finalizarOuAgendar(w: WorldState, o: Oferta): void {
  const p = w.players[o.jogador];
  o.aguardaHumano = undefined;
  // livre contratado por um técnico humano numa liga: o acordo fica aberto até amanhã e o maior pacote leva
  if (!p.clube && !o.leiloado && isClubHuman(w, o.de) && haDisputaHumana(w)) {
    o.status = 'leilao';
    o.fechaEm = w.dia + 1;
    const hs = humanosDoClubesHumanos(w);
    if (hs.length) noticia(w, 'mercado', `Leilão: ${p.apelido}`, `${w.clubs[o.de]?.curto} fez a proposta pelo livre ${p.apelido} (${fmtDinheiro(o.salario ?? 0)}/mês, ${o.anos ?? 1} ano(s), luvas de ${fmtDinheiro(o.luvas ?? 0)}). O leilão fecha amanhã: se outro técnico cobrir, o maior pacote leva.`, { humanos: hs, jogador: p.id });
    return;
  }
  if (!p.clube || w.janelaAberta) {
    o.status = 'concluida';
    executarTransferencia(w, o);
  } else {
    o.status = 'agendada';
  }
}

function humanosDoClubesHumanos(w: WorldState): string[] {
  return Object.values(w.humans)
    .filter((h) => h.ativo && !h.atleta)
    .map((h) => h.id);
}

/** Fecha o leilão de um livre: o maior pacote que cabe no caixa leva; os outros técnicos são avisados. */
function fecharLeilao(w: WorldState, jogador: string): void {
  const disputa = Object.values(w.ofertas).filter((x) => x.jogador === jogador && x.status === 'leilao');
  const p = w.players[jogador];
  if (!p) return;
  if (p.clube) {
    for (const x of disputa) x.status = 'cancelada';
    return;
  }
  const ordem = [...disputa].sort((a, b) => pacoteLeilao(b) - pacoteLeilao(a) || a.criada - b.criada || (a.id < b.id ? -1 : 1));
  const vencedora = ordem.find((x) => (x.luvas ?? 0) <= (w.clubs[x.de]?.fin.caixa ?? 0));
  for (const x of disputa) {
    if (x !== vencedora) {
      x.status = 'recusada';
      const hs = humanosDoTime(w, x.de);
      if (hs.length) noticia(w, 'mercado', `Leilão perdido: ${p.apelido}`, vencedora ? `${w.clubs[vencedora.de]?.curto} cobriu com um pacote maior (${fmtDinheiro(pacoteLeilao(vencedora))} contra ${fmtDinheiro(pacoteLeilao(x))}).` : 'O leilão fechou sem ninguém conseguir pagar as luvas.', { humanos: hs, jogador: p.id });
    }
  }
  if (!vencedora) return;
  vencedora.leiloado = true;
  const hs = humanosDoClubesHumanos(w);
  if (hs.length && disputa.length > 1) noticia(w, 'mercado', `${w.clubs[vencedora.de]?.curto} vence o leilão por ${p.apelido}`, `Maior pacote: ${fmtDinheiro(pacoteLeilao(vencedora))} em ${vencedora.anos ?? 1} ano(s). Foram ${disputa.length} propostas.`, { humanos: hs, jogador: p.id });
  finalizarOuAgendar(w, vencedora);
}

// ───────────── execução ─────────────

function removerDoClube(w: WorldState, p: Player): void {
  const c = clubeDo(w, p);
  if (!c) return;
  c.elenco = c.elenco.filter((x) => x !== p.id);
  c.baseIds = c.baseIds.filter((x) => x !== p.id);
  for (const k of Object.keys(c.inscritos)) c.inscritos[k] = c.inscritos[k].filter((x) => x !== p.id);
  if (c.escalacao) {
    c.escalacao = { ...c.escalacao, titulares: c.escalacao.titulares.filter((x) => x !== p.id), reservas: c.escalacao.reservas.filter((x) => x !== p.id) };
  }
  c.shortlist = c.shortlist.filter((x) => x !== p.id);
}

export function adicionarAoClube(w: WorldState, p: Player, c: Club): void {
  p.clube = c.id;
  delete p.base;
  if (!c.elenco.includes(p.id)) c.elenco.push(p.id);
  for (const k of Object.keys(c.inscritos)) if (c.inscritos[k].length < 50 && w.comps[k] && !w.comps[k].encerrada) c.inscritos[k].push(p.id);
}

export function registrarTransferencia(w: WorldState, t: Transferencia): void {
  w.transferencias.push(t);
  if (w.transferencias.length > 600) w.transferencias.splice(0, w.transferencias.length - 600);
  const rec = w.historico.transferenciasRecorde;
  if (t.valor > 0 && (rec.length < 20 || t.valor > rec[rec.length - 1].valor)) {
    rec.push(t);
    rec.sort((a, b) => b.valor - a.valor);
    rec.length = Math.min(rec.length, 20);
  }
}

export function executarTransferencia(w: WorldState, o: Oferta): void {
  const p = w.players[o.jogador];
  const comprador = w.clubs[o.de];
  const vendedor = o.para ? w.clubs[o.para] : undefined;
  if (!p || !comprador) return;
  if (vendedor && p.clube !== vendedor.id) {
    o.status = 'cancelada';
    return;
  }
  const valor = o.valor;
  if (valor > 0) {
    despesa(w, comprador, 'compras', valor);
    despesa(w, comprador, 'comissoes', valor * 0.05);
    comprador.fin.gastoTransf = (comprador.fin.gastoTransf ?? 0) + valor;
    if (vendedor) {
      let liquido = valor;
      const rv = p.contrato.revenda;
      if (rv && rv.clube !== comprador.id && w.clubs[rv.clube]) {
        const parte = (valor * rv.pct) / 100;
        receita(w, w.clubs[rv.clube], 'vendas', parte);
        liquido -= parte;
      }
      receita(w, vendedor, 'vendas', liquido);
      vendedor.fin.vendasTransf = (vendedor.fin.vendasTransf ?? 0) + liquido;
    }
  }
  if (o.luvas) despesa(w, comprador, 'luvas', o.luvas);
  // troca
  if (o.tipo === 'troca' && o.trocaJogador && vendedor) {
    const t = w.players[o.trocaJogador];
    if (t && t.clube === comprador.id) {
      removerDoClube(w, t);
      adicionarAoClube(w, t, vendedor);
      t.contrato.salario = Math.max(t.contrato.salario, salarioJusto(t, w.dia, vendedor.rep));
      t.ultimaTransf = w.dia;
      t.hist.push({ ano: w.ano, clube: vendedor.id, j: 0, g: 0 });
      registrarTransferencia(w, { dia: w.dia, jogador: t.id, nome: t.apelido, de: comprador.id, para: vendedor.id, valor: 0, tipo: 'troca' });
    }
  }
  removerDoClube(w, p);
  adicionarAoClube(w, p, comprador);
  const anos = o.anos ?? 3;
  p.contrato = {
    salario: o.salario ?? salarioJusto(p, w.dia, comprador.rep),
    fim: fimContrato(w.dia, anos),
    multa: multaPadrao(Math.max(p.valor, valor), ageAt(p.nasc, w.dia)),
    revenda: o.revendaPct && vendedor ? { clube: vendedor.id, pct: o.revendaPct } : undefined,
  };
  delete p.emp;
  delete p.listado;
  p.insatisfeito = false;
  p.moral = clamp(p.moral + 10, 0, 100);
  p.ultimaTransf = w.dia;
  p.hist.push({ ano: w.ano, clube: comprador.id, j: 0, g: 0 });
  p.valor = calcValor(p, w.dia);
  registrarTransferencia(w, { dia: w.dia, jogador: p.id, nome: p.apelido, de: vendedor?.id ?? null, para: comprador.id, valor, tipo: vendedor ? o.tipo : 'livre' });
  // cancela outras negociações pelo jogador
  for (const x of Object.values(w.ofertas)) if (x.id !== o.id && x.jogador === p.id && !['concluida', 'recusada', 'cancelada', 'expirada', 'recusada_jogador'].includes(x.status)) x.status = 'cancelada';
  const atl = humanoDoAtleta(w, p.id);
  const hs = [...new Set([...humanosDoTime(w, comprador.id), ...(vendedor ? humanosDoTime(w, vendedor.id) : []), ...(atl ? [atl] : [])])];
  if (hs.length || valor >= 40_000_000) {
    const de = vendedor ? `do ${vendedor.curto}` : 'livre no mercado';
    noticia(w, 'mercado', `${comprador.curto} contrata ${p.apelido}`, `${p.apelido} chega ${de}${valor ? ` por ${fmtDinheiro(valor)}` : ''}. Contrato até ${yearOf(p.contrato.fim)}.`, { times: [comprador.id, ...(vendedor ? [vendedor.id] : [])], humanos: hs, jogador: p.id });
  }
}

export function executarEmprestimo(w: WorldState, o: Oferta): void {
  const p = w.players[o.jogador];
  const comprador = w.clubs[o.de];
  const dono = o.para ? w.clubs[o.para] : undefined;
  if (!p || !comprador || !dono || p.clube !== dono.id) {
    o.status = 'cancelada';
    return;
  }
  if (o.valor > 0) {
    despesa(w, comprador, 'compras', o.valor);
    receita(w, dono, 'vendas', o.valor);
    comprador.fin.gastoTransf = (comprador.fin.gastoTransf ?? 0) + o.valor;
    dono.fin.vendasTransf = (dono.fin.vendasTransf ?? 0) + o.valor;
  }
  removerDoClube(w, p);
  adicionarAoClube(w, p, comprador);
  p.emp = { de: dono.id, fim: w.dia + (o.duracaoEmp ?? 12) * 30, opcao: o.opcaoCompra, salarioPctOrigem: o.salarioPctOrigem ?? 0 };
  p.ultimaTransf = w.dia;
  p.hist.push({ ano: w.ano, clube: comprador.id, j: 0, g: 0 });
  registrarTransferencia(w, { dia: w.dia, jogador: p.id, nome: p.apelido, de: dono.id, para: comprador.id, valor: o.valor, tipo: 'emprestimo' });
  const atl = humanoDoAtleta(w, p.id);
  const hs = [...new Set([...humanosDoTime(w, comprador.id), ...humanosDoTime(w, dono.id), ...(atl ? [atl] : [])])];
  if (hs.length) noticia(w, 'mercado', `${p.apelido} emprestado ao ${comprador.curto}`, `Empréstimo de ${Math.round(o.duracaoEmp ?? 12)} meses${o.opcaoCompra ? `, com opção de compra de ${fmtDinheiro(o.opcaoCompra)}` : ''}.`, { humanos: hs });
}

/** Exercer opção de compra (comprador). */
export function exercerOpcao(w: WorldState, clubId: string, pid: string): { ok: boolean; msg: string } {
  const p = w.players[pid];
  if (!p?.emp || p.clube !== clubId || !p.emp.opcao) return { ok: false, msg: 'Sem opção de compra disponível.' };
  const c = w.clubs[clubId];
  const dono = w.clubs[p.emp.de];
  if (c.fin.caixa < p.emp.opcao) return { ok: false, msg: 'Caixa insuficiente.' };
  if (isClubHuman(w, clubId) && p.emp.opcao > verbaTransferencias(c).disponivel) return { ok: false, msg: `A opção de compra passa da verba liberada pela diretoria (${fmtDinheiro(verbaTransferencias(c).disponivel)}).` };
  despesa(w, c, 'compras', p.emp.opcao);
  c.fin.gastoTransf = (c.fin.gastoTransf ?? 0) + p.emp.opcao;
  if (dono) {
    receita(w, dono, 'vendas', p.emp.opcao);
    dono.fin.vendasTransf = (dono.fin.vendasTransf ?? 0) + p.emp.opcao;
  }
  registrarTransferencia(w, { dia: w.dia, jogador: p.id, nome: p.apelido, de: p.emp.de, para: clubId, valor: p.emp.opcao, tipo: 'compra' });
  delete p.emp;
  p.contrato.fim = fimContrato(w.dia, 3);
  p.contrato.salario = Math.max(p.contrato.salario, salarioJusto(p, w.dia, c.rep));
  return { ok: true, msg: `Opção exercida: ${p.apelido} comprado em definitivo.` };
}

/** Rescisão (paga 50% dos salários restantes). */
export function rescindir(w: WorldState, clubId: string, pid: string): { ok: boolean; msg: string } {
  const p = w.players[pid];
  const c = w.clubs[clubId];
  if (!p || p.clube !== clubId || p.emp) return { ok: false, msg: 'Não é possível rescindir.' };
  const meses = Math.max(0, (p.contrato.fim - w.dia) / 30);
  const custo = Math.round(meses * p.contrato.salario * 0.5);
  if (c.fin.caixa < custo) return { ok: false, msg: `Rescisão custa ${fmtDinheiro(custo)}.` };
  despesa(w, c, 'salarios', custo);
  removerDoClube(w, p);
  p.clube = null;
  p.contrato = { salario: 0, fim: w.dia, multa: 0 };
  return { ok: true, msg: `Contrato de ${p.apelido} rescindido.` };
}

// ───────────── renovações ─────────────

export function exigenciaRenovacao(w: WorldState, p: Player): { salario: number; anos: number; luvas: number } {
  const c = clubeDo(w, p)!;
  const base = Math.max(p.contrato.salario, salarioJusto(p, w.dia, c.rep));
  const mult = 1 + (p.pers.amb - 10) / 50 + (p.forma - 50) / 300 + (p.insatisfeito ? 0.3 : 0);
  const idade = ageAt(p.nasc, w.dia);
  const salario = roundSalario(base * clamp(mult, 0.9, 1.6));
  return { salario, anos: idade < 24 ? 5 : idade < 29 ? 3 : idade < 33 ? 2 : 1, luvas: Math.round(salario * 2 * agenteGanancia(w, p)) };
}

export function renovar(w: WorldState, clubId: string, pid: string, salario: number, anos: number, luvas: number): { ok: boolean; msg: string } {
  const p = w.players[pid];
  const c = w.clubs[clubId];
  if (!p || p.clube !== clubId || p.emp) return { ok: false, msg: 'Jogador não pertence ao clube.' };
  const ex = exigenciaRenovacao(w, p);
  if (p.insatisfeito && p.pers.leal < 8) return { ok: false, msg: `${p.apelido} quer sair e não aceita renovar.` };
  if (!aceitaTermos(ex, salario, luvas)) return { ok: false, msg: `${p.apelido} pede ${fmtDinheiro(ex.salario)}/mês e ${fmtDinheiro(ex.luvas)} de luvas.` };
  if (luvas > c.fin.caixa) return { ok: false, msg: 'Caixa insuficiente para as luvas.' };
  despesa(w, c, 'luvas', luvas);
  p.contrato.salario = Math.round(salario);
  p.contrato.fim = fimContrato(w.dia, clamp(Math.round(anos), 1, 5));
  p.contrato.multa = Math.max(p.contrato.multa, multaPadrao(p.valor, ageAt(p.nasc, w.dia)));
  p.contrato.est = false;
  p.moral = clamp(p.moral + 6, 0, 100);
  p.insatisfeito = false;
  return { ok: true, msg: `${p.apelido} renovou até ${yearOf(p.contrato.fim)}.` };
}

/** Renovações automáticas da IA (mensal). */
export function renovacoesIA(w: WorldState): void {
  const rng = rngFor(w.seed, 'renov', w.dia);
  for (const c of Object.values(w.clubs)) {
    if (isClubHuman(w, c.id)) {
      avisosContrato(w, c);
      continue;
    }
    const el = elencoProfissional(w, c.id).sort((a, b) => ovr(b) - ovr(a));
    el.forEach((p, i) => {
      if (p.emp) return;
      if (p.contrato.fim - w.dia > 200) return;
      const idade = ageAt(p.nasc, w.dia);
      const manter = (i < 22 && idade < 34) || (idade <= 22 && p.pot > ovr(p) + 6);
      if (renovacaoAtleta(w, c.id, p, manter)) return;
      if (!manter) return;
      if (rng.chance(0.12)) return; // jogador não aceita
      const ex = exigenciaRenovacao(w, p);
      if (c.pais === 'BRA' && folhaMensal(w, c) + ex.salario - p.contrato.salario > c.fin.orcSalarial * 1.1) return;
      p.contrato.salario = ex.salario;
      p.contrato.fim = fimContrato(w.dia, ex.anos);
      p.contrato.multa = Math.max(p.contrato.multa, multaPadrao(p.valor, idade));
    });
  }
}

function avisosContrato(w: WorldState, c: Club): void {
  const hs = humanosDoTime(w, c.id);
  if (!hs.length) return;
  const vencendo = elencoProfissional(w, c.id).filter((p) => !p.emp && p.contrato.fim - w.dia <= 180 && p.contrato.fim - w.dia > 150);
  if (vencendo.length) noticia(w, 'mercado', 'Contratos perto do fim', `Faltam ~6 meses para o fim do contrato de: ${vencendo.map((p) => p.apelido).join(', ')}.`, { humanos: hs });
}

/** Fim de contratos e de empréstimos (diário). */
export function processarContratos(w: WorldState): void {
  for (const p of Object.values(w.players)) {
    if (p.aposentado || !p.clube) continue;
    if (p.emp && w.dia >= p.emp.fim) {
      const tomador = w.clubs[p.clube];
      const dono = w.clubs[p.emp.de];
      // IA exerce opção se valer a pena
      if (p.emp.opcao && tomador && !isClubHuman(w, tomador.id) && tomador.fin.caixa > p.emp.opcao * 1.5 && p.forma > 52) {
        exercerOpcao(w, tomador.id, p.id);
        continue;
      }
      removerDoClube(w, p);
      delete p.emp;
      if (dono) adicionarAoClube(w, p, dono);
      else p.clube = null;
      registrarTransferencia(w, { dia: w.dia, jogador: p.id, nome: p.apelido, de: tomador?.id ?? null, para: dono?.id ?? '', valor: 0, tipo: 'retorno' });
      const atl = humanoDoAtleta(w, p.id);
      if (atl && dono) noticia(w, 'mercado', `Fim do empréstimo: de volta ao ${dono.curto}`, `${p.apelido} se reapresenta no ${dono.curto} depois do empréstimo ao ${tomador?.curto ?? 'outro clube'}.`, { humanos: [atl] });
      continue;
    }
    if (!p.emp && p.contrato.fim <= w.dia) {
      const c = w.clubs[p.clube];
      const atl = humanoDoAtleta(w, p.id);
      const hs = [...humanosDoTime(w, c.id), ...(atl ? [atl] : [])];
      removerDoClube(w, p);
      p.clube = null;
      p.contrato = { salario: 0, fim: w.dia, multa: 0 };
      if (hs.length) noticia(w, 'mercado', `${p.apelido} deixa o clube`, `O contrato terminou e ${p.apelido} está livre no mercado.`, { humanos: hs });
    }
  }
}

// ───────────── processamento diário das ofertas ─────────────

export function processarOfertas(w: WorldState): void {
  for (const o of Object.values(w.ofertas)) {
    const pj = w.players[o.jogador];
    if ((!pj || pj.aposentado || !w.clubs[o.de]) && !['concluida', 'recusada', 'cancelada', 'expirada', 'recusada_jogador'].includes(o.status)) {
      o.status = 'cancelada';
      continue;
    }
    switch (o.status) {
      case 'pendente':
        if (o.aguardaHumano === 'vendedor') {
          if (w.dia > o.prazo) o.status = 'expirada';
        } else avaliarVendaIA(w, o);
        break;
      case 'contraproposta':
        if (isClubHuman(w, o.de)) {
          if (w.dia > o.prazo) o.status = 'expirada';
        } else {
          const comprador = w.clubs[o.de];
          if (o.contra && o.contra.valor <= comprador.fin.caixa * 0.9 && o.contra.valor <= o.valor * 1.2) {
            o.valor = o.contra.valor;
            o.status = 'aceita_clube';
          } else o.status = 'cancelada';
        }
        break;
      case 'aceita_clube':
        negociarJogador(w, o);
        break;
      case 'negociando':
        if (w.dia > o.prazo) o.status = 'expirada';
        break;
      case 'leilao':
        if (w.dia >= (o.fechaEm ?? w.dia)) fecharLeilao(w, o.jogador);
        break;
      case 'agendada':
        if (w.janelaAberta) {
          o.status = 'concluida';
          if (o.tipo === 'emprestimo') executarEmprestimo(w, o);
          else executarTransferencia(w, o);
        }
        break;
      default:
        break;
    }
  }
  // limpeza: remove ofertas encerradas há mais de 30 dias
  for (const [id, o] of Object.entries(w.ofertas)) {
    if (['concluida', 'recusada', 'cancelada', 'expirada', 'recusada_jogador'].includes(o.status) && w.dia - o.criada > 30) delete w.ofertas[id];
  }
}

// ───────────── IA de mercado ─────────────

const ALVO_POS: Record<Pos, number> = { GOL: 3, ZAG: 4, LD: 2, LE: 2, VOL: 3, MC: 3, MEI: 2, PD: 2, PE: 2, ATA: 3 };

export interface IndiceMercado {
  porPos: Record<string, Player[]>;
  livres: Player[];
}

export function indiceMercado(w: WorldState): IndiceMercado {
  const porPos: Record<string, Player[]> = {};
  const livres: Player[] = [];
  for (const p of Object.values(w.players)) {
    if (p.aposentado || p.base || p.convocado) continue;
    if (!p.clube) livres.push(p);
    (porPos[p.pos] ??= []).push(p);
  }
  return { porPos, livres };
}

function necessidade(w: WorldState, c: Club, el: Player[], nivel: number, rng: Rng): Pos | null {
  const contagem: Record<string, number> = {};
  for (const p of el) if (ovr(p) >= nivel - 9) contagem[p.pos] = (contagem[p.pos] ?? 0) + 1;
  let pior: Pos | null = null;
  let deficit = 0;
  for (const [pos, alvo] of Object.entries(ALVO_POS) as [Pos, number][]) {
    const d = alvo - (contagem[pos] ?? 0);
    if (d > deficit) {
      deficit = d;
      pior = pos;
    }
  }
  if (pior) return pior;
  if (rng.chance(0.25)) {
    // reforço: posição cujo melhor jogador está abaixo do nível
    const pos = rng.pick(Object.keys(ALVO_POS) as Pos[]);
    const melhor = Math.max(0, ...el.filter((p) => p.pos === pos).map(ovr));
    if (melhor < nivel + 1) return pos;
  }
  void w;
  return null;
}

function tentarCompraIA(w: WorldState, c: Club, idx: IndiceMercado, rng: Rng): void {
  const el = elencoProfissional(w, c.id);
  const nivel = forcaElenco(el);
  const pos = necessidade(w, c, el, nivel, rng);
  if (!pos) return;
  const folha = c.pais === 'BRA' ? folhaMensal(w, c) : 0;
  const folgaFolha = c.pais === 'BRA' ? c.fin.orcSalarial - folha : Infinity;
  const orc = Math.max(0, c.pais === 'BRA' ? Math.min(c.fin.orcTransf, c.fin.caixa * 0.8) : c.fin.caixa * 0.5);
  const pool = idx.porPos[pos] ?? [];
  if (!pool.length) return;
  let melhor: Player | null = null;
  let ms = -Infinity;
  for (let i = 0; i < 45; i++) {
    const p = pool[rng.int(0, pool.length - 1)];
    if (p.clube === c.id || p.emp) continue;
    const o = ovr(p);
    if (o < nivel - 4 || o > nivel + 12) continue;
    const idade = ageAt(p.nasc, w.dia);
    if (idade > 32 && o < nivel + 4) continue;
    const livre = !p.clube;
    if (!livre && (!w.janelaAberta || p.valor > orc * 1.1)) continue;
    if (!livre && p.ultimaTransf !== undefined && w.dia - p.ultimaTransf < 120) continue;
    const vend = p.clube ? w.clubs[p.clube] : undefined;
    if (vend && vend.mercado && vend.rep > c.rep + 15 && idade < 29) continue; // gigantes estrangeiros não vendem para menores
    const salEst = salarioJusto(p, w.dia, c.rep);
    if (salEst > folgaFolha * 1.2 && salEst > 10_000) continue;
    const s = o - nivel + (idade < 24 ? 2 : 0) - (orc > 0 ? (p.valor / orc) * 3 : 0) + rng.gauss(0, 1.5) + (livre ? 2 : 0);
    if (s > ms) {
      ms = s;
      melhor = p;
    }
  }
  if (!melhor) return;
  const valor = melhor.clube ? Math.round(melhor.valor * rng.range(0.85, 1.08)) : 0;
  criarOferta(w, { jogador: melhor.id, de: c.id, tipo: 'compra', valor });
}

/** Clubes estrangeiros (mercado) compram talentos brasileiros. */
function ofertaEstrangeira(w: WorldState, idx: IndiceMercado, rng: Rng): void {
  const compradores = Object.values(w.clubs).filter((c) => c.mercado);
  if (!compradores.length) return;
  const c = rng.pick(compradores);
  const pos = rng.pick(Object.keys(ALVO_POS) as Pos[]);
  const pool = (idx.porPos[pos] ?? []).filter((p) => p.clube && w.clubs[p.clube]?.pais === 'BRA');
  if (!pool.length) return;
  let melhor: Player | null = null;
  let ms = -Infinity;
  for (let i = 0; i < 30; i++) {
    const p = pool[rng.int(0, pool.length - 1)];
    const idade = ageAt(p.nasc, w.dia);
    if (idade > 27) continue;
    const s = ovr(p) * 0.6 + p.pot * 0.6 - idade * 0.5 + rng.gauss(0, 2);
    if (s > ms) {
      ms = s;
      melhor = p;
    }
  }
  if (!melhor) return;
  const o = ovr(melhor);
  const nivelComprador = 55 + c.rep * 0.3;
  if (o + (melhor.pot - o) * 0.5 < nivelComprador) return;
  const valor = Math.round(melhor.valor * rng.range(1.0, 1.5));
  if (valor > c.fin.caixa) return;
  criarOferta(w, { jogador: melhor.id, de: c.id, tipo: 'compra', valor });
}

/** IA libera excedentes e assina livres quando falta gente. */
function ajustarElencoIA(w: WorldState, c: Club, idx: IndiceMercado, rng: Rng): void {
  const el = elencoProfissional(w, c.id);
  if (el.length > 32) {
    const ord = [...el].sort((a, b) => ovr(a) - ovr(b));
    for (const p of ord.slice(0, el.length - 30)) {
      if (p.emp) continue;
      removerDoClube(w, p);
      p.clube = null;
      p.contrato = { salario: 0, fim: w.dia, multa: 0 };
    }
  } else if (el.length < 25 && idx.livres.length) {
    const nivel = forcaElenco(el);
    const cands = idx.livres.filter((p) => !p.clube && !p.aposentado && ovr(p) >= nivel - 14 && ovr(p) <= nivel + 6);
    const p = cands.length ? cands[rng.int(0, cands.length - 1)] : null;
    if (p) {
      const sal = salarioJusto(p, w.dia, c.rep);
      p.contrato = { salario: sal, fim: fimContrato(w.dia, 1 + rng.int(0, 2)), multa: multaPadrao(p.valor, ageAt(p.nasc, w.dia)), est: true };
      adicionarAoClube(w, p, c);
      p.ultimaTransf = w.dia;
      registrarTransferencia(w, { dia: w.dia, jogador: p.id, nome: p.apelido, de: null, para: c.id, valor: 0, tipo: 'livre' });
    }
  }
}

/** Atividade diária da IA no mercado. */
export function mercadoIADiario(w: WorldState): void {
  const rng = rngFor(w.seed, 'mercado', w.dia);
  const idx = indiceMercado(w);
  const ias = Object.values(w.clubs).filter((c) => !c.mercado && !isClubHuman(w, c.id));
  const prob = w.janelaAberta ? 0.06 : 0.008;
  for (const c of ias) {
    if (rng.chance(prob)) tentarCompraIA(w, c, idx, rng);
    const n = c.elenco.length;
    if (rng.chance(n < 25 ? 0.3 : w.janelaAberta ? 0.05 : 0.01)) ajustarElencoIA(w, c, idx, rng);
  }
  if (w.janelaAberta) {
    const n = rng.int(1, 4);
    for (let i = 0; i < n; i++) ofertaEstrangeira(w, idx, rng);
  }
  // reposição dos clubes de mercado estrangeiros: assinam livres
  for (const c of Object.values(w.clubs)) {
    if (!c.mercado && !c.continental) continue;
    if (c.elenco.length < 22 && rng.chance(0.2)) ajustarElencoIA(w, c, idx, rng);
  }
}

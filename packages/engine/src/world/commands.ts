import { conversa, prelecao, type TipoConversa, type TomPrelecao } from '../career/vestiario';
import type { Escalacao, Player, Tatica, TipoEstrutura, TreinoColetivo, TreinoIndividual, WorldState } from '../types';
import { comandoAtleta, repDeTecnicoEstreante, type ComandoAtleta } from '../career/atleta';
import { pedirObservacao } from '../market/scouting';
import type { MatchCommand } from '../match/types';
import type { Regiao } from '../market/scouting';
import { aceitarEmprego, assumirTime, desligar, isClubHuman, isNationHuman, novoTreinador, recusarEmprego, responderEntrevista } from '../career/career';
import {
  criarOferta,
  exercerOpcao,
  proporContrato,
  renovar,
  rescindir,
  responderContraproposta,
  responderOfertaVendedor,
  type NovaOferta,
} from '../market/market';
import { dispensar, peneiraExtra, promover } from '../youth/youth';
import { converterSAF, iniciarObra } from '../finance/finance';
import { FORMACOES, normalizarPosicoes, normalizarSemBola } from '../match/formations';
import { calcValor } from '../player/attributes';
import { clamp } from '../core/math';
import { noticia } from '../news/news';
import { conquista } from './achievements';

export type Comando =
  | { tipo: 'assumir'; nome: string; clube?: string; selecao?: string }
  | { tipo: 'deixar'; alvo: 'clube' | 'selecao' }
  | { tipo: 'tatica'; alvo: 'clube' | 'selecao'; tatica: Tatica }
  | { tipo: 'escalacao'; alvo: 'clube' | 'selecao'; escalacao: Escalacao }
  | { tipo: 'convocacao'; jogadores: string[] }
  | { tipo: 'treino'; coletivo?: TreinoColetivo; individual?: { jogador: string; foco: TreinoIndividual | null } }
  | { tipo: 'oferta'; oferta: Omit<NovaOferta, 'de'> }
  | { tipo: 'responder_oferta'; oferta: string; acao: 'aceitar' | 'recusar' | 'contraproposta'; valor?: number }
  | { tipo: 'resposta_contraproposta'; oferta: string; aceitar: boolean }
  | { tipo: 'contrato'; oferta: string; salario: number; luvas: number; anos: number }
  | { tipo: 'cancelar_oferta'; oferta: string }
  | { tipo: 'renovar'; jogador: string; salario: number; anos: number; luvas: number }
  | { tipo: 'rescindir'; jogador: string }
  | { tipo: 'listar'; jogador: string; lista: 'venda' | 'emprestimo' | null }
  | { tipo: 'exercer_opcao'; jogador: string }
  | { tipo: 'promover'; jogador: string }
  | { tipo: 'dispensar_base'; jogador: string }
  | { tipo: 'peneira' }
  | { tipo: 'obra'; estrutura: TipoEstrutura }
  | { tipo: 'ingresso'; valor: number }
  | { tipo: 'preco_socio'; valor: number }
  | { tipo: 'olheiros'; regioes: Regiao[] }
  | { tipo: 'shortlist'; jogador: string; adicionar: boolean }
  | { tipo: 'observar'; jogador: string }
  | { tipo: 'inscricao'; comp: string; jogadores: string[] }
  | { tipo: 'entrevista'; id: string; opcao: number }
  | { tipo: 'prelecao'; fixture: string; tom: TomPrelecao }
  | { tipo: 'conversa'; jogador: string; conversa: TipoConversa }
  | { tipo: 'emprego'; id: string; aceitar: boolean }
  | { tipo: 'saf'; aceitar: boolean }
  | { tipo: 'iniciar_partida'; fixture: string }
  | { tipo: 'partida'; fixture: string; passo: number; cmd: MatchCommand }
  | { tipo: 'admin_jogador'; jogador: string; campos: Partial<Pick<Player, 'nome' | 'apelido' | 'pos' | 'a' | 'pot' | 'nac' | 'clube'>> & { salario?: number } }
  | { tipo: 'admin_clube'; clube: string; campos: { nome?: string; curto?: string; sigla?: string; rep?: number; caixa?: number; cores?: [string, string]; estadio?: string; capacidade?: number } }
  | { tipo: 'admin_remover_humano'; humano: string }
  | { tipo: 'admin_config'; modo?: 'acumula' | 'exclusivo'; demissoes?: boolean }
  | ComandoAtleta;

export interface ComandoEnviado {
  seq: number;
  humano: string;
  cmd: Comando;
  /** enviado pelo admin da liga (validado no servidor) */
  admin?: boolean;
}

export const COMANDOS_PRE = new Set(['tatica', 'escalacao', 'convocacao', 'iniciar_partida']);

export interface ResultadoComando {
  ok: boolean;
  msg: string;
}

const OK = (msg = 'OK'): ResultadoComando => ({ ok: true, msg });
const ERRO = (msg: string): ResultadoComando => ({ ok: false, msg });

function clubeDoHumano(w: WorldState, humano: string) {
  const h = w.humans[humano];
  const c = h ? w.coaches[h.coach] : undefined;
  return c?.clube ? w.clubs[c.clube] : undefined;
}

function selecaoDoHumano(w: WorldState, humano: string) {
  const h = w.humans[humano];
  const c = h ? w.coaches[h.coach] : undefined;
  return c?.selecao ? w.nations[c.selecao] : undefined;
}

export function aplicarComando(w: WorldState, env: ComandoEnviado): ResultadoComando {
  const { humano, cmd } = env;
  if (cmd.tipo.startsWith('admin_') && !env.admin) return ERRO('Apenas o administrador.');
  if (cmd.tipo === 'atleta_virar_tecnico') return virarTecnico(w, humano, cmd.clube);
  if (cmd.tipo === 'criar_atleta' || cmd.tipo.startsWith('atleta_')) return comandoAtleta(w, humano, cmd as ComandoAtleta);
  if (w.humans[humano]?.atleta && !cmd.tipo.startsWith('admin_')) return ERRO('Na carreira de jogador quem decide isso é o técnico do clube.');
  if (cmd.tipo === 'assumir') return assumir(w, humano, cmd.nome, cmd.clube, cmd.selecao);
  if (cmd.tipo === 'admin_remover_humano') return removerHumano(w, cmd.humano);
  if (cmd.tipo === 'admin_config') {
    if (cmd.modo) w.settings.modo = cmd.modo;
    if (cmd.demissoes !== undefined) w.settings.demissoes = cmd.demissoes;
    return OK('Configuração atualizada.');
  }
  if (cmd.tipo === 'admin_jogador') return adminJogador(w, cmd);
  if (cmd.tipo === 'admin_clube') return adminClube(w, cmd);
  const h = w.humans[humano];
  if (!h || !h.ativo) return ERRO('Treinador não encontrado.');
  const club = clubeDoHumano(w, humano);
  const nation = selecaoDoHumano(w, humano);
  switch (cmd.tipo) {
    case 'deixar': {
      const coach = w.coaches[h.coach];
      if (cmd.alvo === 'clube' && club) {
        desligar(w, coach, 'clube');
        club.tecnico = '';
        noticia(w, 'carreira', `${coach.nome} pede demissão do ${club.curto}`, 'O treinador deixa o cargo.');
        return OK('Você deixou o clube.');
      }
      if (cmd.alvo === 'selecao' && nation) {
        desligar(w, coach, 'selecao');
        const ia = novoTreinador(w, nation.rep, nation.id);
        assumirTime(w, ia, 'selecao', nation.id);
        return OK('Você deixou a seleção.');
      }
      return ERRO('Nada a deixar.');
    }
    case 'tatica': {
      const alvo = cmd.alvo === 'clube' ? club : nation;
      if (!alvo) return ERRO('Sem time.');
      const t = cmd.tatica;
      if (!FORMACOES[t.formacao]) return ERRO('Formação inválida.');
      alvo.tatica = {
        ...t,
        mentalidade: clamp(t.mentalidade, 1, 5) as Tatica['mentalidade'],
        linha: clamp(t.linha, 1, 3) as Tatica['linha'],
        pressao: clamp(t.pressao, 1, 3) as Tatica['pressao'],
        ritmo: clamp(t.ritmo, 1, 3) as Tatica['ritmo'],
        largura: clamp(t.largura, 1, 3) as Tatica['largura'],
        passe: clamp(t.passe, 1, 3) as Tatica['passe'],
        papeis: FORMACOES[t.formacao].map((_, i) => t.papeis?.[i] ?? 'padrao'),
        posicoes: normalizarPosicoes(t.posicoes),
        posicoesSem: normalizarSemBola(t.posicoesSem),
      };
      if (!alvo.tatica.posicoes) delete alvo.tatica.posicoes;
      if (!alvo.tatica.posicoesSem) delete alvo.tatica.posicoesSem;
      return OK('Tática salva.');
    }
    case 'escalacao': {
      const alvo = cmd.alvo === 'clube' ? club : nation;
      if (!alvo) return ERRO('Sem time.');
      const e = cmd.escalacao;
      if (new Set(e.titulares).size !== e.titulares.length) return ERRO('Jogador repetido.');
      alvo.escalacao = { ...e, titulares: [...e.titulares], reservas: [...e.reservas].slice(0, 12) };
      return OK('Escalação salva.');
    }
    case 'convocacao': {
      if (!nation) return ERRO('Você não comanda uma seleção.');
      const lista = [...new Set(cmd.jogadores)].filter((id) => w.players[id] && w.players[id].nac === nation.id && !w.players[id].aposentado);
      if (lista.length > 26) return ERRO('Máximo de 26 convocados.');
      // remove convocação anterior não confirmada
      for (const id of nation.convocados) if (!lista.includes(id) && w.players[id]?.convocado === nation.id && !w.dataFifa) delete w.players[id].convocado;
      nation.convocados = lista;
      if (w.dataFifa) for (const id of lista) w.players[id].convocado = nation.id;
      return OK(`${lista.length} convocados.`);
    }
    case 'treino': {
      if (!club) return ERRO('Sem clube.');
      if (cmd.coletivo) club.treino = cmd.coletivo;
      if (cmd.individual) {
        const p = w.players[cmd.individual.jogador];
        if (!p || p.clube !== club.id) return ERRO('Jogador inválido.');
        if (cmd.individual.foco) p.treino = cmd.individual.foco;
        else delete p.treino;
      }
      return OK('Treino atualizado.');
    }
    case 'oferta': {
      if (!club) return ERRO('Sem clube.');
      const r = criarOferta(w, { ...cmd.oferta, de: club.id });
      return { ok: r.ok, msg: r.msg };
    }
    case 'responder_oferta': {
      const o = w.ofertas[cmd.oferta];
      if (!club || !o || o.para !== club.id) return ERRO('Proposta inválida.');
      return responderOfertaVendedor(w, cmd.oferta, cmd.acao, cmd.valor);
    }
    case 'resposta_contraproposta': {
      const o = w.ofertas[cmd.oferta];
      if (!club || !o || o.de !== club.id) return ERRO('Proposta inválida.');
      return responderContraproposta(w, cmd.oferta, cmd.aceitar);
    }
    case 'contrato': {
      const o = w.ofertas[cmd.oferta];
      if (!club || !o || o.de !== club.id) return ERRO('Proposta inválida.');
      return proporContrato(w, cmd.oferta, cmd.salario, cmd.luvas, cmd.anos);
    }
    case 'cancelar_oferta': {
      const o = w.ofertas[cmd.oferta];
      if (!club || !o || o.de !== club.id) return ERRO('Proposta inválida.');
      if (['concluida', 'agendada'].includes(o.status)) return ERRO('Negociação já fechada.');
      o.status = 'cancelada';
      return OK('Negociação cancelada.');
    }
    case 'renovar':
      if (!club) return ERRO('Sem clube.');
      return renovar(w, club.id, cmd.jogador, cmd.salario, cmd.anos, cmd.luvas);
    case 'rescindir':
      if (!club) return ERRO('Sem clube.');
      return rescindir(w, club.id, cmd.jogador);
    case 'listar': {
      const p = w.players[cmd.jogador];
      if (!club || !p || p.clube !== club.id) return ERRO('Jogador inválido.');
      if (cmd.lista) p.listado = cmd.lista;
      else delete p.listado;
      return OK('Lista atualizada.');
    }
    case 'exercer_opcao':
      if (!club) return ERRO('Sem clube.');
      return exercerOpcao(w, club.id, cmd.jogador);
    case 'promover':
      if (!club) return ERRO('Sem clube.');
      return promover(w, club, cmd.jogador) ? OK('Jogador promovido ao profissional.') : ERRO('Não foi possível promover.');
    case 'dispensar_base': {
      const p = w.players[cmd.jogador];
      if (!club || !p || p.clube !== club.id || !p.base) return ERRO('Jogador inválido.');
      dispensar(w, club, cmd.jogador);
      return OK('Jogador dispensado.');
    }
    case 'peneira': {
      if (!club) return ERRO('Sem clube.');
      const r = peneiraExtra(w, club);
      return { ok: r.ok, msg: r.msg };
    }
    case 'obra': {
      if (!club) return ERRO('Sem clube.');
      const e = iniciarObra(w, club, cmd.estrutura);
      return e ? ERRO(e) : OK('Obra iniciada.');
    }
    case 'ingresso':
      if (!club) return ERRO('Sem clube.');
      club.fin.ingresso = clamp(Math.round(cmd.valor), 5, 500);
      return OK('Preço do ingresso atualizado.');
    case 'preco_socio':
      if (!club) return ERRO('Sem clube.');
      club.fin.precoSocio = clamp(Math.round(cmd.valor), 5, 300);
      return OK('Mensalidade do sócio atualizada.');
    case 'olheiros':
      if (!club) return ERRO('Sem clube.');
      club.olheiros = [...new Set(cmd.regioes)].slice(0, Math.max(1, Math.ceil(club.est.scout / 3)));
      return OK('Rede de olheiros atualizada.');
    case 'observar': {
      if (!club) return ERRO('Sem clube.');
      const r = pedirObservacao(w, club, cmd.jogador);
      return r.ok ? OK(r.msg) : ERRO(r.msg);
    }
    case 'shortlist': {
      if (!club) return ERRO('Sem clube.');
      if (cmd.adicionar && !club.shortlist.includes(cmd.jogador)) club.shortlist.push(cmd.jogador);
      if (!cmd.adicionar) club.shortlist = club.shortlist.filter((x) => x !== cmd.jogador);
      club.shortlist = club.shortlist.slice(-40);
      return OK('Shortlist atualizada.');
    }
    case 'inscricao': {
      if (!club) return ERRO('Sem clube.');
      const comp = w.comps[cmd.comp];
      if (!comp?.continental) return ERRO('Competição sem inscrição.');
      const lista = [...new Set(cmd.jogadores)].filter((id) => w.players[id]?.clube === club.id).slice(0, 50);
      club.inscritos[cmd.comp] = lista;
      return OK(`${lista.length} inscritos.`);
    }
    case 'prelecao': {
      if (!club) return ERRO('Você não comanda um clube.');
      const r = prelecao(w, club, cmd.fixture, cmd.tom);
      return r.ok ? OK(r.msg) : ERRO(r.msg);
    }
    case 'conversa': {
      if (!club) return ERRO('Você não comanda um clube.');
      const r = conversa(w, club, cmd.jogador, cmd.conversa);
      return r.ok ? OK(r.msg) : ERRO(r.msg);
    }
    case 'entrevista':
    {
      const reacao = responderEntrevista(w, humano, cmd.id, cmd.opcao);
      return reacao ? OK(reacao) : ERRO('Entrevista inválida.');
    }
    case 'emprego':
      if (cmd.aceitar) return aceitarEmprego(w, humano, cmd.id) ? OK('Você aceitou a proposta!') : ERRO('Não foi possível aceitar.');
      return recusarEmprego(w, humano, cmd.id) ? OK('Proposta recusada.') : ERRO('Proposta inválida.');
    case 'saf': {
      if (!club || !club.propostaSAF) return ERRO('Sem proposta de SAF.');
      if (cmd.aceitar) converterSAF(w, club);
      club.propostaSAF = undefined;
      return OK(cmd.aceitar ? 'Clube convertido em SAF.' : 'Proposta recusada.');
    }
    case 'iniciar_partida':
    case 'partida':
      return OK();
    default:
      return ERRO('Comando desconhecido.');
  }
}

function assumir(w: WorldState, humano: string, nome: string, clube?: string, selecao?: string): ResultadoComando {
  if (clube && !w.clubs[clube]) return ERRO('Clube inexistente.');
  if (selecao && !w.nations[selecao]) return ERRO('Seleção inexistente.');
  if (clube && isClubHuman(w, clube) && w.coaches[w.clubs[clube].tecnico]?.humano !== humano) return ERRO('Clube já tem treinador humano.');
  if (selecao && isNationHuman(w, selecao) && w.coaches[w.nations[selecao].tecnico]?.humano !== humano) return ERRO('Seleção já tem treinador humano.');
  if (w.settings.modo === 'exclusivo' && clube && selecao) return ERRO('Modo exclusivo: escolha clube OU seleção.');
  if (w.clubs[clube ?? '']?.mercado && !w.clubs[clube ?? '']?.liga) return ERRO('Este clube estrangeiro não disputa uma liga jogável.');
  let h = w.humans[humano];
  if (!h || !w.coaches[h.coach]) {
    const coach = novoTreinador(w, clube ? Math.max(25, w.clubs[clube].rep - 15) : 50, 'BRA');
    coach.nome = nome.slice(0, 40) || 'Treinador';
    coach.humano = humano;
    if (h) {
      h.coach = coach.id;
      h.nome = coach.nome;
    } else {
      h = { id: humano, nome: coach.nome, coach: coach.id, ativo: true, pontos: 0, conquistas: [] };
      w.humans[humano] = h;
    }
  }
  h.ativo = true;
  const coach = w.coaches[h.coach];
  if (clube && coach.clube !== clube) {
    if (coach.clube) desligar(w, coach, 'clube');
    assumirTime(w, coach, 'clube', clube);
  }
  if (selecao && coach.selecao !== selecao) {
    if (coach.selecao) desligar(w, coach, 'selecao');
    assumirTime(w, coach, 'selecao', selecao);
  }
  conquista(w, humano, 'estreia', 'Estreia na casamata', 'Assumiu seu primeiro time.');
  return OK('Bem-vindo, professor!');
}

/** Jogador aposentado vira técnico: a carreira de atleta vira história e ele assume um clube do seu nível. */
function virarTecnico(w: WorldState, humano: string, clube: string): ResultadoComando {
  const h = w.humans[humano];
  const at = h?.atleta;
  if (!h || !at) return ERRO('Esta carreira não é de jogador.');
  if (!at.aposentado) return ERRO('Só quem já se aposentou pode virar técnico.');
  const c = w.clubs[clube];
  if (!c) return ERRO('Clube inexistente.');
  if (c.mercado && !c.liga) return ERRO('Este clube estrangeiro não disputa uma liga jogável.');
  if (isClubHuman(w, clube)) return ERRO('Clube já tem treinador humano.');
  const limite = repDeTecnicoEstreante(w, at);
  if (c.rep > limite) return ERRO(`${c.curto} ainda é grande demais para um técnico estreante com o seu nome. Escolha um clube de até ${limite} de reputação.`);
  const p = w.players[at.jogador];
  const resumo = { nome: p?.apelido ?? h.nome, jogos: p?.car?.j ?? 0, gols: p?.car?.g ?? 0, anos: Math.max(0, Math.floor((w.dia - at.inicio) / 365)) };
  delete h.atleta;
  h.exAtleta = resumo;
  const coach = novoTreinador(w, Math.max(25, limite - 14), 'BRA');
  coach.nome = (p?.nome ?? h.nome).slice(0, 40);
  coach.humano = humano;
  h.coach = coach.id;
  h.nome = coach.nome;
  const r = assumir(w, humano, coach.nome, clube);
  if (!r.ok) return r;
  noticia(w, 'carreira', `${resumo.nome} vira técnico do ${c.curto}`, `Depois de ${resumo.jogos} jogos e ${resumo.gols} gols como atleta, ${resumo.nome} começa a nova carreira à beira do campo.`, { times: [clube], humanos: [humano] });
  return OK(`Boa sorte na nova carreira, professor! Você é o técnico do ${c.curto}.`);
}

function removerHumano(w: WorldState, humano: string): ResultadoComando {
  const h = w.humans[humano];
  if (!h) return ERRO('Humano inexistente.');
  const coach = w.coaches[h.coach];
  if (coach.clube) {
    const cid = coach.clube;
    desligar(w, coach, 'clube');
    const ia = novoTreinador(w, w.clubs[cid].rep);
    assumirTime(w, ia, 'clube', cid);
  }
  if (coach.selecao) {
    const nid = coach.selecao;
    desligar(w, coach, 'selecao');
    const ia = novoTreinador(w, w.nations[nid].rep, nid);
    assumirTime(w, ia, 'selecao', nid);
  }
  h.ativo = false;
  return OK('Treinador removido da liga; a IA assume seus times.');
}

function adminJogador(w: WorldState, cmd: Extract<Comando, { tipo: 'admin_jogador' }>): ResultadoComando {
  const p = w.players[cmd.jogador];
  if (!p) return ERRO('Jogador inexistente.');
  const c = cmd.campos;
  if (c.nome) p.nome = c.nome.slice(0, 60);
  if (c.apelido) p.apelido = c.apelido.slice(0, 40);
  if (c.pos) p.pos = c.pos;
  if (c.nac && w.nations[c.nac]) p.nac = c.nac;
  if (c.a && c.a.length === p.a.length) p.a = c.a.map((x) => clamp(Math.round(x), 1, 99));
  if (c.pot) p.pot = clamp(Math.round(c.pot), 1, 99);
  if (c.salario !== undefined) p.contrato.salario = Math.max(0, Math.round(c.salario));
  if (c.clube !== undefined && c.clube !== p.clube) {
    const ant = p.clube ? w.clubs[p.clube] : undefined;
    if (ant) {
      ant.elenco = ant.elenco.filter((x) => x !== p.id);
      ant.baseIds = ant.baseIds.filter((x) => x !== p.id);
    }
    p.clube = c.clube && w.clubs[c.clube] ? c.clube : null;
    if (p.clube) w.clubs[p.clube].elenco.push(p.id);
  }
  p.valor = calcValor(p, w.dia);
  return OK('Jogador atualizado.');
}

function adminClube(w: WorldState, cmd: Extract<Comando, { tipo: 'admin_clube' }>): ResultadoComando {
  const c = w.clubs[cmd.clube];
  if (!c) return ERRO('Clube inexistente.');
  const f = cmd.campos;
  if (f.nome) c.nome = f.nome.slice(0, 60);
  if (f.curto) c.curto = f.curto.slice(0, 30);
  if (f.sigla) c.sigla = f.sigla.slice(0, 3).toUpperCase();
  if (f.rep !== undefined) c.rep = clamp(f.rep, 1, 99);
  if (f.caixa !== undefined) c.fin.caixa = Math.round(f.caixa);
  if (f.cores) c.cores = [f.cores[0], f.cores[1]];
  if (f.estadio) c.estadio.nome = f.estadio.slice(0, 60);
  if (f.capacidade) c.estadio.cap = clamp(Math.round(f.capacidade), 1000, 120000);
  return OK('Clube atualizado.');
}

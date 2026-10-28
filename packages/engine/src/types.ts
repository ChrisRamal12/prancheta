import type { Day } from './core/date';
import type { RngState } from './core/rng';
import type { EstJogo } from './match/types';

// ───────────────────────── Jogadores ─────────────────────────

export type Pos = 'GOL' | 'ZAG' | 'LD' | 'LE' | 'VOL' | 'MC' | 'MEI' | 'PD' | 'PE' | 'ATA';
export const POSICOES: Pos[] = ['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'];

export type Pe = 'D' | 'E' | 'A';
export type Categoria = 'S15' | 'S17' | 'S20';

/** Índices do vetor de atributos `a` (valores 1–99). */
export const A = {
  FIN: 0,
  CAB: 1,
  PAS: 2,
  CRU: 3,
  DRI: 4,
  CON: 5,
  DES: 6,
  MAR: 7,
  VIS: 8,
  DEC: 9,
  POS: 10,
  GAR: 11,
  LID: 12,
  CMP: 13,
  VEL: 14,
  RES: 15,
  FOR: 16,
  AGI: 17,
  REF: 18,
  MAO: 19,
  SAI: 20,
} as const;
export const ATTR_NOMES: string[] = [
  'Finalização', 'Cabeceio', 'Passe', 'Cruzamento', 'Drible', 'Técnica', 'Desarme', 'Marcação',
  'Visão', 'Decisão', 'Posicionamento', 'Garra', 'Liderança', 'Compostura',
  'Velocidade', 'Resistência', 'Força', 'Agilidade', 'Reflexos', 'Jogo de mãos', 'Saída do gol',
];
export const N_ATTR = 21;

export interface StatLinha {
  /** jogos */ j: number;
  /** gols */ g: number;
  /** assistências */ a: number;
  /** cartões amarelos */ ca: number;
  /** cartões vermelhos */ cv: number;
  /** soma das notas (média = nota / j) */ nota: number;
  /** minutos */ min: number;
  /** goleiros: gols sofridos e jogos sem sofrer gol (só quem jogou ≥ 45 min no gol) */ gs?: number;
  sg?: number;
}

/** Prêmio individual (fim de temporada ou de torneio). */
export interface Premio {
  ano: number;
  /** id do prêmio, ex.: 'bola_de_ouro', 'craque_BRA_A', 'artilheiro_BRA_A' */
  id: string;
  nome: string;
  jogador?: string;
  nomeJogador?: string;
  time?: string;
  /** valor que justificou (gols, média, etc.) */
  valor?: string;
}

export interface Contrato {
  /** salário mensal em R$ */ salario: number;
  /** fim do contrato */ fim: Day;
  /** multa rescisória (R$) */ multa: number;
  /** percentual de revenda pertencente a outro clube */ revenda?: { clube: string; pct: number };
  /** contrato estimado (sem fonte real) */ est?: boolean;
}

export interface Emprestimo {
  /** clube dono do jogador */ de: string;
  fim: Day;
  /** valor da opção de compra (R$), se houver */ opcao?: number;
  /** % do salário pago pelo clube que empresta */ salarioPctOrigem: number;
}

export interface Lesao {
  tipo: string;
  dias: number;
}

export interface Personalidade {
  prof: number; // profissionalismo 1-20
  amb: number; // ambição
  leal: number; // lealdade
  temp: number; // temperamento (alto = esquentado)
  pres: number; // lida com pressão
}

export interface Player {
  id: string;
  nome: string; // nome completo
  apelido: string; // nome de exibição
  nasc: Day;
  nac: string; // id da seleção (ex.: BRA)
  nac2?: string;
  pos: Pos;
  posSec: Pos[];
  pe: Pe;
  alt?: number;
  /** atributos (ver enum A) */
  a: number[];
  /** potencial oculto (overall máximo esperado no auge) */
  pot: number;
  pers: Personalidade;
  moral: number; // 0-100
  forma: number; // 0-100 (50 = normal)
  cond: number; // condição física 0-100
  ritmo: number; // ritmo de jogo 0-100
  lesao?: Lesao;
  /** suspensões restantes por competição (tipo) */
  susp: Record<string, number>;
  /** amarelos acumulados por competição */
  cart: Record<string, number>;
  clube: string | null;
  contrato: Contrato;
  emp?: Emprestimo;
  /** categoria de base (indefinido = profissional) */
  base?: Categoria;
  valor: number;
  /** estatísticas da temporada por competição (id da competição) */
  temp: Record<string, StatLinha>;
  /** carreira (no mundo do jogo) */
  car: { j: number; g: number; a: number; titulos: number };
  /** prêmios individuais conquistados */
  premios?: { ano: number; nome: string }[];
  /** seleção: jogos / gols */
  sel: { j: number; g: number };
  /** histórico resumido de clubes */
  hist: { ano: number; clube: string; j: number; g: number }[];
  /** treino individual */
  treino?: TreinoIndividual;
  listado?: 'venda' | 'emprestimo';
  /** vestiário: dia da última conversa com o técnico humano */
  conversa?: Day;
  /** vestiário: promessa de mais minutos (até `ate`, contando jogos a partir de `base` = car.j) */
  promessa?: { ate: Day; base: number };
  agente: string;
  /** jogador gerado (sem fonte real) */
  gerado?: boolean;
  wd?: string; // Wikidata QID
  asset: string;
  aposentado?: boolean;
  /** dias restantes a serviço da seleção */
  convocado?: string;
  /** contador de jogos sem atuar (insatisfação) */
  semJogar?: number;
  /** jogador quer sair */
  insatisfeito?: boolean;
  /** dia da última transferência */
  ultimaTransf?: Day;
  /** carreira de jogador: confiança do técnico no atleta humano (0-100; pesa na escalação da IA) */
  confTec?: number;
}

export type TreinoIndividual = 'finalizacao' | 'passe' | 'fisico' | 'defesa' | 'tecnica' | 'goleiro' | 'mental';
export type TreinoColetivo = 'equilibrado' | 'fisico' | 'tatico' | 'ataque' | 'defesa' | 'bola_parada' | 'recuperacao';

// ───────────────────────── Tática ─────────────────────────

export type Formacao = '4-4-2' | '4-3-3' | '4-2-3-1' | '3-5-2' | '5-3-2' | '4-1-4-1' | '3-4-3' | '4-5-1' | '4-4-2L';

export type Papel =
  | 'padrao'
  | 'goleiro_libero'
  | 'zagueiro_saida'
  | 'lateral_apoio'
  | 'lateral_defensivo'
  | 'volante_destruidor'
  | 'volante_armador'
  | 'box_to_box'
  | 'meia_armador'
  | 'meia_atacante'
  | 'ponta_aberto'
  | 'ponta_invertido'
  | 'centroavante_area'
  | 'falso_9'
  | 'pivo';

export interface Tatica {
  formacao: Formacao;
  /** 1 muito defensiva … 5 muito ofensiva */
  mentalidade: 1 | 2 | 3 | 4 | 5;
  /** linha defensiva 1 baixa … 3 alta */
  linha: 1 | 2 | 3;
  /** pressão 1 baixa … 3 alta */
  pressao: 1 | 2 | 3;
  /** ritmo 1 cadenciado … 3 acelerado */
  ritmo: 1 | 2 | 3;
  /** largura 1 fechado … 3 aberto */
  largura: 1 | 2 | 3;
  /** estilo de passe 1 curto … 3 direto */
  passe: 1 | 2 | 3;
  contraAtaque: boolean;
  /** bola parada ofensiva */
  bolaParada: 'area' | 'curta' | 'segundo_pau';
  /** marcação: 'zona' ou 'individual' (afeta desarme × posicionamento) */
  marcacao: 'zona' | 'individual';
  /** papéis por índice de posição da formação (0-10) */
  papeis: Papel[];
  /**
   * Posições livres (arrastadas no campinho, como no Football Manager): substituem as âncoras da formação.
   * A função de cada um (ZAG, VOL, MEI…) vem da zona do campo; o índice 0 é sempre o goleiro.
   */
  posicoes?: { pos: Pos; x: number; y: number }[];
  /** desenho sem a bola (onde cada vaga se posiciona para defender); a função continua a de `posicoes`/formação */
  posicoesSem?: { x: number; y: number }[];
  /** substituições automáticas (para humanos ausentes / H×H) */
  subsAuto: boolean;
}

export interface Escalacao {
  /** 11 ids na ordem das posições da formação */
  titulares: string[];
  reservas: string[];
  capitao?: string;
  penalti?: string;
  falta?: string;
  escanteio?: string;
}

// ───────────────────────── Clubes ─────────────────────────

export type Divisao = 'A' | 'B' | 'C' | 'D';

export interface Estrutura {
  ct: number; // 1-10 treino
  medico: number; // 1-10
  scout: number; // 1-10
  base: number; // 1-10
  estadio: number; // 1-10 conforto/receita
}
export type TipoEstrutura = keyof Estrutura;

export interface Obra {
  tipo: TipoEstrutura;
  fim: Day;
  custo: number;
}

export interface Lancamento {
  mes: string; // AAAA-MM
  rec: Record<string, number>;
  desp: Record<string, number>;
}

export interface Financas {
  caixa: number;
  divida: number;
  /** teto de folha mensal definido pela diretoria */
  orcSalarial: number;
  /** orçamento de transferências da temporada */
  orcTransf: number;
  /** verba de contratação separada pela diretoria no início da temporada (técnico humano; ver verbaTransferencias) */
  verbaBase?: number;
  /** gasto em compras na temporada (zera no planejamento) */
  gastoTransf?: number;
  /** vendas na temporada (metade volta para a verba) */
  vendasTransf?: number;
  socios: number;
  precoSocio: number;
  ingresso: number;
  /** acumulado do mês corrente */
  mes: Lancamento;
  hist: Lancamento[];
}

export interface Diretoria {
  confianca: number; // 0-100
  /** metas da temporada por competição */
  metas: { comp: string; meta: Meta; desc: string }[];
  paciencia: number; // 1-20
}

export type Meta = 'titulo' | 'final' | 'g4' | 'g6' | 'classificar' | 'meio' | 'evitar_queda' | 'acesso' | 'fase' | 'semi';

export interface Club {
  /** formação escolhida pela IA (reavaliada a cada 7 dias) */
  formacaoIA?: { f: Formacao; dia: Day };
  id: string;
  nome: string;
  curto: string;
  sigla: string;
  pais: string; // BRA, ARG...
  uf: string | null;
  cidade: string;
  cores: [string, string, string?];
  estadio: { nome: string; cap: number };
  /** torcida estimada (milhares) */
  torcida: number;
  rep: number; // 0-100
  divisao: Divisao | null;
  /** clube estrangeiro só de mercado */
  mercado?: boolean;
  /** clube estrangeiro que disputa copas continentais */
  continental?: boolean;
  /** liga estrangeira jogável (ex.: ENG1) */
  liga?: string;
  fin: Financas;
  est: Estrutura;
  obras: Obra[];
  saf: boolean;
  organizada: { forca: number; humor: number };
  rivais: string[];
  tecnico: string; // id do treinador
  tatica: Tatica;
  escalacao?: Escalacao;
  treino: TreinoColetivo;
  diretoria: Diretoria;
  /** inscritos em competições continentais (id da competição → jogadores) */
  inscritos: Record<string, string[]>;
  conquistas: { comp: string; nome: string; ano: number }[];
  asset: string;
  /** possui base (sub-20) */
  temBase: boolean;
  /** reputação base usada para metas e ranking CBF */
  rankingCBF: number;
  /** elenco profissional (cache, recalculado) */
  elenco: string[];
  /** jogadores da base */
  baseIds: string[];
  /** shortlist (humanos) */
  shortlist: string[];
  /** conhecimento de scouting por jogador (humanos) 0-100 */
  scoutInfo: Record<string, number>;
  /** regiões cobertas pelos olheiros */
  olheiros: string[];
  /** pedidos de observação em andamento (humanos): o relatório chega no dia `pronto` */
  observacoes?: { jogador: string; pronto: number; nivel: number }[];
  /** ano de fundação */
  fundacao?: number;
  ultimaPeneira?: number;
  /** proposta de investidor (SAF) pendente */
  propostaSAF?: { valor: number; prazo: number };
  /** vestiário: preleção feita por jogo (id do jogo → tom) */
  prelecoes?: Record<string, 'motivar' | 'tranquilizar' | 'cobrar'>;
}

// ───────────────────────── Seleções ─────────────────────────

export type Confed = 'CONMEBOL' | 'UEFA' | 'CAF' | 'AFC' | 'CONCACAF' | 'OFC';

export interface Nation {
  /** formação escolhida pela IA (reavaliada a cada 7 dias) */
  formacaoIA?: { f: Formacao; dia: Day };
  id: string; // código FIFA (BRA)
  nome: string;
  confed: Confed;
  pontos: number; // ranking FIFA (pontos SUM)
  cores: [string, string];
  rep: number;
  tecnico: string;
  tatica: Tatica;
  escalacao?: Escalacao;
  convocados: string[];
  asset: string;
  /** metas da federação */
  meta?: { comp: string; meta: Meta; desc: string };
  confianca: number;
  conquistas: { comp: string; nome: string; ano: number }[];
  /** ordem no ranking (calculada) */
  posRanking: number;
}

// ───────────────────────── Treinadores e humanos ─────────────────────────

export interface CoachSpell {
  tipo: 'clube' | 'selecao';
  time: string;
  inicio: Day;
  fim?: Day;
  j: number;
  v: number;
  e: number;
  d: number;
  titulos: string[];
}

export interface Coach {
  id: string;
  nome: string;
  nac: string;
  nasc: Day;
  rep: number; // 0-100
  humano?: string; // id do usuário
  clube?: string;
  selecao?: string;
  estilo: Formacao;
  mentalidade: 1 | 2 | 3 | 4 | 5;
  hist: CoachSpell[];
  conquistas: string[];
  /** relacionamentos 0-100 (humanos) */
  rel: { elenco: number; diretoria: number; torcida: number; imprensa: number };
  desempregadoDesde?: Day;
}

export interface Human {
  id: string; // id do usuário
  nome: string;
  coach: string;
  ativo: boolean;
  /** pontos do ranking de treinadores */
  pontos: number;
  conquistas: { id: string; nome: string; desc: string; dia: Day }[];
  /** carreira de jogador (beta): o humano é um atleta, não um treinador (coach fica vazio) */
  atleta?: CarreiraAtleta;
  /** quem se aposentou e virou técnico: resumo da carreira de jogador */
  exAtleta?: { nome: string; jogos: number; gols: number; anos: number };
}

/** Uma partida do atleta humano (relacionado para o jogo). */
export interface JogoAtleta {
  f: string;
  dia: Day;
  comp: string;
  time: string;
  adv: string;
  /** placar do ponto de vista do time do atleta, ex.: "2–1" */
  placar: string;
  resultado: 'V' | 'E' | 'D';
  titular: boolean;
  min: number;
  nota?: number;
  g: number;
  a: number;
  mvp?: boolean;
  /** quanto a confiança do técnico mudou com este jogo */
  conf?: number;
}

export interface CarreiraAtleta {
  jogador: string;
  inicio: Day;
  ovrInicial: number;
  /** intensidade do treino: 1 leve, 2 normal, 3 forte */
  intensidade: 1 | 2 | 3;
  ultimaConversa?: Day;
  /** proposta de renovação do clube, aguardando resposta */
  renovacao?: { clube: string; salario: number; anos: number; luvas: number; prazo: Day; pediuMais?: boolean };
  /** últimas partidas (mais recente no fim) */
  jogos: JogoAtleta[];
  /** marcos já anunciados (estreia, primeiro gol…) */
  marcos: string[];
  /** seleção que convocou na última data FIFA (para avisar só na convocação nova) */
  convocadoPor?: string;
  aposentado?: boolean;
  /** modo raiz: começou num clube aleatório da Série D com overall 49 */
  raiz?: boolean;
  /** vida fora de campo (saves antigos do beta não têm: ver atleta-vida) */
  saldo?: number;
  fama?: number;
  bens?: string[];
  staff?: string[];
  patrocinios?: { id: string; marca: string; valorMes: number; fim: Day }[];
  /** extrato mensal (mais recente no fim) */
  extrato?: { mes: string; salario: number; patrocinio: number; gastos: number; extras: number; saldo: number }[];
  /** entradas e saídas avulsas do mês corrente (compras, cachês, escolhas) */
  extrasMes?: number;
  /** escolha pendente (dilema da vida de jogador) */
  evento?: EventoAtleta;
  /** metas da temporada passadas pelo técnico */
  metas?: { ano: number; lista: { tipo: 'jogos' | 'gols' | 'assist' | 'sg' | 'nota'; alvo: number; premio: number; cumprida?: boolean }[] };
  /** overall mês a mês (gráfico de evolução) */
  historicoOvr?: { dia: Day; ovr: number }[];
  ultimoEvento?: Day;
  /** quantas decisões de lance o jogo pede ao vivo: 1 normal, 2 ativo, 3 intenso */
  atividade?: 1 | 2 | 3;
}

export interface EventoAtleta {
  id: string;
  titulo: string;
  texto: string;
  opcoes: { texto: string; dica?: string }[];
  prazo: Day;
  /** valores sorteados quando o evento apareceu (cachê, patrocínio, investimento) */
  dados?: Record<string, number | string>;
}

// ───────────────────────── Competições ─────────────────────────

export interface Tie {
  id: string;
  a: string; // melhor campanha / mando no jogo de volta
  b: string;
  jogos: string[]; // fixture ids
  vencedor?: string;
  perdedor?: string;
}

export interface Group {
  nome: string;
  times: string[];
}

export interface StandingRow {
  time: string;
  j: number;
  v: number;
  e: number;
  d: number;
  gp: number;
  gc: number;
  pts: number;
  cv: number;
  ca: number;
}

export type StageTipo = 'pontos' | 'grupos' | 'mata';
export type Pareamento = 'sorteio' | 'potes' | 'chave' | 'ranking' | 'cruzado' | 'fixo';
export type Distribuicao = 'serpentina' | 'sorteio' | 'potes' | 'regional' | 'fixa';

/** De onde vêm os participantes de uma fase. */
export interface FonteFase {
  fase: number;
  /** classificados = regra padrão da fase de origem; posicao = posições em cada grupo (ou na tabela) */
  tipo: 'classificados' | 'vencedores' | 'perdedores' | 'posicao';
  pos?: number[];
}

export interface Stage {
  nome: string;
  tipo: StageTipo;
  /** datas de cada rodada (pontos/grupos) ou de cada jogo (mata: [ida, volta] ou [único]) */
  datas: Day[];
  turnos: 1 | 2;
  /** pontos/grupos: número de rodadas a jogar (parcial); padrão = completo */
  rodadas?: number;
  /** cada time enfrenta o grupo par (A×B, C×D) */
  cruzado?: boolean;
  nGrupos?: number;
  grupos: Group[];
  distribuicao?: Distribuicao;
  /** mata-mata */
  ties: Tie[];
  idaVolta: boolean;
  prorrogacao: boolean;
  /** jogo em campo neutro (finais únicas, Copa do Mundo) */
  neutro: boolean;
  /** jogo único: quem manda ('melhor' padrão) */
  mandoUnico?: 'melhor' | 'pior';
  pareamento: Pareamento;
  /** quantos times esperados na fase */
  esperados: number;
  participantes: string[];
  /** fontes internas (padrão: classificados da fase anterior) */
  fontes?: FonteFase[];
  /** pontos/grupos: classificados por grupo (top N) */
  classificam?: number;
  melhoresTerceiros?: number;
  /** pontos: seleção de posições específicas (ex.: 3º a 6º) em vez do top N */
  faixa?: [number, number];
  gerada: boolean;
  concluida: boolean;
  /** empate no agregado: avança o melhor colocado (sem pênaltis) */
  vantagemMelhor?: boolean;
  /** potes ordenados por força antes do pareamento */
  potesPorForca?: boolean;
  /** datas por grupo (Copa do Mundo: grupos jogam em dias diferentes) */
  datasPorGrupo?: Day[][];
  /** ordem de saída (classificados, do melhor para o pior / ordem de chave) */
  saida?: string[];
  /** ids das partidas da fase */
  jogos: string[];
}

export interface Competition {
  id: string;
  tipo: string; // código (BRA_A, EST_SP, CDB, LIB, WC...)
  nome: string;
  curto: string;
  ano: number;
  selecoes: boolean;
  base: boolean;
  /** competição continental (requer inscrição) */
  continental: boolean;
  fases: Stage[];
  faseAtual: number;
  campeao?: string;
  vice?: string;
  encerrada: boolean;
  /** pesos/premiação */
  premio: { participacao: number; porFase: number[]; campeao: number; vice: number };
  /** prioridade em conflitos de data (maior = joga) */
  prioridade: number;
  /** importância 1-5 (rotação de elenco, peso de carreira) */
  importancia: number;
  /** classificação final (para ligas) */
  classificacaoFinal?: string[];
  /** artilharia: jogador → gols */
  artilharia: Record<string, number>;
  /** saídas para outras competições: perdedores/colocados → destino */
  destinos?: { fase: number; tipo: 'perdedores' | 'vencedores' | 'posicao'; pos?: number; comp: string; faseDestino: number }[];
  /** ids de competições de onde vêm entradas desta */
  dependencias?: string[];
  /** extras: estaduais (uf), divisão */
  uf?: string;
  divisao?: Divisao;
  meta?: Record<string, unknown>;
}

export interface MatchResult {
  gc: number;
  gf: number;
  /** pênaltis */
  pc?: number;
  pf?: number;
  prorrogacao?: boolean;
  publico: number;
  renda: number;
  gols: { min: number; time: 0 | 1; jogador: string; assist?: string; penalti?: boolean; contra?: boolean }[];
  cartoes: { min: number; time: 0 | 1; jogador: string; vermelho: boolean }[];
  lesoes: { min: number; time: 0 | 1; jogador: string }[];
  stats: MatchStats;
  notas: Record<string, number>;
  /** números de cada jogador (só nas partidas com humano, para a ficha pós-jogo) */
  estat?: Record<string, EstJogo & { t: 0 | 1; pos: Pos }>;
  /** melhor em campo */
  mvp?: string;
}

export interface MatchStats {
  posse: [number, number];
  chutes: [number, number];
  noAlvo: [number, number];
  xg: [number, number];
  passes: [number, number];
  passesCertos: [number, number];
  desarmes: [number, number];
  faltas: [number, number];
  escanteios: [number, number];
  impedimentos: [number, number];
  defesas: [number, number];
}

export interface Fixture {
  id: string;
  comp: string;
  fase: number;
  grupo?: number;
  rodada: number;
  dia: Day;
  casa: string;
  fora: string;
  neutro?: boolean;
  tie?: string;
  /** 1 = ida, 2 = volta */
  jogo?: 1 | 2;
  /** decisão por pênaltis/prorrogação se empatar (jogo único eliminatório ou volta) */
  decisivo?: boolean;
  res?: MatchResult;
  adiado?: number;
  /** descanso mínimo aceito para este jogo (2 só quando não coube com 3 antes do fim da temporada) */
  folga?: number;
  /** partida guardada para replay (envolve humano) */
  replay?: MatchReplayInfo;
  /** clássico */
  classico?: boolean;
}

export interface MatchReplayInfo {
  input: unknown; // MatchInput serializado
  comandos: unknown[];
}

// ───────────────────────── Mercado ─────────────────────────

export type TipoOferta = 'compra' | 'emprestimo' | 'troca' | 'multa';
export type StatusOferta =
  | 'pendente'
  | 'contraproposta'
  | 'aceita_clube'
  | 'negociando'
  | 'concluida'
  | 'recusada'
  | 'recusada_jogador'
  | 'expirada'
  | 'cancelada'
  | 'agendada'
  /** livre disputado por mais de um técnico humano: fecha no dia seguinte e o maior pacote leva */
  | 'leilao';

export interface Oferta {
  id: string;
  jogador: string;
  de: string; // clube comprador
  para: string | null; // clube vendedor (null = livre)
  tipo: TipoOferta;
  valor: number;
  /** % de revenda que o vendedor mantém */
  revendaPct?: number;
  opcaoCompra?: number;
  salarioPctOrigem?: number;
  duracaoEmp?: number; // meses
  trocaJogador?: string;
  /** termos pessoais */
  salario?: number;
  luvas?: number;
  anos?: number;
  status: StatusOferta;
  contra?: { valor: number; revendaPct?: number };
  /** exigências do jogador */
  exigencia?: { salario: number; luvas: number; anos: number };
  criada: Day;
  prazo: Day;
  msg?: string;
  tentativas?: number;
  /** a oferta envolve humano (aguarda comando) */
  aguardaHumano?: 'vendedor' | 'comprador' | 'jogador';
  /** leilão de livre: dia em que fecha */
  fechaEm?: Day;
  leiloado?: boolean;
}

export interface Transferencia {
  dia: Day;
  jogador: string;
  nome: string;
  de: string | null;
  para: string;
  valor: number;
  tipo: TipoOferta | 'livre' | 'retorno' | 'base';
}

// ───────────────────────── Notícias e caixa de entrada ─────────────────────────

export type TipoNoticia = 'resultado' | 'mercado' | 'lesao' | 'carreira' | 'selecao' | 'titulo' | 'torcida' | 'diretoria' | 'base' | 'geral' | 'imprensa' | 'polemica';

export interface Noticia {
  id: string;
  dia: Day;
  tipo: TipoNoticia;
  titulo: string;
  texto: string;
  /** relevante para estes times/humanos */
  times?: string[];
  humanos?: string[];
  /** jogador em destaque (a foto vai na manchete do jornal) */
  jogador?: string;
  /** pauta do jornal que gerou a notícia (para não repetir a mesma piada em seguida) */
  pauta?: string;
}

export interface EfeitoEntrevista {
  elenco: number;
  torcida: number;
  diretoria: number;
  imprensa: number;
  rep: number;
}

export interface OpcaoEntrevista {
  texto: string;
  efeito: EfeitoEntrevista;
  /** como a sala/o vestiário reagiu (aparece depois de responder) */
  reacao?: string;
  /** resposta que vira manchete no jornal */
  manchete?: string;
  /** moral do jogador citado na pergunta */
  jogador?: number;
}

export interface Entrevista {
  id: string;
  humano: string;
  dia: Day;
  pergunta: string;
  opcoes: OpcaoEntrevista[];
  respondida?: number;
  /** perguntas da mesma coletiva (2 ou 3, em sequência) */
  coletiva?: string;
  /** assunto: resultado, arbitragem, jogador, diretoria… */
  tema?: string;
  /** jogador citado (a resposta mexe na moral dele) */
  jogador?: string;
  /** posição na coletiva (1, 2, 3) e total */
  ordem?: [number, number];
}

export interface OfertaEmprego {
  id: string;
  humano: string;
  tipo: 'clube' | 'selecao';
  time: string;
  dia: Day;
  prazo: Day;
  salario: number;
  status: 'pendente' | 'aceita' | 'recusada' | 'expirada';
}

// ───────────────────────── Histórico ─────────────────────────

export interface TemporadaHist {
  ano: number;
  campeoes: { comp: string; nome: string; campeao: string; vice?: string }[];
  artilheiros: { comp: string; jogador: string; nome: string; time: string; gols: number }[];
  bolaDeOuro?: { jogador: string; nome: string; time: string };
  tecnicoDoAno?: string;
  /** prêmios individuais da temporada (Bola de Ouro, craque, artilheiro, garçom, luva, revelação, seleção do campeonato) */
  premios?: Premio[];
}

export interface Historico {
  temporadas: TemporadaHist[];
  /** artilheiros de todos os tempos (no mundo do jogo) */
  artilheirosTodos: Record<string, { nome: string; gols: number; ultimoTime: string }>;
  hallDaFama: { jogador: string; nome: string; motivo: string; ano: number }[];
  transferenciasRecorde: Transferencia[];
  /** classificados para Copas futuras (ano → seleções) */
  classificadosCopa: Record<string, string[]>;
  /** campeões por tipo de competição: tipo → [{ano, time}] */
  titulos: Record<string, { ano: number; time: string; vice?: string }[]>;
}

// ───────────────────────── Configuração e mundo ─────────────────────────

export interface WorldSettings {
  /** acumula clube + seleção ou exclusivo */
  modo: 'acumula' | 'exclusivo';
  /** dias máximos por turno */
  maxDiasTurno: number;
  dificuldade: 1 | 2 | 3;
  /** demissão de humanos habilitada */
  demissoes: boolean;
}

export interface WorldState {
  versao: number;
  seed: number;
  dia: Day;
  ano: number;
  turno: number;
  rng: RngState;
  settings: WorldSettings;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  nations: Record<string, Nation>;
  coaches: Record<string, Coach>;
  humans: Record<string, Human>;
  comps: Record<string, Competition>;
  fixtures: Record<string, Fixture>;
  /** dia → ids de partidas */
  agenda: Record<string, string[]>;
  ofertas: Record<string, Oferta>;
  transferencias: Transferencia[];
  noticias: Noticia[];
  entrevistas: Entrevista[];
  empregos: OfertaEmprego[];
  historico: Historico;
  /** janelas de transferência abertas */
  janelaAberta: boolean;
  /** período de data FIFA ativo */
  dataFifa?: { inicio: Day; fim: Day; copa?: boolean };
  /** contadores para ids */
  seq: Record<string, number>;
  /** média de overall do top-300 no início do mundo (referência para estabilidade de longo prazo) */
  refTop?: number;
  /** metadados dos dados de origem */
  fonte: { coletadoEm: string; versaoDados: string };
  /** chaves de calendário de marcos (dia → lista) */
  marcos: Record<string, string[]>;
  /** participantes da temporada corrente/próxima */
  participantes: Participantes;
  estaduais: EstadualDef[];
  /** ligas estrangeiras jogáveis (mundos antigos não têm) */
  ligas?: LigaDef[];
  /** grupos da Copa do Mundo 2026 (dados reais) e sedes futuras */
  copa2026?: string[][];
  /** agentes (empresários) */
  agentes: Record<string, { id: string; nome: string; ganancia: number }>;
}

export type Team = { tipo: 'clube'; club: Club } | { tipo: 'selecao'; nation: Nation };

// ───────────────────────── Participantes da temporada ─────────────────────────

export interface FormatoEstadualDef {
  tipo: 'liga' | 'grupos';
  turnos?: 1 | 2;
  rodadas?: number;
  nGrupos?: number;
  cruzado?: boolean;
  classificam: number;
  mata: { nome: string; idaVolta: boolean }[];
}

/** Liga estrangeira jogável (temporada no ano civil, como as sul-americanas). */
export interface LigaDef {
  id: string;
  pais: string;
  nome: string;
  curto: string;
  nivel: number;
  times: string[];
}

export interface EstadualDef {
  uf: string;
  nome: string;
  formato: FormatoEstadualDef;
  times: string[];
  premio: number;
  /** vagas na Copa do Brasil e Série D para o estado */
  vagasCdb: number;
  vagasD: number;
}

export interface Participantes {
  ano: number;
  serieA: string[];
  serieB: string[];
  serieC: string[];
  serieD: string[];
  cdb: { r1: string[]; r2: string[]; r3: string[]; r5: string[] };
  lib: { e1: string[]; e2: string[]; grupos: string[] };
  sul: { primeira: string[]; grupos: string[] };
  ne: string[];
  sulse: string[];
  norte: string[];
  co: string[];
  copinha: string[];
  sub20: string[];
  supercopa: [string, string] | null;
  recopa: [string, string] | null;
}

import type { Escalacao, MatchResult, Pos, Tatica } from '../types';

/** Snapshot de um jogador para a partida (independente do estado do mundo). */
export interface MatchPlayer {
  id: string;
  nome: string;
  num: number;
  pos: Pos;
  posSec: Pos[];
  a: number[];
  cond: number;
  moral: number;
  forma: number;
  temp: number; // temperamento 1-20
  pres: number; // pressão 1-20
  gk: boolean;
  /** idade no dia do jogo (veteranos cansam mais rápido) */
  idade?: number;
}

export interface TeamSheet {
  id: string;
  nome: string;
  sigla: string;
  cores: [string, string];
  tatica: Tatica;
  escalacao: Escalacao;
  jogadores: Record<string, MatchPlayer>;
  /** controle: IA faz substituições? */
  ia: boolean;
  /** força de vínculo/entrosamento 0-1 (seleções e elencos novos) */
  entrosamento: number;
}

export interface MatchContext {
  seed: string;
  neutro: boolean;
  /** precisa de vencedor (prorrogação/pênaltis) */
  decisivo: boolean;
  prorrogacao: boolean;
  /** placar agregado do jogo de ida (casa do jogo atual, fora do jogo atual) */
  agregado?: [number, number];
  /** fator de mando (0 = neutro) */
  mando: number;
  classico: boolean;
  /** número máximo de substituições */
  maxSubs: number;
  /** guardar eventos para visualização */
  eventos: boolean;
  /** carreira de jogador: id do atleta humano em campo (momentos de decisão) */
  atleta?: string;
  /** carreira de jogador: limite de momentos de decisão por jogo e intervalo mínimo entre eles, em segundos de jogo (padrão 9 e 300) */
  momentos?: { max: number; intervalo: number };
}

export interface MatchInput {
  casa: TeamSheet;
  fora: TeamSheet;
  ctx: MatchContext;
}

export type EventKind =
  | 'inicio'
  | 'intervalo'
  | 'reinicio'
  | 'fim'
  | 'passe'
  | 'passe_longo'
  | 'conducao'
  | 'drible'
  | 'drible_falha'
  | 'desarme'
  | 'interceptacao'
  | 'cruzamento'
  | 'chute'
  | 'defesa'
  | 'gol'
  | 'fora'
  | 'bloqueio'
  | 'falta'
  | 'amarelo'
  | 'vermelho'
  | 'escanteio'
  | 'tiro_meta'
  | 'lateral'
  | 'impedimento'
  | 'penalti'
  | 'substituicao'
  | 'lesao'
  | 'tatica'
  | 'prorrogacao'
  | 'disputa_penaltis'
  | 'penalti_disputa'
  | 'saida_bola'
  | 'afastamento';

export interface MatchEvent {
  /** segundo de jogo (contínuo, inclui acréscimos) */
  t: number;
  /** minuto exibido */
  min: number;
  k: EventKind;
  /** time (0 casa, 1 fora) */
  tm: 0 | 1;
  /** jogador (id) */
  p?: string;
  /** alvo/recebedor (id) */
  r?: string;
  /** posição da bola no início (coords absolutas: x 0-105 casa→fora, y 0-68) */
  x: number;
  y: number;
  /** posição final da bola */
  x2?: number;
  y2?: number;
  /** extra (xG, resultado do pênalti, etc.) */
  v?: number;
  txt?: string;
}

/** Escolha do atleta humano num momento de decisão ('auto' = deixa o lance seguir como a IA faria). */
export type AcaoAtleta = 'chutar' | 'passar' | 'lancar' | 'driblar' | 'conduzir' | 'cruzar' | 'canto_esq' | 'meio' | 'canto_dir' | 'auto';

/** Momento de decisão do atleta (a partida ao vivo espera a escolha). */
export interface MomentoAtleta {
  minuto: number;
  zona: 'ataque' | 'meio' | 'defesa' | 'penalti';
  opcoes: Exclude<AcaoAtleta, 'auto'>[];
  /** marcador por perto (0 livre … 1 colado) */
  pressao: number;
}

/** Avaliação de uma opção num momento de decisão. */
export interface OpcaoAvaliada {
  acao: Exclude<AcaoAtleta, 'auto'>;
  /** chance de a ação dar certo (0-1); no chute, chance de gol */
  chance: number;
  /** valor esperado em "gols esperados" (pode ser negativo quando perder a bola custa caro) */
  valor: number;
}

/** Registro de uma decisão do atleta: se foi boa e o que ela causou. */
export interface LanceAtleta {
  minuto: number;
  acao: AcaoAtleta;
  zona: MomentoAtleta['zona'];
  opcoes: OpcaoAvaliada[];
  melhor: Exclude<AcaoAtleta, 'auto'> | null;
  avaliacao: 'otima' | 'boa' | 'arriscada' | 'ruim' | 'neutra';
  /** explicação curta da avaliação */
  motivo: string;
  /** desfecho da jogada */
  resultado?: string;
  efeito?: 'gol' | 'chance' | 'positivo' | 'neutro' | 'perda';
  /** variação da nota do atleta durante a jogada */
  deltaNota?: number;
  encerrado: boolean;
}

export type MatchCommand =
  | { tipo: 'sub'; time: 0 | 1; sai: string; entra: string }
  | { tipo: 'decisao'; time: 0 | 1; acao: AcaoAtleta }
  | { tipo: 'tatica'; time: 0 | 1; tatica: Partial<Tatica> }
  | { tipo: 'troca_posicao'; time: 0 | 1; a: string; b: string };

/** Comando registrado com o passo do simulador em que deve ser aplicado. */
export interface TimedCommand {
  passo: number;
  cmd: MatchCommand;
}

export interface MatchOutput {
  res: MatchResult;
  eventos: MatchEvent[];
  /** minutos jogados por jogador */
  minutos: Record<string, number>;
  /** condição final por jogador */
  condFinal: Record<string, number>;
  /** quem jogou de cada time */
  participantes: [string[], string[]];
  /** quem foi expulso */
  expulsos: string[];
}

/** Números do jogador na partida (base da nota, no estilo Sofascore). */
export interface EstJogo {
  /** gols, assistências, chutes, chutes no alvo */
  g: number;
  a: number;
  ch: number;
  ca: number;
  /** passes certos, errados, longos certos */
  pc: number;
  pe: number;
  pl: number;
  /** divididas ganhas (dribles + desarmes) e perdidas */
  dg: number;
  dp: number;
  /** interceptações, bloqueios, afastamentos/saídas */
  int: number;
  bl: number;
  af: number;
  /** goleiro: defesas e xG defendido; pênalti defendido */
  dfs: number;
  dfx: number;
  dpen: number;
  /** faltas cometidas, pênalti perdido, gols sofridos com ele em campo */
  ft: number;
  pp: number;
  gs: number;
}

// Núcleo da função `leilao`: carrega a sala, aplica a ação com o relógio do servidor, grava e devolve o estado.
// Não depende do Deno nem do Supabase (o armazenamento e o aviso em tempo real vêm de fora): roda igual na
// função publicada, num servidor local de teste e nos testes.
// motor.js é gerado a partir de packages/engine (npm run build:funcao-leilao).
import * as M from './motor.js';

export interface Linha {
  estado: unknown;
  versao: number;
}

export interface Armazem {
  ler(codigo: string): Promise<Linha | null>;
  /** grava só se a versão ainda for esta (outra chamada pode ter gravado antes) */
  gravar(codigo: string, estado: unknown, versao: number): Promise<boolean>;
  /** false se o código já existe */
  criar(codigo: string, estado: unknown): Promise<boolean>;
  /** salas públicas que ainda não começaram e deram sinal há pouco (mais recentes primeiro) */
  publicas(): Promise<{ codigo: string; estado: unknown }[]>;
}

export interface Pedido {
  codigo?: string;
  id?: string;
  token?: string;
  acao?: { t?: string; [k: string]: unknown };
}

export interface Resposta {
  status: number;
  corpo: Record<string, unknown>;
}

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const valido = (x: unknown, max = 64): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;
const semSinais = (s: object) => JSON.stringify({ ...s, visto: null });

function novoCodigo(): string {
  const a = new Uint32Array(5);
  crypto.getRandomValues(a);
  return [...a].map((x) => LETRAS[x % LETRAS.length]).join('');
}

/**
 * `avisar` empurra o estado público para os aparelhos (Realtime). Sem ele, os aparelhos recebem o estado
 * na resposta do sinal que mandam a cada segundo.
 */
export async function tratar(
  p: Pedido,
  armazem: Armazem,
  relogio: () => number,
  avisar?: (codigo: string, publico: unknown) => Promise<void>,
  /** termina uma tarefa depois de responder (EdgeRuntime.waitUntil); sem ele, espera antes de responder */
  depois?: (tarefa: Promise<unknown>) => void,
): Promise<Resposta> {
  const { id, token, acao } = p;
  if (!valido(id) || !valido(token) || !acao || typeof acao.t !== 'string') return { status: 400, corpo: { erro: 'Pedido inválido.' } };

  // lista de salas abertas (públicas): o que dá para ver sem entrar
  if (acao.t === 'listar') {
    const agora = relogio();
    const salas = (await armazem.publicas())
      .map((l) => M.resumoSala(l.estado as M.SalaLeilao, agora))
      .filter((x): x is M.SalaAberta => !!x)
      .slice(0, 20);
    return { status: 200, corpo: { erro: null, salas } };
  }

  if (acao.t === 'criar') {
    for (let i = 0; i < 6; i++) {
      const codigo = novoCodigo();
      const agora = relogio();
      const sala = M.novaSala(codigo, { id, nome: String(acao.nome ?? ''), token }, agora, `${codigo}:${agora}`, acao.publica === true);
      if (await armazem.criar(codigo, sala)) return { status: 200, corpo: { erro: null, publico: M.publico(sala, agora), privado: {} } };
    }
    return { status: 500, corpo: { erro: 'Não foi possível criar a sala. Tente de novo.' } };
  }

  const codigo = String(p.codigo ?? '').toUpperCase();
  if (!/^[A-Z2-9]{5}$/.test(codigo)) return { status: 400, corpo: { erro: 'Código de sala inválido.' } };
  for (let tentativa = 0; tentativa < 12; tentativa++) {
    // conflito de versão: espera um pouco (com sorteio, para os aparelhos não baterem juntos de novo)
    if (tentativa > 0) await new Promise((r) => setTimeout(r, 15 + Math.random() * 35 * tentativa));
    const linha = await armazem.ler(codigo);
    if (!linha) return { status: 404, corpo: { erro: 'Sala não encontrada.' } };
    const s = linha.estado as M.SalaLeilao;
    const antes = JSON.stringify(s);
    const antesSemSinais = semSinais(s);
    const agora = relogio();
    // a ação vem da rede: aplicarAcao confere cada campo antes de usar
    const erro = acao.t === 'rodada' ? null : M.aplicarAcao(s, id, token, acao as M.AcaoSala, agora);
    M.avancarTempo(s, agora);
    if (JSON.stringify(s) !== antes) {
      if (!(await armazem.gravar(codigo, s, linha.versao))) continue; // alguém gravou antes: refaz em cima do novo estado
      // o aviso em tempo real não segura a resposta (quem deu o lance não espera os outros serem avisados)
      if (avisar && semSinais(s) !== antesSemSinais) {
        const aviso = avisar(codigo, M.publico(s, agora)).catch(() => {});
        if (depois) depois(aviso);
        else await aviso;
      }
    }
    const dentro = M.autenticar(s, id, token);
    return {
      status: 200,
      corpo: {
        erro,
        publico: M.publico(s, agora),
        privado: dentro ? M.privado(s, id) : {},
        ...(acao.t === 'rodada' && dentro ? { rodada: M.inputsDaRodada(s) } : {}),
      },
    };
  }
  return { status: 409, corpo: { erro: 'Muita gente mexendo ao mesmo tempo. Tente de novo.' } };
}

/** Armazenamento em memória (testes e servidor local). */
export function armazemMemoria(): Armazem {
  const m = new Map<string, { estado: string; versao: number }>();
  return {
    async ler(c) {
      const l = m.get(c);
      return l ? { estado: JSON.parse(l.estado), versao: l.versao } : null;
    },
    async gravar(c, estado, versao) {
      const l = m.get(c);
      if (!l || l.versao !== versao) return false;
      m.set(c, { estado: JSON.stringify(estado), versao: versao + 1 });
      return true;
    },
    async criar(c, estado) {
      if (m.has(c)) return false;
      m.set(c, { estado: JSON.stringify(estado), versao: 0 });
      return true;
    },
    async publicas() {
      return [...m.entries()].map(([codigo, l]) => ({ codigo, estado: JSON.parse(l.estado) as unknown })).filter((x) => (x.estado as M.SalaLeilao).cfg?.publica === true);
    },
  };
}

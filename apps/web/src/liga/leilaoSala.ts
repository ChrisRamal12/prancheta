import { aplicarAcao, avancarTempo, autenticar, inputsDaRodada, novaSala, privado, publico, type AcaoSala, type MatchInput, type PrivadoSala, type PublicoSala, type SalaAberta, type SalaLeilao } from '@prancheta/engine';

/**
 * Conexão com a sala do leilão. Online: a função `leilao` do Supabase guarda a sala e aplica as regras com o
 * relógio do servidor (nenhum aparelho conduz). Treino: a mesma regra roda no próprio aparelho, sem internet.
 */
export interface RespostaSala {
  erro: string | null;
  publico: PublicoSala;
  privado: PrivadoSala;
  rodada?: { jogo: string; input: MatchInput }[];
}

export type AcaoCliente = AcaoSala | { t: 'rodada' };

export interface ConexaoSala {
  codigo: string;
  chamar(acao: AcaoCliente): Promise<RespostaSala>;
  /** estado empurrado pelo servidor (Realtime) entre um sinal e outro */
  aoMudar(cb: (p: PublicoSala) => void): void;
  sair(): Promise<void>;
}

const URL_SB = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const CHAVE = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
/** VITE_LEILAO_URL: servidor de teste local (e2e); sem ele, a função do Supabase */
const URL_LOCAL = import.meta.env.VITE_LEILAO_URL as string | undefined;
const URL_FUNCAO = URL_LOCAL ?? (URL_SB ? `${URL_SB}/functions/v1/leilao` : undefined);

export const leilaoOnline = !!URL_FUNCAO && (!!URL_LOCAL || !!CHAVE);

/** Falha de rede de verdade (sem internet ou sem resposta); conflito no servidor é outro erro. */
export class ErroRede extends Error {}

/** sem resposta nesse tempo, desiste (o próximo sinal tenta de novo) em vez de deixar a chamada pendurada */
const TEMPO_LIMITE_MS = 10_000;

async function enviar(corpo: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!URL_FUNCAO) throw new Error('O leilão online precisa do servidor do jogo, que não está configurado nesta versão.');
  const sinal = (corpo.acao as { t?: string } | undefined)?.t === 'sinal';
  // conflito (muita gente mexendo ao mesmo tempo): tenta de novo algumas vezes antes de mostrar erro
  for (let tentativa = 0; ; tentativa++) {
    const ctl = new AbortController();
    const limite = setTimeout(() => ctl.abort(), TEMPO_LIMITE_MS);
    let r: Response;
    try {
      r = await fetch(URL_FUNCAO, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(CHAVE && !URL_LOCAL ? { apikey: CHAVE, Authorization: `Bearer ${CHAVE}` } : {}) },
        body: JSON.stringify(corpo),
        signal: ctl.signal,
      });
    } catch {
      throw new ErroRede('Sem conexão com o servidor do leilão. Verifique a internet.');
    } finally {
      clearTimeout(limite);
    }
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown> & { erro?: string };
    if (r.status === 409 && !sinal && tentativa < 3) {
      await new Promise((ok) => setTimeout(ok, 120 + Math.random() * 200));
      continue;
    }
    if (!r.ok) throw new Error(j.erro ?? 'Falha no servidor do leilão.');
    return j;
  }
}

async function postar(corpo: Record<string, unknown>): Promise<RespostaSala> {
  const j = (await enviar(corpo)) as Partial<RespostaSala> & { erro?: string };
  if (!j.publico) throw new Error(j.erro ?? 'Falha no servidor do leilão.');
  return j as RespostaSala;
}

/** Salas públicas abertas agora (ainda não começaram e o dono está na tela). */
export async function listarSalas(id: string, token: string): Promise<SalaAberta[]> {
  const j = await enviar({ id, token, acao: { t: 'listar' } });
  return Array.isArray(j.salas) ? (j.salas as SalaAberta[]) : [];
}

async function escutar(codigo: string, cb: (p: PublicoSala) => void): Promise<() => Promise<void>> {
  if (URL_LOCAL || !URL_SB || !CHAVE) return async () => {};
  const { exigirSupabase } = await import('./supabase');
  const sb = exigirSupabase();
  for (const antigo of sb.getChannels()) if (antigo.topic === `realtime:leilao-${codigo}`) await sb.removeChannel(antigo).catch(() => {});
  const canal = sb.channel(`leilao-${codigo}`);
  canal.on('broadcast', { event: 'l' }, ({ payload }) => cb(payload as PublicoSala));
  canal.subscribe();
  return async () => {
    await sb.removeChannel(canal).catch(() => {});
  };
}

function conexaoOnline(codigo: string, id: string, token: string): ConexaoSala {
  const ouvintes: ((p: PublicoSala) => void)[] = [];
  const parar = escutar(codigo, (p) => ouvintes.forEach((f) => f(p))).catch(() => async () => {});
  return {
    codigo,
    chamar: (acao) => postar({ codigo, id, token, acao }),
    aoMudar: (cb) => void ouvintes.push(cb),
    async sair() {
      await (await parar)();
    },
  };
}

/** Cria uma sala online; quem cria é o dono. */
export async function criarSala(id: string, token: string, nome: string, publica = false): Promise<{ conexao: ConexaoSala; resposta: RespostaSala }> {
  const resposta = await postar({ id, token, acao: { t: 'criar', nome, publica } });
  return { conexao: conexaoOnline(resposta.publico.codigo, id, token), resposta };
}

/** Entra numa sala online (ou volta para ela depois de recarregar a página: o segredo é o mesmo). */
export async function entrarNaSala(codigo: string, id: string, token: string, nome: string): Promise<{ conexao: ConexaoSala; resposta: RespostaSala }> {
  const conexao = conexaoOnline(codigo, id, token);
  const resposta = await conexao.chamar({ t: 'entrar', nome });
  if (resposta.erro) {
    await conexao.sair();
    throw new Error(resposta.erro);
  }
  return { conexao, resposta };
}

/** Treino com bots: a sala inteira no aparelho, com as mesmas regras do servidor. */
export function salaLocal(id: string, token: string, nome: string): { conexao: ConexaoSala; resposta: RespostaSala } {
  const s: SalaLeilao = novaSala('TREINO', { id, nome, token }, Date.now(), `treino:${Date.now()}`);
  const responder = (erro: string | null, comRodada = false): RespostaSala => ({
    erro,
    publico: publico(s, Date.now()),
    privado: autenticar(s, id, token) ? privado(s, id) : {},
    ...(comRodada ? { rodada: inputsDaRodada(s) } : {}),
  });
  return {
    resposta: responder(null),
    conexao: {
      codigo: 'TREINO',
      async chamar(acao) {
        const agora = Date.now();
        const erro = acao.t === 'rodada' ? null : aplicarAcao(s, id, token, acao, agora);
        avancarTempo(s, agora);
        return responder(erro, acao.t === 'rodada');
      },
      aoMudar() {},
      async sair() {},
    },
  };
}

/** Identidade do aparelho nesta aba (quem recarrega a página volta para a mesma vaga). */
export function identidade(): { id: string; token: string } {
  const novo = () => crypto.randomUUID();
  try {
    let id = sessionStorage.getItem('prancheta-leilao-id');
    let token = sessionStorage.getItem('prancheta-leilao-token');
    if (!id || !token) {
      id = novo();
      token = novo();
      sessionStorage.setItem('prancheta-leilao-id', id);
      sessionStorage.setItem('prancheta-leilao-token', token);
    }
    return { id, token };
  } catch {
    return { id: novo(), token: novo() };
  }
}

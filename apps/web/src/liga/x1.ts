import type { RealtimeChannel } from '@supabase/supabase-js';
import type { EstadoDraft, Formacao, MatchInput, MsgTrecho, Tatica, TeamSheet } from '@prancheta/engine';

/**
 * Transporte do X1: um canal de broadcast do Supabase Realtime por sala (nada fica gravado no banco).
 * A presença mostra quem está na sala e avisa quando o adversário cai.
 */
export const x1Disponivel = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY;

export type Papel = 'anfitriao' | 'convidado';

/** Clube: cada um escolhe um clube. Mundial/Brasileirão: draft de jogadores, um de cada vez. */
export type ModoX1 = 'clube' | 'mundial' | 'brasileirao';

export interface EstadoLado {
  papel: Papel;
  nome: string;
  clube: string | null;
  clubeNome: string | null;
  pronto: boolean;
  /** só quando pronto: a ficha montada no aparelho de quem escolheu */
  ficha?: TeamSheet;
  /** modo da sala (quem manda é o anfitrião) */
  modo?: ModoX1;
  /** draft: formação e postura de cada um */
  formacao?: Formacao;
  mentalidade?: Tatica['mentalidade'];
}

export type MsgX1 =
  | { t: 'estado'; e: EstadoLado }
  | { t: 'inicio'; id: string; input: MatchInput }
  | { t: 'comecei'; id: string }
  | { t: 'trecho'; m: MsgTrecho }
  | { t: 'fim'; id: string }
  /** draft: estado (o anfitrião conduz); `restam` = ms até acabar o tempo da escolha */
  | { t: 'draft'; e: EstadoDraft; restam: number }
  | { t: 'escolha'; rodada: number; id: string }
  /** ajuste final do convidado (titulares na ordem das vagas e reservas) */
  | { t: 'ajuste'; titulares: string[]; reservas: string[]; pronto: boolean }
  | { t: 'revanche' };

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Código curto da sala (sem letras que confundem: I, O, 0, 1). */
export function novoCodigo(): string {
  const a = new Uint32Array(5);
  crypto.getRandomValues(a);
  return [...a].map((x) => LETRAS[x % LETRAS.length]).join('');
}

export function codigoValido(c: string): boolean {
  return /^[A-Z2-9]{5}$/.test(c);
}

export interface SalaX1 {
  enviar(m: MsgX1): void;
  sair(): Promise<void>;
}

/**
 * Entra no canal da sala. `aoReceber` recebe as mensagens do outro aparelho; `aoPresenca` recebe os papéis
 * de quem está conectado agora (para saber se o adversário caiu).
 */
export async function entrarSala(codigo: string, papel: Papel, aoReceber: (m: MsgX1) => void, aoPresenca: (papeis: Papel[]) => void, aoStatus?: (ok: boolean) => void): Promise<SalaX1> {
  const { exigirSupabase } = await import('./supabase');
  const sb = exigirSupabase();
  // o cliente reaproveita um canal de mesmo nome já assinado (ex.: a tela montada duas vezes): sem limpar, falha com
  // "cannot add presence callbacks after subscribe()". Remove o antigo antes de criar o novo.
  for (const antigo of sb.getChannels()) if (antigo.topic === `realtime:x1-${codigo}`) await sb.removeChannel(antigo).catch(() => {});
  const canal: RealtimeChannel = sb.channel(`x1-${codigo}`, { config: { broadcast: { self: false, ack: false }, presence: { key: papel } } });
  canal.on('broadcast', { event: 'x1' }, ({ payload }) => aoReceber(payload as MsgX1));
  canal.on('presence', { event: 'sync' }, () => aoPresenca(Object.keys(canal.presenceState()) as Papel[]));
  await new Promise<void>((ok, falha) => {
    const t = setTimeout(() => falha(new Error('Não foi possível conectar à sala. Verifique a internet.')), 15_000);
    canal.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        clearTimeout(t);
        void canal.track({ papel, em: Date.now() });
        aoStatus?.(true);
        ok();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') aoStatus?.(false);
    });
  });
  return {
    enviar(m) {
      void canal.send({ type: 'broadcast', event: 'x1', payload: m });
    },
    async sair() {
      await canal.untrack().catch(() => {});
      await sb.removeChannel(canal).catch(() => {});
    },
  };
}

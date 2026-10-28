import { create } from 'zustand';

/**
 * Apoiador (migração 0012): quem ajuda a pagar a infraestrutura do jogo. Sem apoio, a carreira solo vai até
 * 3 temporadas e o aparelho guarda 1 carreira; o apoiador não tem limites.
 *
 * O status vem da conta (RPC meu_apoio) e fica guardado no aparelho para valer sem internet.
 * Os limites são conferidos no aparelho (o save é local): servem de lembrete honesto, não de trava à prova de tudo.
 */
const configurado = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY;
const cliente = () => import('./supabase').then((m) => m.supabase);
const CHAVE = 'prancheta-apoio';

/** Sem apoio: temporadas jogáveis na carreira solo (2026, 2027 e 2028). */
export const TEMPORADAS_GRATIS = 3;
export const ANO_INICIAL = 2026;
/** Sem apoio: carreiras guardadas no aparelho. */
export const SAVES_GRATIS = 1;
/** Valores do apoio: o modo Apoiador vale por mês (R$ 10 por mês; 3 e 12 meses têm desconto). */
export interface PlanoApoio {
  meses: number;
  valor: number;
  nome: string;
  /** frase curta de destaque (desconto) */
  nota?: string;
}
export const PLANOS: PlanoApoio[] = [
  { meses: 1, valor: 10, nome: '1 mês' },
  { meses: 3, valor: 25, nome: '3 meses', nota: 'economiza R$ 5' },
  { meses: 12, valor: 80, nome: '12 meses', nota: 'economiza R$ 40' },
];
/** Abaixo disso o Pix é recebido como doação (agradecemos!), mas não libera o modo Apoiador. */
export const VALOR_MINIMO = PLANOS[0].valor;
/** Link de pagamento e chave Pix do apoio (definidos no deploy; sem eles a página manda falar com a gente). */
export const LINK_APOIO = (import.meta.env.VITE_APOIO_LINK as string | undefined) || null;
export const PIX_APOIO = (import.meta.env.VITE_APOIO_PIX as string | undefined) || null;

export type MotivoApoio = 'temporadas' | 'saves';

interface EstadoApoio {
  /** sem servidor configurado (desenvolvimento) não há limites */
  apoiador: boolean;
  ate: string | null;
  carregado: boolean;
  /** limite que o jogador acabou de bater (abre a janela explicando o apoio) */
  pedido: MotivoApoio | null;
}

function lerCache(): { apoiador: boolean; ate: string | null } | null {
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as { apoiador: boolean; ate: string | null } | null;
    if (!c) return null;
    // apoio com validade vencida não vale nem offline
    if (c.apoiador && c.ate && new Date(c.ate).getTime() < Date.now()) return { apoiador: false, ate: c.ate };
    return c;
  } catch {
    return null;
  }
}

export const useApoio = create<EstadoApoio>(() => {
  const c = lerCache();
  return { apoiador: !configurado || !!c?.apoiador, ate: c?.ate ?? null, carregado: !configurado, pedido: null };
});

/** Busca o status na conta (sem conta ou sem rede: fica o que estava guardado no aparelho). */
export async function carregarApoio(): Promise<void> {
  if (!configurado) return;
  try {
    const sb = await cliente();
    const { data: s } = (await sb?.auth.getSession()) ?? { data: { session: null } };
    if (!s.session) {
      // saiu da conta: o apoio era dela
      localStorage.removeItem(CHAVE);
      useApoio.setState({ apoiador: false, ate: null, carregado: true });
      return;
    }
    const { data, error } = (await sb?.rpc('meu_apoio')) ?? { data: null, error: null };
    if (error || !data) return useApoio.setState({ carregado: true });
    const r = data as { apoiador: boolean; ate: string | null };
    localStorage.setItem(CHAVE, JSON.stringify({ apoiador: r.apoiador, ate: r.ate }));
    useApoio.setState({ apoiador: r.apoiador, ate: r.ate, carregado: true });
  } catch {
    useApoio.setState({ carregado: true });
  }
}

/** Abre a janela do apoio explicando o limite que foi batido. */
export function pedirApoio(motivo: MotivoApoio): void {
  useApoio.setState({ pedido: motivo });
}

/** A carreira solo pode seguir para o ano `ano`? (o limite é o fim da 3ª temporada) */
export function temporadaLiberada(ano: number): boolean {
  return useApoio.getState().apoiador || ano < ANO_INICIAL + TEMPORADAS_GRATIS;
}

/** Cabe mais uma carreira no aparelho? (`ja` = quantas já existem) */
export function cabeNovaCarreira(ja: number): boolean {
  return useApoio.getState().apoiador || ja < SAVES_GRATIS;
}

import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLiga } from './ligaStore';

/**
 * Presença e resumo das carreiras solo para o admin geral. O cliente do Supabase (~45 KB) só é
 * carregado depois que a tela abriu — quem joga solo não espera por ele na abertura do site.
 */
const configurado = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY;
/** Testes automáticos (navegador controlado) não entram no painel, salvo o teste do próprio painel. */
const robo = () => {
  try {
    return navigator.webdriver && localStorage.getItem('prancheta-e2e-telemetria') !== '1';
  } catch {
    return navigator.webdriver;
  }
};
const cliente = () => import('./supabase').then((m) => m.supabase);

/** Id aleatório deste navegador (conta acessos sem precisar de login, inclusive no modo solo). */
export function visitante(): string {
  try {
    let v = localStorage.getItem('prancheta-visitante');
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem('prancheta-visitante', v);
    }
    return v;
  } catch {
    return (visitanteSessao ??= crypto.randomUUID());
  }
}
let visitanteSessao: string | undefined;

/** Avisa o servidor, a cada minuto com a aba visível, que este navegador está no jogo (admin geral: online e acessos). */
export function usePresenca(): void {
  const { pathname } = useLocation();
  const liga = useLiga((s) => s.liga?.id ?? null);
  useEffect(() => {
    if (!configurado || robo()) return;
    const enviar = () => {
      if (document.visibilityState !== 'visible') return;
      void cliente()
        .then((sb) => sb?.rpc('ping', { p_visitante: visitante(), p_pagina: pathname, p_liga: liga }))
        .then(
          () => {},
          () => {},
        );
    };
    // o primeiro aviso espera a tela assentar (não disputa a abertura do site)
    const primeiro = setTimeout(enviar, 2500);
    const t = setInterval(enviar, 60_000);
    document.addEventListener('visibilitychange', enviar);
    return () => {
      clearTimeout(primeiro);
      clearInterval(t);
      document.removeEventListener('visibilitychange', enviar);
    };
  }, [pathname, liga]);
}

export interface ResumoSolo {
  tecnico?: string;
  clube?: string;
  clube_nome?: string;
  divisao?: string | null;
  selecao?: string | null;
  dia?: number;
  ano?: number;
  rep?: number;
  titulos?: number;
  jogos?: number;
  aproveitamento?: number;
  caixa?: number;
  apagada?: boolean;
}

const ultimoEnvio = new Map<string, number>();

/**
 * Resumo da carreira solo para o admin geral (o save continua só no aparelho).
 * No máximo um envio a cada 5 minutos por carreira; erros são ignorados (não atrapalham o jogo).
 */
export function reportarSolo(slot: string, dados: ResumoSolo, forcar = false, depois?: () => Promise<void>): void {
  if (!configurado || robo()) return;
  const agora = Date.now();
  if (!forcar && agora - (ultimoEnvio.get(slot) ?? 0) < 5 * 60_000) return;
  ultimoEnvio.set(slot, agora);
  void cliente()
    .then((sb) => sb?.rpc('reportar_solo', { p_visitante: visitante(), p_slot: slot, p_dados: dados }))
    // o ranking por jogo só aceita lançamentos de carreira já registrada: vai depois do resumo
    .then(() => depois?.())
    .then(
      () => {},
      () => {},
    );
}

/** Lançamentos do ranking por jogo (migração 0010). Só os novos desde o último envio desta carreira; o servidor ignora repetidos. */
export async function reportarJogos(slot: string, jogos: { id: string; dia: number }[]): Promise<void> {
  const chave = `prancheta-ranking-enviado-${slot}`;
  let desde = -1;
  try {
    desde = Number(localStorage.getItem(chave) ?? -1);
  } catch {
    /* sem armazenamento: manda tudo (o servidor deduplica) */
  }
  // títulos são lançados com o dia do último jogo da competição: reenvia uma folga de 7 dias
  const novos = jogos.filter((j) => j.dia >= desde - 7).slice(-120);
  if (!novos.length) return;
  const sb = await cliente();
  const { error } = (await sb?.rpc('reportar_jogos', { p_visitante: visitante(), p_slot: slot, p_jogos: novos })) ?? { error: null };
  if (error) return; // migração ainda não aplicada ou sem rede: tenta de novo no próximo envio
  try {
    localStorage.setItem(chave, String(Math.max(...novos.map((j) => j.dia))));
  } catch {
    /* idem */
  }
}

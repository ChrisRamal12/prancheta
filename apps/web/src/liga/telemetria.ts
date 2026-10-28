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
/** carreiras cujo resumo já chegou ao servidor nesta sessão (os jogos do ranking só entram depois dele) */
const registradas = new Set<string>();

/**
 * Resumo da carreira solo para o admin geral (o save continua só no aparelho).
 * O resumo vai no máximo a cada 5 minutos por carreira, mas `depois` (os jogos do ranking) roda a cada
 * salvamento: quem joga e abre o ranking logo em seguida já aparece. Erros são ignorados (não atrapalham o jogo).
 */
export function reportarSolo(slot: string, dados: ResumoSolo, forcar = false, depois?: () => Promise<void>): void {
  if (!configurado || robo()) return;
  const agora = Date.now();
  if (!forcar && agora - (ultimoEnvio.get(slot) ?? 0) < 5 * 60_000) {
    // o resumo já foi enviado há pouco: os jogos novos não esperam
    if (depois && registradas.has(slot)) void depois().then(() => {}, () => {});
    return;
  }
  ultimoEnvio.set(slot, agora);
  void cliente()
    .then((sb) => sb?.rpc('reportar_solo', { p_visitante: visitante(), p_slot: slot, p_dados: dados }))
    // o ranking por jogo só aceita lançamentos de carreira já registrada: vai depois do resumo
    .then(() => {
      if (!dados.apagada) registradas.add(slot);
      return depois?.();
    })
    .then(
      () => {},
      () => {},
    );
}

const emVoo = new Set<string>();

function lerEnviados(slot: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(`prancheta-ranking-ids-${slot}`) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Lançamentos do ranking por jogo (migração 0010): só os que ainda não foram enviados desta carreira.
 * O que já foi fica guardado por id (jogo a jogo); o servidor ignora repetidos, então reenviar nunca duplica.
 */
export async function reportarJogos(slot: string, jogos: { id: string; dia: number }[]): Promise<void> {
  if (emVoo.has(slot)) return;
  const enviados = lerEnviados(slot);
  const novos = jogos.filter((j) => !enviados.has(j.id)).slice(-120);
  if (!novos.length) return;
  emVoo.add(slot);
  try {
    const sb = await cliente();
    const { error } = (await sb?.rpc('reportar_jogos', { p_visitante: visitante(), p_slot: slot, p_jogos: novos })) ?? { error: null };
    if (error) return; // migração ainda não aplicada ou sem rede: tenta de novo no próximo salvamento
    // guarda só o que ainda existe no mundo (jogos de temporadas antigas saem da lista e não precisam ficar aqui)
    const atuais = new Set(jogos.map((j) => j.id));
    const guardar = [...enviados, ...novos.map((j) => j.id)].filter((id) => atuais.has(id));
    try {
      localStorage.setItem(`prancheta-ranking-ids-${slot}`, JSON.stringify(guardar));
    } catch {
      /* sem armazenamento: o servidor deduplica no próximo envio */
    }
  } finally {
    emVoo.delete(slot);
  }
}

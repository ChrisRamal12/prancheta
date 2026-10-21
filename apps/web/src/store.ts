import { create } from 'zustand';
import type { Comando } from '@prancheta/engine';
import { motor } from './engine/client';
import type { Resumo } from './engine/views';
import { salvarJogo } from './persist';

export interface Aviso {
  id: number;
  texto: string;
  tipo: 'ok' | 'erro' | 'info';
}

export type ModoJogo = 'solo' | 'liga';

interface Estado {
  carregado: boolean;
  modo: ModoJogo;
  slot: string | null;
  ligaId: string | null;
  resumo: Resumo | null;
  versao: number;
  ocupado: string | null;
  /** se a tela de carregamento genérica deve cobrir a tela (o avanço de dias usa a própria tela "Passando os dias") */
  ocupadoTela: boolean;
  avisos: Aviso[];
  /** modo foco (partida ao vivo): esconde cabeçalho e navegação para não sair sem querer */
  foco: boolean;
  /** liga: partida que o jogador mandou simular; o resultado aparece quando a rodada for processada */
  resultadoAguardado: string | null;
  /** envia o comando também ao servidor (multiplayer) */
  enviarServidor: ((cmd: Comando) => Promise<boolean>) | null;
  setCarregado(modo: ModoJogo, slot: string | null, ligaId?: string | null): Promise<void>;
  atualizar(): Promise<void>;
  comando(cmd: Comando, opts?: { silencioso?: boolean; admin?: boolean }): Promise<{ ok: boolean; msg: string }>;
  avisar(texto: string, tipo?: Aviso['tipo']): void;
  setOcupado(t: string | null, tela?: boolean): void;
  setFoco(f: boolean): void;
  setResultadoAguardado(id: string | null): void;
  sair(): void;
  setEnviarServidor(f: Estado['enviarServidor']): void;
}

let avisoSeq = 1;

export const useJogo = create<Estado>((set, get) => ({
  carregado: false,
  modo: 'solo',
  slot: null,
  ligaId: null,
  resumo: null,
  versao: 0,
  ocupado: null,
  ocupadoTela: true,
  avisos: [],
  foco: false,
  resultadoAguardado: null,
  enviarServidor: null,
  async setCarregado(modo, slot, ligaId = null) {
    set({ carregado: true, modo, slot, ligaId });
    gravarSessao({ modo, slot, ligaId });
    await get().atualizar();
  },
  async atualizar() {
    const resumo = await motor.view('resumo');
    set((s) => ({ resumo, versao: s.versao + 1 }));
  },
  async comando(cmd, opts = {}) {
    const r = await motor.comando(cmd, opts.admin);
    if (r.ok && get().enviarServidor) {
      const ok = await get().enviarServidor!(cmd);
      if (!ok) {
        get().avisar('Não foi possível enviar o comando ao servidor.', 'erro');
      }
    }
    if (!opts.silencioso || !r.ok) get().avisar(r.msg, r.ok ? 'ok' : 'erro');
    await get().atualizar();
    const { modo, slot } = get();
    if (modo === 'solo' && slot && r.ok) void salvarJogo(slot, false);
    return r;
  },
  avisar(texto, tipo = 'info') {
    const id = avisoSeq++;
    set((s) => ({ avisos: [...s.avisos.slice(-3), { id, texto, tipo }] }));
    setTimeout(() => set((s) => ({ avisos: s.avisos.filter((a) => a.id !== id) })), 4200);
  },
  setOcupado(t, tela = true) {
    set({ ocupado: t, ocupadoTela: tela });
  },
  setFoco(foco) {
    set({ foco });
  },
  setResultadoAguardado(resultadoAguardado) {
    set({ resultadoAguardado });
  },
  sair() {
    gravarSessao(null);
    set({ carregado: false, resumo: null, slot: null, ligaId: null, enviarServidor: null, resultadoAguardado: null });
  },
  setEnviarServidor(f) {
    set({ enviarServidor: f });
  },
}));

/** Sessão aberta (save solo ou liga) — permite retomar o jogo ao recarregar a página. */
export interface Sessao {
  modo: ModoJogo;
  slot: string | null;
  ligaId: string | null;
}
const CHAVE_SESSAO = 'prancheta:sessao';
export function gravarSessao(s: Sessao | null): void {
  try {
    if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
    else localStorage.removeItem(CHAVE_SESSAO);
  } catch {
    /* armazenamento indisponível */
  }
}
export function lerSessao(): Sessao | null {
  try {
    const v = localStorage.getItem(CHAVE_SESSAO);
    return v ? (JSON.parse(v) as Sessao) : null;
  } catch {
    return null;
  }
}

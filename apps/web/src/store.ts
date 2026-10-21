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
  avisos: Aviso[];
  /** envia o comando também ao servidor (multiplayer) */
  enviarServidor: ((cmd: Comando) => Promise<boolean>) | null;
  setCarregado(modo: ModoJogo, slot: string | null, ligaId?: string | null): Promise<void>;
  atualizar(): Promise<void>;
  comando(cmd: Comando, opts?: { silencioso?: boolean; admin?: boolean }): Promise<{ ok: boolean; msg: string }>;
  avisar(texto: string, tipo?: Aviso['tipo']): void;
  setOcupado(t: string | null): void;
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
  avisos: [],
  enviarServidor: null,
  async setCarregado(modo, slot, ligaId = null) {
    set({ carregado: true, modo, slot, ligaId });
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
  setOcupado(t) {
    set({ ocupado: t });
  },
  sair() {
    set({ carregado: false, resumo: null, slot: null, ligaId: null, enviarServidor: null });
  },
  setEnviarServidor(f) {
    set({ enviarServidor: f });
  },
}));

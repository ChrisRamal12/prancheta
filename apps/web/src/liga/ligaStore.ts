import { create } from 'zustand';
import type { LigaInfo, Membro } from './sync';

/** Estado da liga multiplayer (preenchido pelo módulo de sincronização com o Supabase). */
export interface LigaEstado {
  euPronto: boolean;
  prontos: number;
  ativos: number;
  souAdmin: boolean;
  travado: boolean;
  turnoServidor: number;
  membros: Membro[];
  liga: LigaInfo | null;
  marcarPronto: (v: boolean) => Promise<void>;
  forcar: () => Promise<void>;
  set: (p: Partial<LigaEstado>) => void;
}

export const useLiga = create<LigaEstado>((set) => ({
  euPronto: false,
  prontos: 0,
  ativos: 0,
  souAdmin: false,
  travado: false,
  turnoServidor: 0,
  membros: [],
  liga: null,
  marcarPronto: async () => {},
  forcar: async () => {},
  set: (p) => set(p),
}));

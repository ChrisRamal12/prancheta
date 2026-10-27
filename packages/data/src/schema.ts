import { z } from 'zod';

/** Schemas dos arquivos de seed versionados (gerados pelos scripts de importação). */

export const Posicao = z.enum(['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA']);

export const ClubeSeed = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  qid: z.string().optional(),
  nome: z.string().min(1),
  curto: z.string().min(1),
  sigla: z.string().min(2).max(4),
  pais: z.string().length(3),
  uf: z.string().length(2).nullable(),
  cidade: z.string(),
  cores: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).max(3),
  estadio: z.object({ nome: z.string(), cap: z.number().int().positive() }),
  torcida: z.number().nonnegative(),
  rep: z.number().min(1).max(99),
  divisao: z.enum(['A', 'B', 'C', 'D']).nullable(),
  tipo: z.enum(['brasileiro', 'continental', 'mercado']),
  fundacao: z.number().int().optional(),
  saf: z.boolean().optional(),
  sitelinks: z.number().int().nonnegative(),
  wiki: z.string().optional(),
  logo: z.string().optional(),
});
export type ClubeSeed = z.infer<typeof ClubeSeed>;

export const JogadorSeed = z.object({
  id: z.string(),
  qid: z.string().optional(),
  nome: z.string().min(1),
  apelido: z.string().min(1),
  nasc: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nascEstimado: z.boolean().optional(),
  nac: z.string().length(3),
  pos: Posicao,
  pe: z.enum(['D', 'E', 'A']).optional(),
  alt: z.number().int().optional(),
  clube: z.string().nullable(),
  numero: z.number().int().optional(),
  /** overall calibrado (1-99) */
  ovr: z.number().min(1).max(99),
  pot: z.number().min(1).max(99),
  /** overall/potencial da calibração só por sitelinks (antes do ajuste por visualizações; ver scripts/import/enriquecer.ts) */
  ovrSitelinks: z.number().optional(),
  potSitelinks: z.number().optional(),
  /** overall/potencial antes da reavaliação por desempenho recente (scripts/import/desempenho.ts) */
  ovrAntesDesempenho: z.number().optional(),
  potAntesDesempenho: z.number().optional(),
  /** visualizações da Wikipedia (en + pt) nos 60 dias anteriores à coleta */
  visitas: z.number().int().nonnegative().optional(),
  /** fama: nº de wikis com artigo */
  fama: z.number().int().nonnegative(),
  caps: z.number().int().nonnegative().optional(),
  golsSelecao: z.number().int().nonnegative().optional(),
  base: z.boolean().optional(),
  emprestadoDe: z.string().optional(),
  wiki: z.string().optional(),
  foto: z.string().optional(),
});
export type JogadorSeed = z.infer<typeof JogadorSeed>;

export const SelecaoSeed = z.object({
  id: z.string().length(3),
  nome: z.string(),
  confed: z.enum(['CONMEBOL', 'UEFA', 'CAF', 'AFC', 'CONCACAF', 'OFC']),
  pontos: z.number(),
  cores: z.tuple([z.string(), z.string()]),
  qid: z.string().optional(),
});
export type SelecaoSeed = z.infer<typeof SelecaoSeed>;

export const FormatoEstadualSeed = z.object({
  tipo: z.enum(['liga', 'grupos']),
  turnos: z.union([z.literal(1), z.literal(2)]).optional(),
  rodadas: z.number().int().optional(),
  nGrupos: z.number().int().optional(),
  cruzado: z.boolean().optional(),
  classificam: z.number().int(),
  mata: z.array(z.object({ nome: z.string(), idaVolta: z.boolean() })),
});

export const EstadualSeed = z.object({
  uf: z.string().length(2),
  nome: z.string(),
  formato: FormatoEstadualSeed,
  times: z.array(z.string()).min(2),
  premio: z.number(),
  vagasCdb: z.number().int(),
  vagasD: z.number().int(),
  fonte: z.string(),
});
export type EstadualSeed = z.infer<typeof EstadualSeed>;

export const ParticipantesSeed = z.object({
  ano: z.literal(2026),
  serieA: z.array(z.string()).length(20),
  serieB: z.array(z.string()).length(20),
  serieC: z.array(z.string()).length(20),
  serieD: z.array(z.string()).min(48),
  cdb: z.object({ r1: z.array(z.string()), r2: z.array(z.string()), r3: z.array(z.string()), r5: z.array(z.string()) }),
  lib: z.object({ e1: z.array(z.string()), e2: z.array(z.string()), grupos: z.array(z.string()) }),
  sul: z.object({ primeira: z.array(z.string()), grupos: z.array(z.string()) }),
  ne: z.array(z.string()),
  sulse: z.array(z.string()),
  norte: z.array(z.string()),
  co: z.array(z.string()),
  copinha: z.array(z.string()),
  sub20: z.array(z.string()),
  supercopa: z.tuple([z.string(), z.string()]).nullable(),
  recopa: z.tuple([z.string(), z.string()]).nullable(),
  copa2026: z.array(z.array(z.string()).length(4)).length(12),
});
export type ParticipantesSeed = z.infer<typeof ParticipantesSeed>;

export const MetaSeed = z.object({
  versao: z.string(),
  coletadoEm: z.string(),
  fontes: z.array(z.object({ nome: z.string(), url: z.string(), licenca: z.string(), uso: z.string() })),
  observacoes: z.array(z.string()),
  contagem: z.record(z.number()),
});
export type MetaSeed = z.infer<typeof MetaSeed>;

export const LigaSeed = z.object({
  id: z.string().min(4),
  pais: z.string().length(3),
  nome: z.string(),
  curto: z.string(),
  nivel: z.number().int().min(1).max(3),
  times: z.array(z.string()).min(4),
  fonte: z.string(),
});
export type LigaSeed = z.infer<typeof LigaSeed>;

export const RivalidadeSeed = z.object({ a: z.string(), b: z.string(), nome: z.string() });
export type RivalidadeSeed = z.infer<typeof RivalidadeSeed>;

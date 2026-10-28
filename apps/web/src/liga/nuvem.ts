import { get, set } from 'idb-keyval';
import type { SlotInfo } from '../persist';

/**
 * Save na conta (migração 0011): uma carreira solo por conta fica na nuvem e abre em qualquer aparelho.
 * O arquivo é o mesmo save comprimido do IndexedDB; a ficha (saves_nuvem) mostra clube e data antes de baixar.
 * O cliente do Supabase é carregado sob demanda, como na telemetria.
 */
const configurado = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY;
const cliente = () => import('./supabase').then((m) => m.supabase);
const BUCKET = 'saves';
const ARQUIVO = 'carreira.json.gz';
/** carreira deste aparelho que sobe para a conta (uma por conta) */
const CHAVE_SLOT = 'prancheta-nuvem-slot';
/** envio automático no máximo a cada 15 minutos (o save tem alguns MB) */
const INTERVALO = 15 * 60_000;

export const nuvemDisponivel = configurado;

export interface FichaNuvem {
  slot: string;
  nome: string | null;
  clube: string | null;
  selecao: string | null;
  data_jogo: string | null;
  ano: number | null;
  atleta: boolean;
  tamanho: number | null;
  atualizado: string;
}

async function usuario(): Promise<string | null> {
  if (!configurado) return null;
  const sb = await cliente();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  return data.session?.user.id ?? null;
}

export function slotDaNuvem(): string | null {
  try {
    return localStorage.getItem(CHAVE_SLOT);
  } catch {
    return null;
  }
}

function marcarSlot(slot: string | null): void {
  try {
    if (slot) localStorage.setItem(CHAVE_SLOT, slot);
    else localStorage.removeItem(CHAVE_SLOT);
  } catch {
    /* sem armazenamento: o envio automático só não acontece */
  }
}

/** Ficha da carreira na conta (null sem conta, sem save na nuvem ou sem a migração no servidor). */
export async function fichaNuvem(): Promise<FichaNuvem | null> {
  const uid = await usuario();
  if (!uid) return null;
  const sb = await cliente();
  const { data, error } = (await sb?.from('saves_nuvem').select('slot, nome, clube, selecao, data_jogo, ano, atleta, tamanho, atualizado').eq('user_id', uid).maybeSingle()) ?? { data: null, error: null };
  if (error) return null;
  return (data as FichaNuvem | null) ?? null;
}

let enviando: Promise<void> | null = null;
let ultimoEnvio = 0;

/** Sobe a carreira `slot` para a conta (substitui a que estava lá) e passa a sincronizar esta. */
export async function enviarParaNuvem(slot: string): Promise<void> {
  const uid = await usuario();
  if (!uid) throw new Error('Entre na sua conta para salvar na nuvem.');
  if (enviando) return enviando;
  enviando = (async () => {
    const blob = await get<Blob>(`save:${slot}`);
    const info = await get<SlotInfo>(`slot:${slot}`);
    if (!blob || !info) throw new Error('Save não encontrado neste aparelho.');
    const sb = (await cliente())!;
    // o save sai do worker sem tipo (Blob vazio) e o supabase-js usa o tipo do próprio Blob: sem isto o Storage recebe
    // application/octet-stream e recusa (o bucket só aceita gzip)
    const arquivo = new Blob([blob], { type: 'application/gzip' });
    const up = await sb.storage.from(BUCKET).upload(`${uid}/${ARQUIVO}`, arquivo, { upsert: true, contentType: 'application/gzip' });
    if (up.error) throw new Error(`Não foi possível enviar o save: ${up.error.message}`);
    const { error } = await sb.from('saves_nuvem').upsert({
      user_id: uid,
      slot,
      nome: info.nome.slice(0, 60),
      clube: info.clube?.slice(0, 80) ?? null,
      selecao: info.selecao?.slice(0, 80) ?? null,
      data_jogo: info.data.slice(0, 40),
      ano: info.ano,
      atleta: !!info.atleta,
      tamanho: blob.size,
      atualizado: new Date().toISOString(),
    });
    if (error) throw new Error(`Não foi possível registrar o save: ${error.message}`);
    marcarSlot(slot);
    ultimoEnvio = Date.now();
  })();
  try {
    await enviando;
  } finally {
    enviando = null;
  }
}

/**
 * Depois de cada salvamento local: se esta é a carreira da conta, sobe de novo
 * (no máximo a cada 15 min, ou na hora com `forcar`, ex.: ao sair da aba). Erros são ignorados.
 */
export function sincronizarNuvem(slot: string, forcar = false): void {
  if (!configurado || slotDaNuvem() !== slot) return;
  if (!forcar && Date.now() - ultimoEnvio < INTERVALO) return;
  ultimoEnvio = Date.now();
  void enviarParaNuvem(slot).catch(() => {
    ultimoEnvio = 0; // tenta de novo no próximo salvamento
  });
}

/** Baixa a carreira da conta para este aparelho (substitui a cópia local do mesmo slot) e devolve o slot. */
export async function baixarDaNuvem(): Promise<string> {
  const uid = await usuario();
  if (!uid) throw new Error('Entre na sua conta para baixar o save.');
  const ficha = await fichaNuvem();
  if (!ficha) throw new Error('Nenhuma carreira salva na sua conta.');
  const sb = (await cliente())!;
  const { data, error } = await sb.storage.from(BUCKET).download(`${uid}/${ARQUIVO}`);
  if (error || !data) throw new Error(`Não foi possível baixar o save: ${error?.message ?? 'arquivo ausente'}`);
  await set(`save:${ficha.slot}`, new Blob([data], { type: 'application/gzip' }));
  const info: SlotInfo = {
    id: ficha.slot,
    nome: ficha.nome ?? 'Treinador',
    clube: ficha.clube ?? undefined,
    selecao: ficha.selecao ?? undefined,
    data: ficha.data_jogo ?? '',
    atualizado: new Date(ficha.atualizado).getTime(),
    ano: ficha.ano ?? 2026,
    atleta: ficha.atleta,
  };
  await set(`slot:${ficha.slot}`, info);
  marcarSlot(ficha.slot);
  ultimoEnvio = Date.now();
  return ficha.slot;
}

/** Tira a carreira da conta (o save local continua). */
export async function apagarDaNuvem(): Promise<void> {
  const uid = await usuario();
  if (!uid) return;
  const sb = (await cliente())!;
  await sb.storage.from(BUCKET).remove([`${uid}/${ARQUIVO}`]);
  await sb.from('saves_nuvem').delete().eq('user_id', uid);
  marcarSlot(null);
}

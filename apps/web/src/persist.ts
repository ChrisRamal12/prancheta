import { del, get, keys, set } from 'idb-keyval';
import { motor } from './engine/client';

export interface SlotInfo {
  id: string;
  nome: string;
  clube?: string;
  selecao?: string;
  data: string;
  atualizado: number;
  ano: number;
}

async function comprimir(texto: string): Promise<Blob> {
  const cs = new CompressionStream('gzip');
  const stream = new Blob([texto]).stream().pipeThrough(cs);
  return await new Response(stream).blob();
}

async function descomprimir(blob: Blob): Promise<string> {
  const ds = new DecompressionStream('gzip');
  const stream = blob.stream().pipeThrough(ds);
  return await new Response(stream).text();
}

let salvando: Promise<void> | null = null;
let pendente = false;

/** Salva o jogo solo atual no IndexedDB (comprimido). */
export async function salvarJogo(slot: string, imediato = true): Promise<void> {
  if (salvando) {
    pendente = true;
    return salvando;
  }
  salvando = (async () => {
    if (!imediato) await new Promise((r) => setTimeout(r, 600));
    // serializado e comprimido no worker: na tela principal travava a interface a cada salvamento
    const r = await motor.exportarComprimido(true);
    if (!r) return;
    await set(`save:${slot}`, r.blob);
    const resumo = await motor.view('resumo');
    const info: SlotInfo = {
      id: slot,
      nome: resumo?.coach?.nome ?? 'Treinador',
      clube: resumo?.clube?.curto,
      selecao: resumo?.selecao?.nome,
      data: resumo?.data ?? '',
      atualizado: Date.now(),
      ano: resumo?.ano ?? 2026,
    };
    await set(`slot:${slot}`, info);
  })();
  try {
    await salvando;
  } finally {
    salvando = null;
    if (pendente) {
      pendente = false;
      void salvarJogo(slot, true);
    }
  }
}

export async function listarSaves(): Promise<SlotInfo[]> {
  const ks = (await keys()).filter((k) => typeof k === 'string' && k.startsWith('slot:')) as string[];
  const out: SlotInfo[] = [];
  for (const k of ks) {
    const v = await get<SlotInfo>(k);
    if (v) out.push(v);
  }
  return out.sort((a, b) => b.atualizado - a.atualizado);
}

/** Abre o save no motor (descompactado e lido no worker). Retorna false se o save não existe. */
export async function carregarSaveNoMotor(slot: string): Promise<boolean> {
  const blob = await get<Blob>(`save:${slot}`);
  if (!blob) return false;
  await motor.carregarComprimido(blob, 'solo', true);
  return true;
}

export async function apagarSave(slot: string): Promise<void> {
  await del(`save:${slot}`);
  await del(`slot:${slot}`);
}

/** Exporta o save como arquivo (backup). */
export async function baixarSave(slot: string): Promise<void> {
  const blob = await get<Blob>(`save:${slot}`);
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `prancheta-${slot}.json.gz`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importarSaveArquivo(file: File): Promise<string> {
  const texto = await descomprimir(file);
  const dados = JSON.parse(texto);
  if (!dados.estado?.clubs) throw new Error('Arquivo inválido.');
  const slot = 's' + Date.now().toString(36);
  await set(`save:${slot}`, await comprimir(texto));
  await set(`slot:${slot}`, { id: slot, nome: 'Importado', data: '', atualizado: Date.now(), ano: dados.estado.ano } satisfies SlotInfo);
  return slot;
}

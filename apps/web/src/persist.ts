import { del, get, keys, set } from 'idb-keyval';
import { create } from 'zustand';
import { useJogo } from './store';
import { motor } from './engine/client';
import type { ViewData } from './engine/views';
import { reportarJogos, reportarSolo } from './liga/telemetria';
import { sincronizarNuvem } from './liga/nuvem';

export interface SlotInfo {
  id: string;
  nome: string;
  clube?: string;
  selecao?: string;
  data: string;
  atualizado: number;
  ano: number;
  /** carreira de jogador (beta) */
  atleta?: boolean;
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

/** Situação do salvamento automático (indicador "💾 Salvo" no topo da tela). */
export const useSalvamento = create<{ ultimo: number | null; salvando: boolean; erro: string | null }>(() => ({ ultimo: null, salvando: false, erro: null }));

let persistenciaPedida = false;
/** Pede ao navegador para não apagar os dados do jogo quando faltar espaço (Android/iPhone). */
function pedirPersistencia(): void {
  if (persistenciaPedida) return;
  persistenciaPedida = true;
  void navigator.storage?.persist?.().catch(() => {});
}

/** Salva o jogo solo atual no IndexedDB (comprimido). */
export async function salvarJogo(slot: string, imediato = true): Promise<void> {
  if (salvando) {
    pendente = true;
    return salvando;
  }
  pedirPersistencia();
  useSalvamento.setState({ salvando: true });
  salvando = (async () => {
    if (!imediato) await new Promise((r) => setTimeout(r, 600));
    // serializado e comprimido no worker: na tela principal travava a interface a cada salvamento
    const r = await motor.exportarComprimido(true);
    if (!r) return;
    await set(`save:${slot}`, r.blob);
    const resumo = await motor.view('resumo');
    const info: SlotInfo = {
      id: slot,
      nome: resumo?.atleta?.apelido ?? resumo?.coach?.nome ?? 'Treinador',
      atleta: !!resumo?.atleta,
      clube: resumo?.clube?.curto,
      selecao: resumo?.selecao?.nome,
      data: resumo?.data ?? '',
      atualizado: Date.now(),
      ano: resumo?.ano ?? 2026,
    };
    await set(`slot:${slot}`, info);
    void enviarResumoSolo(slot, resumo);
    sincronizarNuvem(slot);
  })();
  try {
    await salvando;
    useSalvamento.setState({ ultimo: Date.now(), salvando: false, erro: null });
  } catch (e) {
    // sem espaço, modo anônimo ou navegador de app (Instagram) que não guarda dados: avisa em vez de perder em silêncio
    const msg = e instanceof Error ? e.message : String(e);
    const avisar = !useSalvamento.getState().erro;
    useSalvamento.setState({ salvando: false, erro: msg });
    if (avisar) useJogo.getState().avisar('Não foi possível salvar o jogo neste navegador. Baixe um backup em "Jogo e salvamento" para não perder o progresso.', 'erro');
  } finally {
    salvando = null;
    if (pendente) {
      pendente = false;
      void salvarJogo(slot, true);
    }
  }
}

/** Ao sair da aba (trocar de app, fechar o celular): salva e sobe para a conta na hora, sem esperar os 15 minutos. */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    const { modo, slot, carregado } = useJogo.getState();
    if (!carregado || modo !== 'solo' || !slot) return;
    void salvarJogo(slot).then(() => sincronizarNuvem(slot, true));
  });
}

/** Resumo da carreira para o admin geral (só no modo solo; o save não sai do aparelho). */
async function enviarResumoSolo(slot: string, resumo: ViewData<'resumo'>): Promise<void> {
  try {
    if (!resumo) return;
    if (resumo.atleta) {
      const a = await motor.view('atleta');
      if (!a) return;
      reportarSolo(slot, {
        tecnico: `⚽ ${resumo.atleta.apelido} (${resumo.atleta.pos}, ovr ${a.ovr})`,
        clube: resumo.clube?.id,
        clube_nome: resumo.clube?.curto,
        divisao: resumo.clube?.divisao ?? null,
        selecao: a.convocado,
        dia: resumo.dia,
        ano: resumo.ano,
        rep: a.ovr,
        titulos: a.carreira.titulos,
        jogos: a.carreira.j,
        aproveitamento: Math.round(a.confTec),
      });
      return;
    }
    const c = await motor.view('carreira');
    const jogos = c?.hist.reduce((a, s) => a + s.j, 0) ?? 0;
    const pts = c?.hist.reduce((a, s) => a + s.v * 3 + s.e, 0) ?? 0;
    reportarSolo(
      slot,
      {
        tecnico: resumo.coach?.nome,
        clube: resumo.clube?.id,
        clube_nome: resumo.clube?.curto,
        divisao: resumo.clube?.divisao ?? null,
        selecao: resumo.selecao?.nome ?? null,
        dia: resumo.dia,
        ano: resumo.ano,
        rep: resumo.coach?.rep,
        titulos: c?.conquistasTitulos.length ?? 0,
        jogos,
        aproveitamento: jogos ? Math.round((pts / (jogos * 3)) * 100) : 0,
        caixa: resumo.clube ? Math.round(resumo.clube.caixa) : undefined,
      },
      false,
      async () => reportarJogos(slot, await motor.view('rankingJogos')),
    );
  } catch {
    /* sem rede ou sem Supabase: o jogo segue normal */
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
  reportarSolo(slot, { apagada: true }, true);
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

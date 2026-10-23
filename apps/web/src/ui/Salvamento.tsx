import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { salvarJogo, useSalvamento } from '../persist';
import { useJogo } from '../store';

/** "agora", "há 3 min", "há 2 h". */
function ha(ms: number): string {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  return `há ${Math.floor(s / 3600)} h`;
}

/**
 * Indicador do salvamento automático (modo solo): "💾 Salvo agora". Tocar salva na hora;
 * com erro fica vermelho e leva para "Jogo e salvamento" (backup).
 */
export function IndicadorSalvamento() {
  const modo = useJogo((s) => s.modo);
  const slot = useJogo((s) => s.slot);
  const { ultimo, salvando, erro } = useSalvamento();
  const nav = useNavigate();
  const [, tique] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tique((x) => x + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  if (modo !== 'solo' || !slot) return null;
  if (erro)
    return (
      <button className="chip border-tijolo text-tijolo" onClick={() => nav('/ajustes')} title="O navegador não deixou salvar: baixe um backup">
        ⚠ Não salvou
      </button>
    );
  return (
    <button
      className="chip gap-1.5 text-grama"
      title="O jogo salva sozinho a cada dia e a cada partida. Toque para salvar agora."
      aria-label={salvando ? 'Salvando o jogo' : 'Jogo salvo — toque para salvar agora'}
      onClick={async () => {
        await salvarJogo(slot);
        if (!useSalvamento.getState().erro) useJogo.getState().avisar('Jogo salvo neste aparelho.', 'ok');
      }}
    >
      💾 <span className="hidden sm:inline">{salvando ? 'Salvando…' : ultimo ? `Salvo ${ha(ultimo)}` : 'Salvar'}</span>
    </button>
  );
}

/** Navegadores de dentro de apps (Instagram, Facebook, TikTok…) podem apagar os dados ao fechar. */
export const emNavegadorDeApp = () => /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Line\//i.test(navigator.userAgent);

/** Aviso para abrir no Chrome/Safari e não perder o progresso. */
export function AvisoNavegadorDeApp() {
  if (!emNavegadorDeApp()) return null;
  const ios = /iPhone|iPad/i.test(navigator.userAgent);
  return (
    <div className="rounded-2xl border border-tijolo/50 bg-tijolo-suave px-4 py-3 text-sm" role="alert">
      <b className="block text-tijolo">Abra no navegador para não perder seu progresso</b>
      <span className="text-giz-2">
        Você está no navegador do Instagram, que pode apagar o jogo salvo ao fechar. Toque em <b>⋯</b> no canto da tela e escolha <b>{ios ? 'Abrir no Safari' : 'Abrir no Chrome'}</b> (ou “Abrir no navegador”).
      </span>
    </div>
  );
}

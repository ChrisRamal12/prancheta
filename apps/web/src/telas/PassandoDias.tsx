import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motor } from '../engine/client';
import type { ViewData } from '../engine/views';
import { dinheiro } from '../ui/format';
import { TimeMini } from './Painel';

type Dia = ViewData<'resumoDias'>[number];

/** Tela "Passando os dias": mostra, um dia por vez, o que aconteceu no avanço (jogos, notícias, mercado). */
export function PassandoDias({
  de,
  ate,
  onFim,
  extra,
  simulando,
}: {
  de: number;
  /** null enquanto o motor ainda simula (a tela já aparece, com o dia de partida) */
  ate: number | null;
  onFim: () => void;
  extra?: React.ReactNode;
  simulando?: { data: string; texto: string };
}) {
  const [dias, setDias] = useState<Dia[] | null>(null);
  const [atual, setAtual] = useState(0);
  useEffect(() => {
    if (ate === null) return;
    void motor.view('resumoDias', { de, ate }).then(setDias);
  }, [de, ate]);
  const total = dias?.length ?? 0;
  const terminou = !!dias && atual >= total - 1;
  useEffect(() => {
    if (!dias || terminou) return;
    // dias com algo meu ficam mais tempo na tela
    const d = dias[atual];
    const t = setTimeout(() => setAtual((x) => x + 1), d.meusJogos.length || d.noticias.some((n) => n.minha) ? 2200 : 1100);
    return () => clearTimeout(t);
  }, [dias, atual, terminou]);
  if (!dias) {
    if (!simulando) return null;
    return createPortal(
      <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label="Passando os dias" aria-busy="true">
        <div className="cartao surgir w-full max-w-lg p-5">
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-giz-3">Passando os dias</div>
          <div className="relative mb-4 h-1.5 overflow-hidden rounded-full bg-fundo-inset">
            <div className="barra-carregando absolute inset-y-0 w-1/3 rounded-full bg-canario" />
          </div>
          <section className="rounded-xl bg-lousa-3 p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="titulo-placar text-2xl">{simulando.data}</span>
              <span className="flex items-center gap-1.5 text-xs text-giz-3">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-canario border-t-transparent" /> simulando
              </span>
            </div>
            <p className="mt-2 rounded-lg border-l-4 border-linha bg-lousa-2 px-3 py-2 text-sm text-giz-2">{simulando.texto} Jogos, treinos e mercado do mundo inteiro estão sendo processados.</p>
          </section>
        </div>
      </div>,
      document.body,
    );
  }
  const visiveis = dias.slice(0, atual + 1).slice(-3);
  // portal no body: dentro do cabeçalho (backdrop-blur) o "fixed" ficaria preso ao cabeçalho
  return createPortal(
    <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label="Passando os dias">
      <div className="cartao surgir w-full max-w-lg p-5">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-giz-3">
          <span>
            Passando os dias · {Math.min(atual + 1, total)} de {total}
          </span>
        </div>
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-fundo-inset">
          <div className="h-full rounded-full bg-canario transition-all duration-500" style={{ width: `${((atual + 1) / Math.max(1, total)) * 100}%` }} />
        </div>
        <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
          {visiveis.map((d) => (
            <section key={d.dia} className="surgir rounded-xl bg-lousa-3 p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="titulo-placar text-2xl">{d.data}</span>
                <span className="text-xs text-giz-3">{d.jogosNoMundo ? `${d.jogosNoMundo} jogos no mundo` : 'dia sem jogos'}</span>
              </div>
              {d.meusJogos.map((f) => (
                <div key={f.id} className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-lousa-2 px-3 py-2 text-sm">
                  <TimeMini t={f.casa} tamanho={22} />
                  <span className="num shrink-0 rounded bg-black/40 px-2 text-lg font-bold text-canario">
                    {f.res?.gc} × {f.res?.gf}
                  </span>
                  <TimeMini t={f.fora} tamanho={22} />
                </div>
              ))}
              <ul className="mt-2 space-y-1.5">
                {d.noticias.map((n) => (
                  <li key={n.id} className={`rounded-lg border-l-4 bg-lousa-2 px-3 py-2 text-sm ${n.minha ? 'border-canario font-semibold' : 'border-linha text-giz-2'}`}>
                    {n.titulo}
                  </li>
                ))}
                {d.transferencias.map((t, i) => (
                  <li key={i} className={`rounded-lg border-l-4 bg-lousa-2 px-3 py-2 text-sm ${t.minha ? 'border-grama' : 'border-ceu/60 text-giz-2'}`}>
                    {t.nome}: {t.de} → {t.para}
                    {t.valor ? ` por ${dinheiro(t.valor)}` : ''}
                  </li>
                ))}
                {!d.meusJogos.length && !d.noticias.length && !d.transferencias.length && <li className="text-sm text-giz-3">Treinos e rotina no CT.</li>}
              </ul>
            </section>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {terminou ? (
            <>
              {extra}
              <button className="btn btn-primario px-5" onClick={onFim}>
                Continuar
              </button>
            </>
          ) : (
            <button className="btn btn-sec px-5" onClick={() => setAtual(total - 1)}>
              Pular ›
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

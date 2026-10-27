import { useEffect } from 'react';
import { ConviteComunidade } from '../ui/social';
import { Link, useNavigate } from 'react-router-dom';
import { marcarVistas, NOVIDADES, temNovidade } from '../novidades';
import { useJogo } from '../store';

/** Tela "Novidades": o que mudou em cada atualização do jogo. */
export default function Novidades() {
  const nav = useNavigate();
  const carregado = useJogo((s) => s.carregado);
  useEffect(() => marcarVistas(), []);
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <button className="btn btn-fantasma -ml-2" onClick={() => (window.history.length > 1 ? nav(-1) : nav(carregado ? '/jogo' : '/'))}>
        ← Voltar
      </button>
      <h1 className="titulo-placar text-4xl text-canario">Novidades</h1>
      <p className="text-sm text-giz-2">O que mudou em cada atualização do Prancheta.</p>
      <ConviteComunidade destaque texto="Sugestões, bugs e ideias para as próximas atualizações: fale direto com quem faz o jogo." />
      {NOVIDADES.map((a, i) => (
        <section key={a.id} className="cartao p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="titulo-placar text-2xl">{a.titulo}</h2>
            <span className="flex items-center gap-2 text-xs text-giz-3">
              {i === 0 && <span className="rounded-full bg-canario px-2 py-0.5 font-bold text-[#1a1600]">NOVO</span>}
              {a.data}
            </span>
          </div>
          <ul className="space-y-2">
            {a.itens.map((it, k) => (
              <li key={k} className="flex gap-3 text-sm">
                <span className="mt-0.5 w-24 shrink-0 text-xs font-semibold uppercase tracking-wide text-giz-3">{it.area}</span>
                <span className="text-giz">{it.texto}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Faixa no painel quando há atualização que o jogador ainda não viu. */
export function AvisoNovidade() {
  if (!temNovidade()) return null;
  const a = NOVIDADES[0];
  return (
    <Link to="/novidades" className="flex w-full max-w-3xl items-center gap-3 rounded-2xl border border-canario/40 bg-canario-suave px-4 py-3 text-sm transition hover:border-canario">
      <span className="rounded-full bg-canario px-2 py-0.5 text-xs font-bold text-[#1a1600]">NOVO</span>
      <span className="min-w-0 flex-1">
        <b className="block text-canario">Atualização: {a.titulo}</b>
        <span className="block truncate text-giz-2">{a.itens.slice(0, 3).map((x) => x.area).filter((x, i, xs) => xs.indexOf(x) === i).join(' · ')} e mais</span>
      </span>
      <span className="shrink-0 text-canario">Ver ›</span>
    </Link>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { avancarAteJogo, avancarUmDia, PASSANDO_DIAS, pararAvanco } from '../avanco';
import type { ViewData } from '../engine/views';
import { TimeMini } from './Painel';

const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

const TREINOS: Record<string, [string, string]> = {
  equilibrado: ['Treino normal', 'Trabalho com bola em campo reduzido e finalização. A comissão observa quem briga por vaga.'],
  fisico: ['Treino físico', 'Força, resistência e tiros curtos. Elenco sente, mas ganha fôlego para a sequência.'],
  tatico: ['Treino tático', 'Ajuste de posicionamento e saída de bola. A comissão observa quem briga por vaga.'],
  ataque: ['Treino de ataque', 'Movimentação ofensiva, cruzamentos e finalização de primeira.'],
  defesa: ['Treino defensivo', 'Linha de quatro, coberturas e bola aérea defensiva.'],
  bola_parada: ['Treino de bola parada', 'Escanteios, faltas e pênaltis. Detalhe que decide jogo apertado.'],
  recuperacao: ['Recuperação', 'Regenerativo, fisioterapia e descanso para chegar inteiro no próximo jogo.'],
};

type Dia = NonNullable<ViewData<'diaAgenda'>>;
type JogoDia = Dia['jogos'][number];

const RES = { vitoria: ['VITÓRIA', 'bg-grama text-black'], empate: ['EMPATE', 'bg-lousa-4 text-giz'], derrota: ['DERROTA', 'bg-tijolo text-white'] } as const;

function Placar({ j, rotulo }: { j: JogoDia; rotulo: string }) {
  const f = j.f;
  return (
    <div className="flex items-center justify-between gap-2">
      <Link to={f.casa.tipo === 'clube' ? `/elenco/${f.casa.id}` : '/selecao'} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
        <TimeMini t={f.casa} tamanho={64} nome={false} />
        <b className={`max-w-full truncate text-base sm:text-lg ${j.lado === 0 ? 'text-canario' : ''}`}>{f.casa.nome}</b>
      </Link>
      <div className="flex shrink-0 flex-col items-center gap-1">
        <span className="text-xs font-semibold tracking-[0.2em] text-giz-2">– {rotulo} –</span>
        {f.res ? (
          <span className="titulo-placar text-5xl leading-none">
            {f.res.gc}–{f.res.gf}
          </span>
        ) : (
          <span className="titulo-placar text-4xl leading-none text-giz-2">×</span>
        )}
        {f.res?.pc !== undefined && (
          <span className="text-[11px] text-giz-3">
            ({f.res.pc}–{f.res.pf} pên.)
          </span>
        )}
        {j.resultado && <span className={`rounded-full px-3 py-0.5 text-xs font-bold tracking-wide ${RES[j.resultado][1]}`}>{RES[j.resultado][0]}</span>}
      </div>
      <Link to={f.fora.tipo === 'clube' ? `/elenco/${f.fora.id}` : '/selecao'} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
        <TimeMini t={f.fora} tamanho={64} nome={false} />
        <b className={`max-w-full truncate text-base sm:text-lg ${j.lado === 1 ? 'text-canario' : ''}`}>{f.fora.nome}</b>
      </Link>
    </div>
  );
}

/** Rótulo relativo do dia: hoje, ontem, amanhã, em 3 dias, há 2 dias. */
function relativo(dia: number, hoje: number): string {
  const d = dia - hoje;
  if (d === 0) return 'HOJE';
  if (d === -1) return 'ONTEM';
  if (d === 1) return 'AMANHÃ';
  return d > 0 ? `EM ${d} DIAS` : `HÁ ${-d} DIAS`;
}

/**
 * Cartão do dia no painel (no lugar do "próximo jogo" quando não é dia de jogo):
 * o jogo de ontem, o treino, a manchete do dia e quantos dias faltam para a próxima partida.
 * As setas folheiam a agenda; "+1 dia" e "Próxima partida" passam os dias aqui mesmo.
 */
export function CartaoDoDia() {
  const [ver, setVer] = useState<number | null>(null);
  const { dados } = useView('diaAgenda', ver === null ? {} : { dia: ver });
  const ocupado = useJogo((s) => s.ocupado);
  const modo = useJogo((s) => s.modo);
  const atleta = useJogo((s) => !!s.resumo?.atleta);
  const nav = useNavigate();
  if (!dados) return <section className="cartao h-[22rem] animate-pulse" aria-busy="true" />;
  const d = dados;
  const hoje = d.dia === d.hoje;
  const passando = ocupado === PASSANDO_DIAS;
  // o que o cartão mostra: jogo do dia, jogo de ontem (só em "hoje"), manchete ou treino
  const jogo = d.jogos[0] ?? (hoje && d.ontem ? d.ontem : null);
  const rotuloJogo = jogo ? relativo(jogo.f.dia, d.hoje) : '';
  const tipo: 'jogo' | 'social' | 'treino' = jogo ? 'jogo' : d.manchete ? 'social' : 'treino';
  const posJogo = !!d.ontem && hoje;
  const [tTreino, dTreino] = posJogo ? TREINOS.recuperacao : TREINOS[d.treino ?? 'equilibrado'] ?? TREINOS.equilibrado;
  const meuTime = jogo ? (jogo.lado === 0 ? jogo.f.casa : jogo.f.fora) : null;
  const fundo =
    tipo === 'jogo' && meuTime
      ? `linear-gradient(135deg, color-mix(in srgb, ${meuTime.cores[0]} 55%, #10152a) 0%, color-mix(in srgb, ${meuTime.cores[0]} 25%, #12182e) 100%)`
      : tipo === 'social'
        ? 'linear-gradient(135deg, #1b2350 0%, #141a38 100%)'
        : 'linear-gradient(135deg, #22262f 0%, #171a21 100%)';
  return (
    <section className="space-y-2" aria-label="Cartão do dia">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-sm font-semibold uppercase tracking-[0.14em] text-giz-3">
          📅 Agenda{' '}
          <span className="num text-giz-2">
            {d.jogados}/{d.total}
          </span>
        </span>
        <div className="flex gap-1.5">
          <button className="btn btn-sec px-3 py-1" onClick={() => setVer(d.dia - 1)} disabled={d.dia <= d.inicio || passando} aria-label="Dia anterior">
            ‹
          </button>
          <button className={`btn px-3 py-1 text-sm ${hoje ? 'btn-sec' : 'btn-primario'}`} onClick={() => setVer(null)} disabled={hoje}>
            agora
          </button>
          <button className="btn btn-sec px-3 py-1" onClick={() => setVer(d.dia + 1)} disabled={d.dia >= d.fim || passando} aria-label="Próximo dia">
            ›
          </button>
        </div>
      </div>
      <div className="relative overflow-hidden rounded-[22px] border border-white/10 p-5 sm:p-7" style={{ background: fundo }}>
        <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ background: 'repeating-linear-gradient(120deg, #fff 0 22px, transparent 22px 64px)' }} />
        <div className="relative">
          <div className="flex items-end gap-3" key={d.dia}>
            <span className="titulo-placar surgir text-7xl leading-[0.8]">{d.d}</span>
            <span className="pb-0.5 leading-tight">
              <span className="titulo-placar block text-2xl">
                {MESES[d.mes - 1]} <span className="text-giz-2">{d.semana.toUpperCase()}</span>
              </span>
              <span className="num text-sm font-semibold tracking-widest text-giz-2">{d.ano}</span>
            </span>
          </div>

          {tipo === 'jogo' && jogo && (
            <div className="mt-5 space-y-4">
              <Link to={`/competicao/${jogo.f.comp}`} className="inline-flex rounded-lg bg-canario px-3 py-1 text-sm font-bold uppercase tracking-wide text-[#1a1600]">
                🏆 {jogo.f.compNome} · {jogo.f.fase}
              </Link>
              <Placar j={jogo} rotulo={rotuloJogo} />
            </div>
          )}
          {tipo === 'social' && d.manchete && (
            <div className="mt-6 min-h-[10rem]">
              <span className="text-sm font-semibold uppercase tracking-[0.14em] text-giz-2">💬 {d.manchete.minha ? 'Seu clube' : 'Social'}</span>
              <h3 className="titulo-placar mt-4 text-3xl leading-tight sm:text-4xl">{d.manchete.titulo}</h3>
              <p className="mt-2 text-giz-2">{d.manchete.texto}</p>
            </div>
          )}
          {tipo === 'treino' && (
            <div className="mt-6 min-h-[10rem]">
              <span className="text-sm font-semibold uppercase tracking-[0.14em] text-giz-2">🏋️ Dia a dia</span>
              <h3 className="titulo-placar mt-6 text-3xl sm:text-4xl">{tTreino.toUpperCase()}</h3>
              <p className="mt-2 text-giz-2">{dTreino}</p>
            </div>
          )}

          {d.proximo && (!jogo || jogo.f.id !== d.proximo.f.id) && (
            <Link to={`/partida/${d.proximo.f.id}`} className="mt-4 flex items-center gap-2 text-sm text-giz">
              ⚽{' '}
              {d.proximo.dias === 0 ? (
                <b className="text-canario">Jogo hoje</b>
              ) : (
                <span>
                  Próximo jogo em <b className="text-canario">{d.proximo.dias} {d.proximo.dias === 1 ? 'dia' : 'dias'}</b>
                </span>
              )}
              <span className="text-giz-2">·</span>
              <TimeMini t={d.proximo.lado === 0 ? d.proximo.f.fora : d.proximo.f.casa} tamanho={20} />
              <span className="hidden truncate text-giz-3 sm:inline">({d.proximo.f.compNome})</span>
            </Link>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {tipo === 'jogo' && jogo?.f.res && (
              <>
                <button className="btn btn-primario" onClick={() => nav(`/partida/${jogo.f.id}`)}>
                  ⚽ Rever partida
                </button>
                <button className="btn btn-sec" onClick={() => nav(`/competicao/${jogo.f.comp}`)}>
                  🏆 Tabela
                </button>
              </>
            )}
            {tipo === 'social' && (
              <button className="btn btn-primario" onClick={() => nav('/noticias')}>
                💬 Ver notícias
              </button>
            )}
            {tipo === 'treino' && atleta && (
              <button className="btn btn-sec" onClick={() => nav('/atleta')}>
                🏋️ Minha ficha
              </button>
            )}
            {tipo === 'treino' && !atleta && (
              <>
                <button className="btn btn-sec" onClick={() => nav('/clube')}>
                  🏋️ Treino
                </button>
                <button className="btn btn-sec" onClick={() => nav('/tatica')}>
                  📋 Tática
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      {modo === 'solo' && hoje && (
        <div className="flex gap-2">
          {passando ? (
            <button className="btn btn-sec flex-1 py-3" onClick={pararAvanco}>
              ■ Parar aqui
            </button>
          ) : (
            <>
              <button className="btn btn-sec py-3" onClick={() => void avancarUmDia()} disabled={!!ocupado}>
                +1 dia
              </button>
              <button className="btn btn-primario flex-1 py-3" onClick={() => void avancarAteJogo()} disabled={!!ocupado || !d.proximo}>
                Próxima partida{d.proximo && d.proximo.dias > 0 ? ` (${d.proximo.dias} ${d.proximo.dias === 1 ? 'dia' : 'dias'})` : ''} ⏭
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

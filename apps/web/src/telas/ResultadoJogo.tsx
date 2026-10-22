import { useNavigate } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Modal } from '../ui/comp';
import type { ViewData } from '../engine/views';
import { TimeMini } from './Painel';

type Partida = NonNullable<ViewData<'partida'>>;

/** Texto do resultado para mandar aos amigos. */
function textoCompartilhar(p: Partida): string {
  const f = p.fixture;
  const r = p.res!;
  const gols = r.gols.map((g) => `${r.nomes[g.jogador]} ${g.min}'${g.penalti ? ' (pên.)' : ''}${g.contra ? ' (contra)' : ''}`);
  const linhas = [
    `⚽ ${f.casa.nome} ${r.gc} x ${r.gf} ${f.fora.nome}`,
    `${f.compNome} · ${f.fase}${f.grupo ? ` · ${f.grupo}` : ''}`,
    ...(r.pc !== undefined ? [`Pênaltis: ${r.pc} x ${r.pf}`] : []),
    ...(gols.length ? [`Gols: ${gols.join(', ')}`] : []),
    ...(r.mvp ? [`⭐ Craque do jogo: ${r.nomes[r.mvp]}${r.notas[r.mvp] !== undefined ? ` (${r.notas[r.mvp].toFixed(1)})` : ''}`] : []),
    '',
    `Jogando Prancheta: ${location.origin}`,
  ];
  return linhas.join('\n');
}

async function compartilhar(p: Partida) {
  const texto = textoCompartilhar(p);
  // no celular abre a folha de compartilhamento do sistema; sem ela, vai direto para o WhatsApp
  if (navigator.share) {
    try {
      await navigator.share({ text: texto });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
}

type Res = NonNullable<Partida['res']>;

/**
 * Súmula em duas colunas: embaixo de cada time, os gols dele (com assistência), os cartões e as lesões.
 * Gol contra conta para o time beneficiado (aparece do lado de quem ganhou o gol).
 */
export function Sumula({ res, className = '' }: { res: Res; className?: string }) {
  const lado = (time: 0 | 1) => {
    const dir = time === 0;
    const itens = [
      ...res.gols.filter((g) => g.time === time).map((g) => ({ min: g.min, k: 'g' as const, g })),
      ...res.cartoes.filter((c) => c.time === time).map((c) => ({ min: c.min, k: 'c' as const, c })),
      ...res.lesoes.filter((l) => l.time === time).map((l) => ({ min: l.min, k: 'l' as const, l })),
    ];
    const gols = itens.filter((x) => x.k === 'g').sort((a, b) => a.min - b.min);
    const outros = itens.filter((x) => x.k !== 'g').sort((a, b) => a.min - b.min);
    const linha = (icone: string, min: number, nome: string, extra?: string) => (
      <span className={`inline-flex items-baseline gap-1 ${dir ? 'flex-row-reverse' : ''}`}>
        <span>{icone}</span>
        <span className="num text-giz-3">{min}'</span>
        <span>{nome}</span>
        {extra && <span className="text-xs text-giz-3">{extra}</span>}
      </span>
    );
    return (
      <div className={`min-w-0 space-y-1 text-sm ${dir ? 'text-right' : 'text-left'}`}>
        {gols.map((x, i) =>
          x.k === 'g' ? (
            <div key={'g' + i}>
              <b>{linha('⚽', x.min, res.nomes[x.g.jogador] ?? '?', x.g.penalti ? '(pên.)' : x.g.contra ? '(contra)' : undefined)}</b>
              {x.g.assist && res.nomes[x.g.assist] && <div className="text-xs text-giz-3">assist. {res.nomes[x.g.assist]}</div>}
            </div>
          ) : null,
        )}
        {outros.length > 0 && (
          <div className={`space-y-0.5 text-giz-2 ${gols.length ? 'pt-1' : ''}`}>
            {outros.map((x, i) =>
              x.k === 'c' ? (
                <div key={'c' + i}>{linha(x.c.vermelho ? '🟥' : '🟨', x.min, res.nomes[x.c.jogador] ?? '?')}</div>
              ) : x.k === 'l' ? (
                <div key={'l' + i}>{linha('✚', x.min, res.nomes[x.l.jogador] ?? '?', 'lesão')}</div>
              ) : null,
            )}
          </div>
        )}
      </div>
    );
  };
  if (!res.gols.length && !res.cartoes.length && !res.lesoes.length) return null;
  return (
    <div className={`grid grid-cols-2 gap-x-4 ${className}`}>
      {lado(0)}
      {lado(1)}
    </div>
  );
}

/** Popup de fim de jogo (depois do "simular rápido"): placar, gols com assistências, público e craque. */
export function ResultadoJogo({ id, aberto, onFechar, onDetalhes }: { id: string; aberto: boolean; onFechar: () => void; onDetalhes?: () => void }) {
  const { dados } = useView('partida', { id }, aberto);
  const nav = useNavigate();
  const res = dados?.res;
  const f = dados?.fixture;
  return (
    <Modal aberto={aberto && !!res && !!f} onFechar={onFechar} titulo="Fim de jogo">
      {res && f && dados && (
        <div className="text-center">
          <div className="etiqueta mb-3 space-y-0.5 leading-relaxed">
            <div>
              {f.compNome} · {f.fase}
              {f.grupo ? ` · ${f.grupo}` : ''} · {f.data}
            </div>
            {dados.estadio && (
              <div>
                {dados.estadio.nome}
                {dados.estadio.cidade ? ` · ${dados.estadio.cidade}` : ''}
              </div>
            )}
            {res.publico > 0 && (
              <div className="text-canario">
                Público: {res.publico.toLocaleString('pt-BR')} torcedores
                {dados.estadio?.cap ? ` · ${Math.min(100, Math.round((res.publico / dados.estadio.cap) * 100))}% do estádio` : ''}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <TimeMini t={f.casa} tamanho={56} nome={false} />
              <span className="max-w-full truncate text-sm font-semibold">{f.casa.nome}</span>
              <span className="etiqueta">mandante</span>
            </div>
            <div className="num shrink-0 rounded-xl border border-canario/60 bg-black/40 px-4 py-2 text-5xl font-extrabold text-canario">
              {res.gc} × {res.gf}
            </div>
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <TimeMini t={f.fora} tamanho={56} nome={false} />
              <span className="max-w-full truncate text-sm font-semibold">{f.fora.nome}</span>
              <span className="etiqueta">visitante</span>
            </div>
          </div>
          {res.pc !== undefined && <div className="mt-1 text-sm text-giz-2">pênaltis {res.pc} × {res.pf}</div>}
          <Sumula res={res} className="mt-4 border-t border-borda pt-3" />
          {res.mvp && (
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-lousa-3 px-3 py-2.5 text-sm">
              <span className="etiqueta">Craque do jogo</span>
              <b>{res.nomes[res.mvp]}</b>
              {res.notas[res.mvp] !== undefined && <span className="num rounded bg-grama px-1.5 font-bold text-black">{res.notas[res.mvp].toFixed(1)}</span>}
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              className="btn btn-sec"
              onClick={() => {
                onFechar();
                if (onDetalhes) onDetalhes();
                else nav(`/partida/${id}`);
              }}
            >
              Ver detalhes
            </button>
            <button
              className="btn btn-primario"
              onClick={() => {
                onFechar();
                nav('/jogo');
              }}
            >
              Continuar
            </button>
            <button className="btn btn-fantasma col-span-2 border border-grama/40 text-grama" onClick={() => void compartilhar(dados)}>
              Mandar o resultado no WhatsApp
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/**
 * Liga: depois do "Simular na rodada", a partida só é jogada quando a rodada avança.
 * Fica montado no layout e abre o popup assim que a partida aguardada tiver resultado.
 */
export function ResultadoAguardado() {
  const id = useJogo((s) => s.resultadoAguardado);
  const { dados } = useView('partida', { id }, !!id);
  if (!id || !dados?.res) return null;
  return <ResultadoJogo id={id} aberto onFechar={() => useJogo.getState().setResultadoAguardado(null)} />;
}

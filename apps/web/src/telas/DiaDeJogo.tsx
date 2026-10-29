import { useEffect, useRef, useState } from 'react';
import { useLiga } from '../liga/ligaStore';
import { FORMACOES, NOMES_FORMACAO, type Formacao, type Papel, type Tatica, type TomPrelecao } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Modal } from '../ui/comp';
import type { FixtureView, ViewData } from '../engine/views';
import { TimeMini } from './Painel';

const TONS: { tom: TomPrelecao; nome: string; dica: string }[] = [
  { tom: 'motivar', nome: '🔥 Motivar', dica: 'Rende em jogo grande ou contra time mais forte.' },
  { tom: 'tranquilizar', nome: '🧘 Tranquilizar', dica: 'Rende com o elenco abalado ou sob pressão.' },
  { tom: 'cobrar', nome: '📣 Cobrar', dica: 'Rende depois de derrota; os esquentados não gostam.' },
];

/** Preleção: a conversa com o elenco antes do jogo mexe na moral (e a moral, no rendimento em campo). */
function Prelecao({ fixture, ocupado }: { fixture: string; ocupado?: boolean }) {
  const { dados, recarregar } = useView('prelecaoJogo', { fixture });
  const comando = useJogo((s) => s.comando);
  const [reacao, setReacao] = useState<string | null>(null);
  if (!dados) return null;
  const c = dados.ctx;
  const sinais = [
    c.favorito ? 'vocês são favoritos' : c.azarao ? 'o adversário é mais forte' : 'jogo equilibrado',
    c.grande ? 'jogo grande' : null,
    c.abalado ? 'elenco abalado' : null,
    c.ultimo ? `último jogo: ${c.ultimo === 'V' ? 'vitória' : c.ultimo === 'E' ? 'empate' : 'derrota'}` : null,
  ].filter(Boolean);
  return (
    <div className="mt-3 rounded-xl border border-borda bg-lousa-3 p-3" aria-label="Preleção">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="etiqueta">Preleção</span>
        <span className="text-xs text-giz-3">{sinais.join(' · ')}</span>
      </div>
      {dados.feita ? (
        <p className="text-sm text-giz-2">
          Você escolheu <b className="text-canario">{TONS.find((t) => t.tom === dados.feita)?.nome}</b>. {reacao}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {TONS.map((t) => (
            <button
              key={t.tom}
              className="btn btn-sec flex-col items-start py-2 text-left normal-case"
              disabled={!!ocupado}
              onClick={async () => {
                const r = await comando({ tipo: 'prelecao', fixture, tom: t.tom }, { silencioso: true });
                setReacao(r.msg);
                recarregar();
              }}
            >
              <span className="font-placar text-base font-bold uppercase">{t.nome}</span>
              <span className="font-sans text-xs font-normal tracking-normal text-giz-3">{t.dica}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const MENTALIDADES: [Tatica['mentalidade'], string][] = [
  [1, 'Retranca'],
  [2, 'Defensiva'],
  [3, 'Equilibrada'],
  [4, 'Ofensiva'],
  [5, 'Tudo ao ataque'],
];

function Forma({ f }: { f: ('V' | 'E' | 'D')[] }) {
  if (!f.length) return <span className="text-xs text-giz-3">sem jogos</span>;
  return (
    <span className="flex justify-center gap-0.5">
      {f.map((x, i) => (
        <span key={i} className={`num inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${x === 'V' ? 'bg-grama-suave text-grama' : x === 'E' ? 'bg-lousa-4 text-giz-2' : 'bg-tijolo-suave text-tijolo'}`}>
          {x}
        </span>
      ))}
    </span>
  );
}

/**
 * Tela do dia do jogo: escolha rápida de formação/mentalidade e as três saídas —
 * jogar e assistir (2D ao vivo), simular rápido (resultado em popup) ou ver a prévia do confronto.
 */
export function DiaDeJogo({
  f,
  meuLado,
  alvo,
  ocupado,
  onAoVivo,
  onSimular,
  onTatica,
  iniciar,
  onIniciado,
}: {
  f: FixtureView;
  meuLado: 0 | 1;
  alvo: 'clube' | 'selecao';
  ocupado: boolean;
  onAoVivo: () => void;
  onSimular: () => void;
  onTatica: () => void;
  /** ação já escolhida em outra tela (card do painel) */
  iniciar?: 'aovivo' | 'simular';
  onIniciado?: () => void;
}) {
  // dispara uma vez só (o StrictMode do React roda efeitos duas vezes no desenvolvimento: simularia dois jogos)
  const iniciado = useRef<string | null>(null);
  useEffect(() => {
    if (!iniciar || iniciado.current === iniciar) return;
    iniciado.current = iniciar;
    onIniciado?.();
    if (iniciar === 'aovivo') onAoVivo();
    else onSimular();
    // dispara uma vez por pedido
  }, [iniciar]);
  const { dados: tat } = useView('tatica', { alvo });
  const { dados: previa } = useView('previaPartida', { id: f.id });
  const comando = useJogo((s) => s.comando);
  const modoJogo = useJogo((s) => s.modo);
  const liga = useLiga();
  const aguardando = modoJogo === 'liga' && liga.euPronto;
  const [verPrevia, setVerPrevia] = useState(false);
  const meu = meuLado === 0 ? f.casa : f.fora;
  async function mudar(p: Partial<Tatica>) {
    if (!tat) return;
    const nova = { ...tat.tatica, ...p };
    if (p.formacao) {
      nova.papeis = FORMACOES[p.formacao].map(() => 'padrao' as Papel);
      delete nova.posicoes;
      delete nova.posicoesSem;
    }
    await comando({ tipo: 'tatica', alvo, tatica: nova }, { silencioso: true });
    // nova formação: escalação automática para as novas vagas (dá para ajustar na Tática)
    if (p.formacao) await comando({ tipo: 'escalacao', alvo, escalacao: { titulares: [], reservas: [] } }, { silencioso: true });
  }
  const card = (t: FixtureView['casa'], lado: 'casa' | 'fora') => {
    const pv = previa?.[lado];
    const eu = t.id === meu.id;
    return (
      <div className={`flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-2xl p-3 text-center ${eu ? 'bg-canario-suave ring-1 ring-canario/50' : ''}`}>
        <TimeMini t={t} tamanho={72} nome={false} />
        <div className="titulo-placar text-3xl leading-none">{t.sigla}</div>
        <div className="max-w-full truncate text-sm text-giz-2">{t.nome}</div>
        {pv?.posicao && (
          <div className="text-xs uppercase tracking-wide text-giz-3">
            {pv.posicao.pos}º de {pv.posicao.total}
          </div>
        )}
      </div>
    );
  };
  return (
    <section className="cartao p-5">
      <h2 className="titulo-placar mb-3 text-3xl">Hoje tem jogo</h2>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-giz-2">
        <span className="rounded-md bg-canario px-2 py-0.5 text-xs font-bold uppercase text-[#1a1600]">{f.compNome}</span>
        <span>
          {f.fase}
          {f.grupo ? ` · ${f.grupo}` : ''} · {f.data} · {meuLado === 0 ? 'em casa' : 'fora'}
        </span>
        {previa?.classico && <span className="rounded-md bg-tijolo px-2 py-0.5 text-xs font-bold text-white">CLÁSSICO</span>}
      </div>
      <div className="flex items-center gap-2">
        {card(f.casa, 'casa')}
        <span className="titulo-placar text-3xl text-giz-3">×</span>
        {card(f.fora, 'fora')}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <label className="rounded-xl border border-borda bg-lousa-3 px-3 py-2">
          <span className="etiqueta block">Formação</span>
          <select className="w-full bg-transparent text-base font-semibold outline-none" value={tat?.tatica.formacao ?? ''} onChange={(e) => mudar({ formacao: e.target.value as Formacao })} disabled={!tat || ocupado}>
            {(Object.keys(FORMACOES) as Formacao[]).map((x) => (
              <option key={x} value={x} className="bg-lousa-2">
                {NOMES_FORMACAO[x]}
              </option>
            ))}
          </select>
        </label>
        <label className="rounded-xl border border-borda bg-lousa-3 px-3 py-2">
          <span className="etiqueta block">Mentalidade</span>
          <select className="w-full bg-transparent text-base font-semibold outline-none" value={tat?.tatica.mentalidade ?? 3} onChange={(e) => mudar({ mentalidade: Number(e.target.value) as Tatica['mentalidade'] })} disabled={!tat || ocupado}>
            {MENTALIDADES.map(([v, n]) => (
              <option key={v} value={v} className="bg-lousa-2">
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {modoJogo === 'liga' && f.casa.humano && f.fora.humano && (
        <p className="mt-4 rounded-xl border border-ouro/50 bg-black/30 p-3 text-sm text-giz-2" role="note">
          ⚔ <b className="text-ouro">Duelo entre amigos.</b> O adversário também é um técnico da liga e joga no aparelho dele. Se você assistir, verá o jogo sem as mudanças que ele fizer, então o <b>resultado oficial pode ser diferente</b> do que você viu. O resultado que vale sai quando a rodada avançar, com as escolhas dos dois.
        </p>
      )}
      <button className="btn btn-primario mt-3 w-full py-4 text-lg" onClick={onAoVivo} disabled={ocupado}>
        ▶ Jogar e assistir
      </button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {aguardando ? (
          <button className="btn btn-sec py-3 text-grama" onClick={() => void liga.marcarPronto(false)} title="Toque para desmarcar">
            Pronto ✓ {liga.prontos}/{liga.ativos}
          </button>
        ) : (
          <button className="btn btn-sec py-3" onClick={onSimular} disabled={ocupado}>
            {modoJogo === 'liga' ? 'Simular na rodada' : 'Simular rápido'}
          </button>
        )}
        <button className="btn btn-sec py-3" onClick={() => setVerPrevia(true)}>
          Ver prévia
        </button>
      </div>
      {aguardando && <p className="mt-2 text-center text-xs text-giz-3">A rodada avança quando mais da metade dos treinadores estiver pronta (ou o admin forçar). O resultado aparece aqui.</p>}
      {alvo === 'clube' && <Prelecao fixture={f.id} ocupado={ocupado} />}
      <button className="btn btn-fantasma mt-2 w-full text-sm" onClick={onTatica}>
        Ajustar escalação completa
      </button>
      <Modal aberto={verPrevia} onFechar={() => setVerPrevia(false)} titulo="Prévia do confronto">
        {previa ? <Previa f={f} p={previa} /> : <p className="text-sm text-giz-3">Carregando…</p>}
      </Modal>
    </section>
  );
}

function Previa({ f, p }: { f: FixtureView; p: NonNullable<ViewData<'previaPartida'>> }) {
  const linha = (rot: string, a: React.ReactNode, b: React.ReactNode) => (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-borda py-2 text-sm last:border-0">
      <span className="text-right">{a}</span>
      <span className="etiqueta text-center">{rot}</span>
      <span>{b}</span>
    </div>
  );
  const fav = p.casa.forca - p.fora.forca;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <TimeMini t={f.casa} tamanho={32} />
        <TimeMini t={f.fora} tamanho={32} />
      </div>
      {linha('Força', <b className="num text-lg">{p.casa.forca}</b>, <b className="num text-lg">{p.fora.forca}</b>)}
      {linha('Formação', p.casa.formacao, p.fora.formacao)}
      {linha('Forma', <Forma f={p.casa.forma} />, <Forma f={p.fora.forma} />)}
      {linha('Destaque', p.casa.destaque ? `${p.casa.destaque.nome} (${p.casa.destaque.ovr})` : '—', p.fora.destaque ? `${p.fora.destaque.nome} (${p.fora.destaque.ovr})` : '—')}
      {(p.casa.posicao || p.fora.posicao) && linha('Tabela', p.casa.posicao ? `${p.casa.posicao.pos}º` : '—', p.fora.posicao ? `${p.fora.posicao.pos}º` : '—')}
      <p className="mt-3 text-center text-sm text-giz-2">{Math.abs(fav) < 1.5 ? 'Jogo equilibrado.' : `${fav > 0 ? f.casa.nome : f.fora.nome} chega como favorito.`}</p>
    </div>
  );
}

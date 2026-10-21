import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { Abas, Cartao, Carregando, Vazio } from '../ui/comp';
import { LinhaJogo, TimeMini } from './Painel';
import { Rosto } from '../ui/assets';
import type { ViewData } from '../engine/views';

type Comp = NonNullable<ViewData<'competicao'>>;
type Fase = Comp['fases'][number];

function Tabela({ grupo, meus, faixas }: { grupo: Fase['grupos'][number]; meus: string[]; faixas: Fase['faixas'] }) {
  const cor = (pos: number) => faixas.find((f) => pos >= f.de && pos <= f.ate)?.cor;
  return (
    <div className="rolagem-fina overflow-x-auto">
      <table className="tabela">
        <thead>
          <tr>
            <th className="w-6">#</th>
            <th>Time</th>
            <th className="text-center">P</th>
            <th className="text-center">J</th>
            <th className="text-center">V</th>
            <th className="hidden text-center sm:table-cell">E</th>
            <th className="hidden text-center sm:table-cell">D</th>
            <th className="hidden text-center sm:table-cell">GP</th>
            <th className="hidden text-center sm:table-cell">GC</th>
            <th className="text-center">SG</th>
          </tr>
        </thead>
        <tbody>
          {grupo.linhas.map((l, i) => (
            <tr key={l.time.id} className={meus.includes(l.time.id) ? 'destaque' : ''}>
              <td>
                <span className="num inline-block w-5 rounded text-center text-xs font-bold" style={{ background: cor(i + 1) ? cor(i + 1) + '33' : undefined, color: cor(i + 1) }}>
                  {i + 1}
                </span>
              </td>
              <td className="max-w-40">
                <TimeMini t={l.time} tamanho={20} />
              </td>
              <td className="num text-center font-bold">{l.pts}</td>
              <td className="num text-center">{l.j}</td>
              <td className="num text-center">{l.v}</td>
              <td className="num hidden text-center sm:table-cell">{l.e}</td>
              <td className="num hidden text-center sm:table-cell">{l.d}</td>
              <td className="num hidden text-center sm:table-cell">{l.gp}</td>
              <td className="num hidden text-center sm:table-cell">{l.gc}</td>
              <td className="num text-center">{l.gp - l.gc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Rodadas({ fase }: { fase: Fase }) {
  const nav = useNavigate();
  const rodadas = useMemo(() => {
    const m = new Map<number, typeof fase.jogos>();
    for (const j of fase.jogos) {
      const k = j.rodada;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(j);
    }
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [fase]);
  const primeiraPendente = rodadas.findIndex(([, js]) => js.some((j) => !j.res));
  const [r, setR] = useState(Math.max(0, primeiraPendente === -1 ? rodadas.length - 1 : primeiraPendente));
  useEffect(() => setR(Math.max(0, primeiraPendente === -1 ? rodadas.length - 1 : primeiraPendente)), [fase.nome, primeiraPendente, rodadas.length]);
  if (!rodadas.length) return <Vazio>Sem jogos.</Vazio>;
  const atual = rodadas[r];
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button className="btn btn-sec px-2 py-1" onClick={() => setR(Math.max(0, r - 1))} disabled={r === 0}>
          ◀
        </button>
        <span className="titulo-placar">Rodada {atual[0]}</span>
        <button className="btn btn-sec px-2 py-1" onClick={() => setR(Math.min(rodadas.length - 1, r + 1))} disabled={r === rodadas.length - 1}>
          ▶
        </button>
      </div>
      {atual[1].map((j) => (
        <LinhaJogo key={j.id} f={j} onClick={() => j.res && nav(`/partida/${j.id}`)} />
      ))}
    </div>
  );
}

function Chave({ fase, meus }: { fase: Fase; meus: string[] }) {
  const nav = useNavigate();
  if (!fase.ties.length) return <Vazio>{fase.gerada ? 'Sem confrontos.' : `Aguardando classificados (${fase.participantes}/${fase.esperados}).`}</Vazio>;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {fase.ties.map((t) => (
        <div key={t.id} className={`rounded-xl border p-2 ${[t.a.id, t.b.id].some((x) => meus.includes(x)) ? 'border-canario/50 bg-canario/5' : 'border-white/5 bg-lousa-3/40'}`}>
          {[t.a, t.b].map((x) => (
            <div key={x.id} className={`flex items-center justify-between text-sm ${t.vencedor === x.id ? 'font-bold text-giz' : t.vencedor ? 'text-giz-3' : ''}`}>
              <TimeMini t={x} tamanho={20} />
              <span className="num">
                {t.jogos
                  .map((j) => (j.res ? (j.casa.id === x.id ? j.res.gc : j.res.gf) : '-'))
                  .join(' · ')}
              </span>
            </div>
          ))}
          <div className="mt-1 flex gap-2 text-[11px] text-giz-3">
            {t.jogos.map((j) => (
              <button key={j.id} className="hover:text-canario" onClick={() => j.res && nav(`/partida/${j.id}`)}>
                {j.data.replace(/\/\d{4}$/, '')}
                {j.res?.pc !== undefined ? ` (pên ${j.res.pc}-${j.res.pf})` : ''}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

type Estat = NonNullable<ViewData<'competicao'>>['estatisticas'];
type LinhaEstat = Estat['gols'][number];

function ListaLideres({ titulo, linhas, valor, rotulo, vazio }: { titulo: string; linhas: LinhaEstat[]; valor: (l: LinhaEstat) => string | number; rotulo: string; vazio: string }) {
  const nav = useNavigate();
  return (
    <section className="min-w-0">
      <h3 className="titulo-placar titulo-cartao mb-2 text-lg">{titulo}</h3>
      {!linhas.length && <Vazio>{vazio}</Vazio>}
      <ol className="space-y-1.5">
        {linhas.map((l, i) => (
          <li key={l.id}>
            <button onClick={() => nav(`/jogador/${l.id}`)} className={`linha-lista flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-sm transition hover:bg-lousa-4 ${i === 0 ? 'ring-1 ring-canario/50' : ''}`}>
              <span className={`num w-5 text-center font-bold ${i === 0 ? 'text-canario' : 'text-giz-3'}`}>{i + 1}</span>
              <Rosto id={l.id} tamanho={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{l.nome}</span>
                <span className="flex items-center gap-1 text-xs text-giz-3">
                  <TimeMini t={l.time} tamanho={14} nome={false} /> <span className="truncate">{l.time.nome}</span> · {l.j} j
                </span>
              </span>
              <span className="text-right">
                <b className="num block text-xl leading-none">{valor(l)}</b>
                <span className="text-[10px] uppercase text-giz-3">{rotulo}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Estatisticas({ e, premios }: { e: Estat; premios: NonNullable<ViewData<'competicao'>>['premios'] }) {
  const individuais = premios.filter((p) => !p.id.startsWith('selecao_'));
  const selecao = premios.filter((p) => p.id.startsWith('selecao_'));
  return (
    <div className="space-y-5">
      {individuais.length > 0 && (
        <div>
          <h3 className="titulo-placar titulo-cartao mb-2 text-lg">Prêmios</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {individuais.map((p) => (
              <Link key={p.id} to={p.jogador ? `/jogador/${p.jogador}` : '#'} className="flex items-center gap-3 rounded-xl border border-canario/30 bg-canario-suave p-3">
                {p.jogador && <Rosto id={p.jogador} tamanho={40} />}
                <span className="min-w-0">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-canario">{p.nome}</span>
                  <span className="block truncate font-semibold">{p.nomeJogador}</span>
                  <span className="block truncate text-xs text-giz-3">{p.valor}</span>
                </span>
              </Link>
            ))}
          </div>
          {selecao.length > 0 && (
            <p className="mt-2 text-sm text-giz-2">
              <b className="text-giz">Seleção do campeonato:</b> {selecao.map((p) => `${p.nomeJogador} (${p.valor})`).join(' · ')}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <ListaLideres titulo="Artilharia" linhas={e.gols} valor={(l) => l.g} rotulo="gols" vazio="Nenhum gol ainda." />
        <ListaLideres titulo="Assistências" linhas={e.assistencias} valor={(l) => l.a} rotulo="assist." vazio="Nenhuma assistência ainda." />
        <ListaLideres titulo="Goleiros menos vazados" linhas={e.goleiros} valor={(l) => l.mediaGs.toFixed(2)} rotulo={'sofr./jogo'} vazio="Poucos jogos para o ranking de goleiros." />
      </div>
      {e.notas.length > 0 && (
        <div className="lg:w-1/3">
          <ListaLideres titulo="Melhores notas" linhas={e.notas} valor={(l) => l.nota.toFixed(2)} rotulo="média" vazio="" />
        </div>
      )}
    </div>
  );
}

export default function Competicao() {
  const { id } = useParams();
  const { dados } = useView('competicao', { id });
  const [fase, setFase] = useState<number | null>(null);
  const [aba, setAba] = useState<'tabela' | 'jogos' | 'estatisticas'>('tabela');
  if (!dados) return <Carregando />;
  const fi = fase ?? dados.faseAtual;
  const f = dados.fases[fi];
  return (
    <div className="space-y-3">
      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="titulo-placar text-2xl">
            {dados.nome} {dados.ano}
          </h1>
          {dados.campeao && (
            <span className="flex items-center gap-2 rounded-full bg-canario/15 px-3 py-1 text-sm text-canario">
              🏆 <TimeMini t={dados.campeao} tamanho={20} />
            </span>
          )}
        </div>
        {dados.fases.length > 1 && (
          <div className="rolagem-fina mt-3 flex gap-1 overflow-x-auto">
            {dados.fases.map((s, i) => (
              <button key={i} onClick={() => setFase(i)} className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${i === fi ? 'bg-canario text-black' : s.concluida ? 'bg-lousa-3 text-giz-2' : s.gerada ? 'bg-lousa-4 text-giz' : 'bg-lousa-3/40 text-giz-3'}`}>
                {s.nome}
              </button>
            ))}
          </div>
        )}
      </Cartao>
      <Cartao>
        <Abas
          abas={[
            { id: 'tabela', nome: f?.tipo === 'mata' ? 'Confrontos' : 'Classificação' },
            ...(f?.tipo !== 'mata' ? [{ id: 'jogos' as const, nome: 'Rodadas' }] : []),
            { id: 'estatisticas', nome: 'Estatísticas e prêmios' },
          ]}
          atual={aba}
          onChange={setAba}
        />
        {aba === 'estatisticas' ? (
          <Estatisticas e={dados.estatisticas} premios={dados.premios} />
        ) : !f ? null : f.tipo === 'mata' ? (
          <Chave fase={f} meus={dados.meus} />
        ) : aba === 'jogos' ? (
          <Rodadas fase={f} />
        ) : f.grupos.length ? (
          <div className={`grid gap-4 ${f.grupos.length > 1 ? 'md:grid-cols-2' : ''}`}>
            {f.grupos.map((g) => (
              <div key={g.nome}>
                {f.grupos.length > 1 && <div className="etiqueta mb-1">{g.nome}</div>}
                <Tabela grupo={g} meus={dados.meus} faixas={f.faixas} />
              </div>
            ))}
          </div>
        ) : (
          <Vazio>Aguardando definição dos participantes ({f.participantes}/{f.esperados}).</Vazio>
        )}
        {f && f.faixas.length > 0 && aba === 'tabela' && (
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-giz-3">
            {f.faixas.map((x) => (
              <span key={x.rotulo} className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: x.cor }} />
                {x.rotulo}
              </span>
            ))}
          </div>
        )}
      </Cartao>
    </div>
  );
}

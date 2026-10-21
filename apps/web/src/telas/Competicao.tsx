import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { Abas, Cartao, Carregando, Vazio } from '../ui/comp';
import { LinhaJogo, TimeMini } from './Painel';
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

export default function Competicao() {
  const { id } = useParams();
  const { dados } = useView('competicao', { id });
  const [fase, setFase] = useState<number | null>(null);
  const [aba, setAba] = useState<'tabela' | 'jogos' | 'artilharia'>('tabela');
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
            { id: 'artilharia', nome: 'Artilharia' },
          ]}
          atual={aba}
          onChange={setAba}
        />
        {aba === 'artilharia' ? (
          <ol className="space-y-1 text-sm">
            {dados.artilharia.map((a, i) => (
              <li key={a.id} className="flex justify-between">
                <span>
                  <span className="num mr-2 text-giz-3">{i + 1}.</span>
                  {a.nome} <span className="text-xs text-giz-3">{a.time}</span>
                </span>
                <b className="num">{a.gols}</b>
              </li>
            ))}
            {!dados.artilharia.length && <Vazio>Nenhum gol ainda.</Vazio>}
          </ol>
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

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { Abas, Carregando } from '../ui/comp';
import type { ViewData } from '../engine/views';
import { TimeMini } from './Painel';

type ItemComp = ViewData<'competicoes'>[number];

/** Cartão de prévia: trecho da tabela do meu grupo ou meu confronto (Figma: cartão com marcador canário). */
function Previa({ c }: { c: ItemComp }) {
  const nav = useNavigate();
  const p = c.previa;
  if (!p) return null;
  return (
    <button onClick={() => nav(`/competicao/${c.id}`)} className="cartao flex min-w-0 flex-col gap-3 p-4 text-left transition hover:border-linha">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="titulo-placar titulo-cartao truncate text-lg">{c.nome}</div>
          <div className="truncate pl-3.5 text-xs text-giz-3">{p.fase}</div>
        </div>
        {p.tipo === 'tabela' ? (
          <span className="shrink-0 text-right">
            <span className="num block text-3xl font-bold leading-none text-canario">{p.posicao}º</span>
            <span className="text-[10px] uppercase text-giz-3">de {p.total}</span>
          </span>
        ) : (
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${p.situacao === 'Eliminado' ? 'bg-tijolo-suave text-tijolo' : p.situacao === 'A disputar' || p.situacao === 'Em disputa' ? 'bg-lousa-4 text-giz-2' : 'bg-grama-suave text-grama'}`}>{p.situacao}</span>
        )}
      </div>
      {p.tipo === 'tabela' ? (
        <table className="w-full text-sm">
          <tbody>
            {p.linhas.map((l) => {
              const faixa = p.faixas.find((x) => l.pos >= x.de && l.pos <= x.ate);
              return (
                <tr key={l.time.id} className={l.meu ? 'bg-canario-suave' : ''}>
                  <td className="w-8 rounded-l-md py-1 pl-2">
                    <span className="num inline-flex h-5 w-5 items-center justify-center rounded text-xs font-bold" style={faixa ? { background: faixa.cor + '33', color: faixa.cor } : undefined}>
                      {l.pos}
                    </span>
                  </td>
                  <td className="max-w-0 py-1">
                    <span className={`flex items-center gap-1.5 truncate ${l.meu ? 'font-semibold text-canario' : ''}`}>
                      <TimeMini t={l.time} tamanho={18} nome={false} />
                      <span className="truncate">{l.time.nome}</span>
                    </span>
                  </td>
                  <td className="num w-8 py-1 text-right text-giz-3">{l.j}</td>
                  <td className="num w-10 rounded-r-md py-1 pr-2 text-right font-bold">{l.pts}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-lousa-3 px-3 py-2.5 text-sm">
          <TimeMini t={p.eu} tamanho={24} />
          <span className="num text-lg font-bold">{p.placar ?? '×'}</span>
          {p.adversario ? <TimeMini t={p.adversario} tamanho={24} /> : <span className="text-giz-3">a definir</span>}
        </div>
      )}
    </button>
  );
}

type Filtro = 'minhas' | 'nacionais' | 'estaduais' | 'continentais' | 'selecoes' | 'base';

export default function Competicoes() {
  const { dados } = useView('competicoes');
  const [f, setF] = useState<Filtro>('minhas');
  const nav = useNavigate();
  const lista = useMemo(() => {
    if (!dados) return [];
    return dados.filter((c) => {
      switch (f) {
        case 'minhas':
          return c.minha;
        case 'nacionais':
          return ['BRA_A', 'BRA_B', 'BRA_C', 'BRA_D', 'CDB', 'SUPER', 'NE', 'SULSE', 'NORTE', 'CO', 'VERDE'].includes(c.tipo);
        case 'estaduais':
          return c.tipo.startsWith('EST_');
        case 'continentais':
          return ['LIB', 'SUL', 'RECOPA'].includes(c.tipo);
        case 'selecoes':
          return c.selecoes;
        case 'base':
          return c.base;
      }
      return true;
    });
  }, [dados, f]);
  if (!dados) return <Carregando />;
  const previas = dados.filter((c) => c.minha && c.previa);
  return (
    <div className="space-y-4">
      <h1 className="titulo-placar text-4xl">Tabelas</h1>
      {previas.length > 0 && (
        <section>
          <h2 className="etiqueta mb-2">Onde estou agora</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {previas.map((c) => (
              <Previa key={c.id} c={c} />
            ))}
          </div>
        </section>
      )}
    <div className="cartao p-4 sm:p-5">
      <h2 className="titulo-placar titulo-cartao mb-3 text-xl">Todas as competições</h2>
      <Abas
        abas={[
          { id: 'minhas', nome: 'Minhas' },
          { id: 'nacionais', nome: 'Nacionais' },
          { id: 'estaduais', nome: 'Estaduais' },
          { id: 'continentais', nome: 'CONMEBOL' },
          { id: 'selecoes', nome: 'Seleções' },
          { id: 'base', nome: 'Base' },
        ]}
        atual={f}
        onChange={setF}
      />
      <ul className="grid gap-2 sm:grid-cols-2">
        {lista.map((c) => (
          <li key={c.id}>
            <button className="linha-lista flex w-full items-center justify-between gap-2 p-3 text-left transition hover:bg-lousa-4" onClick={() => nav(`/competicao/${c.id}`)}>
              <div className="min-w-0">
                <div className="truncate font-semibold">{c.nome}</div>
                <div className="text-xs text-giz-3">
                  {c.ano} {c.encerrada ? `· campeão: ${c.campeao}` : '· em andamento'}
                </div>
              </div>
              {c.minha && <span className="rounded-full bg-canario/20 px-2 text-xs text-canario">você</span>}
            </button>
          </li>
        ))}
        {!lista.length && <li className="text-sm text-giz-3">Nenhuma competição nesta categoria.</li>}
      </ul>
    </div>
    </div>
  );
}

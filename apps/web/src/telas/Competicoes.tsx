import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { Abas, Carregando } from '../ui/comp';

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
  return (
    <div className="cartao p-3 sm:p-4">
      <h1 className="titulo-placar mb-3 text-2xl">Competições</h1>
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
            <button className="flex w-full items-center justify-between gap-2 rounded-xl bg-lousa-3/50 p-3 text-left hover:bg-lousa-3" onClick={() => nav(`/competicao/${c.id}`)}>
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
  );
}

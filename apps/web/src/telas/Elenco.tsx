import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { Abas, Barra, Carregando, Ovr, PosBadge } from '../ui/comp';
import { Rosto } from '../ui/assets';
import { dinheiro } from '../ui/format';
import type { LinhaJogador } from '../engine/views';
import { TimeMini } from './Painel';

type Ord = 'pos' | 'ovr' | 'rend' | 'idade' | 'cond' | 'salario' | 'valor' | 'jogos';

const NOMES_ORD: Record<Ord, string> = { pos: 'Posição', ovr: 'Overall', rend: 'Rendimento atual', idade: 'Idade (mais novos)', cond: 'Condição física', salario: 'Salário', valor: 'Valor de mercado', jogos: 'Jogos na temporada' };

/** Rendimento atual: overall na posição descontando cansaço, moral e forma (só do próprio clube). */
export const rendimento = (j: LinhaJogador, ovrNaPos = j.ovr) => (j.fator === undefined ? ovrNaPos : Math.round(ovrNaPos * j.fator));

export function Rend({ j, ovrNaPos = j.ovr }: { j: LinhaJogador; ovrNaPos?: number }) {
  const r = rendimento(j, ovrNaPos);
  const d = r - ovrNaPos;
  return (
    <span className="num inline-flex items-baseline gap-0.5 font-bold" title={j.lesao ? 'Lesionado: não joga' : `Rende ${r} hoje (overall ${ovrNaPos}): condição ${j.cond}%, moral ${j.moral}, forma ${j.forma}`}>
      <span className={`text-base ${j.lesao || d <= -6 ? 'text-tijolo' : d <= -2 ? 'text-ouro' : d >= 2 ? 'text-canario' : 'text-giz'}`}>{j.lesao ? '—' : r}</span>
      {/* ±1 é oscilação normal de moral/forma: só mostra a diferença que pesa */}
      {!j.lesao && Math.abs(d) >= 2 && <span className={`text-[10px] ${d < 0 ? 'text-tijolo' : 'text-canario'}`}>{d > 0 ? `+${d}` : d}</span>}
    </span>
  );
}

export function Status({ j }: { j: LinhaJogador }) {
  return (
    <span className="inline-flex gap-1 text-xs">
      {j.lesao && <span title={`${j.lesao.tipo} (${j.lesao.dias} dias)`} className="rounded bg-tijolo/25 px-1 text-tijolo">✚{j.lesao.dias}d</span>}
      {j.suspenso && <span title="Suspenso" className="rounded bg-tijolo/25 px-1 text-tijolo">SUSP</span>}
      {j.convocado && <span title={`Convocado: ${j.convocado}`} className="rounded bg-ceu/20 px-1 text-ceu">{j.convocado}</span>}
      {j.emprestado && <span title={`Emprestado pelo ${j.emprestado}`} className="rounded bg-white/10 px-1 text-giz-2">EMP</span>}
      {j.listado && <span title="Na lista de negociáveis" className="rounded bg-canario/20 px-1 text-canario">$</span>}
      {j.insatisfeito && <span title="Insatisfeito" className="rounded bg-tijolo/20 px-1">😠</span>}
    </span>
  );
}

/** `semOrdenacao`: a lista já vem ordenada de fora (ex.: busca do mercado) e o seletor do celular some. */
export function TabelaJogadores({ jogadores, onClick, mostrarClube = false, semOrdenacao = false }: { jogadores: LinhaJogador[]; onClick: (id: string) => void; mostrarClube?: boolean; semOrdenacao?: boolean }) {
  const [ord, setOrd] = useState<Ord>('pos');
  const comRend = jogadores.some((j) => j.fator !== undefined);
  const lista = useMemo(() => {
    const l = [...jogadores];
    const f: Record<Ord, (a: LinhaJogador, b: LinhaJogador) => number> = {
      pos: () => 0,
      ovr: (a, b) => b.ovr - a.ovr,
      rend: (a, b) => (b.lesao ? -1 : rendimento(b)) - (a.lesao ? -1 : rendimento(a)),
      idade: (a, b) => a.idade - b.idade,
      cond: (a, b) => b.cond - a.cond,
      salario: (a, b) => b.salario - a.salario,
      valor: (a, b) => b.valor - a.valor,
      jogos: (a, b) => b.jogos - a.jogos,
    };
    if (ord !== 'pos') l.sort(f[ord]);
    return l;
  }, [jogadores, ord]);
  const th = (o: Ord, nome: string, cls = '') => (
    <th className={`cursor-pointer select-none ${cls} ${ord === o ? 'text-canario' : ''}`} onClick={() => setOrd(o)}>
      {nome}
    </th>
  );
  return (
    <div>
      {/* no celular várias colunas ficam ocultas: a ordenação vai para um seletor */}
      <label className={`mb-2 flex items-center gap-2 sm:hidden ${semOrdenacao ? 'hidden' : ''}`}>
        <span className="etiqueta shrink-0">Ordenar por</span>
        <select className="campo-input py-1.5" value={ord} onChange={(e) => setOrd(e.target.value as Ord)}>
          {(Object.keys(NOMES_ORD) as Ord[]).filter((o) => o !== 'rend' || comRend).map((o) => (
            <option key={o} value={o}>
              {NOMES_ORD[o]}
            </option>
          ))}
        </select>
      </label>
      <div className="rolagem-fina overflow-x-auto sm:max-h-[70vh] sm:overflow-auto">
        <table className="tabela">
          <thead>
            <tr>
              {th('pos', 'Pos')}
              <th>Jogador</th>
              {th('ovr', 'Ovr', 'text-center')}
              {comRend && th('rend', 'Rend.', 'text-center')}
              {th('idade', 'Id', 'text-center')}
              {th('cond', 'Físico', 'hidden sm:table-cell')}
              <th className="hidden md:table-cell">Moral</th>
              {th('jogos', 'J/G', 'hidden sm:table-cell text-center')}
              {th('salario', 'Salário', 'hidden lg:table-cell text-right')}
              {th('valor', 'Valor', 'hidden md:table-cell text-right')}
              <th className="hidden lg:table-cell">Contrato</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((j) => (
              <tr key={j.id} className="clicavel" onClick={() => onClick(j.id)}>
                <td>
                  <PosBadge pos={j.pos} />
                </td>
                <td>
                  <div className="flex items-center gap-2">
                    <Rosto id={j.asset} nac={j.nac} tamanho={32} />
                    <div className="min-w-0">
                      <div className="truncate font-semibold">
                        {j.apelido} <Status j={j} />
                      </div>
                      <div className="truncate text-xs text-giz-3">
                        {j.nac}
                        {mostrarClube ? ` · ${j.clubeNome}` : ''}
                        {j.gerado ? ' · gerado' : ''}
                        {j.pot ? ` · pot. ${j.pot[0]}–${j.pot[1]}` : ''}
                        {mostrarClube && <span className="md:hidden"> · {dinheiro(j.valor)}</span>}
                      </div>
                      {!mostrarClube && (
                        <div className="mt-1 w-24 sm:hidden" title={`Condição ${j.cond}%`}>
                          <Barra v={j.cond} />
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="text-center">
                  <Ovr v={j.ovr} />
                </td>
                {comRend && (
                  <td className="text-center">
                    <Rend j={j} />
                  </td>
                )}
                <td className="num text-center">{j.idade}</td>
                <td className="hidden w-24 sm:table-cell">
                  <Barra v={j.cond} />
                </td>
                <td className="hidden w-20 md:table-cell">
                  <Barra v={j.moral} />
                </td>
                <td className="num hidden text-center sm:table-cell">
                  {j.jogos}/{j.gols}
                </td>
                <td className="num hidden text-right lg:table-cell">{dinheiro(j.salario)}</td>
                <td className="num hidden text-right md:table-cell">{dinheiro(j.valor)}</td>
                <td className="hidden text-xs text-giz-3 lg:table-cell">{j.contratoFim}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-giz-3">{comRend && 'Rend. = quanto rende hoje (overall menos cansaço, moral e forma) · '}✚ lesionado (dias) · SUSP suspenso · sigla azul = convocado · EMP emprestado · $ negociável · 😠 insatisfeito</p>
    </div>
  );
}

export default function Elenco() {
  const { clube } = useParams();
  const [aba, setAba] = useState<'pro' | 'base'>('pro');
  const { dados } = useView('elenco', { clube, base: aba === 'base' });
  const nav = useNavigate();
  if (!dados) return <Carregando />;
  return (
    <div className="cartao p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="titulo-placar flex items-center gap-2 text-2xl">
          <TimeMini t={dados.clube} tamanho={32} nome={false} /> Elenco — {dados.clube.nome}
        </h1>
        <span className="text-sm text-giz-3">
          {dados.jogadores.length} jogadores · folha {dinheiro(dados.folha)}/mês
        </span>
      </div>
      {dados.proprio && <Abas abas={[{ id: 'pro', nome: 'Profissional' }, { id: 'base', nome: 'Base' }]} atual={aba} onChange={setAba} />}
      <TabelaJogadores jogadores={dados.jogadores} onClick={(id) => nav(`/jogador/${id}`)} />
    </div>
  );
}

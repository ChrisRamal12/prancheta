import { Link } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { Barra, Cartao, Carregando, Vazio } from '../ui/comp';
import { corOvr, dinheiro } from '../ui/format';
import { BotaoAposentar, SeloBeta } from './PainelAtleta';

// grupos de atributos (índices de ATTR_NOMES no motor)
const GRUPOS: { nome: string; idx: number[] }[] = [
  { nome: 'Técnica', idx: [0, 1, 2, 3, 4, 5] },
  { nome: 'Defesa', idx: [6, 7, 10] },
  { nome: 'Mental', idx: [8, 9, 11, 12, 13] },
  { nome: 'Físico', idx: [14, 15, 16, 17] },
  { nome: 'Goleiro', idx: [18, 19, 20] },
];

/** Ficha completa do atleta (carreira de jogador): atributos, posições, contrato, números e conquistas. */
export default function FichaAtleta() {
  const { dados: a } = useView('atleta');
  if (a === undefined) return <Carregando />;
  if (!a) return <Vazio>Esta tela é da carreira de jogador.</Vazio>;
  const goleiro = a.linha.pos === 'GOL';
  const grupos = GRUPOS.filter((g) => (goleiro ? g.nome !== 'Defesa' : g.nome !== 'Goleiro'));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="titulo-placar text-4xl text-giz">{a.linha.apelido}</h1>
        <SeloBeta />
        <span className="text-sm text-giz-3">
          {a.linha.nome} · {a.idade} anos · nascido em {a.nasc} · {a.alt ? `${a.alt} cm · ` : ''}pé {a.pe === 'D' ? 'direito' : a.pe === 'E' ? 'esquerdo' : 'ambidestro'}
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao titulo="Atributos" className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            {grupos.map((g) => (
              <div key={g.nome}>
                <div className="etiqueta mb-1.5">{g.nome}</div>
                <ul className="space-y-1.5">
                  {g.idx.map((i) => {
                    const at = a.attrs[i];
                    return (
                      <li key={at.nome} className="grid grid-cols-[1fr_2.25rem] items-center gap-x-2 text-sm">
                        <span className="text-giz-2">{at.nome}</span>
                        <b className="num text-right" style={{ color: corOvr(at.v) }}>
                          {at.v}
                        </b>
                        <span className="col-span-2">
                          <Barra v={at.v} max={99} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </Cartao>
        <div className="space-y-4">
          <Cartao titulo="Nas posições">
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {a.posicoes.map((p) => (
                <div key={p.pos} className={`rounded-lg py-1.5 ${p.pos === a.linha.pos ? 'bg-canario-suave ring-1 ring-canario/50' : 'bg-lousa-3/60'}`}>
                  <div className="text-[11px] font-semibold text-giz-3">{p.pos}</div>
                  <div className="num text-lg font-bold" style={{ color: corOvr(p.v) }}>
                    {p.v}
                  </div>
                </div>
              ))}
            </div>
          </Cartao>
          <Cartao titulo="Contrato">
            <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
              <dt className="text-giz-3">Clube</dt>
              <dd>{a.clube ? a.clube.nome : 'livre'}</dd>
              <dt className="text-giz-3">Salário</dt>
              <dd>{dinheiro(a.contrato.salario)}/mês</dd>
              <dt className="text-giz-3">Até</dt>
              <dd>{a.clube ? a.contrato.fim : '—'}</dd>
              <dt className="text-giz-3">Multa</dt>
              <dd>{dinheiro(a.contrato.multa)}</dd>
              <dt className="text-giz-3">Valor de mercado</dt>
              <dd>{dinheiro(a.valor)}</dd>
              {a.emprestimo && (
                <>
                  <dt className="text-giz-3">Empréstimo</dt>
                  <dd>
                    do {a.emprestimo.de} até {a.emprestimo.fim}
                  </dd>
                </>
              )}
            </dl>
          </Cartao>
        </div>
      </div>
      {a.historicoOvr.length >= 2 && <Evolucao pontos={a.historicoOvr} pot={a.potencial} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Carreira">
          <div className="mb-3 grid grid-cols-4 gap-2 text-center">
            {[
              ['Jogos', a.carreira.j],
              ['Gols', a.carreira.g],
              ['Assist.', a.carreira.a],
              ['Títulos', a.carreira.titulos],
            ].map(([r, v]) => (
              <div key={r} className="rounded-xl bg-lousa-3/60 py-2">
                <div className="num text-xl font-bold">{v}</div>
                <div className="text-[11px] text-giz-3">{r}</div>
              </div>
            ))}
          </div>
          <p className="mb-2 text-sm text-giz-2">
            Seleção: {a.carreira.selecao.j} jogos, {a.carreira.selecao.g} gols · profissional desde {a.carreira.inicio}
          </p>
          {a.hist.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-giz-3">
                  <th className="py-1 font-medium">Ano</th>
                  <th className="font-medium">Clube</th>
                  <th className="text-right font-medium">J</th>
                  <th className="text-right font-medium">G</th>
                </tr>
              </thead>
              <tbody>
                {a.hist
                  .slice()
                  .reverse()
                  .map((h, i) => (
                    <tr key={i} className="border-t border-borda">
                      <td className="num py-1">{h.ano}</td>
                      <td>
                        {h.clube ? (
                          <Link to={`/elenco/${h.clube}`} className="hover:underline">
                            {h.clubeNome}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="num text-right">{h.j}</td>
                      <td className="num text-right">{h.g}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </Cartao>
        <Cartao titulo="Temporada por competição">
          {!a.temporada.porComp.length && <Vazio>Sem jogos nesta temporada.</Vazio>}
          <table className="w-full text-sm">
            <tbody>
              {a.temporada.porComp.map((c) => (
                <tr key={c.comp} className="border-t border-borda first:border-0">
                  <td className="py-1.5">
                    {c.comp} {c.selecao && <span className="text-xs text-ceu">seleção</span>}
                  </td>
                  <td className="num text-right">{c.j} j</td>
                  <td className="num text-right">{c.g} g</td>
                  <td className="num text-right">{c.a} a</td>
                  <td className="num text-right text-giz-2">{c.media ? c.media.toFixed(1) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cartao>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Prêmios">
          {!a.premios.length && <Vazio>Nenhum prêmio individual ainda.</Vazio>}
          <ul className="space-y-1 text-sm">
            {a.premios.map((p, i) => (
              <li key={i}>
                🏅 {p.nome} <span className="text-giz-3">· {p.ano}</span>
              </li>
            ))}
          </ul>
        </Cartao>
        <Cartao titulo="Conquistas">
          {!a.conquistas.length && <Vazio>Estreia, primeiro gol, convocação… elas aparecem aqui.</Vazio>}
          <ul className="space-y-1.5 text-sm">
            {a.conquistas.map((c) => (
              <li key={c.id}>
                <b>{c.nome}</b> <span className="text-xs text-giz-3">· {c.data}</span>
                <div className="text-xs text-giz-3">{c.desc}</div>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
      {a.podeAposentar && !a.aposentado && (
        <div className="flex justify-end">
          <BotaoAposentar />
        </div>
      )}
    </div>
  );
}

/** Overall mês a mês (com a faixa do potencial ao fundo). */
function Evolucao({ pontos, pot }: { pontos: { ovr: number; data: string }[]; pot: [number, number] | null }) {
  const W = 600;
  const H = 160;
  const vals = pontos.map((p) => p.ovr);
  const min = Math.floor(Math.min(...vals) - 2);
  const max = Math.ceil(Math.max(...vals, pot?.[1] ?? 0) + 1);
  const x = (i: number) => 30 + (i / Math.max(1, pontos.length - 1)) * (W - 50);
  const y = (v: number) => H - 20 - ((v - min) / Math.max(1, max - min)) * (H - 35);
  const linha = pontos.map((p, i) => `${x(i)},${y(p.ovr)}`).join(' ');
  return (
    <Cartao titulo="Evolução do overall">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" role="img" aria-label={`Overall de ${vals[0]} para ${vals[vals.length - 1]}`}>
        {pot && <rect x={30} width={W - 50} y={y(pot[1])} height={Math.max(2, y(pot[0]) - y(pot[1]))} fill="rgba(255,212,0,.08)" />}
        {pot && (
          <text x={W - 22} y={y(pot[1]) + 12} textAnchor="end" fontSize="11" fill="rgba(255,212,0,.6)">
            potencial
          </text>
        )}
        <polyline points={linha} fill="none" stroke="#2bd576" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {pontos.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.ovr)} r={i === pontos.length - 1 ? 5 : 3} fill={i === pontos.length - 1 ? '#ffd400' : '#2bd576'} />
        ))}
        <text x={x(0)} y={H - 4} fontSize="11" fill="#9fb1a7">
          {pontos[0].data}
        </text>
        <text x={x(pontos.length - 1)} y={H - 4} textAnchor="end" fontSize="11" fill="#9fb1a7">
          {pontos[pontos.length - 1].data}
        </text>
        <text x={x(pontos.length - 1)} y={y(vals[vals.length - 1]) - 9} textAnchor="end" fontSize="13" fontWeight="700" fill="#ffd400">
          {Math.round(vals[vals.length - 1])}
        </text>
        <text x={x(0) + 6} y={y(vals[0]) - 9} fontSize="12" fill="#9fb1a7">
          {Math.round(vals[0])}
        </text>
      </svg>
    </Cartao>
  );
}

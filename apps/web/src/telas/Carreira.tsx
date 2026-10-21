import { useView } from '../ui/hooks';
import { Barra, Cartao, Carregando, Vazio } from '../ui/comp';

export default function Carreira() {
  const { dados } = useView('carreira');
  const { dados: ranking } = useView('rankingTreinadores');
  if (!dados) return <Carregando />;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 [&>*]:min-w-0">
      <Cartao titulo={dados.nome} className="lg:col-span-2">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="etiqueta">Reputação</div>
            <div className="num text-4xl font-extrabold text-canario">{dados.rep}</div>
            <Barra v={dados.rep} alto />
          </div>
          <div className="space-y-2 text-sm">
            {(
              [
                ['Elenco', dados.rel.elenco],
                ['Diretoria', dados.rel.diretoria],
                ['Torcida', dados.rel.torcida],
                ['Imprensa', dados.rel.imprensa],
              ] as const
            ).map(([n, v]) => (
              <div key={n}>
                <div className="flex justify-between text-xs text-giz-2">
                  <span>{n}</span>
                  <span>{Math.round(v)}%</span>
                </div>
                <Barra v={v} />
              </div>
            ))}
          </div>
        </div>
        <h3 className="titulo-placar mb-1 mt-4 text-lg">Histórico</h3>
        <div className="rolagem-fina overflow-x-auto">
          <table className="tabela">
            <thead>
              <tr>
                <th>Time</th>
                <th>Período</th>
                <th className="text-center">J</th>
                <th className="text-center">V</th>
                <th className="text-center">E</th>
                <th className="text-center">D</th>
                <th>Títulos</th>
              </tr>
            </thead>
            <tbody>
              {dados.hist
                .slice()
                .reverse()
                .map((s, i) => (
                  <tr key={i}>
                    <td className="font-semibold">{s.timeNome}</td>
                    <td className="text-xs text-giz-3">
                      {s.inicioFmt} – {s.fimFmt}
                    </td>
                    <td className="num text-center">{s.j}</td>
                    <td className="num text-center">{s.v}</td>
                    <td className="num text-center">{s.e}</td>
                    <td className="num text-center">{s.d}</td>
                    <td className="text-xs">{s.titulos.join(', ') || '—'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Cartao>
      <div className="space-y-3">
        <Cartao titulo={`Troféus e conquistas (${dados.trofeus.length})`} recolhivel="carreira-trofeus">
          {!dados.trofeus.length && <Vazio>Nenhuma conquista ainda.</Vazio>}
          <ul className="space-y-2">
            {dados.trofeus.map((t) => (
              <li key={t.id} className="flex gap-2 text-sm">
                <span className="text-xl">{t.id.startsWith('titulo') ? '🏆' : '🏅'}</span>
                <div>
                  <div className="font-semibold">{t.nome}</div>
                  <div className="text-xs text-giz-3">{t.desc}</div>
                </div>
              </li>
            ))}
          </ul>
        </Cartao>
        <Cartao titulo="Ranking de treinadores" recolhivel="carreira-ranking">
          <ol className="space-y-1.5 text-sm">
            {ranking?.map((r, i) => (
              <li key={r.id} className="flex items-center gap-2">
                <span className="num w-5 text-giz-3">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className={`truncate font-semibold ${r.ativo ? '' : 'text-giz-3 line-through'}`}>{r.nome}</div>
                  <div className="truncate text-xs text-giz-3">
                    {[r.clube, r.selecao].filter(Boolean).join(' · ') || 'sem time'} · {r.titulos} títulos · {r.aproveitamento}%
                  </div>
                </div>
                <b className="num text-canario">{Math.round(r.pontos)}</b>
              </li>
            ))}
          </ol>
        </Cartao>
      </div>
    </div>
  );
}

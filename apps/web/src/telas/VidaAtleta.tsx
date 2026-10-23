import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Cartao, Carregando, Vazio } from '../ui/comp';
import { dinheiro } from '../ui/format';
import { SeloBeta } from './PainelAtleta';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesTexto = (m: string) => {
  const [y, mm] = m.split('-');
  return `${MESES[Number(mm) - 1]}/${y}`;
};

/** Vida fora de campo (carreira de jogador): salário, patrocínios, custos, equipe pessoal, compras e extrato. */
export default function VidaAtleta() {
  const { dados: a } = useView('atleta');
  const comando = useJogo((s) => s.comando);
  if (a === undefined) return <Carregando />;
  if (!a) return <Vazio>Esta tela é da carreira de jogador.</Vazio>;
  const v = a.vida;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="titulo-placar text-4xl text-giz">Vida fora de campo</h1>
        <SeloBeta />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="cartao px-4 py-3">
          <div className="etiqueta">Saldo</div>
          <div className={`num text-3xl font-bold ${v.saldo < 0 ? 'text-tijolo' : 'text-canario'}`}>{dinheiro(v.saldo)}</div>
        </div>
        <div className="cartao px-4 py-3">
          <div className="etiqueta">Salário</div>
          <div className="num text-2xl font-bold">{dinheiro(v.liquido)}</div>
          <div className="text-xs text-giz-3">líquido · {dinheiro(v.bruto)} bruto</div>
        </div>
        <div className="cartao px-4 py-3">
          <div className="etiqueta">Sobra por mês</div>
          <div className={`num text-2xl font-bold ${v.sobraMes < 0 ? 'text-tijolo' : 'text-grama'}`}>{dinheiro(v.sobraMes)}</div>
          <div className="text-xs text-giz-3">custos {dinheiro(v.custos.total)}</div>
        </div>
        <div className="cartao px-4 py-3">
          <div className="etiqueta">Fama</div>
          <div className="num text-2xl font-bold">{a.fama}</div>
          <div className="text-xs text-giz-3">{a.fama >= 70 ? 'estrela nacional' : a.fama >= 40 ? 'conhecido no país' : a.fama >= 18 ? 'chamando atenção' : 'desconhecido'}</div>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Custos do mês">
          <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
            <dt className="text-giz-2">Moradia</dt>
            <dd className="num text-right">{v.custos.moradia ? dinheiro(v.custos.moradia) : 'casa própria'}</dd>
            <dt className="text-giz-2">Dia a dia</dt>
            <dd className="num text-right">{dinheiro(v.custos.estilo)}</dd>
            <dt className="text-giz-2">Equipe pessoal</dt>
            <dd className="num text-right">{dinheiro(v.custos.equipe)}</dd>
          </dl>
          <p className="mt-2 text-xs text-giz-3">O salário cai no dia 1º de cada mês, já com IR e INSS descontados (cerca de 27%).</p>
          {v.patrocinios.length > 0 && (
            <>
              <div className="etiqueta mb-1 mt-3">Patrocínios</div>
              <ul className="space-y-1 text-sm">
                {v.patrocinios.map((x) => (
                  <li key={x.id} className="flex justify-between gap-2">
                    <span>{x.marca}</span>
                    <span className="num text-grama">
                      +{dinheiro(x.valorMes)}/mês <span className="text-xs text-giz-3">até {x.ate}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!v.patrocinios.length && <p className="mt-3 text-xs text-giz-3">Com mais fama, marcas aparecem com propostas de patrocínio.</p>}
        </Cartao>
        <Cartao titulo="Equipe pessoal">
          <ul className="space-y-2">
            {v.staff.map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-xl bg-lousa-3/60 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">
                    {s.nome} <span className="num font-normal text-giz-3">· {dinheiro(s.custo)}/mês</span>
                  </div>
                  <div className="text-xs text-giz-3">{s.desc}</div>
                </div>
                <button className={`btn shrink-0 text-sm ${s.contratado ? 'btn-fantasma text-tijolo' : 'btn-sec'}`} onClick={() => comando({ tipo: 'atleta_staff', id: s.id, contratar: !s.contratado })}>
                  {s.contratado ? 'Dispensar' : 'Contratar'}
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
      <Cartao titulo="Compras">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {v.loja.map((i) => (
            <div key={i.id} className={`flex flex-col rounded-xl border p-3 ${i.tem ? 'border-grama/50 bg-grama-suave' : 'border-borda bg-lousa-3/60'}`}>
              <div className="font-semibold">{i.nome}</div>
              <div className="mb-2 flex-1 text-xs text-giz-3">{i.desc}</div>
              <div className="flex items-center justify-between gap-2">
                <span className="num font-bold">{dinheiro(i.preco)}</span>
                {i.tem ? (
                  <span className="text-sm font-semibold text-grama">✓ Seu</span>
                ) : (
                  <button className="btn btn-primario text-sm" disabled={!i.podeComprar} onClick={() => comando({ tipo: 'atleta_comprar', item: i.id })}>
                    {i.repetivel ? 'Doar' : 'Comprar'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Cartao>
      <Cartao titulo="Extrato mensal">
        {!v.extrato.length && <Vazio>O primeiro salário cai no dia 1º do próximo mês.</Vazio>}
        {v.extrato.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-giz-3">
                <th className="py-1 font-medium">Mês</th>
                <th className="text-right font-medium">Salário</th>
                <th className="hidden text-right font-medium sm:table-cell">Patrocínio</th>
                <th className="text-right font-medium">Custos</th>
                <th className="hidden text-right font-medium sm:table-cell">Extras</th>
                <th className="text-right font-medium">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {v.extrato.map((m) => (
                <tr key={m.mes} className="border-t border-borda">
                  <td className="py-1.5">{mesTexto(m.mes)}</td>
                  <td className="num text-right text-grama">{dinheiro(m.salario)}</td>
                  <td className="num hidden text-right text-grama sm:table-cell">{m.patrocinio ? dinheiro(m.patrocinio) : '—'}</td>
                  <td className="num text-right text-tijolo">−{dinheiro(m.gastos)}</td>
                  <td className={`num hidden text-right sm:table-cell ${m.extras < 0 ? 'text-tijolo' : m.extras > 0 ? 'text-grama' : ''}`}>{m.extras ? dinheiro(m.extras) : '—'}</td>
                  <td className="num text-right font-semibold">{dinheiro(m.saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Cartao>
    </div>
  );
}

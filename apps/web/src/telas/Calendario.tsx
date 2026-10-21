import { useNavigate } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { Cartao, Carregando, Vazio } from '../ui/comp';
import { LinhaJogo } from './Painel';
import { useJogo } from '../store';

export default function Calendario() {
  const { dados } = useView('calendario');
  const { dados: mundo } = useView('hojeNoMundo');
  const r = useJogo((s) => s.resumo);
  const nav = useNavigate();
  if (!dados) return <Carregando />;
  const porMes = new Map<string, typeof dados>();
  for (const f of dados) {
    const k = f.data.split('/').slice(1).join('/');
    if (!porMes.has(k)) porMes.set(k, []);
    porMes.get(k)!.push(f);
  }
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 [&>*]:min-w-0">
      <Cartao titulo="Calendário do meu time" className="lg:col-span-2">
        {!dados.length && <Vazio>Sem jogos.</Vazio>}
        {[...porMes.entries()].map(([mes, js]) => (
          <div key={mes} className="mb-3">
            <div className="etiqueta mb-1 px-2">{mes}</div>
            {js.map((f) => (
              <div key={f.id} className={f.dia === r?.dia ? 'rounded-lg ring-1 ring-canario' : ''}>
                <LinhaJogo f={f} onClick={() => nav(`/partida/${f.id}`)} />
                {f.adiado ? <div className="px-2 text-[10px] text-giz-3">adiado por conflito de datas</div> : null}
              </div>
            ))}
          </div>
        ))}
      </Cartao>
      <Cartao titulo="Rodada no mundo">
        {!mundo?.length && <Vazio>Sem jogos de destaque ontem.</Vazio>}
        {mundo?.map((f) => (
          <LinhaJogo key={f.id} f={f} onClick={() => nav(`/partida/${f.id}`)} />
        ))}
      </Cartao>
    </div>
  );
}

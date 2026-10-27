import { useNavigate } from 'react-router-dom';
import { useJogo } from '../store';
import { useLiga } from '../liga/ligaStore';
import { avancarAteJogo, avancarUmDia, PASSANDO_DIAS, pararAvanco } from '../avanco';

export function BarraAvanco() {
  const modo = useJogo((s) => s.modo);
  return modo === 'liga' ? <AvancoLiga /> : <AvancoSolo />;
}

function AvancoSolo() {
  const r = useJogo((s) => s.resumo);
  const ocupado = useJogo((s) => s.ocupado);
  const nav = useNavigate();
  const pendencias = r ? r.pendencias.ofertasRecebidas + r.pendencias.entrevistas + r.pendencias.empregos + r.pendencias.propostasAtleta : 0;
  if (r?.jogoHoje)
    return (
      <button className="btn btn-primario" onClick={() => nav(`/partida/${r.jogoHoje}`)} disabled={!!ocupado}>
        ⚽ Jogo hoje
      </button>
    );
  if (ocupado === PASSANDO_DIAS)
    return (
      <button className="btn btn-sec" onClick={pararAvanco} aria-label="Parar de passar os dias">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-canario border-t-transparent" /> ■ Parar
      </button>
    );
  if (ocupado)
    return (
      <span className="btn btn-primario">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> {ocupado}
      </span>
    );
  return (
    <div className="flex items-center gap-1.5">
      <button className="btn btn-sec px-2.5" onClick={() => void avancarUmDia()} title="Avança só um dia" aria-label="Avançar 1 dia">
        +1 dia
      </button>
      <button
        className="btn btn-primario"
        onClick={() => {
          // os dias passam no cartão do dia, no painel
          nav('/jogo');
          void avancarAteJogo();
        }}
        title="Passa os dias até a próxima partida"
        aria-label="Avançar até a próxima partida"
      >
        <span className="hidden sm:inline">Próxima partida</span>
        <span className="sm:hidden">Avançar</span> ⏭{pendencias > 0 && <span className="rounded-full bg-tijolo px-1.5 text-[10px] text-white">{pendencias}</span>}
      </button>
    </div>
  );
}

function AvancoLiga() {
  const r = useJogo((s) => s.resumo);
  const liga = useLiga();
  const nav = useNavigate();
  const ocupado = useJogo((s) => s.ocupado);
  if (ocupado) {
    return (
      <span className="btn btn-sec">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-canario border-t-transparent" /> {ocupado}
      </span>
    );
  }
  return (
    <div className="flex items-center gap-1.5">
      {r?.jogoHoje && (
        <button className="btn btn-sec px-2.5" onClick={() => nav(`/partida/${r.jogoHoje}`)}>
          ⚽
        </button>
      )}
      <button className={`btn ${liga.euPronto ? 'btn-sec' : 'btn-primario'}`} onClick={() => liga.marcarPronto(!liga.euPronto)} title="Quando a maioria estiver pronta, a rodada avança">
        {liga.euPronto ? '✓ Pronto' : 'Pronto'}{' '}
        <span className="num text-xs opacity-80">
          {liga.prontos}/{liga.ativos}
        </span>
      </button>
      {liga.souAdmin && (
        <button className="btn btn-sec px-2.5" onClick={() => liga.forcar()} title="Forçar avanço (admin)">
          ⏩
        </button>
      )}
    </div>
  );
}

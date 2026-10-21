import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useJogo } from '../store';
import { motor } from '../engine/client';
import { salvarJogo } from '../persist';
import { useLiga } from '../liga/ligaStore';
import { PassandoDias } from './PassandoDias';
import type { ResultadoTurno } from '@prancheta/engine';

export function BarraAvanco() {
  const modo = useJogo((s) => s.modo);
  return modo === 'liga' ? <AvancoLiga /> : <AvancoSolo />;
}

function AvancoSolo() {
  const r = useJogo((s) => s.resumo);
  const ocupado = useJogo((s) => s.ocupado);
  const slot = useJogo((s) => s.slot);
  const [resultado, setResultado] = useState<ResultadoTurno | null>(null);
  // enquanto o motor simula, a tela "Passando os dias" já fica aberta a partir do dia atual
  const [simulando, setSimulando] = useState<{ de: number; data: string; texto: string } | null>(null);
  const [jogoFeito, setJogoFeito] = useState<string | null>(null);
  const nav = useNavigate();
  const pendencias = r ? r.pendencias.ofertasRecebidas + r.pendencias.entrevistas + r.pendencias.empregos : 0;

  async function avancar() {
    if (!r) return;
    const st = useJogo.getState();
    // o turno para no próximo compromisso, no máximo 7 dias à frente
    const dias = r.proximo ? r.proximo.dia - r.dia : Infinity;
    const texto = dias <= 7 ? (dias <= 1 ? 'Avançando para o dia do jogo…' : `Avançando ${dias} dias até o jogo…`) : 'Avançando a semana…';
    st.setOcupado(texto, false);
    setSimulando({ de: r.dia, data: r.data, texto });
    try {
      const meuJogo = r.jogoHoje;
      const res = await motor.avancar();
      await st.atualizar();
      if (slot) void salvarJogo(slot);
      setResultado(res);
      setJogoFeito(meuJogo ?? null);
    } catch (e) {
      st.avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      st.setOcupado(null);
      setSimulando(null);
    }
  }

  return (
    <>
      {r?.jogoHoje ? (
        <button className="btn btn-primario" onClick={() => nav(`/partida/${r.jogoHoje}`)} disabled={!!ocupado}>
          ⚽ Jogo hoje
        </button>
      ) : (
        <button className="btn btn-primario" onClick={avancar} disabled={!!ocupado} title="Avança até o próximo compromisso">
          {ocupado ? (
            <>
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black border-t-transparent" /> {ocupado}
            </>
          ) : (
            <>Avançar ▸{pendencias > 0 && <span className="rounded-full bg-tijolo px-1.5 text-[10px] text-white">{pendencias}</span>}</>
          )}
        </button>
      )}
      {simulando && !resultado && <PassandoDias de={simulando.de} ate={null} simulando={simulando} onFim={() => {}} />}
      {resultado && (
        <PassandoDias
          de={resultado.diaInicial}
          ate={resultado.diaFinal}
          onFim={() => {
            setResultado(null);
            nav('/jogo');
            // no dia do jogo o card "Hoje tem jogo" fica no topo do painel
            window.scrollTo(0, 0);
          }}
          extra={
            <>
              {resultado.resultados.filter((x) => !x.ok).length > 0 && (
                <span className="mr-auto self-center text-xs text-tijolo">{resultado.resultados.filter((x) => !x.ok).map((x) => x.msg).join(' · ')}</span>
              )}
              {jogoFeito && (
                <button
                  className="btn btn-sec"
                  onClick={() => {
                    setResultado(null);
                    nav(`/partida/${jogoFeito}`);
                  }}
                >
                  Ver minha partida
                </button>
              )}
            </>
          }
        />
      )}
    </>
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

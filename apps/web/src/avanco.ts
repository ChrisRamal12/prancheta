import { motor } from './engine/client';
import { salvarJogo } from './persist';
import { useJogo } from './store';
import { pedirApoio, temporadaLiberada } from './liga/apoio';

/** Texto de "ocupado" enquanto os dias passam no cartão do dia (o painel mostra o botão de parar). */
export const PASSANDO_DIAS = 'Passando os dias…';

let parar = false;
export const pararAvanco = () => {
  parar = true;
};

function avisarFalhas(res: { resultados: { ok: boolean; msg: string }[] }) {
  const falhas = res.resultados.filter((x) => !x.ok);
  if (falhas.length) useJogo.getState().avisar(falhas.map((x) => x.msg).join(' · '), 'erro');
}

/** Modo grátis: a carreira solo para no começo da 4ª temporada (o apoiador segue). */
function bloqueadoPelaTemporada(): boolean {
  const st = useJogo.getState();
  if (st.modo !== 'solo' || !st.resumo || temporadaLiberada(st.resumo.ano)) return false;
  pedirApoio('temporadas');
  return true;
}

/** Solo: avança um dia (o cartão do dia mostra o que aconteceu). */
export async function avancarUmDia(): Promise<void> {
  const st = useJogo.getState();
  if (st.ocupado || bloqueadoPelaTemporada()) return;
  st.setOcupado('Avançando 1 dia…', false);
  try {
    avisarFalhas(await motor.avancar(1));
    await st.atualizar();
    if (st.slot) void salvarJogo(st.slot);
  } catch (e) {
    st.avisar(e instanceof Error ? e.message : String(e), 'erro');
  } finally {
    st.setOcupado(null);
  }
}

// só o que pede decisão na hora interrompe (propostas e entrevistas ficam no contador do botão)
const pendencias = () => {
  const r = useJogo.getState().resumo;
  return r ? r.pendencias.empregos + r.pendencias.saf + r.pendencias.propostasAtleta : 0;
};

/**
 * Solo: passa os dias um a um no cartão do dia até o dia da próxima partida.
 * Para antes na abertura/fechamento da janela, num convite de emprego ou proposta de SAF, ou se o técnico tocar em "parar".
 */
export async function avancarAteJogo(): Promise<void> {
  const st = useJogo.getState();
  if (st.ocupado || st.resumo?.jogoHoje || bloqueadoPelaTemporada()) return;
  parar = false;
  st.setOcupado(PASSANDO_DIAS, false);
  const antes = pendencias();
  const janela = st.resumo?.janelaAberta;
  try {
    for (let i = 0; i < 90 && !parar; i++) {
      avisarFalhas(await motor.avancar(1));
      await st.atualizar();
      const r = useJogo.getState().resumo;
      if (!r || r.jogoHoje || pendencias() > antes || r.janelaAberta !== janela) break;
      // virou o ano além das temporadas grátis: para aqui
      if (st.modo === 'solo' && !temporadaLiberada(r.ano)) {
        pedirApoio('temporadas');
        break;
      }
      await new Promise((ok) => setTimeout(ok, 380));
    }
    const slot = useJogo.getState().slot;
    if (slot) void salvarJogo(slot);
  } catch (e) {
    st.avisar(e instanceof Error ? e.message : String(e), 'erro');
  } finally {
    st.setOcupado(null);
  }
}

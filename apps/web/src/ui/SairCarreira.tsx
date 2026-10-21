import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useJogo } from '../store';
import { salvarJogo } from '../persist';
import { Confirmar } from './comp';

/** Botão "Sair da carreira": salva (no solo) e volta à tela inicial; numa liga, sai da sala. Pede confirmação. */
export function SairCarreira({ className = 'btn btn-fantasma text-sm', rotulo = 'Sair da carreira', onSair }: { className?: string; rotulo?: string; onSair?: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const nav = useNavigate();
  const modo = useJogo((s) => s.modo);
  async function sair() {
    const st = useJogo.getState();
    if (st.modo === 'solo' && st.slot) await salvarJogo(st.slot);
    if (st.modo === 'liga') {
      const { sairDaLiga } = await import('../liga/sync');
      await sairDaLiga();
    } else st.sair();
    onSair?.();
    nav('/');
  }
  return (
    <>
      <button className={className} onClick={() => setConfirmar(true)}>
        {rotulo}
      </button>
      <Confirmar
        aberto={confirmar}
        texto={modo === 'liga' ? 'Sair da liga e voltar à tela inicial? Você pode voltar quando quiser em "Jogar com amigos".' : 'Sair para a tela inicial? Seu jogo fica salvo e você continua de onde parou.'}
        onNao={() => setConfirmar(false)}
        onSim={() => {
          setConfirmar(false);
          void sair();
        }}
      />
    </>
  );
}

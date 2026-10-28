import { useNavigate } from 'react-router-dom';
import { SAVES_GRATIS, TEMPORADAS_GRATIS, useApoio, type MotivoApoio } from '../liga/apoio';
import { useJogo } from '../store';
import { Modal } from './comp';

const TEXTOS: Record<MotivoApoio, { titulo: string; texto: string }> = {
  temporadas: {
    titulo: `Fim das ${TEMPORADAS_GRATIS} temporadas grátis`,
    texto: `Sua carreira chegou ao fim das ${TEMPORADAS_GRATIS} temporadas gratuitas. Para seguir para a próxima, seja apoiador: o apoio paga os servidores que mantêm o jogo no ar. Sua carreira continua salva e você pode ver tabelas, histórico e elenco quando quiser.`,
  },
  saves: {
    titulo: 'Uma carreira por aparelho no modo grátis',
    texto: `No modo grátis cabe ${SAVES_GRATIS} carreira guardada neste aparelho. Para começar outra, apague a atual na tela inicial ou seja apoiador (carreiras sem limite). O apoio paga os servidores que mantêm o jogo no ar.`,
  },
};

/** Janela que aparece quando o jogador bate um limite do modo grátis. */
export function JanelaApoio() {
  const pedido = useApoio((s) => s.pedido);
  const nav = useNavigate();
  if (!pedido) return null;
  const t = TEXTOS[pedido];
  const fechar = () => useApoio.setState({ pedido: null });
  return (
    <Modal aberto onFechar={fechar} titulo={t.titulo}>
      <p className="text-sm leading-relaxed text-giz-2">{t.texto}</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button className="btn btn-fantasma" onClick={fechar}>
          Agora não
        </button>
        <button
          className="btn btn-primario"
          onClick={() => {
            fechar();
            useJogo.getState().setOcupado(null);
            nav('/apoie');
          }}
        >
          💜 Quero apoiar
        </button>
      </div>
    </Modal>
  );
}

import { useNavigate } from 'react-router-dom';
import { useJogo } from '../store';
import { baixarSave, salvarJogo } from '../persist';
import { Cartao } from '../ui/comp';
import { useView } from '../ui/hooks';

export default function Ajustes() {
  const { modo, slot, sair, resumo } = useJogo();
  const nav = useNavigate();
  const { dados: meta } = useView('resumo');
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Cartao titulo="Jogo">
        <p className="text-sm text-giz-2">
          Modo: <b>{modo === 'solo' ? 'Solo' : 'Liga multiplayer'}</b> · {resumo?.data} · regra de comando: {resumo?.modo === 'exclusivo' ? 'clube OU seleção' : 'clube + seleção'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {modo === 'solo' && slot && (
            <>
              <button className="btn btn-primario" onClick={async () => { await salvarJogo(slot); useJogo.getState().avisar('Jogo salvo.', 'ok'); }}>
                Salvar agora
              </button>
              <button className="btn btn-sec" onClick={() => baixarSave(slot)}>
                Baixar backup
              </button>
            </>
          )}
          <button
            className="btn btn-sec"
            onClick={async () => {
              if (modo === 'solo' && slot) await salvarJogo(slot);
              sair();
              nav('/');
            }}
          >
            Sair para o início
          </button>
        </div>
      </Cartao>
      <Cartao titulo="Dados">
        <p className="text-sm text-giz-2">
          Base de dados: <b>{meta?.fonte.versaoDados}</b> (coletada em {meta?.fonte.coletadoEm}). Elencos e participantes reais da temporada 2026 (Wikipedia CC BY-SA, Wikidata CC0). Contratos, salários e valores são estimados.
        </p>
        <p className="mt-2 text-sm text-giz-3">Escudos e fotos reais são opcionais: rode <code>npm run assets:local</code> no seu computador; eles ficam numa pasta ignorada pelo git.</p>
      </Cartao>
    </div>
  );
}

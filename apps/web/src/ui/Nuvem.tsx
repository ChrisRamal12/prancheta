import { useCallback, useEffect, useState } from 'react';
import { apagarDaNuvem, baixarDaNuvem, enviarParaNuvem, fichaNuvem, nuvemDisponivel, slotDaNuvem, type FichaNuvem } from '../liga/nuvem';
import { sessaoAtual } from '../liga/ranking';
import type { SlotInfo } from '../persist';
import { useJogo } from '../store';
import { ModalConta } from './RankingTecnicos';
import { cabeNovaCarreira, pedirApoio } from '../liga/apoio';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Sessão + ficha da carreira na conta (recarrega depois de enviar, baixar ou entrar). */
export function useNuvem() {
  const [sessao, setSessao] = useState<{ id: string; nome: string } | null>(null);
  const [ficha, setFicha] = useState<FichaNuvem | null>(null);
  const [pronto, setPronto] = useState(false);
  const recarregar = useCallback(() => {
    if (!nuvemDisponivel) return;
    void sessaoAtual().then(async (s) => {
      setSessao(s);
      setFicha(s ? await fichaNuvem() : null);
      setPronto(true);
    });
  }, []);
  useEffect(recarregar, [recarregar]);
  return { sessao, ficha, pronto, recarregar };
}

/**
 * Cartão "Sua carreira na conta" da tela inicial: continua de qualquer aparelho.
 * Se a cópia deste aparelho for mais nova, continua dela; senão baixa a da conta.
 */
export function CarreiraNaNuvem({ saves, nuvem, onContinuar }: { saves: SlotInfo[]; nuvem: ReturnType<typeof useNuvem>; onContinuar: (slot: string) => void }) {
  const { sessao, ficha, pronto, recarregar } = nuvem;
  const [conta, setConta] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  if (!nuvemDisponivel || !pronto) return null;
  if (!sessao)
    return (
      <section className="flex w-full flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-white/10 bg-white/[.04] p-3.5 sm:p-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="text-2xl shrink-0" aria-hidden>
            ☁
          </span>
          <p className="min-w-0 flex-1 text-xs sm:text-sm text-giz-2">
            <b className="text-giz">Jogue em qualquer aparelho.</b> Com uma conta grátis, sua carreira fica salva nela e continua no celular ou no computador.
          </p>
        </div>
        <button className="btn btn-sec w-full sm:w-auto text-xs sm:text-sm py-2 shrink-0" onClick={() => setConta(true)}>
          Criar conta ou entrar
        </button>
        <ModalConta aberto={conta} onFechar={() => setConta(false)} onPronto={recarregar} />
      </section>
    );
  if (!ficha)
    return (
      <p className="w-full rounded-2xl border border-white/10 bg-white/[.04] p-3 text-center text-sm text-giz-2">
        ☁ Conectado como <b className="text-giz">{sessao.nome || 'técnico'}</b>. {saves.length ? 'Toque em ☁ numa carreira abaixo para salvá-la na sua conta.' : 'Comece uma carreira e salve-a na sua conta para jogar em outro aparelho.'}
      </p>
    );
  const local = saves.find((s) => s.id === ficha.slot);
  const localMaisNovo = !!local && local.atualizado >= new Date(ficha.atualizado).getTime() - 60_000;
  async function continuar() {
    if (!ficha) return;
    setOcupado('Abrindo…');
    try {
      // baixar cria uma carreira neste aparelho (se ela ainda não está aqui): conta no limite do modo grátis
      if (!local && !cabeNovaCarreira(saves.length)) {
        setOcupado(null);
        return pedirApoio('saves');
      }
      const slot = localMaisNovo ? ficha.slot : (setOcupado('Baixando da conta…'), await baixarDaNuvem());
      onContinuar(slot);
    } catch (e) {
      useJogo.getState().avisar(e instanceof Error ? e.message : String(e), 'erro');
      setOcupado(null);
    }
  }
  return (
    <section className="cartao w-full p-4" aria-label="Carreira salva na conta">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neon-suave text-2xl" aria-hidden>
          ☁
        </span>
        <div className="min-w-0 flex-1">
          <p className="etiqueta">Na sua conta</p>
          <div className="truncate font-placar text-xl font-extrabold uppercase tracking-wide">
            {ficha.atleta ? '⚽ ' : ''}
            {ficha.clube ?? ficha.selecao ?? 'Sem time'} <span className="text-base font-bold normal-case text-giz-3">· {ficha.nome}</span>
          </div>
          <div className="text-xs text-giz-3">
            {ficha.data_jogo} · enviada em {quando(ficha.atualizado)}
            {local ? (localMaisNovo ? ' · este aparelho está em dia' : ' · a da conta é mais nova') : ' · ainda não está neste aparelho'}
          </div>
        </div>
        <button className="btn btn-primario w-full sm:w-auto" disabled={!!ocupado} onClick={continuar}>
          {ocupado ?? (local ? 'Continuar' : 'Baixar e continuar')}
        </button>
        <button
          className="btn btn-fantasma w-full text-sm sm:w-auto"
          title="Tirar a carreira da conta (a cópia deste aparelho continua)"
          onClick={async () => {
            if (!confirm('Tirar esta carreira da sua conta? A cópia deste aparelho continua.')) return;
            await apagarDaNuvem();
            recarregar();
          }}
        >
          Tirar da conta
        </button>
      </div>
    </section>
  );
}

/** Botão ☁ de cada save: sobe aquela carreira para a conta (substitui a que estava lá). */
export function BotaoNuvem({ slot, nuvem }: { slot: string; nuvem: ReturnType<typeof useNuvem> }) {
  const [enviando, setEnviando] = useState(false);
  if (!nuvemDisponivel || !nuvem.sessao) return null;
  const naConta = nuvem.ficha?.slot === slot || slotDaNuvem() === slot;
  return (
    <button
      className={`btn ${naConta ? 'btn-sec text-canario' : 'btn-sec'}`}
      disabled={enviando}
      title={naConta ? 'Esta carreira está na sua conta (sincroniza sozinha). Toque para enviar agora.' : 'Salvar esta carreira na sua conta (substitui a que estiver lá)'}
      aria-label={naConta ? 'Enviar agora para a conta' : 'Salvar na conta'}
      onClick={async () => {
        if (!naConta && nuvem.ficha && !confirm(`Sua conta já guarda a carreira com o ${nuvem.ficha.clube ?? 'outro time'}. Substituir por esta?`)) return;
        setEnviando(true);
        try {
          await enviarParaNuvem(slot);
          useJogo.getState().avisar('Carreira salva na sua conta.', 'ok');
          nuvem.recarregar();
        } catch (e) {
          useJogo.getState().avisar(e instanceof Error ? e.message : String(e), 'erro');
        } finally {
          setEnviando(false);
        }
      }}
    >
      {enviando ? '…' : naConta ? '☁ ✓' : '☁'}
    </button>
  );
}

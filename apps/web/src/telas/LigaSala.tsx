import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiga } from '../liga/ligaStore';
import { backupLiga, definirModo, definirTrava, enviarMensagem, expulsar, historicoChat, meuId, ouvirChat, ressincronizar, sairDaLiga, type Mensagem } from '../liga/sync';
import { useJogo } from '../store';
import { Cartao, Confirmar } from '../ui/comp';
import { useView } from '../ui/hooks';
import { TimeMini } from './Painel';

function Chat() {
  const [msgs, setMsgs] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState('');
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void historicoChat().then(setMsgs);
    return ouvirChat((m) => setMsgs((l) => [...l.slice(-120), m]));
  }, []);
  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end' });
  }, [msgs]);
  return (
    <Cartao titulo="Chat da liga">
      <div className="rolagem-fina mb-2 h-72 space-y-1.5 overflow-y-auto pr-1 text-sm">
        {msgs.map((m) => (
          <div key={m.id} className={m.user_id === meuId() ? 'text-right' : ''}>
            <span className="text-xs text-giz-3">{m.nome} · {new Date(m.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
            <div className={`inline-block max-w-[85%] rounded-xl px-3 py-1.5 text-left ${m.user_id === meuId() ? 'bg-canario/20' : 'bg-lousa-3'}`}>{m.texto}</div>
          </div>
        ))}
        <div ref={fim} />
      </div>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!texto.trim()) return;
          try {
            await enviarMensagem(texto.trim());
            setTexto('');
          } catch (er) {
            useJogo.getState().avisar(er instanceof Error ? er.message : String(er), 'erro');
          }
        }}
      >
        <input className="campo-input" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} placeholder="Provoque os amigos…" aria-label="Mensagem" />
        <button className="btn btn-primario">Enviar</button>
      </form>
    </Cartao>
  );
}

export default function LigaSala() {
  const l = useLiga();
  const nav = useNavigate();
  const { dados: ranking } = useView('rankingTreinadores');
  const [expulsarId, setExpulsarId] = useState<string | null>(null);
  const liga = l.liga;
  if (!liga) return <Cartao titulo="Liga"><p className="text-sm text-giz-2">Abra uma liga pela tela de ligas.</p></Cartao>;
  const link = `${location.origin}${location.pathname}#/convite/${liga.codigo}`;
  const porUsuario = new Map((ranking ?? []).map((r) => [r.id, r]));
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 [&>*]:min-w-0">
      <div className="space-y-3 lg:col-span-2">
        <Cartao titulo={liga.nome} acao={<span className="text-xs text-giz-3">turno {liga.turno} · {liga.modo === 'exclusivo' ? 'clube OU seleção' : 'clube + seleção'}</span>}>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-giz-2">Convite:</span>
            <code className="rounded bg-black/30 px-2 py-1 font-bold tracking-widest text-canario">{liga.codigo}</code>
            <button
              className="btn btn-sec px-2 py-1 text-xs"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                useJogo.getState().avisar('Link de convite copiado!', 'ok');
              }}
            >
              Copiar link
            </button>
            {'Notification' in window && Notification.permission === 'default' && (
              <button className="btn btn-fantasma px-2 py-1 text-xs" onClick={() => Notification.requestPermission()}>
                Ativar aviso de dia de rodada
              </button>
            )}
          </div>
          <p className="mb-2 text-sm text-giz-2">
            A rodada avança quando <b>mais da metade</b> dos treinadores ativos marcar “Pronto”{liga.trava ? ' — avanço automático TRAVADO pelo admin' : ''}. O admin pode forçar o avanço a qualquer momento.
          </p>
          <ul className="divide-y divide-white/5">
            {l.membros
              .filter((m) => m.ativo)
              .map((m) => {
                const t = porUsuario.get(m.user_id);
                return (
                  <li key={m.user_id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className={`h-2.5 w-2.5 rounded-full ${m.pronto ? 'bg-grama' : 'bg-white/20'}`} title={m.pronto ? 'Pronto' : 'Pensando'} />
                    {t?.clubeRef && <TimeMini t={t.clubeRef} tamanho={30} nome={false} />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">
                        <b>{m.nome}</b> {m.user_id === liga.admin_id && <span className="text-xs text-canario">admin</span>}
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5 text-xs text-giz-3">
                        <span className="truncate">{t?.clube ?? m.clube ?? 'sem clube'}</span>
                        {t?.selecaoRef ? <TimeMini t={t.selecaoRef} tamanho={14} /> : m.selecao ? <span>· {m.selecao}</span> : null}
                      </span>
                    </span>
                    <span className="text-xs text-giz-3">{m.pronto ? 'pronto' : 'pensando'}</span>
                    {l.souAdmin && m.user_id !== liga.admin_id && (
                      <button className="btn btn-fantasma px-2 py-1 text-xs text-tijolo" onClick={() => setExpulsarId(m.user_id)}>
                        Expulsar
                      </button>
                    )}
                  </li>
                );
              })}
          </ul>
        </Cartao>
        {l.souAdmin && (
          <Cartao titulo="Painel do admin">
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primario" onClick={() => l.forcar()}>
                Forçar avanço
              </button>
              <button className="btn btn-sec" onClick={() => definirTrava(!liga.trava).catch((e) => useJogo.getState().avisar(String(e.message), 'erro'))}>
                {liga.trava ? 'Destravar avanço automático' : 'Travar avanço automático'}
              </button>
              <button className="btn btn-sec" onClick={() => definirModo(liga.modo === 'acumula' ? 'exclusivo' : 'acumula').catch((e) => useJogo.getState().avisar(String(e.message), 'erro'))}>
                Mudar para {liga.modo === 'acumula' ? 'modo exclusivo' : 'clube + seleção'}
              </button>
              <button className="btn btn-sec" onClick={() => backupLiga()}>
                Baixar backup
              </button>
            </div>
            <p className="mt-2 text-xs text-giz-3">O backup contém todos os comandos de todos os turnos: com ele é possível reconstruir o mundo inteiro numa liga nova.</p>
          </Cartao>
        )}
        <Cartao titulo="Ranking de treinadores da liga">
          <ol className="space-y-1.5 text-sm">
            {ranking?.map((r, i) => (
              <li key={r.id} className="flex items-center gap-2">
                <span className="num w-5 text-right text-giz-3">{i + 1}</span>
                {r.clubeRef && <TimeMini t={r.clubeRef} tamanho={26} nome={false} />}
                <span className="min-w-0 flex-1">
                  <b className="block truncate">{r.nome}</b>
                  <span className="block truncate text-xs text-giz-3">
                    {r.clube ? `${r.clube} · ` : ''}
                    {r.titulos} títulos · {r.aproveitamento}% · {r.trofeus} conquistas
                  </span>
                </span>
                <b className="num text-canario">{Math.round(r.pontos)}</b>
              </li>
            ))}
          </ol>
        </Cartao>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-sec" onClick={() => ressincronizar()}>
            Ressincronizar com o servidor
          </button>
          <button
            className="btn btn-fantasma"
            onClick={async () => {
              await sairDaLiga();
              nav('/ligas');
            }}
          >
            Sair para a lista de ligas
          </button>
        </div>
      </div>
      <Chat />
      <Confirmar
        aberto={!!expulsarId}
        perigo
        texto="Expulsar este treinador? A IA assume o clube e a seleção dele."
        onNao={() => setExpulsarId(null)}
        onSim={async () => {
          if (expulsarId) await expulsar(expulsarId).catch((e) => useJogo.getState().avisar(String(e.message), 'erro'));
          setExpulsarId(null);
        }}
      />
    </div>
  );
}

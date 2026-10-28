import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiga } from '../liga/ligaStore';
import { backupLiga, configurarLiga, definirModo, definirTrava, enviarMensagem, expulsar, historicoChat, meuId, ouvirChat, ressincronizar, sairDaLiga, textoAgenda, type LigaInfo, type Mensagem } from '../liga/sync';
import { useJogo } from '../store';
import { apagarLiga } from '../liga/admin';
import { Cartao, Confirmar } from '../ui/comp';
import { useView } from '../ui/hooks';
import { TimeMini } from './Painel';

const INTERVALOS: [number, string][] = [
  [30, '30 min'],
  [60, '1 hora'],
  [120, '2 horas'],
  [180, '3 horas'],
  [360, '6 horas'],
  [720, '12 horas'],
  [1440, '1 dia'],
];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Painel do admin: lobby (pública/privada), senha, vagas e avanço automático por intervalo ou horários fixos. */
function ConfigLiga({ liga }: { liga: LigaInfo }) {
  const [publica, setPublica] = useState(liga.publica);
  const [senha, setSenha] = useState('');
  const [tirarSenha, setTirarSenha] = useState(false);
  const [max, setMax] = useState(liga.max_membros);
  const [modo, setModo] = useState(liga.auto_modo);
  const [intervalo, setIntervalo] = useState(liga.auto_intervalo ?? 60);
  const [horarios, setHorarios] = useState<number[]>(liga.auto_horarios);
  const [novoHorario, setNovoHorario] = useState('13:30');
  const [salvando, setSalvando] = useState(false);
  const alternar = (m: number) => setHorarios((h) => (h.includes(m) ? h.filter((x) => x !== m) : [...h, m].sort((a, b) => a - b)));
  async function salvar() {
    setSalvando(true);
    try {
      await configurarLiga({ publica, senha: tirarSenha ? '' : senha || null, max, autoModo: modo, autoIntervalo: intervalo, autoHorarios: horarios });
      setSenha('');
      setTirarSenha(false);
      useJogo.getState().avisar('Configuração da liga salva.', 'ok');
    } catch (e) {
      useJogo.getState().avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setSalvando(false);
    }
  }
  return (
    <div className="mt-4 space-y-4 border-t border-borda pt-4">
      <div>
        <h3 className="etiqueta mb-2">Acesso</h3>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={publica} onChange={(e) => setPublica(e.target.checked)} /> Aparecer no lobby (liga aberta)
        </label>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="etiqueta">{liga.tem_senha ? 'Trocar senha' : 'Senha (opcional)'}</span>
            <input className="campo-input" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} disabled={tirarSenha} maxLength={40} autoComplete="new-password" placeholder={liga.tem_senha ? 'Mantém a atual' : 'Sem senha'} aria-label="Senha da liga" />
          </label>
          <label className="block">
            <span className="etiqueta">Vagas: {max}</span>
            <input type="range" className="regua w-full" min={2} max={12} value={max} onChange={(e) => setMax(Number(e.target.value))} aria-label="Vagas de treinadores" />
          </label>
        </div>
        {liga.tem_senha && (
          <label className="mt-1 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={tirarSenha} onChange={(e) => setTirarSenha(e.target.checked)} /> Remover a senha
          </label>
        )}
        <p className="mt-1 text-xs text-giz-3">Quem tem o código de convite entra sem senha; a senha vale para quem entra pelo lobby.</p>
      </div>
      <div>
        <h3 className="etiqueta mb-2">Avanço automático</h3>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Avanço automático">
          {(
            [
              ['off', 'Desligado'],
              ['intervalo', 'A cada…'],
              ['horarios', 'Em horários fixos'],
            ] as const
          ).map(([v, t]) => (
            <button key={v} role="radio" aria-checked={modo === v} className={`btn px-3 py-1.5 text-sm ${modo === v ? 'btn-primario' : 'btn-sec'}`} onClick={() => setModo(v)}>
              {t}
            </button>
          ))}
        </div>
        {modo === 'intervalo' && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {INTERVALOS.map(([m, t]) => (
              <button key={m} className={`chip ${intervalo === m ? 'border-canario text-canario' : ''}`} onClick={() => setIntervalo(m)} aria-pressed={intervalo === m}>
                {t}
              </button>
            ))}
          </div>
        )}
        {modo === 'horarios' && (
          <div className="mt-2 space-y-2">
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
              {Array.from({ length: 24 }, (_, h) => h * 60).map((m) => (
                <button key={m} className={`chip justify-center px-0 text-xs ${horarios.includes(m) ? 'border-canario bg-canario-suave text-canario' : ''}`} onClick={() => alternar(m)} aria-pressed={horarios.includes(m)}>
                  {String(m / 60).padStart(2, '0')}h
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <input type="time" className="campo-input w-32" value={novoHorario} onChange={(e) => setNovoHorario(e.target.value)} aria-label="Outro horário" />
              <button
                className="btn btn-sec px-3 py-1.5 text-sm"
                onClick={() => {
                  const [h, m] = novoHorario.split(':').map(Number);
                  if (Number.isFinite(h) && Number.isFinite(m) && !horarios.includes(h * 60 + m)) alternar(h * 60 + m);
                }}
              >
                Adicionar horário
              </button>
              {horarios.some((m) => m % 60) && <span className="text-xs text-giz-3">também: {horarios.filter((m) => m % 60).map(hhmm).join(', ')}</span>}
            </div>
            <p className="text-xs text-giz-3">Horário de Brasília.</p>
          </div>
        )}
        <p className="mt-2 text-xs text-giz-3">No horário, a rodada avança mesmo com gente sem marcar “Pronto” (e mesmo que ninguém esteja online). A maioria e o admin continuam podendo avançar antes; cada avanço reinicia a contagem.</p>
      </div>
      <button className="btn btn-primario" onClick={salvar} disabled={salvando || (modo === 'horarios' && !horarios.length)}>
        {salvando ? 'Salvando…' : 'Salvar configuração'}
      </button>
    </div>
  );
}

/** "hoje às 14:00" / "amanhã às 13:00" / "22/10 às 09:00". */
function quando(iso: string): string {
  const d = new Date(iso);
  const amanha = new Date(Date.now() + 86_400_000);
  const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return `hoje às ${h}`;
  if (d.toDateString() === amanha.toDateString()) return `amanhã às ${h}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${h}`;
}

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
  const { dados: disputa } = useView('disputaLiga');
  const [expulsarId, setExpulsarId] = useState<string | null>(null);
  const [apagarLigaAberto, setApagarLigaAberto] = useState(false);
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
            <button
              className="btn btn-primario px-2 py-1 text-xs"
              onClick={async () => {
                const texto = `Bora jogar a liga "${liga.nome}" na Prancheta! Entre pelo link (código ${liga.codigo}):`;
                // celular: abre a folha de compartilhar; sem ela, vai direto para o WhatsApp
                if (typeof navigator.share === 'function') {
                  try {
                    await navigator.share({ title: 'Prancheta', text: texto, url: link });
                  } catch {
                    /* cancelou */
                  }
                } else window.open(`https://wa.me/?text=${encodeURIComponent(`${texto} ${link}`)}`, '_blank', 'noopener');
              }}
            >
              📲 Convidar amigos
            </button>
            {'Notification' in window && Notification.permission === 'default' && (
              <button className="btn btn-fantasma px-2 py-1 text-xs" onClick={() => Notification.requestPermission()}>
                Ativar aviso de dia de rodada
              </button>
            )}
          </div>
          <p className="mb-2 text-sm text-giz-2">
            A rodada avança quando <b>mais da metade</b> dos treinadores ativos marcar “Pronto”{liga.trava ? ' — avanço pela maioria TRAVADO pelo admin' : ''}. O admin pode forçar o avanço a qualquer momento.
          </p>
          <p className="mb-2 flex flex-wrap gap-1.5 text-xs">
            <span className="chip">{liga.publica ? (liga.tem_senha ? '🔒 no lobby, com senha' : 'no lobby, aberta') : 'privada (só convite)'}</span>
            <span className="chip">até {liga.max_membros} treinadores</span>
            <span className="chip">
              avanço automático: {textoAgenda(liga)}
              {liga.auto_modo !== 'off' && liga.auto_proximo ? ` · próximo ${quando(liga.auto_proximo)}` : ''}
            </span>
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
                {liga.trava ? 'Destravar avanço pela maioria' : 'Travar avanço pela maioria'}
              </button>
              <button className="btn btn-sec" onClick={() => definirModo(liga.modo === 'acumula' ? 'exclusivo' : 'acumula').catch((e) => useJogo.getState().avisar(String(e.message), 'erro'))}>
                Mudar para {liga.modo === 'acumula' ? 'modo exclusivo' : 'clube + seleção'}
              </button>
              <button className="btn btn-sec" onClick={() => backupLiga()}>
                Baixar backup
              </button>
              <button className="btn btn-fantasma text-tijolo" onClick={() => setApagarLigaAberto(true)}>
                Apagar liga
              </button>
            </div>
            <p className="mt-2 text-xs text-giz-3">O backup contém todos os comandos de todos os turnos: com ele é possível reconstruir o mundo inteiro numa liga nova.</p>
            <ConfigLiga key={liga.id} liga={liga} />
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
        <Cartao titulo="⚔ Confronto direto entre amigos">
          {disputa?.confrontos.length ? (
            <ul className="space-y-2 text-sm">
              {disputa.confrontos.map((c) => (
                <li key={`${c.a}|${c.b}`} className="rounded-xl bg-white/[.04] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <b className="min-w-0 truncate">{c.nomeA}</b>
                    <span className="num shrink-0 rounded-lg bg-black/40 px-2 py-0.5 font-bold text-canario" aria-label={`${c.vA} vitórias, ${c.e} empates, ${c.vB} vitórias`}>
                      {c.vA} · {c.e} · {c.vB}
                    </span>
                    <b className="min-w-0 truncate text-right">{c.nomeB}</b>
                  </div>
                  <p className="mt-1 text-xs text-giz-3">
                    Gols: {c.golsA} × {c.golsB}
                    {c.ultimo ? ` · último: ${c.ultimo.txt}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-giz-2">Ainda não houve duelo entre dois treinadores da liga. Quando os clubes de vocês se enfrentarem, o retrospecto aparece aqui (vitórias · empates · vitórias).</p>
          )}
        </Cartao>
        <Cartao titulo="Jogos dos amigos">
          {disputa?.recentes.length ? (
            <ul className="divide-y divide-white/5 text-sm">
              {disputa.recentes.map((r, i) => (
                <li key={i} className="flex gap-3 py-1.5">
                  <span className="num w-12 shrink-0 text-giz-3">{r.data}</span>
                  <span className="min-w-0">{r.txt}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-giz-2">Os resultados dos clubes de vocês aparecem aqui assim que a primeira rodada for jogada.</p>
          )}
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
        aberto={apagarLigaAberto}
        perigo
        texto={`Apagar a liga “${liga.nome}” de vez? Todos os treinadores perdem o mundo, o chat e os backups no servidor. Baixe o backup antes se quiser guardar. Não tem volta.`}
        onNao={() => setApagarLigaAberto(false)}
        onSim={async () => {
          setApagarLigaAberto(false);
          try {
            const id = liga.id;
            await sairDaLiga();
            await apagarLiga(id);
            useJogo.getState().avisar('Liga apagada.', 'ok');
            nav('/ligas');
          } catch (e) {
            useJogo.getState().avisar(e instanceof Error ? e.message : String(e), 'erro');
          }
        }}
      />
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

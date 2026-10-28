import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtDate } from '@prancheta/engine';
import { adminLigas, adminResumo, adminSolo, adminUsuario, adminUsuarios, apagarLiga, limparContasTeste, redefinirSenha, souSuperadmin, type CarreiraSolo, type FichaUsuario, type LigaAdmin, type Resumo, type UsuarioAdmin } from '../liga/admin';
import { textoAgenda } from '../liga/sync';
import { adminApoiadores, liberarApoiador, removerApoiador, type Apoiador } from '../liga/admin';
import { atualizarResumo, useSuporte } from '../liga/suporte';
import { Mensagens } from './AdminSuporte';
import { Cartao, Carregando, Confirmar, Modal, Vazio } from '../ui/comp';
import { Escudo } from '../ui/assets';
import { useJogo } from '../store';
import { Avisos } from './Layout';

const nomeDoId = (id: string) => id.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');

/** "agora", "há 5 min", "há 3 h", "21/10 14:02". */
function haQuanto(iso: string | null): string {
  if (!iso) return '—';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 120) return 'agora';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86_400) return `há ${Math.round(s / 3600)} h`;
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

const Ponto = ({ on }: { on: boolean }) => <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${on ? 'bg-grama' : 'bg-white/20'}`} title={on ? 'online' : 'offline'} />;

function Time({ id, nome }: { id: string; nome?: string | null }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <Escudo id={id} cores={['#1b2621', '#a9b6ae']} sigla={id.slice(0, 3).toUpperCase()} tamanho={18} />
      <span className="truncate">{nome ?? nomeDoId(id)}</span>
    </span>
  );
}

function aviso(e: unknown) {
  useJogo.getState().avisar(e instanceof Error ? e.message : String(e), 'erro');
}

/** Admin geral (dono do jogo): quem está online, acessos por dia, contas, ligas e exclusões. */
/** Apoiadores: liberar pelo e-mail da conta (depois de confirmar o pagamento) e ver quem apoia. */
function Apoiadores() {
  const [lista, setLista] = useState<Apoiador[] | null>(null);
  const [email, setEmail] = useState('');
  const [meses, setMeses] = useState<string>('1');
  const [obs, setObs] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const carregar = useCallback(() => void adminApoiadores().then(setLista, aviso), []);
  useEffect(carregar, [carregar]);
  async function liberar() {
    setOcupado(true);
    try {
      await liberarApoiador(email.trim(), meses === 'sempre' ? null : Number(meses), obs.trim());
      useJogo.getState().avisar(`Apoio liberado para ${email.trim()}.`, 'ok');
      setEmail('');
      setObs('');
      carregar();
    } catch (e) {
      aviso(e);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Cartao titulo={`Apoiadores${lista ? ` (${lista.filter((a) => a.ativo).length} ativos)` : ''}`} recolhivel="admin-apoiadores">
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <label className="min-w-56 flex-1">
          <span className="etiqueta mb-1 block">E-mail da conta</span>
          <input className="campo-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tecnico@email.com" />
        </label>
        <label>
          <span className="etiqueta mb-1 block">Validade</span>
          <select className="campo-input" value={meses} onChange={(e) => setMeses(e.target.value)}>
            <option value="1">1 mês</option>
            <option value="3">3 meses</option>
            <option value="6">6 meses</option>
            <option value="12">12 meses</option>
            <option value="sempre">Sem validade</option>
          </select>
        </label>
        <label className="min-w-40 flex-1">
          <span className="etiqueta mb-1 block">Observação</span>
          <input className="campo-input" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Pix 28/10, R$ 10" maxLength={200} />
        </label>
        <button className="btn btn-primario" disabled={ocupado || !email.includes('@')} onClick={() => void liberar()}>
          Liberar apoio
        </button>
      </div>
      <p className="mb-2 text-xs text-giz-3">Renovar soma a partir do fim do apoio atual. O jogador vê o apoio ao abrir o jogo (ou em "Apoie o jogo" → Atualizar).</p>
      {!lista ? (
        <Carregando />
      ) : !lista.length ? (
        <Vazio>Nenhum apoiador ainda.</Vazio>
      ) : (
        <ul className="divide-y divide-white/5 text-sm">
          {lista.map((a) => (
            <li key={a.email} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1">
                <b>{a.nome ?? '—'}</b> <span className="text-giz-3">{a.email}</span>
                {a.obs && <span className="block text-xs text-giz-3">{a.obs}</span>}
              </span>
              <span className={a.ativo ? 'text-canario' : 'text-tijolo'}>{a.ativo ? (a.ate ? `até ${new Date(a.ate).toLocaleDateString('pt-BR')}` : 'sem validade') : 'vencido'}</span>
              <button className="btn btn-fantasma text-xs" onClick={() => void removerApoiador(a.email).then(carregar, aviso)}>
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

export default function AdminGeral() {
  const nav = useNavigate();
  const [permitido, setPermitido] = useState<boolean | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[] | null>(null);
  const [ligas, setLigas] = useState<LigaAdmin[] | null>(null);
  const [solos, setSolos] = useState<CarreiraSolo[] | null>(null);
  const [verApagadas, setVerApagadas] = useState(false);
  const [aba, setAba] = useState<'usuarios' | 'ligas' | 'solo' | 'mensagens'>('usuarios');
  const novasMensagens = useSuporte((s) => s.admin ?? 0);
  const abas = useRef<HTMLDivElement>(null);
  const [verTeste, setVerTeste] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtroLiga, setFiltroLiga] = useState<'todas' | 'online' | 'offline'>('todas');
  const [ficha, setFicha] = useState<{ u: UsuarioAdmin; f: FichaUsuario | null } | null>(null);
  const [senha, setSenha] = useState<string | null>(null);
  const [apagar, setApagar] = useState<LigaAdmin | null>(null);
  const [limpar, setLimpar] = useState(false);

  const carregar = useCallback(() => {
    adminResumo().then(setResumo, aviso);
    adminUsuarios().then(setUsuarios, aviso);
    adminLigas().then(setLigas, aviso);
    adminSolo().then(setSolos, aviso);
  }, []);
  useEffect(() => {
    void souSuperadmin().then(setPermitido);
  }, []);
  useEffect(() => {
    if (!permitido) return;
    carregar();
    const t = setInterval(carregar, 30_000);
    return () => clearInterval(t);
  }, [permitido, carregar]);

  const q = busca.trim().toLowerCase();
  const usuariosVis = useMemo(() => (usuarios ?? []).filter((u) => (verTeste || !u.teste) && (!q || `${u.nome} ${u.email} ${u.ip ?? ''}`.toLowerCase().includes(q))), [usuarios, verTeste, q]);
  const ligasVis = useMemo(
    () =>
      (ligas ?? []).filter(
        (l) =>
          (verTeste || !l.teste) &&
          (filtroLiga === 'todas' || (filtroLiga === 'online') === l.online) &&
          (!q || `${l.nome} ${l.admin} ${l.codigo} ${l.membros.map((m) => `${m.nome} ${m.clube ?? ''}`).join(' ')}`.toLowerCase().includes(q)),
      ),
    [ligas, verTeste, filtroLiga, q],
  );
  const reais = (ligas ?? []).filter((l) => verTeste || !l.teste);
  const solosVis = (solos ?? []).filter((c) => (verApagadas || !c.apagada) && (!q || `${c.tecnico ?? ''} ${c.clube_nome ?? ''} ${c.selecao ?? ''} ${c.email ?? ''} ${c.ip ?? ''}`.toLowerCase().includes(q)));
  const solosAtivos = (solos ?? []).filter((c) => !c.apagada);

  if (permitido === null) return <Carregando />;
  if (!permitido)
    return (
      <div className="mx-auto max-w-xl p-6">
        <Cartao titulo="Admin geral">
          <p className="text-sm text-giz-2">Entre com a conta do administrador do jogo (em “Jogar com amigos”) para ver este painel.</p>
          <button className="btn btn-sec mt-3" onClick={() => nav('/ligas')}>
            Ir para o login
          </button>
        </Cartao>
      </div>
    );

  const maxDia = Math.max(1, ...(resumo?.por_dia ?? []).map((d) => d.visitantes));
  const hoje = resumo?.por_dia.at(-1);
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between gap-2">
        <button className="btn btn-fantasma" onClick={() => nav('/ligas')}>
          ← Ligas
        </button>
        <button className="btn btn-sec text-sm" onClick={carregar}>
          Atualizar
        </button>
      </div>
      <Avisos />
      {novasMensagens > 0 && aba !== 'mensagens' && (
        <button
          className="flex w-full items-center gap-3 rounded-2xl border-2 border-canario bg-canario-suave p-3 text-left"
          onClick={() => {
            setAba('mensagens');
            // as abas ficam no fim da página: leva a tela até elas
            setTimeout(() => abas.current?.scrollIntoView({ block: 'start' }), 50);
          }}
        >
          <span className="text-2xl" aria-hidden>
            💬
          </span>
          <span className="min-w-0 flex-1 font-placar text-lg font-extrabold uppercase text-canario">
            {novasMensagens === 1 ? '1 conversa com mensagem nova' : `${novasMensagens} conversas com mensagem nova`}
          </span>
          <span className="btn btn-limao">Abrir</span>
        </button>
      )}
      <h1 className="titulo-placar text-4xl text-canario">Admin geral</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ['Online agora', resumo ? `${resumo.online}` : '…', resumo ? `${resumo.online_logados} com conta` : ''],
          ['Acessos hoje', hoje ? `${hoje.visitantes}` : '…', hoje ? `${hoje.logados} com conta` : ''],
          ['Contas', resumo ? `${resumo.contas}` : '…', resumo ? `+ ${resumo.contas_teste} de teste` : ''],
          ['Ligas', resumo ? `${resumo.ligas}` : '…', resumo ? `${resumo.ligas_online} online · ${resumo.ligas - resumo.ligas_online} offline` : ''],
          ['Carreiras solo', solos ? `${solosAtivos.length}` : '…', solos ? `${solosAtivos.filter((c) => c.online).length} jogando agora` : ''],
        ].map(([t, v, s]) => (
          <div key={t} className="cartao p-4">
            <div className="etiqueta">{t}</div>
            <div className="titulo-placar text-4xl">{v}</div>
            <div className="text-xs text-giz-3">{s}</div>
          </div>
        ))}
      </div>

      <Apoiadores />

      <Cartao titulo="Acessos nos últimos 30 dias" recolhivel="admin-acessos">
        <div className="flex h-32 items-end gap-[3px]" role="img" aria-label="Acessos por dia">
          {(resumo?.por_dia ?? []).map((d) => (
            <div key={d.dia} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.dia.split('-').reverse().join('/')}: ${d.visitantes} acessos (${d.logados} com conta)`}>
              <div className="rounded-t bg-canario/80" style={{ height: `${(d.visitantes / maxDia) * 100}%`, minHeight: d.visitantes ? 2 : 0 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-giz-3">
          <span>{resumo?.por_dia[0]?.dia.split('-').reverse().join('/')}</span>
          <span>hoje</span>
        </div>
        <p className="mt-2 text-xs text-giz-3">Cada navegador conta uma vez por dia, com ou sem conta (o modo solo também). O progresso solo fica no aparelho; o resumo de cada carreira aparece na aba “Carreiras solo”.</p>
      </Cartao>

      <div ref={abas} className="flex scroll-mt-4 flex-wrap items-center gap-2">
        <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto" role="tablist">
          {(
            [
              ['usuarios', `Usuários (${(usuarios ?? []).filter((u) => verTeste || !u.teste).length})`],
              ['ligas', `Ligas (${reais.length})`],
              ['solo', `Carreiras solo (${solosAtivos.length})`],
              ['mensagens', `💬 Mensagens${novasMensagens ? ` (${novasMensagens} nova${novasMensagens === 1 ? '' : 's'})` : ''}`],
            ] as const
          ).map(([v, t]) => (
            <button key={v} role="tab" aria-selected={aba === v} className={`btn whitespace-normal px-2 py-1.5 text-xs leading-tight sm:px-3 sm:text-sm ${aba === v ? 'btn-primario' : 'btn-sec'}`} onClick={() => setAba(v)}>
              {t}
            </button>
          ))}
        </div>
        {aba !== 'mensagens' && (
          <>
            <input className="campo-input w-full min-w-0 sm:w-auto sm:flex-1" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, e-mail, IP, liga, clube" aria-label="Buscar" />
            <label className="flex items-center gap-1.5 text-xs text-giz-2">
              <input type="checkbox" checked={verTeste} onChange={(e) => setVerTeste(e.target.checked)} /> mostrar contas de teste
            </label>
          </>
        )}
      </div>

      {aba === 'mensagens' ? (
        <Mensagens onAtualizou={() => void atualizarResumo()} />
      ) : aba === 'solo' ? (
        <Cartao
          titulo="Carreiras solo"
          acao={
            <label className="flex items-center gap-1.5 text-xs text-giz-2">
              <input type="checkbox" checked={verApagadas} onChange={(e) => setVerApagadas(e.target.checked)} /> mostrar apagadas
            </label>
          }
        >
          <p className="mb-2 text-xs text-giz-3">Resumo enviado pelo jogo ao salvar (no máximo a cada 5 min). O save fica no aparelho da pessoa; o e-mail aparece se ela estiver logada no navegador.</p>
          {!solos ? (
            <p className="text-sm text-giz-3">Carregando…</p>
          ) : !solosVis.length ? (
            <Vazio>Nenhuma carreira solo registrada ainda.</Vazio>
          ) : (
            <ul className="divide-y divide-white/5">
              {solosVis.map((c) => (
                <li key={c.visitante + c.slot} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm ${c.apagada ? 'opacity-50' : ''}`}>
                  <Ponto on={c.online} />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{c.tecnico ?? 'Treinador'}</b>
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-giz-3">
                      {c.clube ? <Time id={c.clube} nome={c.clube_nome} /> : <span>sem clube</span>}
                      {c.divisao && <span>Série {c.divisao}</span>}
                      {c.selecao && <span>· seleção {c.selecao}</span>}
                      {c.apagada && <span className="text-tijolo">apagada</span>}
                    </span>
                  </span>
                  <span className="chip text-xs">{c.dia != null ? fmtDate(c.dia) : '—'}</span>
                  <span className="text-xs text-giz-2">
                    {c.jogos} jogos · {c.aproveitamento}% · {c.titulos} títulos · rep {c.rep}
                  </span>
                  <span className="w-full break-all text-xs text-giz-3 sm:w-auto sm:break-normal">
                    {c.email ?? 'sem conta'} · IP {c.ip ?? '—'} · começou {haQuanto(c.criado)} · jogou {haQuanto(c.atualizado)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      ) : aba === 'usuarios' ? (
        <Cartao
          titulo="Usuários"
          acao={
            !!resumo?.contas_teste && (
              <button className="btn btn-fantasma px-2 py-1 text-xs text-tijolo" onClick={() => setLimpar(true)}>
                Apagar {resumo.contas_teste} contas de teste
              </button>
            )
          }
        >
          {!usuarios ? (
            <p className="text-sm text-giz-3">Carregando…</p>
          ) : !usuariosVis.length ? (
            <Vazio>Nenhum usuário.</Vazio>
          ) : (
            <ul className="divide-y divide-white/5">
              {usuariosVis.map((u) => (
                <li key={u.id}>
                  <button
                    className="flex w-full flex-wrap items-center gap-x-3 gap-y-0.5 py-2 text-left text-sm hover:bg-white/5"
                    onClick={() => {
                      setFicha({ u, f: null });
                      adminUsuario(u.id).then((f) => setFicha({ u, f }), aviso);
                    }}
                  >
                    <Ponto on={u.online} />
                    <span className="min-w-0 flex-1 max-sm:basis-[calc(100%-1.5rem)]">
                      <b className="block truncate">{u.nome}</b>
                      <span className="block break-all text-xs text-giz-3 sm:truncate">{u.email}</span>
                    </span>
                    <span className="break-all text-xs text-giz-2 max-sm:pl-5">IP {u.ip ?? '—'}</span>
                    <span className="text-xs text-giz-3 max-sm:pl-5 sm:w-24 sm:text-right">{haQuanto(u.ultimo_visto ?? u.ultimo_login)}</span>
                    <span className="chip text-xs">{u.ligas} liga(s)</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      ) : (
        <Cartao
          titulo="Ligas"
          acao={
            <div className="flex gap-1">
              {(['todas', 'online', 'offline'] as const).map((f) => (
                <button key={f} className={`chip text-xs ${filtroLiga === f ? 'border-canario text-canario' : ''}`} onClick={() => setFiltroLiga(f)} aria-pressed={filtroLiga === f}>
                  {f}
                </button>
              ))}
            </div>
          }
        >
          {!ligas ? (
            <p className="text-sm text-giz-3">Carregando…</p>
          ) : !ligasVis.length ? (
            <Vazio>Nenhuma liga.</Vazio>
          ) : (
            <ul className="space-y-2">
              {ligasVis.map((l) => (
                <li key={l.id} className="rounded-xl bg-lousa-3 p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Ponto on={l.online} />
                    <b className="min-w-0 flex-1 max-sm:basis-[calc(100%-1.5rem)] sm:truncate">{l.nome}</b>
                    <span className="chip text-xs">{fmtDate(l.dia)}</span>
                    <span className="chip text-xs">turno {l.turno}</span>
                    <button className="btn btn-fantasma px-2 py-1 text-xs text-tijolo" onClick={() => setApagar(l)}>
                      Apagar
                    </button>
                  </div>
                  <div className="mt-1 text-xs text-giz-3">
                    admin {l.admin} · convite {l.codigo} · {l.publica ? (l.tem_senha ? 'pública com senha' : 'pública') : 'privada'} · avanço {textoAgenda(l)} · criada {haQuanto(l.criado_em)} · última rodada {haQuanto(l.avancado_em)} · último acesso {haQuanto(l.ultimo_acesso)}
                  </div>
                  <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                    {l.membros.map((m) => (
                      <li key={m.user_id} className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${m.ativo ? '' : 'opacity-50'}`}>
                        <Ponto on={m.online} />
                        <b className="min-w-0 break-words">{m.nome}</b>
                        {m.clube ? <Time id={m.clube} /> : <span className="text-giz-3">sem clube</span>}
                        {m.selecao && <span className="text-giz-3">· {m.selecao}</span>}
                        {!m.ativo && <span className="text-tijolo">(saiu/expulso)</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      )}

      <Modal aberto={!!ficha} onFechar={() => (setFicha(null), setSenha(null))} titulo={ficha?.u.nome} largo>
        {ficha && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-1 break-all sm:grid-cols-2 sm:break-normal">
              <span>
                <span className="etiqueta">E-mail</span> {ficha.u.email}
              </span>
              <span>
                <span className="etiqueta">IP</span> {ficha.u.ip ?? '—'}
              </span>
              <span>
                <span className="etiqueta">Conta criada</span> {haQuanto(ficha.u.criado)}
              </span>
              <span>
                <span className="etiqueta">Último acesso</span> {haQuanto(ficha.u.ultimo_visto ?? ficha.u.ultimo_login)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                className="btn btn-sec text-sm"
                onClick={() =>
                  redefinirSenha(ficha.u.id).then(
                    (r) => setSenha(r.senha),
                    (e) => aviso(e),
                  )
                }
              >
                Redefinir senha
              </button>
              {senha && (
                <span className="rounded-lg bg-canario-suave px-3 py-1.5">
                  Nova senha: <code className="font-bold text-canario">{senha}</code>{' '}
                  <button className="ml-1 text-xs underline" onClick={() => navigator.clipboard.writeText(senha)}>
                    copiar
                  </button>
                </span>
              )}
            </div>
            {senha && <p className="text-xs text-giz-3">Passe essa senha para a pessoa; ela entra com o e-mail e essa senha.</p>}
            <div>
              <h3 className="etiqueta mb-1">Ligas</h3>
              {!ficha.f ? (
                <p className="text-giz-3">Carregando…</p>
              ) : !ficha.f.ligas.length ? (
                <p className="text-giz-3">Nenhuma liga.</p>
              ) : (
                <ul className="space-y-1">
                  {ficha.f.ligas.map((l) => (
                    <li key={l.id} className={`flex flex-wrap items-center gap-2 rounded-lg bg-lousa-3 px-3 py-2 ${l.ativo ? '' : 'opacity-50'}`}>
                      <b className="min-w-0 flex-1 truncate">{l.nome}</b>
                      {l.admin && <span className="text-xs text-canario">admin</span>}
                      {l.clube ? <Time id={l.clube} /> : <span className="text-xs text-giz-3">sem clube</span>}
                      {l.selecao && <span className="text-xs text-giz-3">· seleção {l.selecao}</span>}
                      <span className="chip text-xs">{fmtDate(l.dia)}</span>
                      <span className="text-xs text-giz-3">turno {l.turno}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {!!ficha.f?.acessos.length && (
              <div>
                <h3 className="etiqueta mb-1">Acessos recentes</h3>
                <ul className="grid gap-0.5 text-xs text-giz-2 sm:grid-cols-2">
                  {ficha.f.acessos.map((a) => (
                    <li key={a.dia + a.ultimo}>
                      {a.dia.split('-').reverse().join('/')} · IP {a.ip ?? '—'}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!!ficha.f?.aparelhos.length && (
              <div>
                <h3 className="etiqueta mb-1">Aparelhos</h3>
                <ul className="space-y-0.5 text-xs text-giz-3">
                  {ficha.f.aparelhos.map((a, i) => (
                    <li key={i} className="truncate">
                      {haQuanto(a.ultimo)} · IP {a.ip ?? '—'} · {a.pagina ?? ''} · {a.agente}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Confirmar
        aberto={!!apagar}
        perigo
        texto={apagar ? `Apagar a liga “${apagar.nome}” de vez? Todos os ${apagar.membros.length} treinadores perdem o mundo, o chat e os snapshots. Não tem volta.` : ''}
        onNao={() => setApagar(null)}
        onSim={() => {
          const l = apagar;
          setApagar(null);
          if (l)
            apagarLiga(l.id).then(() => {
              useJogo.getState().avisar(`Liga “${l.nome}” apagada.`, 'ok');
              carregar();
            }, aviso);
        }}
      />
      <Confirmar
        aberto={limpar}
        perigo
        texto={`Apagar as ${resumo?.contas_teste ?? 0} contas criadas pelos testes automáticos (e-mails e2e-…@prancheta.test) e as ligas delas?`}
        onNao={() => setLimpar(false)}
        onSim={() => {
          setLimpar(false);
          limparContasTeste().then((r) => {
            useJogo.getState().avisar(`${r.contas} contas e ${r.ligas} ligas de teste apagadas.`, 'ok');
            carregar();
          }, aviso);
        }}
      />
    </div>
  );
}

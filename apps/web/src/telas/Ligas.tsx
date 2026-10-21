import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { cadastrar, entrar, exigirSupabase, supabase, supabaseConfigurado } from '../liga/supabase';
import { abrirLiga, type LigaInfo } from '../liga/sync';
import { motor } from '../engine/client';
import { Cartao, Carregando, Vazio } from '../ui/comp';
import { EscolhaClube, type ListaClubes } from './NovoJogo';
import { useJogo } from '../store';
import { Escudo } from '../ui/assets';

/** "atletico-mineiro" → "Atletico Mineiro" (só para a lista, antes do mundo carregar). */
const nomeDoId = (id: string) => id.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');

function Auth() {
  const [modo, setModo] = useState<'entrar' | 'cadastrar'>('entrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setOcupado(true);
    try {
      if (modo === 'entrar') await entrar(email, senha);
      else await cadastrar(nome, email, senha);
    } catch (er) {
      setErro(er instanceof Error ? er.message : String(er));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Cartao titulo={modo === 'entrar' ? 'Entrar' : 'Criar conta'} className="mx-auto max-w-md">
      <form onSubmit={enviar} className="space-y-3">
        {modo === 'cadastrar' && (
          <label className="block">
            <span className="etiqueta">Nome de treinador</span>
            <input className="campo-input" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={40} autoComplete="nickname" />
          </label>
        )}
        <label className="block">
          <span className="etiqueta">E-mail</span>
          <input type="email" className="campo-input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="block">
          <span className="etiqueta">Senha</span>
          <input type="password" className="campo-input" value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={6} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} />
        </label>
        {erro && <p className="rounded-lg bg-tijolo/20 p-2 text-sm text-tijolo">{erro}</p>}
        <button className="btn btn-primario w-full" disabled={ocupado}>
          {ocupado ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta e entrar'}
        </button>
        <button type="button" className="btn btn-fantasma w-full text-sm" onClick={() => setModo(modo === 'entrar' ? 'cadastrar' : 'entrar')}>
          {modo === 'entrar' ? 'Não tem conta? Cadastre-se' : 'Já tem conta? Entrar'}
        </button>
      </form>
    </Cartao>
  );
}

interface MinhaLiga {
  league_id: string;
  nome: string;
  clube: string | null;
  selecao: string | null;
  leagues: { nome: string; codigo: string; turno: number; admin_id: string; dia: number } | null;
}

export default function Ligas() {
  const { codigo } = useParams();
  const nav = useNavigate();
  const [sessao, setSessao] = useState<Session | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [ligas, setLigas] = useState<MinhaLiga[]>([]);
  const [criar, setCriar] = useState(false);
  const [nomeLiga, setNomeLiga] = useState('');
  const [nomeTec, setNomeTec] = useState('');
  const [modoLiga, setModoLiga] = useState<'acumula' | 'exclusivo'>('acumula');
  const [convite, setConvite] = useState(codigo ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<{ liga: LigaInfo } | null>(null);

  useEffect(() => {
    if (!supabase) {
      setCarregando(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session);
      setCarregando(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sessao) return;
    setNomeTec((sessao.user.user_metadata?.nome as string) ?? '');
    void exigirSupabase()
      .from('league_members')
      .select('league_id,nome,clube,selecao,leagues(nome,codigo,turno,admin_id,dia)')
      .eq('user_id', sessao.user.id)
      .eq('ativo', true)
      .then(({ data }) => setLigas((data ?? []) as unknown as MinhaLiga[]));
  }, [sessao]);

  async function abrir(id: string) {
    setErro(null);
    try {
      await abrirLiga(id);
      nav('/jogo');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  async function criarLiga() {
    setErro(null);
    try {
      const seed = (Date.now() % 2_000_000_000) | 0;
      const { data, error } = await exigirSupabase().rpc('criar_liga', { p_nome: nomeLiga, p_seed: seed, p_modo: modoLiga, p_nome_tecnico: nomeTec || 'Treinador', p_versao: null });
      if (error) throw new Error(error.message);
      setEscolha({ liga: data as LigaInfo });
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  async function restaurarBackup(arquivo: File) {
    setErro(null);
    try {
      const b = JSON.parse(await arquivo.text()) as { formato?: string; liga?: LigaInfo; membros?: unknown[]; comandos?: unknown[] };
      if (b.formato !== 'prancheta-liga-1' || !b.liga || !Array.isArray(b.comandos)) throw new Error('Arquivo de backup inválido.');
      const sb = exigirSupabase();
      const { data, error } = await sb.rpc('criar_liga', { p_nome: `${b.liga.nome} (restaurada)`.slice(0, 60), p_seed: b.liga.seed, p_modo: b.liga.modo, p_nome_tecnico: nomeTec || 'Treinador', p_versao: b.liga.versao_dados });
      if (error) throw new Error(error.message);
      const nova = data as LigaInfo;
      const r = await sb.rpc('restaurar_liga', { p_league: nova.id, p_comandos: b.comandos, p_turno: b.liga.turno, p_membros: b.membros ?? [] });
      if (r.error) throw new Error(r.error.message);
      useJogo.getState().avisar(`Liga restaurada: ${r.data as number} comandos. Convite novo: ${nova.codigo}.`, 'ok');
      await abrir(nova.id);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  async function entrarLiga() {
    setErro(null);
    try {
      const { data, error } = await exigirSupabase().rpc('entrar_liga', { p_codigo: convite, p_nome_tecnico: nomeTec || 'Treinador' });
      if (error) throw new Error(error.message);
      const l = data as LigaInfo;
      const jaTem = ligas.find((x) => x.league_id === l.id && (x.clube || x.selecao));
      if (jaTem) await abrir(l.id);
      else setEscolha({ liga: l });
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  if (!supabaseConfigurado)
    return (
      <div className="mx-auto max-w-xl p-6">
        <Cartao titulo="Multiplayer indisponível">
          <p className="text-sm text-giz-2">Este build não tem o Supabase configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja o README).</p>
        </Cartao>
      </div>
    );
  if (carregando) return <Carregando />;
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <button className="btn btn-fantasma" onClick={() => nav('/')}>
          ← Início
        </button>
        {sessao && (
          <button className="btn btn-fantasma text-sm" onClick={() => supabase?.auth.signOut()}>
            Sair da conta
          </button>
        )}
      </div>
      <h1 className="titulo-placar text-4xl text-canario">Ligas entre amigos</h1>
      {erro && <p className="rounded-lg bg-tijolo/20 p-3 text-sm text-tijolo">{erro}</p>}
      {!sessao ? (
        <Auth />
      ) : escolha ? (
        <EscolhaTime liga={escolha.liga} onPronto={() => abrir(escolha.liga.id)} />
      ) : (
        <>
          <Cartao titulo="Minhas ligas">
            {!ligas.length && <Vazio>Você ainda não está em nenhuma liga.</Vazio>}
            <ul className="divide-y divide-white/5">
              {ligas.map((l) => (
                <li key={l.league_id} className="flex flex-wrap items-center gap-2 py-2">
                  {/* o mundo da liga ainda não está carregado aqui: escudo real pelo id, ou um neutro com a sigla */}
                  {l.clube && <Escudo id={l.clube} cores={['#1b2621', '#a9b6ae']} sigla={l.clube.slice(0, 3).toUpperCase()} tamanho={36} />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{l.leagues?.nome}</div>
                    <div className="text-xs text-giz-3">
                      {l.clube ? `${nomeDoId(l.clube)} · ` : ''}Turno {l.leagues?.turno} · convite {l.leagues?.codigo} {l.leagues?.admin_id === sessao.user.id ? '· você é admin' : ''}
                    </div>
                  </div>
                  {!l.clube && !l.selecao ? (
                    <button className="btn btn-sec" onClick={() => setEscolha({ liga: { id: l.league_id } as LigaInfo })}>
                      Escolher time
                    </button>
                  ) : null}
                  <button className="btn btn-primario" onClick={() => abrir(l.league_id)}>
                    Jogar
                  </button>
                </li>
              ))}
            </ul>
          </Cartao>
          <div className="grid gap-4 md:grid-cols-2">
            <Cartao titulo="Entrar com convite">
              <label className="block">
                <span className="etiqueta">Código</span>
                <input className="campo-input uppercase" value={convite} onChange={(e) => setConvite(e.target.value)} placeholder="Ex.: 3F9A1C2B" />
              </label>
              <label className="mt-2 block">
                <span className="etiqueta">Seu nome de treinador</span>
                <input className="campo-input" value={nomeTec} onChange={(e) => setNomeTec(e.target.value)} maxLength={40} />
              </label>
              <button className="btn btn-primario mt-3" onClick={entrarLiga} disabled={!convite}>
                Entrar na liga
              </button>
            </Cartao>
            <Cartao titulo="Criar liga">
              {!criar ? (
                <div key="opcoes" className="flex flex-wrap gap-2">
                  <button className="btn btn-sec" onClick={() => setCriar(true)}>
                    Nova liga
                  </button>
                  <label className="btn btn-fantasma cursor-pointer">
                    Restaurar backup
                    <input type="file" accept="application/json,.json" className="sr-only" aria-label="Arquivo de backup da liga" onChange={(e) => e.target.files?.[0] && restaurarBackup(e.target.files[0])} />
                  </label>
                </div>
              ) : (
                <div key="form" className="space-y-2">
                  <label className="block">
                    <span className="etiqueta">Nome da liga</span>
                    <input className="campo-input" value={nomeLiga} onChange={(e) => setNomeLiga(e.target.value)} maxLength={60} />
                  </label>
                  <label className="block">
                    <span className="etiqueta">Seu nome de treinador</span>
                    <input className="campo-input" value={nomeTec} onChange={(e) => setNomeTec(e.target.value)} maxLength={40} />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={modoLiga === 'exclusivo'} onChange={(e) => setModoLiga(e.target.checked ? 'exclusivo' : 'acumula')} /> Modo exclusivo (clube OU seleção)
                  </label>
                  <button className="btn btn-primario" onClick={criarLiga} disabled={nomeLiga.trim().length < 2}>
                    Criar e escolher meu time
                  </button>
                </div>
              )}
            </Cartao>
          </div>
        </>
      )}
    </div>
  );
}

function EscolhaTime({ liga, onPronto }: { liga: LigaInfo; onPronto: () => void }) {
  const [clubes, setClubes] = useState<ListaClubes | null>(null);
  const [ocupados, setOcupados] = useState<{ clubes: string[]; selecoes: string[] }>({ clubes: [], selecoes: [] });
  const [clube, setClube] = useState<string | null>(null);
  const [info, setInfo] = useState<LigaInfo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    void (async () => {
      const sb = exigirSupabase();
      const { data: l } = await sb.from('leagues').select('*').eq('id', liga.id).single();
      setInfo(l as LigaInfo);
      const { data: ms } = await sb.from('league_members').select('user_id,clube,selecao,ativo').eq('league_id', liga.id);
      const { data: s } = await sb.auth.getSession();
      const outros = (ms ?? []).filter((m) => m.ativo && m.user_id !== s.session?.user.id);
      setOcupados({ clubes: outros.map((m) => m.clube).filter(Boolean) as string[], selecoes: outros.map((m) => m.selecao).filter(Boolean) as string[] });
      await motor.criarBase({ seed: (l as LigaInfo).seed });
      setClubes(await motor.view('clubes', { jogaveis: true }));
    })();
  }, [liga.id]);
  async function confirmar() {
    setErro(null);
    const sb = exigirSupabase();
    const { data: s } = await sb.auth.getSession();
    const nome = (s.session?.user.user_metadata?.nome as string) ?? 'Treinador';
    const cmd = { tipo: 'assumir', nome, clube: clube ?? undefined };
    const { error } = await sb.rpc('enviar_comando', { p_league: liga.id, p_turno: info!.turno, p_cmd: cmd });
    if (error) return setErro(error.message);
    useJogo.getState().avisar('Time escolhido! Ele passa a valer quando o primeiro turno avançar.', 'ok');
    onPronto();
  }
  if (!clubes) return <Carregando texto="Montando o mundo da liga…" />;
  return (
    <div className="space-y-3">
      {erro && <p className="rounded-lg bg-tijolo/20 p-3 text-sm text-tijolo">{erro}</p>}
      <Cartao titulo={`Escolha seu clube — ${info?.nome ?? ''}`}>
        <EscolhaClube clubes={clubes} valor={clube} onChange={setClube} ocupados={ocupados.clubes} />
      </Cartao>
      <p className="rounded-xl border border-borda bg-lousa-2 p-3 text-sm text-giz-2">Seleções não são escolhidas: as federações convidam os treinadores pelo desempenho no clube. Os convites chegam na caixa de entrada.</p>
      <div className="flex justify-end">
        <button className="btn btn-primario px-6 py-3" onClick={confirmar} disabled={!clube}>
          Confirmar e entrar
        </button>
      </div>
    </div>
  );
}

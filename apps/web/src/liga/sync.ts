import type { RealtimeChannel } from '@supabase/supabase-js';
import type { Comando, ComandoEnviado } from '@prancheta/engine';
import { get, set, del } from 'idb-keyval';
import { exigirSupabase } from './supabase';
import { motor } from '../engine/client';
import { useJogo } from '../store';
import { useLiga } from './ligaStore';

export interface LigaInfo {
  id: string;
  nome: string;
  admin_id: string;
  codigo: string;
  seed: number;
  modo: 'acumula' | 'exclusivo';
  turno: number;
  trava: boolean;
  status: string;
  versao_dados: string | null;
  dia: number;
  /** aparece no lobby */
  publica: boolean;
  tem_senha: boolean;
  max_membros: number;
  /** avanço automático agendado pelo admin (horários em minutos do dia, horário de Brasília) */
  auto_modo: 'off' | 'intervalo' | 'horarios';
  auto_intervalo: number | null;
  auto_horarios: number[];
  auto_proximo: string | null;
}

export interface ConfigLiga {
  publica: boolean;
  /** null = mantém a senha atual; '' = remove */
  senha: string | null;
  max: number;
  autoModo: LigaInfo['auto_modo'];
  autoIntervalo: number | null;
  autoHorarios: number[];
}

/** Painel do admin: visibilidade no lobby, senha, vagas e avanço automático. */
export async function configurarLiga(c: ConfigLiga, ligaId = liga?.id): Promise<LigaInfo> {
  const { data, error } = await exigirSupabase().rpc('configurar_liga', {
    p_league: ligaId,
    p_publica: c.publica,
    p_senha: c.senha,
    p_max: c.max,
    p_auto_modo: c.autoModo,
    p_auto_intervalo: c.autoModo === 'intervalo' ? c.autoIntervalo : null,
    p_auto_horarios: c.autoModo === 'horarios' ? c.autoHorarios : [],
  });
  if (error) throw new Error(error.message);
  if (liga && (data as LigaInfo).id === liga.id) {
    liga = data as LigaInfo;
    atualizarEstadoUI();
  }
  return data as LigaInfo;
}

export interface LigaLobby {
  id: string;
  nome: string;
  admin: string;
  membros: number;
  max_membros: number;
  turno: number;
  dia: number;
  tem_senha: boolean;
  modo: 'acumula' | 'exclusivo';
  auto_modo: LigaInfo['auto_modo'];
  auto_intervalo: number | null;
  auto_horarios: number[];
  sou_membro: boolean;
}

export async function listarLobby(): Promise<LigaLobby[]> {
  const { data, error } = await exigirSupabase().rpc('listar_lobby');
  if (error) throw new Error(error.message);
  return (data ?? []) as LigaLobby[];
}

export async function entrarLigaPublica(id: string, senha: string | null, nomeTecnico: string): Promise<LigaInfo> {
  const { data, error } = await exigirSupabase().rpc('entrar_liga_publica', { p_league: id, p_senha: senha, p_nome_tecnico: nomeTecnico });
  if (error) throw new Error(error.message);
  return data as LigaInfo;
}

/** "a cada 1 h", "às 13:00 e 14:00" — texto curto da agenda de avanço. */
export function textoAgenda(l: Pick<LigaInfo, 'auto_modo' | 'auto_intervalo' | 'auto_horarios'>): string {
  if (l.auto_modo === 'intervalo' && l.auto_intervalo) return l.auto_intervalo < 60 ? `a cada ${l.auto_intervalo} min` : `a cada ${+(l.auto_intervalo / 60).toFixed(1)} h`;
  if (l.auto_modo === 'horarios' && l.auto_horarios.length) {
    const hs = l.auto_horarios.map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    return `às ${hs.length > 1 ? hs.slice(0, -1).join(', ') + ' e ' + hs[hs.length - 1] : hs[0]}`;
  }
  return 'manual';
}

export interface Membro {
  league_id: string;
  user_id: string;
  nome: string;
  clube: string | null;
  selecao: string | null;
  pronto: boolean;
  ativo: boolean;
}

export interface Mensagem {
  id: number;
  user_id: string;
  nome: string;
  texto: string;
  criado_em: string;
}

interface Cache {
  turno: number;
  blob: Blob;
}

let liga: LigaInfo | null = null;
let membros: Membro[] = [];
let userId = '';
/** turno cujo estado inicial está carregado no worker */
let turnoLocal = -1;
let canal: RealtimeChannel | null = null;
let processando: Promise<void> | null = null;
const ouvintesChat = new Set<(m: Mensagem) => void>();

export function ligaAtual(): LigaInfo | null {
  return liga;
}

export function membrosAtuais(): Membro[] {
  return membros;
}

function atualizarEstadoUI(): void {
  const ativos = membros.filter((m) => m.ativo);
  useLiga.getState().set({
    prontos: ativos.filter((m) => m.pronto).length,
    ativos: ativos.length,
    euPronto: !!ativos.find((m) => m.user_id === userId)?.pronto,
    souAdmin: liga?.admin_id === userId,
    travado: !!liga?.trava,
    turnoServidor: liga?.turno ?? 0,
    membros: [...membros],
    liga: liga ? { ...liga } : null,
  });
}

async function buscarComandos(turno: number, ligaId = liga?.id): Promise<ComandoEnviado[]> {
  if (!ligaId) return [];
  const sb = exigirSupabase();
  const out: ComandoEnviado[] = [];
  let de = 0;
  for (;;) {
    const { data, error } = await sb.from('turn_commands').select('id,user_id,admin,cmd').eq('league_id', ligaId).eq('turno', turno).order('id').range(de, de + 999);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) out.push({ seq: Number(r.id), humano: r.user_id as string, cmd: r.cmd as Comando, admin: r.admin as boolean });
    if (!data || data.length < 1000) break;
    de += 1000;
  }
  return out;
}

async function salvarCache(): Promise<void> {
  const id = liga?.id;
  const turno = turnoLocal;
  if (!id) return;
  const r = await motor.exportarComprimido(false);
  if (!r || liga?.id !== id) return;
  await set(`liga:${id}`, { turno, blob: r.blob } satisfies Cache);
}

/** Snapshot a cada N turnos (o estado comprimido tem alguns MB; poupa banda e o Storage gratuito). */
const INTERVALO_SNAPSHOT = 5;

async function enviarSnapshot(turno: number): Promise<void> {
  const id = liga?.id;
  if (!id || turno % INTERVALO_SNAPSHOT !== 0) return;
  const sb = exigirSupabase();
  const { data: existe } = await sb.from('snapshots').select('turno').eq('league_id', id).eq('turno', turno).maybeSingle();
  if (existe) return;
  const r = await motor.exportarComprimido(false);
  // o mundo local pode ter avançado ou a liga pode ter sido fechada enquanto esperávamos
  if (!r || liga?.id !== id || turnoLocal !== turno) return;
  const caminho = `${id}/t${(turno / INTERVALO_SNAPSHOT) % 3}.json.gz`;
  const up = await sb.storage.from('snapshots').upload(caminho, new Blob([r.blob], { type: 'application/gzip' }), { upsert: true, contentType: 'application/gzip' });
  if (up.error) return;
  const hash = (await motor.hash()) ?? '';
  await sb.from('snapshots').upsert({ league_id: id, turno, caminho, hash, dia: r.dia, criado_por: userId });
}

async function baixarSnapshot(): Promise<{ turno: number; blob: Blob } | null> {
  const sb = exigirSupabase();
  const { data } = await sb.from('snapshots').select('turno,caminho').eq('league_id', liga!.id).lte('turno', liga!.turno).order('turno', { ascending: false }).limit(1);
  const s = data?.[0];
  if (!s) return null;
  const arq = await sb.storage.from('snapshots').download(s.caminho as string);
  if (arq.error || !arq.data) return null;
  // lido e descompactado no worker (carregarComprimido)
  return { turno: s.turno as number, blob: arq.data };
}

/** Processa turnos fechados até alcançar o turno aberto do servidor. */
async function alcancar(): Promise<void> {
  if (processando) return processando;
  processando = (async () => {
    const st = useJogo.getState();
    try {
      const id = liga?.id;
      const inicio = turnoLocal;
      while (liga && liga.id === id && turnoLocal < liga.turno) {
        // cada turno da liga passa vários dias do mundo (até o próximo compromisso)
        const total = liga.turno - inicio;
        st.setOcupado(total > 1 ? `Passando os dias… (${turnoLocal - inicio + 1} de ${total})` : 'Passando os dias…');
        const cmds = await buscarComandos(turnoLocal, id);
        if (liga?.id !== id) break; // saiu da liga no meio do processamento
        await motor.processarTurnoOficial(cmds);
        turnoLocal++;
        const hash = await motor.hash();
        const base = await motor.estadoBase();
        const sb = exigirSupabase();
        if (liga?.id !== id) break;
        const r = await sb.rpc('publicar_hash', { p_league: id, p_turno: turnoLocal, p_hash: hash, p_dia: base.dia });
        const res = r.data as { iguais: number; total: number } | null;
        if (res && res.iguais < res.total) st.avisar('Atenção: seu estado diverge do de outro jogador neste turno. Use "Ressincronizar" na sala da liga.', 'erro');
        void enviarSnapshot(turnoLocal);
      }
      // comandos próprios já enviados no turno aberto (ex.: após recarregar a página)
      if (!liga || liga.id !== id) return;
      const meus = (await buscarComandos(liga.turno, id)).filter((c) => c.humano === userId);
      if (liga?.id !== id) return;
      await motor.definirLog(meus);
      await salvarCache();
      await st.atualizar();
    } finally {
      st.setOcupado(null);
      processando = null;
    }
  })();
  return processando;
}

async function notificarDiaDeRodada(): Promise<void> {
  const r = useJogo.getState().resumo;
  if (!r?.jogoHoje) return;
  const texto = `Dia de rodada! ${r.proximo ? `${r.proximo.casa.nome} x ${r.proximo.fora.nome}` : ''}`;
  useJogo.getState().avisar(texto, 'info');
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('Prancheta', { body: texto, icon: '/favicon.svg' });
  } catch {
    /* notificações indisponíveis */
  }
}

/** Abre uma liga: autentica, carrega o mundo e entra no realtime. */
export async function abrirLiga(ligaId: string): Promise<void> {
  const sb = exigirSupabase();
  const { data: sess } = await sb.auth.getSession();
  if (!sess.session) throw new Error('Faça login.');
  userId = sess.session.user.id;
  const { data: l, error } = await sb.from('leagues').select('*').eq('id', ligaId).single();
  if (error || !l) throw new Error('Liga não encontrada.');
  liga = l as LigaInfo;
  const { data: ms } = await sb.from('league_members').select('*').eq('league_id', ligaId);
  membros = (ms ?? []) as Membro[];
  if (!membros.some((m) => m.user_id === userId && m.ativo)) throw new Error('Você não participa desta liga.');
  const st = useJogo.getState();
  st.setOcupado('Carregando o mundo…');
  try {
    // 1) cache local
    const cache = await get<Cache>(`liga:${ligaId}`);
    let carregado = false;
    if (cache && cache.turno <= liga.turno) {
      try {
        await motor.carregarComprimido(cache.blob, userId, false);
        turnoLocal = cache.turno;
        carregado = true;
      } catch {
        await del(`liga:${ligaId}`);
      }
    }
    // 2) snapshot do servidor (se for mais recente que o cache)
    if (!carregado || turnoLocal < liga.turno - 2) {
      const snap = await baixarSnapshot();
      if (snap && snap.turno > turnoLocal) {
        await motor.carregarComprimido(snap.blob, userId, false);
        turnoLocal = snap.turno;
        carregado = true;
      }
    }
    // 3) mundo novo a partir da seed da liga
    if (!carregado) {
      await motor.criarBase({ seed: liga.seed, modo: liga.modo });
      await motor.definirHumano(userId);
      turnoLocal = 0;
    }
  } finally {
    st.setOcupado(null);
  }
  await st.setCarregado('liga', null, ligaId);
  st.setEnviarServidor(enviarComandoServidor);
  useLiga.getState().set({ marcarPronto, forcar });
  atualizarEstadoUI();
  await alcancar();
  conectarRealtime();
}

function conectarRealtime(): void {
  const sb = exigirSupabase();
  if (canal) void sb.removeChannel(canal);
  canal = sb
    .channel(`liga-${liga!.id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'leagues', filter: `id=eq.${liga!.id}` }, async (p) => {
      const nova = p.new as LigaInfo;
      const avancou = nova.turno > (liga?.turno ?? 0);
      liga = nova;
      atualizarEstadoUI();
      if (avancou) {
        await alcancar();
        await notificarDiaDeRodada();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'league_members', filter: `league_id=eq.${liga!.id}` }, (p) => {
      const m = (p.new ?? p.old) as Membro;
      const i = membros.findIndex((x) => x.user_id === m.user_id);
      if (p.eventType === 'DELETE') membros.splice(i, 1);
      else if (i >= 0) membros[i] = p.new as Membro;
      else membros.push(p.new as Membro);
      atualizarEstadoUI();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `league_id=eq.${liga!.id}` }, (p) => {
      for (const f of ouvintesChat) f(p.new as Mensagem);
    })
    .subscribe();
}

export async function enviarComandoServidor(cmd: Comando): Promise<boolean> {
  if (!liga) return false;
  const sb = exigirSupabase();
  const { error } = await sb.rpc('enviar_comando', { p_league: liga.id, p_turno: liga.turno, p_cmd: cmd });
  if (error) {
    useJogo.getState().avisar(error.message, 'erro');
    if (/Turno encerrado/.test(error.message)) {
      const { data } = await sb.from('leagues').select('*').eq('id', liga.id).single();
      if (data) liga = data as LigaInfo;
      await alcancar();
    }
    return false;
  }
  return true;
}

async function marcarPronto(v: boolean): Promise<void> {
  if (!liga) return;
  const { error } = await exigirSupabase().rpc('marcar_pronto', { p_league: liga.id, p_turno: liga.turno, p_pronto: v });
  if (error) useJogo.getState().avisar(error.message, 'erro');
}

async function forcar(): Promise<void> {
  if (!liga) return;
  const { error } = await exigirSupabase().rpc('forcar_avanco', { p_league: liga.id, p_turno: liga.turno });
  if (error) useJogo.getState().avisar(error.message, 'erro');
}

export async function definirTrava(v: boolean): Promise<void> {
  const { error } = await exigirSupabase().rpc('definir_trava', { p_league: liga!.id, p_trava: v });
  if (error) throw new Error(error.message);
}

export async function definirModo(m: 'acumula' | 'exclusivo'): Promise<void> {
  const { error } = await exigirSupabase().rpc('definir_modo', { p_league: liga!.id, p_modo: m });
  if (error) throw new Error(error.message);
}

export async function expulsar(user: string): Promise<void> {
  const { error } = await exigirSupabase().rpc('expulsar', { p_league: liga!.id, p_user: user });
  if (error) throw new Error(error.message);
}

export async function enviarMensagem(texto: string): Promise<void> {
  const sb = exigirSupabase();
  const eu = membros.find((m) => m.user_id === userId);
  const { error } = await sb.from('chat_messages').insert({ league_id: liga!.id, user_id: userId, nome: eu?.nome ?? 'Treinador', texto: texto.slice(0, 500) });
  if (error) throw new Error(error.message);
}

export async function historicoChat(): Promise<Mensagem[]> {
  const { data } = await exigirSupabase().from('chat_messages').select('*').eq('league_id', liga!.id).order('id', { ascending: false }).limit(80);
  return ((data ?? []) as Mensagem[]).reverse();
}

export function ouvirChat(f: (m: Mensagem) => void): () => void {
  ouvintesChat.add(f);
  return () => ouvintesChat.delete(f);
}

/** Descarta o estado local e recarrega do snapshot mais recente do servidor. */
export async function ressincronizar(): Promise<void> {
  if (!liga) return;
  await del(`liga:${liga.id}`);
  const id = liga.id;
  turnoLocal = -1;
  await abrirLiga(id);
}

/** Backup: dados da liga + todos os comandos (permite reconstruir o mundo do zero). */
export async function backupLiga(): Promise<void> {
  const sb = exigirSupabase();
  const todos: unknown[] = [];
  for (let t = 0; t <= liga!.turno; t++) todos.push(...(await buscarComandos(t)).map((c) => ({ ...c, turno: t })));
  const dados = { formato: 'prancheta-liga-1', liga, membros, comandos: todos, exportadoEm: new Date().toISOString() };
  const blob = new Blob([JSON.stringify(dados)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `liga-${liga!.codigo}-turno${liga!.turno}.json`;
  a.click();
  URL.revokeObjectURL(url);
  void sb;
}

export async function sairDaLiga(): Promise<void> {
  if (canal) await exigirSupabase().removeChannel(canal);
  canal = null;
  liga = null;
  membros = [];
  turnoLocal = -1;
  useJogo.getState().sair();
}

export function meuId(): string {
  return userId;
}

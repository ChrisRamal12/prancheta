import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { buscarRanking, criarContaOuEntrar, marcarConvite, podeConvidar, rankingDisponivel, sessaoAtual, type Ranking } from '../liga/ranking';
import { useJogo } from '../store';
import { Escudo } from './assets';
import { Modal } from './comp';

const MEDALHA = ['🥇', '🥈', '🥉'];

function usarRanking() {
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [sessao, setSessao] = useState<{ id: string; nome: string } | null>(null);
  const recarregar = useCallback(() => {
    void buscarRanking().then(setRanking);
    void sessaoAtual().then(setSessao);
  }, []);
  useEffect(recarregar, [recarregar]);
  return { ranking, sessao, recarregar };
}

/** Ranking de técnicos da tela inicial: top 10 (abre até 50) e convite para criar conta. */
export function RankingTecnicos() {
  const { ranking, sessao, recarregar } = usarRanking();
  const [todos, setTodos] = useState(false);
  const [conta, setConta] = useState(false);
  // convite automático: só para quem joga sem conta, no máximo a cada 3 dias
  const convidou = useRef(false);
  useEffect(() => {
    if (!ranking || sessao || convidou.current || !podeConvidar()) return;
    // a trava só vale quando abre (o efeito pode ser desfeito e refeito antes do tempo)
    const t = setTimeout(() => {
      convidou.current = true;
      marcarConvite();
      setConta(true);
    }, 4000);
    return () => clearTimeout(t);
  }, [ranking, sessao]);

  if (!rankingDisponivel || !ranking) return null;
  const lista = todos ? ranking.top : ranking.top.slice(0, 10);
  return (
    <section className="cartao w-full max-w-3xl p-4 sm:p-5" aria-labelledby="titulo-ranking">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="titulo-ranking" className="titulo-placar text-2xl text-giz sm:text-3xl">
            🏆 Ranking de técnicos
          </h2>
          <p className="text-xs text-giz-3">
            Melhor carreira de cada técnico com conta, pela reputação (títulos e aproveitamento desempatam) · {ranking.jogando} técnico{ranking.jogando === 1 ? '' : 's'} jogando no último mês
          </p>
        </div>
        {sessao ? (
          <span className="rounded-lg bg-canario-suave px-2.5 py-1 text-sm text-canario">{ranking.minha ? `Você: ${ranking.minha.pos}º` : 'Sua carreira entra no ranking com 5 jogos'}</span>
        ) : (
          <button className="btn btn-primario" onClick={() => setConta(true)}>
            Criar conta e entrar no ranking
          </button>
        )}
      </div>
      {!sessao && ranking.possivel && (
        <button onClick={() => setConta(true)} className="mb-3 w-full rounded-xl border border-canario/50 bg-canario-suave p-3 text-left text-sm transition hover:border-canario">
          Sua carreira com o <b>{ranking.possivel.clube_nome ?? 'seu clube'}</b> ficaria em <b className="text-canario">{ranking.possivel.pos}º lugar</b>. Crie uma conta grátis para aparecer com o seu nome ›
        </button>
      )}
      {lista.length === 0 ? (
        <p className="py-6 text-center text-sm text-giz-2">Ninguém no ranking ainda. Crie uma conta, jogue 5 partidas e seja o primeiro!</p>
      ) : (
        <ol className="divide-y divide-white/5">
          {lista.map((l) => (
            <li key={l.pos} className={`flex items-center gap-3 py-2 ${l.eu ? 'rounded-lg bg-canario-suave px-2' : ''}`}>
              <span className="num w-8 shrink-0 text-center text-lg font-bold text-giz-2">{MEDALHA[l.pos - 1] ?? `${l.pos}º`}</span>
              <Escudo id={l.clube} cores={['#2a3a32', '#ffffff']} sigla={(l.clube_nome ?? '?').slice(0, 3).toUpperCase()} tamanho={28} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {l.nome}
                  {l.eu && <span className="text-canario"> (você)</span>}
                </span>
                <span className="block truncate text-xs text-giz-3">
                  {l.clube_nome ?? '—'}
                  {l.selecao ? ` · ${l.selecao}` : ''} · {l.ano ?? 2026}
                </span>
              </span>
              <span className="hidden text-right text-xs text-giz-3 sm:block">
                {l.titulos ?? 0} título{l.titulos === 1 ? '' : 's'}
                <br />
                {l.aproveitamento ?? 0}% em {l.jogos ?? 0} jogos
              </span>
              <span className="w-12 shrink-0 text-right">
                <span className="num block text-lg font-bold text-canario">{l.rep ?? 0}</span>
                <span className="block text-[10px] text-giz-3">reputação</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {ranking.top.length > 10 && (
        <button className="btn btn-fantasma mt-2 w-full text-sm" onClick={() => setTodos(!todos)}>
          {todos ? 'Mostrar só o top 10' : `Ver o top ${ranking.top.length}`}
        </button>
      )}
      <ModalConta aberto={conta} onFechar={() => setConta(false)} possivel={ranking.possivel ?? null} onPronto={recarregar} />
    </section>
  );
}

/** Janela "crie sua conta para aparecer no ranking" (cadastro ou login, sem sair da tela). */
export function ModalConta({ aberto, onFechar, possivel, onPronto }: { aberto: boolean; onFechar: () => void; possivel?: Ranking['possivel']; onPronto?: () => void }) {
  const [modo, setModo] = useState<'cadastrar' | 'entrar'>('cadastrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState(false);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setOcupado(true);
    try {
      await criarContaOuEntrar(modo, nome.trim(), email.trim(), senha);
      setFeito(true);
      onPronto?.();
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo={feito ? 'Pronto!' : 'Apareça no ranking de técnicos'}>
      {feito ? (
        <div className="space-y-3 text-sm text-giz-2">
          <p>Sua conta está ativa. Suas carreiras de técnico neste navegador já contam para o ranking (a partir de 5 jogos), e a posição atualiza sempre que o jogo salva.</p>
          <button className="btn btn-primario w-full" onClick={onFechar}>
            Ver o ranking
          </button>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-3">
          <p className="text-sm text-giz-2">
            {possivel ? (
              <>
                Sua carreira com o <b className="text-giz">{possivel.clube_nome ?? 'seu clube'}</b> ficaria em <b className="text-canario">{possivel.pos}º lugar</b> no ranking.{' '}
              </>
            ) : null}
            Com uma conta grátis o seu nome aparece no ranking de técnicos da página inicial. A conta também serve para jogar ligas com os amigos. O jogo continua salvo neste navegador como sempre.
          </p>
          {modo === 'cadastrar' && (
            <label className="block">
              <span className="etiqueta mb-1 block">Nome no ranking</span>
              <input className="campo-input" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={40} placeholder="Ex.: Professor Pardal" autoComplete="nickname" />
            </label>
          )}
          <label className="block">
            <span className="etiqueta mb-1 block">E-mail</span>
            <input type="email" className="campo-input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          <label className="block">
            <span className="etiqueta mb-1 block">Senha</span>
            <input type="password" className="campo-input" value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={6} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} />
          </label>
          {erro && <p className="rounded-lg bg-tijolo/20 p-2 text-sm text-tijolo">{erro}</p>}
          <button className="btn btn-primario w-full" disabled={ocupado}>
            {ocupado ? 'Aguarde…' : modo === 'cadastrar' ? 'Criar conta e entrar no ranking' : 'Entrar'}
          </button>
          <div className="flex justify-between gap-2">
            <button type="button" className="btn btn-fantasma text-sm" onClick={() => setModo(modo === 'cadastrar' ? 'entrar' : 'cadastrar')}>
              {modo === 'cadastrar' ? 'Já tenho conta' : 'Criar conta nova'}
            </button>
            <button type="button" className="btn btn-fantasma text-sm" onClick={onFechar}>
              Agora não
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/**
 * Convite dentro do jogo (carreira solo de técnico, sem conta): depois de um mês de temporada jogado nesta sessão,
 * no máximo a cada 3 dias.
 */
export function ConviteContaNoJogo() {
  const modo = useJogo((s) => s.modo);
  const dia = useJogo((s) => s.resumo?.dia ?? null);
  const tecnico = useJogo((s) => !!s.resumo?.coach && !s.resumo?.atleta);
  const inicio = useRef<number | null>(null);
  const [aberto, setAberto] = useState(false);
  const [possivel, setPossivel] = useState<Ranking['possivel']>(null);
  useEffect(() => {
    if (dia === null) return;
    inicio.current ??= dia;
    if (modo !== 'solo' || !tecnico || aberto || dia - inicio.current < 30 || !podeConvidar()) return;
    marcarConvite();
    void sessaoAtual().then(async (s) => {
      if (s) return;
      const r = await buscarRanking();
      if (!r) return;
      setPossivel(r.possivel ?? null);
      setAberto(true);
    });
  }, [dia, modo, tecnico, aberto]);
  return <ModalConta aberto={aberto} onFechar={() => setAberto(false)} possivel={possivel} />;
}

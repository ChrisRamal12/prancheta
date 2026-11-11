import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { buscarRanking, buscarRankingPontos, criarContaOuEntrar, marcarConvite, podeConvidar, rankingDisponivel, sessaoAtual, type Ranking, type RankingPontos, type Recorte } from '../liga/ranking';
import { useJogo } from '../store';
import { Escudo } from './assets';
import { Modal } from './comp';

const MEDALHA = ['🥇', '🥈', '🥉'];

const RECORTES: { id: Recorte; nome: string; desc: string }[] = [
  { id: 'semana', nome: 'Semana', desc: 'pontos dos últimos 7 dias, somando todas as suas carreiras' },
  { id: 'temporada', nome: 'Temporada', desc: 'pontos da temporada atual da melhor carreira' },
  { id: 'carreira', nome: 'Carreira', desc: 'pontos da melhor carreira inteira' },
];

/** Lista do ranking por pontos: pódio com os 3 primeiros e os demais em lista (cada jogo vale pontos; veja /ranking). */
function ListaPontos({ dados, todos }: { dados: RankingPontos; todos: boolean }) {
  const lista = todos ? dados.top : dados.top.slice(0, 10);
  if (!lista.length) return <p className="py-6 text-center text-sm text-giz-2">Ninguém pontuou neste período ainda. Crie uma conta, jogue e seja o primeiro!</p>;
  const podio = lista.length >= 3 ? lista.slice(0, 3) : [];
  const resto = podio.length ? lista.slice(3) : lista;
  // ordem visual do pódio: 2º, 1º e 3º
  const ordem = podio.length ? [podio[1], podio[0], podio[2]] : [];
  return (
    <>
      {podio.length > 0 && (
        <ol className="mb-3 grid grid-cols-3 items-end gap-1.5 sm:gap-2" aria-label="Pódio">
          {ordem.map((l) => (
            <li key={l.pos} className={`rounded-xl sm:rounded-2xl border bg-white/[.06] px-1.5 sm:px-2 pb-2.5 sm:pb-3 text-center ${l.pos === 1 ? 'border-ouro/70 pt-4 sm:pt-5 shadow-[0_0_24px_rgb(255_207_74/0.25)]' : 'border-white/10 pt-2.5 sm:pt-3'} ${l.eu ? 'ring-2 ring-canario' : ''}`}>
              <span className={l.pos === 1 ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl'} aria-hidden>
                {MEDALHA[l.pos - 1]}
              </span>
              <span className="mt-1 block truncate text-xs sm:text-sm font-semibold">
                {l.nome}
                {l.eu ? ' (você)' : ''}
              </span>
              <span className="block truncate text-[10px] sm:text-[11px] text-giz-3">{l.clube_nome ?? '—'}</span>
              <span className={`num mt-1 block font-black text-canario ${l.pos === 1 ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'}`}>{l.pontos}</span>
              <span className="block text-[9px] sm:text-[10px] uppercase tracking-wider text-giz-3">pontos</span>
            </li>
          ))}
        </ol>
      )}
      <ol className="divide-y divide-white/5">
        {resto.map((l) => (
          <li key={l.pos} className={`flex items-center gap-3 py-2 ${l.eu ? 'rounded-lg bg-neon-suave px-2' : ''}`}>
            <span className="num w-8 shrink-0 text-center text-lg font-bold text-giz-2">{MEDALHA[l.pos - 1] ?? `${l.pos}º`}</span>
            {l.clube && <Escudo id={l.clube} cores={['#2a1a48', '#ffffff']} sigla={(l.clube_nome ?? '?').slice(0, 3).toUpperCase()} tamanho={28} />}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {l.nome}
                {l.eu && <span className="text-canario"> (você)</span>}
              </span>
              <span className="block truncate text-xs text-giz-3">
                {l.clube_nome ?? '—'} · {l.ano ?? 2026}
              </span>
            </span>
            <span className="hidden text-right text-xs text-giz-3 sm:block">
              {l.v}V {l.e}E {l.d}D
              <br />
              {l.titulos ? `${l.titulos} título${l.titulos === 1 ? '' : 's'}` : `${l.jogos} jogos`}
            </span>
            <span className="w-14 shrink-0 text-right">
              <span className="num block text-lg font-bold text-canario">{l.pontos}</span>
              <span className="block text-[10px] text-giz-3">pontos</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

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
export function RankingTecnicos({ completo = false }: { completo?: boolean }) {
  const nav = useNavigate();
  const { ranking, sessao, recarregar } = usarRanking();
  const [todos, setTodos] = useState(completo);
  const [conta, setConta] = useState(false);
  const [recorte, setRecorte] = useState<Recorte>('semana');
  // undefined = carregando; null = servidor sem o ranking por jogo (mostra o por reputação)
  const [pontos, setPontos] = useState<RankingPontos | null | undefined>(undefined);
  useEffect(() => {
    if (!ranking) return;
    let vivo = true;
    void buscarRankingPontos(recorte).then((p) => vivo && setPontos(p));
    return () => {
      vivo = false;
    };
  }, [recorte, ranking]);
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
  const porPontos = !!pontos;
  const total = pontos ? pontos.top.length : ranking.top.length;
  const minhaPos = pontos ? pontos.minha?.pos : ranking.minha?.pos;
  const possivelPos = pontos ? pontos.possivel?.pos : ranking.possivel?.pos;
  return (
    <section className={`cartao cartao-neon w-full p-4 sm:p-5 ${completo ? '' : 'max-w-3xl'}`} aria-labelledby="titulo-ranking">
      <div className="mb-3 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <h2 id="titulo-ranking" className="titulo-placar text-2xl sm:text-4xl text-giz">
            🏆 Ranking de técnicos
          </h2>
          <p className="mt-1 text-xs text-giz-3 leading-relaxed">
            {porPontos
              ? `Cada jogo do seu clube vale pontos: vitória 3, empate 1, mais bônus por zebra, goleada, jogo continental e títulos · ${RECORTES.find((r) => r.id === recorte)?.desc}`
              : 'Melhor carreira de cada técnico com conta, pela reputação (títulos e aproveitamento desempatam)'}{' '}
            · {ranking.jogando} técnico{ranking.jogando === 1 ? '' : 's'} jogando no último mês
          </p>
        </div>
        {sessao ? (
          <span className="rounded-lg bg-canario-suave px-2.5 py-1 text-xs sm:text-sm text-canario self-start sm:self-auto">{minhaPos ? `Você: ${minhaPos}º` : porPontos ? 'Jogue para pontuar' : 'Sua carreira entra no ranking com 5 jogos'}</span>
        ) : (
          <button className="btn btn-primario w-full sm:w-auto text-xs sm:text-sm py-2 px-3.5 shrink-0" onClick={() => setConta(true)}>
            Criar conta e entrar no ranking
          </button>
        )}
      </div>
      {porPontos && (
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 scrollbar-none" role="tablist" aria-label="Período do ranking">
          {RECORTES.map((r) => (
            <button key={r.id} role="tab" aria-selected={recorte === r.id} onClick={() => setRecorte(r.id)} className={`rounded-full px-3 py-1 sm:px-3.5 sm:py-1.5 font-placar text-xs sm:text-sm font-bold uppercase tracking-wide transition shrink-0 ${recorte === r.id ? 'bg-canario text-lousa' : 'bg-white/[.07] text-giz-2 hover:bg-white/15'}`}>
              {r.nome}
            </button>
          ))}
        </div>
      )}
      {!sessao && possivelPos && (
        <button onClick={() => setConta(true)} className="mb-3 w-full rounded-xl border border-canario/50 bg-canario-suave p-3 text-left text-sm transition hover:border-canario">
          {porPontos ? 'Você' : <>Sua carreira com o <b>{ranking.possivel?.clube_nome ?? 'seu clube'}</b></>} ficaria em <b className="text-canario">{possivelPos}º lugar</b>. Crie uma conta grátis para aparecer com o seu nome ›
        </button>
      )}
      {sessao && porPontos && !minhaPos && (
        <p className="mb-3 rounded-xl border border-white/10 bg-white/[.05] p-3 text-sm text-giz-2">
          Você ainda não pontuou neste período. Jogue com esta conta: os jogos entram no ranking quando o jogo salva (a cada dia avançado ou partida), e a lista atualiza em até 1 minuto.{' '}
          {!completo && (
            <button className="text-canario underline" onClick={() => nav('/ranking')}>
              Como funciona
            </button>
          )}
        </p>
      )}
      {pontos ? (
        <ListaPontos dados={pontos} todos={todos} />
      ) : lista.length === 0 ? (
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
      {total > 10 && (
        <button className="btn btn-fantasma mt-2 w-full text-sm" onClick={() => setTodos(!todos)}>
          {todos ? 'Mostrar só o top 10' : `Ver o top ${total}`}
        </button>
      )}
      {!completo && (
        <button className="btn btn-sec mt-3 w-full" onClick={() => nav('/ranking')}>
          Ver ranking completo e como pontua ›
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
          <p>Sua conta está ativa. Suas carreiras de técnico neste navegador já contam para o ranking, e a posição atualiza sempre que o jogo salva.</p>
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
            Com uma conta grátis o seu nome aparece no ranking de técnicos da página inicial. A conta também serve para jogar ligas com os amigos e para guardar sua carreira e continuar em outro aparelho.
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

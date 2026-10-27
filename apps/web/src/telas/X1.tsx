import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FORMACOES, NOMES_FORMACAO, DraftX1, LockstepX1, MatchSim, fichaDraft, inputX1, type EstadoDraft, type Formacao, type MatchInput, type MatchOutput, type MsgTrecho, type Tatica, type TeamSheet } from '@prancheta/engine';
import { motor } from '../engine/client';
import { codigoValido, entrarSala, novoCodigo, x1Disponivel, type EstadoLado, type ModoX1, type MsgX1, type Papel, type SalaX1 } from '../liga/x1';
import { ABERTURA_MS, TelaDraft } from './X1Draft';
import { PlayerPartida } from '../match/PlayerPartida';
import { Carregando, Seletor } from '../ui/comp';
import { Escudo } from '../ui/assets';
import { EscolhaClube, PreviaElenco, type ListaClubes } from './NovoJogo';
import { Avisos } from './Layout';
import { useJogo } from '../store';

const CHAVE_NOME = 'prancheta-x1-nome';
const MENTALIDADES: { v: Tatica['mentalidade']; nome: string }[] = [
  { v: 1, nome: 'Retranca' },
  { v: 2, nome: 'Defensiva' },
  { v: 3, nome: 'Equilibrada' },
  { v: 4, nome: 'Ofensiva' },
  { v: 5, nome: 'Tudo ao ataque' },
];

const MODOS: { v: ModoX1; nome: string }[] = [
  { v: 'clube', nome: 'Clube' },
  { v: 'mundial', nome: 'Draft Mundial' },
  { v: 'brasileirao', nome: 'Draft Brasileirão' },
];
const DESC_MODO: Record<ModoX1, string> = {
  clube: 'Cada um escolhe um clube real com o elenco dele.',
  mundial: 'Draft com os melhores jogadores do mundo: vocês abrem pacotes e escolhem um jogador de cada vez.',
  brasileirao: 'Draft só com jogadores dos 20 clubes da Série A: vocês abrem pacotes e escolhem um de cada vez.',
};
/** tempo de cada escolha do draft, depois que o pacote abre */
const PRAZO_ESCOLHA_MS = 25_000;

function lerNome(): string {
  try {
    return localStorage.getItem(CHAVE_NOME) ?? '';
  } catch {
    return '';
  }
}

interface Partida {
  id: string;
  input: MatchInput;
  sim: MatchSim;
  ls: LockstepX1;
}

/**
 * X1 online: partida avulsa entre dois técnicos, cada um no seu aparelho. Um cria a sala e passa o código;
 * os dois escolhem clube, formação e postura, e o jogo roda nos dois aparelhos ao mesmo tempo (lockstep).
 */
export default function X1() {
  const { codigo: codigoUrl } = useParams();
  const nav = useNavigate();
  const [nome, setNome] = useState(lerNome);
  const [codigoDigitado, setCodigoDigitado] = useState('');
  const [codigo, setCodigo] = useState<string | null>(null);
  const [papel, setPapel] = useState<Papel | null>(null);
  const [conectando, setConectando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [clubes, setClubes] = useState<ListaClubes | null>(null);
  const [clube, setClube] = useState<string | null>(null);
  const [formacao, setFormacao] = useState<Formacao>('4-3-3');
  const [mentalidade, setMentalidade] = useState<Tatica['mentalidade']>(3);
  const [ficha, setFicha] = useState<TeamSheet | null>(null);
  const [outro, setOutro] = useState<EstadoLado | null>(null);
  const [presentes, setPresentes] = useState<Papel[]>([]);
  const [partida, setPartida] = useState<Partida | null>(null);
  const [resultado, setResultado] = useState<MatchOutput | null>(null);
  const [outroTerminou, setOutroTerminou] = useState(false);
  const [semAdversario, setSemAdversario] = useState(false);
  const [caiuHa, setCaiuHa] = useState<number | null>(null);
  const [modo, setModo] = useState<ModoX1>('clube');
  const [prontoDraft, setProntoDraft] = useState(false);
  const [draft, setDraft] = useState<{ e: EstadoDraft; prazoAte: number } | null>(null);
  // anfitrião: conduz o draft (pacotes, tempo e escolhas dos dois)
  const conducao = useRef<{ d: DraftX1; prazo: number; nomes: [string, string]; mentalidades: [Tatica['mentalidade'], Tatica['mentalidade']] } | null>(null);
  const escolhaPendente = useRef<{ rodada: number; id: string } | null>(null);
  const timerInicio = useRef<ReturnType<typeof setInterval> | null>(null);

  const sala = useRef<SalaX1 | null>(null);
  // o tratamento das mensagens lê sempre o estado mais novo
  const modoSala: ModoX1 = papel === 'convidado' ? (outro?.modo ?? 'clube') : modo;
  const atual = useRef({ papel, codigo, clube, ficha, outro, partida, nome, clubes, modoSala, prontoDraft, formacao, mentalidade, draft });
  atual.current = { papel, codigo, clube, ficha, outro, partida, nome, clubes, modoSala, prontoDraft, formacao, mentalidade, draft };
  const trechosAntes = useRef<MsgTrecho[]>([]);
  const inicioConfirmado = useRef<string | null>(null);

  const meuEstado = useCallback((): EstadoLado => {
    const a = atual.current;
    const c = a.clube ? a.clubes?.find((x) => x.id === a.clube) : undefined;
    const draftado = a.modoSala !== 'clube';
    return {
      papel: a.papel!,
      nome: a.nome.trim() || 'Técnico',
      clube: draftado ? null : a.clube,
      clubeNome: draftado ? null : (c?.curto ?? null),
      pronto: draftado ? a.prontoDraft : !!a.ficha,
      ...(!draftado && a.ficha ? { ficha: a.ficha } : {}),
      ...(a.papel === 'anfitriao' ? { modo: a.modoSala } : {}),
      formacao: a.formacao,
      mentalidade: a.mentalidade,
    };
  }, []);
  const anunciar = useCallback(() => sala.current?.enviar({ t: 'estado', e: meuEstado() }), [meuEstado]);

  const iniciar = useCallback((input: MatchInput, id: string) => {
    const a = atual.current;
    if (a.partida?.id === id || !a.papel) return;
    const sim = new MatchSim(input);
    const ls = new LockstepX1(sim, a.papel === 'anfitriao' ? 0 : 1, (m) => sala.current?.enviar({ t: 'trecho', m }));
    for (const m of trechosAntes.current) ls.receber(m);
    trechosAntes.current = [];
    setResultado(null);
    setOutroTerminou(false);
    setSemAdversario(false);
    setPartida({ id, input, sim, ls });
  }, []);

  const publicarDraft = useCallback((novaRodada: boolean) => {
    const c = conducao.current;
    if (!c) return;
    if (novaRodada) c.prazo = Date.now() + ABERTURA_MS + PRAZO_ESCOLHA_MS;
    const e = JSON.parse(JSON.stringify(c.d.estado)) as EstadoDraft;
    setDraft({ e, prazoAte: c.prazo });
    sala.current?.enviar({ t: 'draft', e, restam: c.prazo - Date.now() });
  }, []);

  const receber = useCallback(
    (m: MsgX1) => {
      const a = atual.current;
      if (m.t === 'estado') {
        if (m.e.papel === a.papel) return;
        // alguém novo na sala: responde na hora com o meu estado
        if (!a.outro) setTimeout(() => sala.current?.enviar({ t: 'estado', e: meuEstado() }), 0);
        setOutro(m.e);
      } else if (m.t === 'inicio' && a.papel === 'convidado') {
        iniciar(m.input, m.id);
        sala.current?.enviar({ t: 'comecei', id: m.id });
      } else if (m.t === 'comecei') inicioConfirmado.current = m.id;
      else if (m.t === 'trecho') {
        if (a.partida) a.partida.ls.receber(m.m);
        else trechosAntes.current.push(m.m);
      } else if (m.t === 'fim') setOutroTerminou(true);
      else if (m.t === 'draft' && a.papel === 'convidado') {
        // só avança (mensagens velhas chegam fora de ordem)
        if (!a.draft || m.e.rodada >= a.draft.e.rodada) setDraft({ e: m.e, prazoAte: Date.now() + m.restam });
      } else if (m.t === 'escolha' && a.papel === 'anfitriao') {
        const c = conducao.current;
        if (c && m.rodada === c.d.estado.rodada && c.d.escolher(1, m.id)) publicarDraft(true);
      }
      else if (m.t === 'revanche') voltarParaSala(false);
    },
    [iniciar, meuEstado, publicarDraft],
  );

  async function entrar(cod: string, p: Papel) {
    setErro(null);
    setConectando(true);
    try {
      try {
        localStorage.setItem(CHAVE_NOME, nome.trim());
      } catch {
        /* sem armazenamento */
      }
      await motor.prepararX1();
      const lista = await motor.view('clubes', { jogaveis: true, exterior: true });
      setClubes(lista);
      setPapel(p);
      atual.current.papel = p;
      sala.current = await entrarSala(cod, p, receber, setPresentes);
      setCodigo(cod);
      if (codigoUrl !== cod) nav(`/x1/${cod}`, { replace: true });
      anunciar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setPapel(null);
    } finally {
      setConectando(false);
    }
  }

  // link de convite: entra direto como convidado
  const entrouPeloLink = useRef(false);
  useEffect(() => {
    // quem criou a sala também cai aqui quando o endereço ganha o código: já está dentro
    if (!codigoUrl || entrouPeloLink.current || !x1Disponivel || atual.current.papel) return;
    const c = codigoUrl.toUpperCase();
    if (!codigoValido(c)) return setErro('Código de sala inválido.');
    entrouPeloLink.current = true;
    setCodigoDigitado(c);
    if (lerNome()) void entrar(c, 'convidado');
  }, [codigoUrl]);

  useEffect(() => () => void sala.current?.sair(), []);

  // na sala: repete o estado de tempos em tempos (quem chega depois fica sabendo)
  useEffect(() => {
    if (!codigo || partida) return;
    anunciar();
    const t = setInterval(anunciar, 3000);
    return () => clearInterval(t);
  }, [codigo, partida, clube, ficha, prontoDraft, modo, formacao, mentalidade, anunciar]);

  /** Anfitrião: monta a partida e manda para o convidado até ele confirmar. */
  const comecarPartida = useCallback(
    (casa: TeamSheet, fora: TeamSheet) => {
      const id = `${atual.current.codigo}-${Date.now().toString(36)}`;
      // a mesma entrada (já passada por JSON) nos dois aparelhos
      const input = JSON.parse(JSON.stringify(inputX1(casa, fora, id))) as MatchInput;
      iniciar(input, id);
      const inicio = Date.now();
      const mandar = () => {
        if (inicioConfirmado.current === id || Date.now() - inicio > 60_000) {
          if (timerInicio.current) clearInterval(timerInicio.current);
          return;
        }
        sala.current?.enviar({ t: 'inicio', id, input });
      };
      if (timerInicio.current) clearInterval(timerInicio.current);
      mandar();
      timerInicio.current = setInterval(mandar, 2000);
    },
    [iniciar],
  );
  useEffect(() => () => void (timerInicio.current && clearInterval(timerInicio.current)), []);

  // modo clube: os dois prontos → começa
  useEffect(() => {
    if (papel !== 'anfitriao' || modoSala !== 'clube' || partida || !ficha || !outro?.pronto || !outro.ficha) return;
    if (outro.clube === clube) return;
    comecarPartida(ficha, outro.ficha);
  }, [papel, modoSala, partida, ficha, outro, clube, comecarPartida]);

  // draft: os dois prontos → o anfitrião monta o banco e abre o primeiro pacote
  useEffect(() => {
    if (papel !== 'anfitriao' || modoSala === 'clube' || partida || draft || conducao.current || !prontoDraft || !outro?.pronto) return;
    const modoDraft = modoSala;
    const nomes: [string, string] = [nome.trim() || 'Anfitrião', outro.nome];
    const formacoes: [Formacao, Formacao] = [formacao, outro.formacao ?? '4-3-3'];
    const mentalidades: [Tatica['mentalidade'], Tatica['mentalidade']] = [mentalidade, outro.mentalidade ?? 3];
    let vivo = true;
    void motor.poolDraft(modoDraft).then((pool) => {
      if (!vivo || conducao.current) return;
      conducao.current = { d: new DraftX1(pool, modoDraft, formacoes, `${codigo}:${Date.now()}`), prazo: 0, nomes, mentalidades };
      publicarDraft(true);
    });
    return () => {
      vivo = false;
    };
  }, [papel, modoSala, partida, draft, prontoDraft, outro, nome, formacao, mentalidade, codigo, publicarDraft]);

  // draft (anfitrião): tempo esgotado = melhor carta; repete o estado; no fim, monta os times e começa
  useEffect(() => {
    if (papel !== 'anfitriao' || !draft || partida) return;
    let ultimoEnvio = Date.now();
    const t = setInterval(() => {
      const c = conducao.current;
      if (!c) return;
      if (!c.d.estado.fim && Date.now() > c.prazo) {
        c.d.automatico();
        publicarDraft(true);
        ultimoEnvio = Date.now();
      } else if (Date.now() - ultimoEnvio > 2000) {
        publicarDraft(false);
        ultimoEnvio = Date.now();
      }
    }, 400);
    return () => clearInterval(t);
  }, [papel, draft, partida, publicarDraft]);
  const draftFechado = !!draft?.e.fim;
  useEffect(() => {
    if (papel !== 'anfitriao' || !draftFechado || partida) return;
    const c = conducao.current;
    if (!c) return;
    // alguns segundos para os dois verem os times prontos
    const t = setTimeout(() => {
      const e = c.d.estado;
      comecarPartida(fichaDraft(0, c.nomes[0], e.formacoes[0], c.mentalidades[0], e.escolhas[0]), fichaDraft(1, c.nomes[1], e.formacoes[1], c.mentalidades[1], e.escolhas[1]));
    }, 3500);
    return () => clearTimeout(t);
  }, [papel, draftFechado, partida, comecarPartida]);

  // draft (convidado): a escolha vai de novo até o anfitrião confirmar (a rodada mudar)
  useEffect(() => {
    if (papel !== 'convidado' || !draft) return;
    const t = setInterval(() => {
      const p = escolhaPendente.current;
      if (!p) return;
      if (atual.current.draft && atual.current.draft.e.rodada !== p.rodada) escolhaPendente.current = null;
      else sala.current?.enviar({ t: 'escolha', ...p });
    }, 1500);
    return () => clearInterval(t);
  }, [papel, draft]);

  // convidado: o anfitrião mudou o modo da sala → a escolha anterior não vale mais
  useEffect(() => {
    if (papel !== 'convidado') return;
    setFicha(null);
    setProntoDraft(false);
  }, [papel, outro?.modo]);

  function escolherCarta(id: string) {
    const d = draft?.e;
    if (!d || d.fim) return;
    if (papel === 'anfitriao') {
      const c = conducao.current;
      if (c && c.d.escolher(0, id)) publicarDraft(true);
    } else {
      escolhaPendente.current = { rodada: d.rodada, id };
      sala.current?.enviar({ t: 'escolha', rodada: d.rodada, id });
    }
  }

  // durante e depois do jogo: reenvia o que o adversário pode ter perdido até ele terminar também
  useEffect(() => {
    if (!partida) return;
    const t = setInterval(() => {
      const { sim, ls } = partida;
      if (outroTerminou) return;
      if (ls.esperando || sim.terminado) for (const m of ls.reenvio()) sala.current?.enviar({ t: 'trecho', m });
      if (sim.terminado) sala.current?.enviar({ t: 'fim', id: partida.id });
    }, 1500);
    return () => clearInterval(t);
  }, [partida, outroTerminou]);

  // adversário fora da sala durante o jogo
  const outroPapel: Papel = papel === 'anfitriao' ? 'convidado' : 'anfitriao';
  const outroPresente = presentes.includes(outroPapel);
  useEffect(() => {
    if (!partida || outroPresente || outroTerminou) return setCaiuHa(null);
    setCaiuHa(Date.now());
  }, [partida, outroPresente, outroTerminou]);
  const [, tique] = useState(0);
  useEffect(() => {
    if (caiuHa === null) return;
    const t = setInterval(() => tique((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [caiuHa]);

  async function ficarPronto() {
    if (!clube) return;
    if (outro?.clube === clube) return setErro('O adversário já escolheu esse clube.');
    setErro(null);
    try {
      setFicha(await motor.fichaX1({ clube, formacao, mentalidade }));
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  function voltarParaSala(avisar: boolean) {
    setPartida(null);
    setDraft(null);
    setProntoDraft(false);
    conducao.current = null;
    escolhaPendente.current = null;
    setResultado(null);
    setFicha(null);
    setOutroTerminou(false);
    setOutro((o) => (o ? { ...o, pronto: false, ficha: undefined } : o));
    inicioConfirmado.current = null;
    if (avisar) sala.current?.enviar({ t: 'revanche' });
  }

  async function sair() {
    await sala.current?.sair();
    sala.current = null;
    nav('/');
  }

  if (!x1Disponivel)
    return (
      <Moldura>
        <p className="cartao p-4 text-giz-2">O X1 online precisa do servidor do jogo, que não está configurado nesta versão.</p>
      </Moldura>
    );

  // ───────────── menu ─────────────
  if (!codigo)
    return (
      <Moldura>
        {conectando ? (
          <Carregando texto="Preparando os elencos e conectando à sala…" />
        ) : (
          <div className="space-y-4">
            {erro && <p className="rounded-lg bg-tijolo/20 p-3 text-sm text-tijolo">{erro}</p>}
            <section className="cartao p-4">
              <label className="etiqueta mb-1 block" htmlFor="x1-nome">
                Seu nome no X1
              </label>
              <input id="x1-nome" className="campo-input max-w-sm" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Professor Pardal" maxLength={30} />
            </section>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <section className="cartao flex flex-col gap-3 p-5">
                <h2 className="titulo-placar text-2xl">Criar sala</h2>
                <p className="text-sm text-giz-2">Você recebe um código para mandar ao seu adversário. Cada um escolhe um clube e o jogo começa quando os dois estiverem prontos.</p>
                <button className="btn btn-primario btn-grande mt-auto" disabled={!nome.trim()} onClick={() => void entrar(novoCodigo(), 'anfitriao')}>
                  Criar sala
                </button>
              </section>
              <section className="cartao flex flex-col gap-3 p-5">
                <h2 className="titulo-placar text-2xl">Entrar com código</h2>
                <input
                  className="campo-input num text-center text-2xl uppercase tracking-[0.4em]"
                  value={codigoDigitado}
                  onChange={(e) => setCodigoDigitado(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))}
                  placeholder="ABCDE"
                  aria-label="Código da sala"
                />
                <button className="btn btn-claro btn-grande mt-auto" disabled={!nome.trim() || !codigoValido(codigoDigitado)} onClick={() => void entrar(codigoDigitado, 'convidado')}>
                  Entrar
                </button>
              </section>
            </div>
            {!nome.trim() && <p className="text-center text-xs text-giz-3">Escreva seu nome para criar ou entrar numa sala.</p>}
          </div>
        )}
      </Moldura>
    );

  const eu = meuEstado();
  const placarFinal = resultado?.res;

  // ───────────── resultado ─────────────
  if (partida && resultado && placarFinal) {
    const nomeJog = (tm: 0 | 1, id: string) => (tm === 0 ? partida.input.casa : partida.input.fora).jogadores[id]?.nome ?? id;
    const meuLado = papel === 'anfitriao' ? 0 : 1;
    const [g0, g1] = [placarFinal.gc, placarFinal.gf];
    const pen = placarFinal.pc !== undefined ? ([placarFinal.pc, placarFinal.pf ?? 0] as const) : null;
    const venceu0 = g0 > g1 || (g0 === g1 && !!pen && pen[0] > pen[1]);
    const ganhei = venceu0 === (meuLado === 0);
    return (
      <Moldura>
        <section className="cartao cartao-neon p-5 text-center">
          <p className="pilula mx-auto">X1 · sala {codigo}</p>
          <h2 className={`titulo-hero mt-3 text-5xl ${ganhei ? 'text-canario' : 'text-tijolo'}`}>{ganhei ? 'Vitória!' : 'Derrota'}</h2>
          <div className="mt-4 flex items-center justify-center gap-4">
            <TimeX1 s={partida.input.casa} tecnico={papel === 'anfitriao' ? eu.nome : (outro?.nome ?? '')} />
            <span className="num rounded-xl bg-black/50 px-4 py-1 text-4xl font-extrabold text-canario">
              {g0} – {g1}
            </span>
            <TimeX1 s={partida.input.fora} tecnico={papel === 'convidado' ? eu.nome : (outro?.nome ?? '')} />
          </div>
          {pen && (
            <p className="mt-2 text-sm text-giz-2">
              Pênaltis: {pen[0]} – {pen[1]}
            </p>
          )}
          <ul className="mx-auto mt-4 max-w-md space-y-1 text-left text-sm">
            {placarFinal.gols.map((g, i) => (
              <li key={i} className="flex gap-2">
                <span className="num w-10 text-giz-3">{g.min}'</span>
                <span>
                  ⚽ {nomeJog(g.time, g.jogador)}
                  {g.penalti ? ' (pênalti)' : ''}
                  {g.contra ? ' (contra)' : ''} <span className="text-giz-3">· {(g.time === 0 ? partida.input.casa : partida.input.fora).sigla}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button className="btn btn-primario btn-grande" onClick={() => voltarParaSala(true)} disabled={!outroPresente}>
              Revanche
            </button>
            <button className="btn btn-sec btn-grande" onClick={() => void sair()}>
              Sair
            </button>
          </div>
          {!outroTerminou && <p className="mt-3 text-xs text-giz-3">O adversário ainda está vendo o fim do jogo.</p>}
        </section>
      </Moldura>
    );
  }

  // ───────────── partida ─────────────
  if (partida) {
    const meuLado = papel === 'anfitriao' ? 0 : 1;
    const segundos = caiuHa ? Math.round((Date.now() - caiuHa) / 1000) : 0;
    return (
      <div className="mx-auto max-w-5xl px-3 py-4 sm:px-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="pilula">⚔ X1 · sala {codigo}</p>
          <span className="text-sm text-giz-2">
            {papel === 'anfitriao' ? eu.nome : outro?.nome} × {papel === 'convidado' ? eu.nome : outro?.nome}
          </span>
        </div>
        {caiuHa !== null && !partida.sim.terminado && !semAdversario && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-ouro/50 bg-black/40 p-3 text-sm" role="status">
            <span className="min-w-0 flex-1">
              {outro?.nome ?? 'O adversário'} saiu da sala {segundos > 3 ? `há ${segundos}s` : ''}. Se ele voltar, o jogo continua de onde parou.
            </span>
            {segundos >= 15 && (
              <button
                className="btn btn-sec"
                onClick={() => {
                  partida.ls.solo = true;
                  setSemAdversario(true);
                }}
              >
                Terminar sem ele
              </button>
            )}
          </div>
        )}
        <PlayerPartida key={partida.id} input={partida.input} modo="aovivo" sim={partida.sim} meuTime={meuLado} lockstep={partida.ls} onFim={(_c, out) => setResultado(out ?? partida.sim.output())} />
      </div>
    );
  }

  // ───────────── draft ─────────────
  if (draft) {
    const nomes: [string, string] = papel === 'anfitriao' ? [eu.nome, outro?.nome ?? 'Adversário'] : [outro?.nome ?? 'Adversário', eu.nome];
    return (
      <Moldura>
        <TelaDraft estado={draft.e} meuLado={papel === 'anfitriao' ? 0 : 1} nomes={nomes} prazoAte={draft.prazoAte} onEscolher={escolherCarta} />
        {!outroPresente && <p className="mt-3 rounded-xl border border-ouro/50 bg-black/40 p-3 text-sm">{outro?.nome ?? 'O adversário'} saiu da sala. Nas vezes dele, a melhor carta vai sozinha.</p>}
      </Moldura>
    );
  }

  // ───────────── sala ─────────────
  const link = `${location.origin}${location.pathname}#/x1/${codigo}`;
  const draftado = modoSala !== 'clube';
  const euPronto = draftado ? prontoDraft : !!ficha;
  return (
    <Moldura>
      <section className="cartao mb-4 flex flex-wrap items-center gap-4 p-4">
        <div>
          <p className="etiqueta">Código da sala</p>
          <p className="num text-4xl font-black tracking-[0.3em] text-canario">{codigo}</p>
        </div>
        <p className="min-w-0 flex-1 text-sm text-giz-2">{papel === 'anfitriao' ? 'Mande o código ou o link para o seu adversário.' : draftado ? 'Você entrou na sala. Escolha a formação e a postura.' : 'Você entrou na sala. Escolha seu clube.'}</p>
        <button
          className="btn btn-sec"
          onClick={() => {
            void navigator.clipboard?.writeText(link).then(
              () => useJogo.getState().avisar('Link do X1 copiado.', 'ok'),
              () => {},
            );
          }}
        >
          Copiar convite
        </button>
      </section>
      {erro && <p className="mb-3 rounded-lg bg-tijolo/20 p-3 text-sm text-tijolo">{erro}</p>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="cartao space-y-3 p-4">
          <h2 className="titulo-placar text-xl">Você · {eu.nome}</h2>
          <div>
            {papel === 'anfitriao' ? (
              <Seletor
                rotulo="Modo"
                valor={modo}
                onChange={(m) => {
                  setModo(m);
                  setFicha(null);
                  setProntoDraft(false);
                }}
                opcoes={MODOS}
              />
            ) : (
              <p className="font-placar text-lg font-extrabold uppercase text-canario">Modo: {MODOS.find((m) => m.v === modoSala)?.nome}</p>
            )}
            <p className="mt-1 text-xs text-giz-3">{DESC_MODO[modoSala]}{papel === 'convidado' ? ' (quem escolhe o modo é quem criou a sala)' : ''}</p>
          </div>
          {draftado ? (
            prontoDraft ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-placar text-lg font-extrabold uppercase">
                  {NOMES_FORMACAO[formacao]} · {MENTALIDADES.find((m) => m.v === mentalidade)?.nome}
                </span>
                <span className="rounded-full bg-canario px-3 py-1 font-placar text-sm font-bold uppercase text-lousa">Pronto</span>
                <button className="btn btn-fantasma ml-auto text-sm" onClick={() => setProntoDraft(false)}>
                  Mudar
                </button>
              </div>
            ) : (
              <>
                <Seletor rotulo="Formação" valor={formacao} onChange={setFormacao} opcoes={(Object.keys(FORMACOES) as Formacao[]).map((f) => ({ v: f, nome: NOMES_FORMACAO[f] }))} />
                <Seletor rotulo="Postura" valor={mentalidade} onChange={setMentalidade} opcoes={MENTALIDADES} />
                <p className="text-xs text-giz-3">No draft vocês escolhem 11 titulares (um para cada posição da formação) e 3 reservas, um de cada vez, com 25 segundos por escolha.</p>
                <button className="btn btn-primario btn-grande w-full" onClick={() => setProntoDraft(true)}>
                  Pronto para o draft
                </button>
              </>
            )
          ) : ficha ? (
            <div className="flex flex-wrap items-center gap-3">
              <TimeX1 s={ficha} tecnico={`${NOMES_FORMACAO[formacao]} · ${MENTALIDADES.find((m) => m.v === mentalidade)?.nome}`} />
              <span className="rounded-full bg-canario px-3 py-1 font-placar text-sm font-bold uppercase text-lousa">Pronto</span>
              <button className="btn btn-fantasma ml-auto text-sm" onClick={() => setFicha(null)}>
                Mudar
              </button>
            </div>
          ) : !clubes ? (
            <Carregando />
          ) : (
            <>
              <EscolhaClube clubes={clubes} valor={clube} onChange={setClube} ocupados={outro?.clube ? [outro.clube] : []} />
              {clube && <PreviaElenco clube={clube} />}
              <Seletor rotulo="Formação" valor={formacao} onChange={setFormacao} opcoes={(Object.keys(FORMACOES) as Formacao[]).map((f) => ({ v: f, nome: NOMES_FORMACAO[f] }))} />
              <Seletor rotulo="Postura" valor={mentalidade} onChange={setMentalidade} opcoes={MENTALIDADES} />
              <button className="btn btn-primario btn-grande w-full" disabled={!clube} onClick={() => void ficarPronto()}>
                Pronto
              </button>
            </>
          )}
        </section>
        <section className="cartao space-y-3 p-4" aria-label="Adversário">
          <h2 className="titulo-placar text-xl">Adversário</h2>
          {!outro || !outroPresente ? (
            <p className="flex items-center gap-2 text-sm text-giz-2">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-canario border-t-transparent" /> Esperando alguém entrar com o código…
            </p>
          ) : (
            <div className="space-y-2">
              <p className="font-semibold">{outro.nome}</p>
              <p className="text-sm text-giz-2">{draftado ? (outro.pronto ? `${NOMES_FORMACAO[outro.formacao ?? '4-3-3']} · ${MENTALIDADES.find((m) => m.v === outro.mentalidade)?.nome ?? ''}` : 'Escolhendo a formação…') : outro.clubeNome ? `Escolheu o ${outro.clubeNome}` : 'Escolhendo o clube…'}</p>
              <span className={`inline-block rounded-full px-3 py-1 font-placar text-sm font-bold uppercase ${outro.pronto ? 'bg-canario text-lousa' : 'bg-white/10 text-giz-2'}`}>{outro.pronto ? 'Pronto' : 'Ainda não está pronto'}</span>
            </div>
          )}
          {euPronto && outro?.pronto && outroPresente && <p className="text-sm text-canario">Os dois estão prontos: {draftado ? 'abrindo o primeiro pacote…' : 'começando…'}</p>}
          <button className="btn btn-fantasma w-full text-sm" onClick={() => void sair()}>
            Sair da sala
          </button>
        </section>
      </div>
    </Moldura>
  );
}

function Moldura({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <button className="btn btn-fantasma mb-2" onClick={() => nav('/')}>
        ← Voltar
      </button>
      <p className="pilula">
        <span className="h-2 w-2 rounded-full bg-canario" /> Partida avulsa · ao vivo
      </p>
      <h1 className="titulo-hero mb-4 mt-2 text-5xl">
        X1 <span className="text-neon-claro">online</span>
      </h1>
      {children}
      <Avisos />
    </div>
  );
}

function TimeX1({ s, tecnico }: { s: TeamSheet; tecnico: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-left">
      <Escudo id={s.id} cores={s.cores} sigla={s.sigla} tamanho={36} />
      <span className="min-w-0">
        <span className="block truncate font-placar text-lg font-extrabold uppercase">{s.nome}</span>
        <span className="block truncate text-xs text-giz-3">{tecnico}</span>
      </span>
    </span>
  );
}

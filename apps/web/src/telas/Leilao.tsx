import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SomLeilao } from '../ui/somLeilao';
import { useNavigate, useParams } from 'react-router-dom';
import { FORMACAO_LEILAO, FORMACOES, cotasFormacao, MAX_TECNICOS_LEILAO, MatchSim, NOMES_FORMACAO, ORCAMENTO_LEILAO, PRAZO_LANCE_MS, VAGAS_LEILAO, escalarLeilao, recortarPool, setorDe, tabelaCamp, vencedorJogo, type AjusteSala, type CompraLeilao, type EscolhaDraft, type EstadoCamp, type EstadoLeilao, type FormatoCamp, type Formacao, type JogoCamp, type MatchInput, type MatchOutput, type ModoLeilao, type PrivadoSala, type PublicoSala, type ResultadoCamp, type SalaAberta, type SetorLeilao, type Tatica } from '@prancheta/engine';
import { motor } from '../engine/client';
import { codigoValido } from '../liga/x1';
import { ErroRede, criarSala, entrarNaSala, identidade, leilaoOnline, listarSalas, salaLocal, type AcaoCliente, type ConexaoSala, type RespostaSala } from '../liga/leilaoSala';
import { AjusteFinal, Figurinha } from './X1Draft';
import { PlayerPartida } from '../match/PlayerPartida';
import { Carregando, Seletor } from '../ui/comp';
import { Rosto } from '../ui/assets';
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
const OPCOES_FORMACAO = (Object.keys(FORMACOES) as Formacao[]).map((f) => ({ v: f, nome: NOMES_FORMACAO[f] }));
const NOME_SETOR: Record<SetorLeilao, string> = { GOL: 'Goleiro', DEF: 'Defesa', MEI: 'Meio', ATA: 'Ataque' };
const NOME_FORMATO: Record<FormatoCamp, string> = { mata: 'Mata-mata', pontos: 'Pontos corridos', ambos: 'Pontos corridos + mata-mata' };

function lerNome(): string {
  try {
    return localStorage.getItem(CHAVE_NOME) ?? '';
  } catch {
    return '';
  }
}

/** Placar e gols de uma partida, no formato do campeonato. */
function resumo(input: MatchInput, out: MatchOutput): ResultadoCamp {
  const { gc, gf, pc, pf, gols } = out.res;
  return { gc, gf, ...(pc !== undefined ? { pc, pf: pf ?? 0 } : {}), gols: gols.map((g) => ({ min: g.min, time: g.time, nome: (g.time === 0 ? input.casa : input.fora).jogadores[g.jogador]?.nome ?? '' })) };
}

function ajusteDe(escolhas: EscolhaDraft[], formacao: Formacao, mentalidade: Tatica['mentalidade'], pronto: boolean): AjusteSala {
  return {
    titulares: escolhas
      .filter((x) => x.vaga >= 0)
      .sort((a, b) => a.vaga - b.vaga)
      .map((x) => x.carta.id),
    reservas: escolhas.filter((x) => x.vaga < 0).map((x) => x.carta.id),
    formacao,
    mentalidade,
    pronto,
  };
}

const pausa = () => new Promise((ok) => setTimeout(ok, 0));

interface Partida {
  rodada: number;
  jogo: string;
  input: MatchInput;
  sim: MatchSim;
}

/**
 * Leilão de elencos. A sala vive no servidor (função `leilao` do Supabase): ele guarda o estado, controla os
 * prazos, faz os bots agirem e marca a hora das partidas, que começam juntas para todos. Este aparelho só
 * mostra o estado, manda as ações e dá um sinal a cada segundo. No treino com bots, a mesma regra roda aqui.
 */
export default function Leilao() {
  const { codigo: codigoUrl } = useParams();
  const nav = useNavigate();
  const eu = useRef(identidade()).current;
  const [nome, setNome] = useState(lerNome);
  const [codigoDigitado, setCodigoDigitado] = useState('');
  // quem cria a sala escolhe: só com o link (privada) ou aparece na lista de salas abertas (pública)
  const [visibilidade, setVisibilidade] = useState<'privada' | 'publica'>('privada');
  const [salasAbertas, setSalasAbertas] = useState<SalaAberta[] | null>(null);
  const [conexao, setConexao] = useState<ConexaoSala | null>(null);
  const [pub, setPub] = useState<PublicoSala | null>(null);
  const [priv, setPriv] = useState<PrivadoSala>({});
  /** relógio do servidor menos o relógio deste aparelho */
  const [offset, setOffset] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [semRede, setSemRede] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [ajuste, setAjuste] = useState<AjusteSala | null>(null);
  const [partida, setPartida] = useState<Partida | null>(null);
  const [assistiu, setAssistiu] = useState<number | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const conexaoRef = useRef<ConexaoSala | null>(null);
  const rodadaVista = useRef<number | null>(null);

  // respostas e avisos do Realtime podem chegar fora de ordem (rede lenta, muita gente na sala): um estado mais
  // velho que o da tela é descartado, senão a tela volta para um lote ou um lance que já passou
  const ultimoEstado = useRef(0);
  const novoEstado = useCallback((p: PublicoSala): boolean => {
    if (p.agora < ultimoEstado.current) return false;
    ultimoEstado.current = p.agora;
    setPub(p);
    setOffset(p.agora - Date.now());
    return true;
  }, []);
  const receber = useCallback(
    (r: RespostaSala) => {
      if (novoEstado(r.publico)) setPriv(r.privado);
      setSemRede(false);
      if (r.erro) useJogo.getState().avisar(r.erro, 'erro');
    },
    [novoEstado],
  );

  const chamar = useCallback(
    async (acao: AcaoCliente): Promise<RespostaSala | null> => {
      const c = conexaoRef.current;
      if (!c) return null;
      try {
        const r = await c.chamar(acao);
        receber(r);
        return r;
      } catch (e) {
        // sinal: só falha de rede mostra o aviso; conflito (muita gente mexendo) passa no próximo sinal
        if (acao.t === 'sinal') setSemRede(e instanceof ErroRede);
        else useJogo.getState().avisar(e instanceof Error ? e.message : String(e), 'erro');
        return null;
      }
    },
    [receber],
  );

  function guardarNome() {
    try {
      localStorage.setItem(CHAVE_NOME, nome.trim());
    } catch {
      /* sem armazenamento */
    }
  }

  async function conectar(abrir: () => Promise<{ conexao: ConexaoSala; resposta: RespostaSala }> | { conexao: ConexaoSala; resposta: RespostaSala }, online: boolean): Promise<boolean> {
    setErro(null);
    guardarNome();
    setOcupado('Conectando à sala…');
    try {
      const { conexao: c, resposta } = await abrir();
      conexaoRef.current = c;
      ultimoEstado.current = 0;
      setConexao(c);
      c.aoMudar((p) => void novoEstado(p));
      receber(resposta);
      if (online && codigoUrl !== c.codigo) nav(`/leilao/${c.codigo}`, { replace: true });
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setOcupado(null);
    }
  }

  const meuNome = () => nome.trim() || 'Técnico';
  const criarOnline = () => conectar(() => criarSala(eu.id, eu.token, meuNome(), visibilidade === 'publica'), true);
  const entrarOnline = (cod: string) => conectar(() => entrarNaSala(cod, eu.id, eu.token, meuNome()), true);
  async function treinar() {
    if (await conectar(() => salaLocal(eu.id, eu.token, meuNome()), false)) await chamar({ t: 'config', cfg: { modo: 'brasileirao', formato: 'mata' }, bots: 3 });
  }

  // link de convite: quem já tem nome entra direto
  const entrouPeloLink = useRef(false);
  useEffect(() => {
    if (!codigoUrl || entrouPeloLink.current || !leilaoOnline || conexaoRef.current) return;
    const c = codigoUrl.toUpperCase();
    if (!codigoValido(c)) return setErro('Código de sala inválido.');
    entrouPeloLink.current = true;
    setCodigoDigitado(c);
    if (lerNome()) void entrarOnline(c);
  }, [codigoUrl]);

  useEffect(() => () => void conexaoRef.current?.sair(), []);

  // na entrada do leilão: as salas públicas abertas agora (atualiza sozinho enquanto a aba está visível)
  const naEntrada = !conexao;
  useEffect(() => {
    if (!leilaoOnline || !naEntrada) return;
    let vivo = true;
    const atualizar = () => {
      if (document.visibilityState === 'hidden') return;
      listarSalas(eu.id, eu.token).then((l) => vivo && setSalasAbertas(l), () => vivo && setSalasAbertas((x) => x ?? []));
    };
    atualizar();
    const t = setInterval(atualizar, 6000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [naEntrada, eu.id, eu.token]);

  // sinal a cada segundo: mantém a vaga e faz o tempo andar no servidor (prazos, bots, rodadas)
  // Um sinal por vez: com o servidor lento, os sinais não se acumulam (cada um disputaria a sala com os lances).
  // Ao voltar para a aba (celular desbloqueado, troca de app), manda um na hora.
  useEffect(() => {
    if (!conexao) return;
    let emCurso = false;
    const sinal = () => {
      if (emCurso) return;
      emCurso = true;
      void chamar({ t: 'sinal' }).finally(() => {
        emCurso = false;
      });
    };
    const t = setInterval(sinal, 1000);
    const voltou = () => document.visibilityState === 'visible' && sinal();
    document.addEventListener('visibilitychange', voltou);
    window.addEventListener('online', sinal);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', voltou);
      window.removeEventListener('online', sinal);
    };
  }, [conexao, chamar]);

  // relógio desta tela: só a contagem para o início dos jogos usa (no leilão, a TelaLeilao tem o seu);
  // rodando sempre, redesenhava a página inteira 4 vezes por segundo
  const emJogo = pub?.fase === 'jogo';
  useEffect(() => {
    if (!emJogo) return;
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, [emJogo]);

  const fase = pub?.fase;
  const camp = pub?.camp;
  const meuIndice = pub ? pub.participantes.findIndex((p) => p.id === eu.id) : -1;
  const souDono = pub?.dono === eu.id;
  const rodadaAjuste = fase === 'ajuste' ? -1 : fase === 'pre' && camp ? camp.atual : null;

  // a cada fase nova, o ajuste local recomeça do que o servidor tem
  const chaveAjuste = `${fase}:${camp?.atual ?? ''}`;
  const ajusteVisto = useRef('');
  useEffect(() => {
    if (!priv.ajuste) return;
    if (ajusteVisto.current !== chaveAjuste || !ajuste) {
      ajusteVisto.current = chaveAjuste;
      setAjuste(priv.ajuste);
    }
  }, [chaveAjuste, priv.ajuste, ajuste]);

  function mudarAjuste(novo: AjusteSala) {
    setAjuste(novo);
    if (rodadaAjuste !== null) void chamar({ t: 'ajuste', rodada: rodadaAjuste, ajuste: novo });
  }
  function mudarTatica(formacao: Formacao, mentalidade: Tatica['mentalidade']) {
    if (!ajuste || !priv.escolhas) return;
    if (formacao === ajuste.formacao) return mudarAjuste({ ...ajuste, mentalidade, pronto: false });
    mudarAjuste(ajusteDe(escalarLeilao(priv.escolhas.map((x) => x.carta), formacao), formacao, mentalidade, false));
  }

  // rodada em jogo: pega as partidas, calcula os resultados se ainda faltam (dão o mesmo em qualquer aparelho)
  // e prepara a minha partida, que começa na hora marcada pelo servidor, junto com as de todos
  useEffect(() => {
    if (fase !== 'jogo' || !camp || rodadaVista.current === camp.atual) return;
    const r = camp.atual;
    rodadaVista.current = r;
    void (async () => {
      const resp = await chamar({ t: 'rodada' });
      if (!resp?.rodada) {
        rodadaVista.current = null;
        return;
      }
      if (resp.publico.faltamResultados) {
        const res: Record<string, ResultadoCamp> = {};
        for (const { jogo, input } of resp.rodada) {
          await pausa();
          res[jogo] = resumo(input, new MatchSim(input).runToEnd());
        }
        await chamar({ t: 'resultados', rodada: r, res });
      }
      const meu = camp.rodadas[r].jogos.find((j) => j.casa === meuIndice || j.fora === meuIndice);
      const input = meu && resp.rodada.find((x) => x.jogo === meu.id)?.input;
      if (meu && input) setPartida({ rodada: r, jogo: meu.id, input, sim: new MatchSim(input) });
      else {
        setAssistiu(r);
        await chamar({ t: 'assisti', rodada: r });
      }
    })();
  }, [fase, camp, chamar, meuIndice]);
  useEffect(() => {
    if (fase !== 'jogo') setPartida(null);
  }, [fase]);

  async function comecar() {
    if (!pub) return;
    setOcupado('Separando os jogadores do leilão…');
    try {
      await motor.prepararX1();
      const pool = await motor.poolLeilao(pub.cfg.modo);
      const total = pub.participantes.filter((p) => !p.bot).length + pub.bots;
      await chamar({ t: 'comecar', pool: recortarPool(pool, total) });
    } finally {
      setOcupado(null);
    }
  }

  async function sair() {
    await conexaoRef.current?.sair();
    conexaoRef.current = null;
    nav('/');
  }

  const doServidor = (t: number) => t - offset;

  if (ocupado) return <Moldura><Carregando texto={ocupado} /></Moldura>;

  // ───────────── menu ─────────────
  if (!conexao || !pub)
    return (
      <Moldura>
        <div className="space-y-4">
          {erro && <p className="rounded-lg bg-tijolo/20 p-3 text-sm text-tijolo">{erro}</p>}
          <section className="cartao cartao-neon p-5">
            <h2 className="titulo-placar text-2xl">Como funciona</h2>
            <ol className="mt-2 space-y-1 text-sm text-giz-2">
              <li>💰 Cada técnico começa com <b className="text-canario">R$ {ORCAMENTO_LEILAO}</b>. O que sobrar não vale nada.</li>
              <li>🔨 Os jogadores vão a leilão um de cada vez. Cada lote tem {PRAZO_LANCE_MS / 1000} segundos e o relógio não para: só um lance nos 3 últimos segundos dá mais 3. Quem der o maior lance leva.</li>
              <li>📋 Cada um monta um time de {VAGAS_LEILAO}: 1 goleiro, 4 defensores, 3 meias e 3 atacantes.</li>
              <li>🌎 Dois modos: Brasileirão (Séries A e B) ou Mundo, com os melhores do planeta.</li>
              <li>🏆 Depois vem o campeonato: as partidas de todos começam juntas e você assiste à sua ao vivo.</li>
            </ol>
          </section>
          <section className="cartao p-4">
            <label className="etiqueta mb-1 block" htmlFor="leilao-nome">Seu nome no leilão</label>
            <input id="leilao-nome" className="campo-input max-w-sm" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Professor Pardal" maxLength={30} />
          </section>
          {leilaoOnline && (
            <section className="cartao p-4" aria-label="Salas abertas">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="titulo-placar text-xl">Salas abertas agora</h2>
                <span className="text-xs text-giz-3">atualiza sozinha</span>
              </div>
              {salasAbertas === null ? (
                <p className="text-sm text-giz-3">Procurando salas…</p>
              ) : salasAbertas.length === 0 ? (
                <p className="text-sm text-giz-2">Nenhuma sala pública aberta agora. Crie a sua e deixe pública para a galera achar, ou treine com bots.</p>
              ) : (
                <ul className="space-y-1.5">
                  {salasAbertas.map((s) => (
                    <li key={s.codigo} className="flex flex-wrap items-center gap-2 rounded-xl bg-white/[.06] px-3 py-2">
                      <span className="min-w-0 flex-1">
                        <b className="block truncate">Sala de {s.dono}</b>
                        <span className="block text-xs text-giz-3">
                          {s.jogadores}/{s.maximo} técnicos · {s.modo === 'brasileirao' ? 'Brasileirão' : 'Mundo'} · {NOME_FORMATO[s.formato]}
                        </span>
                      </span>
                      <button className="btn btn-claro" disabled={!nome.trim()} onClick={() => void entrarOnline(s.codigo)} aria-label={`Entrar na sala de ${s.dono}`}>
                        Entrar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!nome.trim() && salasAbertas && salasAbertas.length > 0 && <p className="mt-2 text-xs text-giz-3">Escreva seu nome acima para entrar.</p>}
            </section>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <section className="cartao flex flex-col gap-3 p-5">
              <h2 className="titulo-placar text-2xl">Treinar com bots</h2>
              <p className="text-sm text-giz-2">Sem amigo e sem internet: o leilão inteiro contra o computador.</p>
              <button className="btn btn-sec btn-grande mt-auto" disabled={!nome.trim()} onClick={() => void treinar()}>Treinar</button>
            </section>
            {leilaoOnline && (
              <>
                <section className="cartao flex flex-col gap-3 p-5">
                  <h2 className="titulo-placar text-2xl">Criar sala</h2>
                  <p className="text-sm text-giz-2">De 2 a {MAX_TECNICOS_LEILAO} técnicos. Mande o link no grupo e comece.</p>
                  <Seletor rotulo="Quem pode entrar" valor={visibilidade} onChange={setVisibilidade} opcoes={[{ v: 'privada', nome: 'Só com o link' }, { v: 'publica', nome: 'Qualquer um' }]} />
                  <p className="-mt-1 text-xs text-giz-3">{visibilidade === 'publica' ? 'A sala aparece na lista de salas abertas.' : 'Só entra quem tiver o link ou o código.'}</p>
                  <button className="btn btn-primario btn-grande mt-auto" disabled={!nome.trim()} onClick={() => void criarOnline()}>Criar sala</button>
                </section>
                <section className="cartao flex flex-col gap-3 p-5">
                  <h2 className="titulo-placar text-2xl">Entrar com código</h2>
                  <input className="campo-input num text-center text-2xl uppercase tracking-[0.4em]" value={codigoDigitado} onChange={(e) => setCodigoDigitado(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))} placeholder="ABCDE" aria-label="Código da sala" />
                  <button className="btn btn-claro btn-grande mt-auto" disabled={!nome.trim() || !codigoValido(codigoDigitado)} onClick={() => void entrarOnline(codigoDigitado)}>Entrar</button>
                </section>
              </>
            )}
          </div>
          {!nome.trim() && <p className="text-center text-xs text-giz-3">Escreva seu nome para jogar.</p>}
        </div>
      </Moldura>
    );

  const avisoRede = semRede && <p className="mb-3 rounded-xl border border-ouro/50 bg-black/40 p-3 text-sm" role="status">Sem conexão com o servidor do leilão. Tentando de novo…</p>;

  // ───────────── sala ─────────────
  if (fase === 'sala') {
    const humanos = pub.participantes.filter((p) => !p.bot);
    const total = humanos.length + pub.bots;
    const treino = conexao.codigo === 'TREINO';
    const link = `${location.origin}${location.pathname}#/leilao/${conexao.codigo}`;
    const mudarCfg = (cfg: { modo: ModoLeilao; formato: FormatoCamp; publica?: boolean }, bots: number) => void chamar({ t: 'config', cfg, bots });
    const publica = !!pub.cfg.publica;
    // celular: abre a folha de compartilhar; sem ela, vai direto para o WhatsApp
    const compartilhar = async () => {
      const texto = `Bora disputar o leilão de elencos no Prancheta! Entre pela sala ${conexao.codigo}:`;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'Prancheta · Leilão', text: texto, url: link });
        } catch {
          /* cancelou */
        }
      } else window.open(`https://wa.me/?text=${encodeURIComponent(`${texto} ${link}`)}`, '_blank', 'noopener');
    };
    return (
      <Moldura>
        {avisoRede}
        {!treino && (
          <section className="cartao mb-4 flex flex-wrap items-center gap-4 p-4">
            <div>
              <p className="etiqueta">Código da sala</p>
              <p className="num text-4xl font-black tracking-[0.3em] text-canario">{conexao.codigo}</p>
            </div>
            <p className="min-w-0 flex-1 text-sm text-giz-2">
              {souDono ? 'Mande o link no grupo. Quem entrar aparece aqui.' : 'Você entrou na sala. Quem começa o leilão é o dono.'}
              <span className="mt-0.5 block text-xs text-giz-3">{publica ? 'Sala pública: aparece na lista de salas abertas.' : 'Sala privada: só entra quem tiver o link ou o código.'}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primario" onClick={() => void compartilhar()}>Compartilhar</button>
              <button className="btn btn-sec" onClick={() => void navigator.clipboard?.writeText(link).then(() => useJogo.getState().avisar('Link do leilão copiado.', 'ok'), () => {})}>Copiar convite</button>
            </div>
          </section>
        )}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="cartao space-y-3 p-4">
            {souDono ? (
              <>
                {!treino && <Seletor rotulo="Quem pode entrar" valor={publica ? 'publica' : 'privada'} onChange={(v: 'privada' | 'publica') => mudarCfg({ ...pub.cfg, publica: v === 'publica' }, pub.bots)} opcoes={[{ v: 'privada', nome: 'Só com o link' }, { v: 'publica', nome: 'Qualquer um' }]} />}
                <Seletor rotulo="Jogadores do leilão" valor={pub.cfg.modo} onChange={(modo: ModoLeilao) => mudarCfg({ ...pub.cfg, modo }, pub.bots)} opcoes={[{ v: 'brasileirao', nome: 'Brasileirão' }, { v: 'mundo', nome: 'Mundo' }]} />
                <p className="-mt-2 text-xs text-giz-3">{pub.cfg.modo === 'brasileirao' ? 'Só jogadores das Séries A e B.' : 'Os melhores jogadores do mundo.'}</p>
                <Seletor rotulo="Campeonato" valor={pub.cfg.formato} onChange={(formato: FormatoCamp) => mudarCfg({ ...pub.cfg, formato }, pub.bots)} opcoes={[{ v: 'mata', nome: 'Mata-mata' }, { v: 'pontos', nome: 'Pontos corridos' }, { v: 'ambos', nome: 'Os dois' }]} />
                <label className="block">
                  <span className="etiqueta mb-1 block">Bots para completar a sala: <b className="num text-canario">{pub.bots}</b></span>
                  <input type="range" className="regua w-full" min={0} max={MAX_TECNICOS_LEILAO - humanos.length} value={pub.bots} onChange={(e) => mudarCfg(pub.cfg, Number(e.target.value))} aria-label="Número de bots" />
                </label>
                <button className="btn btn-primario btn-grande w-full" disabled={total < 2 || total > MAX_TECNICOS_LEILAO} onClick={() => void comecar()}>Começar o leilão</button>
                {total < 2 && <p className="text-center text-xs text-giz-3">Precisa de pelo menos 2 técnicos: chame alguém ou coloque bots.</p>}
              </>
            ) : (
              <p className="font-placar text-lg font-extrabold uppercase text-canario">
                {pub.cfg.modo === 'brasileirao' ? 'Brasileirão (Séries A e B)' : 'Mundo'} · {NOME_FORMATO[pub.cfg.formato]}
              </p>
            )}
          </section>
          <section className="cartao space-y-2 p-4" aria-label="Técnicos na sala">
            <h2 className="titulo-placar text-xl">Técnicos</h2>
            <ul className="space-y-1 text-sm">
              {humanos.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[.06] px-2 py-1.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${p.online ? 'bg-grama' : 'bg-white/20'}`} />
                    <span className="truncate font-semibold">{p.nome}</span>
                  </span>
                  {p.id === pub.dono && <span className="text-xs text-canario">dono</span>}
                </li>
              ))}
              {pub.bots > 0 && <li className="px-2 text-xs text-giz-3">+ {pub.bots} {pub.bots === 1 ? 'bot' : 'bots'}</li>}
            </ul>
            <button className="btn btn-fantasma w-full text-sm" onClick={() => void sair()}>Sair da sala</button>
          </section>
        </div>
      </Moldura>
    );
  }

  // ───────────── leilão ─────────────
  if (fase === 'leilao' && pub.leilao)
    return (
      <Moldura compacta>
        {avisoRede}
        <TelaLeilao e={pub.leilao} prazoAte={doServidor(pub.prazo)} meuId={eu.id} onLance={(valor) => void chamar({ t: 'lance', n: pub.leilao!.n, valor })} onPassar={() => void chamar({ t: 'passo', n: pub.leilao!.n })} onFormacao={(f) => void chamar({ t: 'formacao', f })} />
      </Moldura>
    );

  // ───────────── time fechado ─────────────
  if (fase === 'ajuste')
    return (
      <Moldura compacta>
        {avisoRede}
        {priv.escolhas && ajuste ? (
          <>
            <section className="cartao mb-3 space-y-3 p-4">
              <h2 className="titulo-placar text-2xl">Time fechado!</h2>
              <Seletor rotulo="Formação" valor={ajuste.formacao} onChange={(f: Formacao) => mudarTatica(f, ajuste.mentalidade)} opcoes={OPCOES_FORMACAO} />
              <Seletor rotulo="Postura" valor={ajuste.mentalidade} onChange={(m: Tatica['mentalidade']) => mudarTatica(ajuste.formacao, m)} opcoes={MENTALIDADES} />
            </section>
            <AjusteFinal escolhas={priv.escolhas} formacao={ajuste.formacao} titulares={ajuste.titulares} reservas={ajuste.reservas} onMudar={(titulares, reservas) => mudarAjuste({ ...ajuste, titulares, reservas, pronto: false })} pronto={ajuste.pronto} onPronto={() => mudarAjuste({ ...ajuste, pronto: true })} prazoAte={doServidor(pub.prazo)} rodape={<p className="text-center text-xs text-giz-3">Quando todos estiverem prontos (ou o tempo acabar), começa o campeonato.</p>} />
          </>
        ) : (
          <Carregando texto="Montando os times…" />
        )}
      </Moldura>
    );

  // ───────────── partida (todas começam juntas) ─────────────
  if (fase === 'jogo' && camp && partida && partida.rodada === camp.atual && assistiu !== camp.atual) {
    const faltam = Math.ceil((doServidor(pub.inicioJogos ?? 0) - agora) / 1000);
    if (faltam > 0)
      return (
        <Moldura compacta>
          <section className="cartao cartao-neon p-6 text-center" aria-live="polite">
            <p className="pilula mx-auto">🔨 {camp.rodadas[camp.atual]?.nome}</p>
            <h2 className="titulo-hero mt-3 text-4xl">{partida.input.casa.nome} × {partida.input.fora.nome}</h2>
            <p className="mt-3 font-placar text-xl font-extrabold uppercase">Todas as partidas começam juntas em <span className="num text-canario">{faltam}s</span></p>
          </section>
        </Moldura>
      );
    return (
      <div className="mx-auto max-w-5xl px-3 py-4 sm:px-4">
        {avisoRede}
        <p className="pilula mb-3">🔨 {camp.rodadas[camp.atual]?.nome} · {partida.input.casa.nome} × {partida.input.fora.nome}</p>
        <PlayerPartida
          key={partida.jogo}
          input={partida.input}
          modo="aovivo"
          sim={partida.sim}
          meuTime={null}
          autoIniciar
          velInicial={4}
          onFim={() => {
            setAssistiu(partida.rodada);
            void chamar({ t: 'assisti', rodada: partida.rodada });
          }}
        />
        <Avisos />
      </div>
    );
  }

  // ───────────── campeonato ─────────────
  if (camp && pub.nomes)
    return (
      <Moldura compacta>
        {avisoRede}
        <TelaCamp c={camp} nomes={pub.nomes} preAte={fase === 'pre' ? doServidor(pub.prazo) : null} meuIndice={meuIndice} estado={pub.leilao ?? null} ajuste={fase === 'pre' ? ajuste : null} onTatica={mudarTatica} onPronto={() => ajuste && mudarAjuste({ ...ajuste, pronto: true })} onSair={() => void sair()} />
      </Moldura>
    );

  return <Moldura><Carregando texto="Conectando…" /></Moldura>;
}

function Moldura({ children, compacta = false }: { children: ReactNode; compacta?: boolean }) {
  const nav = useNavigate();
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      {!compacta && (
        <>
          <button className="btn btn-fantasma mb-2" onClick={() => nav('/')}>← Voltar</button>
          <p className="pilula"><span className="h-2 w-2 rounded-full bg-canario" /> Leilão ao vivo · R$ {ORCAMENTO_LEILAO} para cada</p>
          <h1 className="titulo-hero mb-4 mt-2 text-5xl">Leilão de <span className="text-neon-claro">elencos</span></h1>
        </>
      )}
      {children}
      <Avisos />
    </div>
  );
}

/** Distribui o time nas vagas da formação: primeiro quem tem a posição exata, depois qualquer um do mesmo setor. */
function encaixar(elenco: CompraLeilao[], slots: (typeof FORMACOES)[Formacao]): (CompraLeilao | null)[] {
  const livres = [...elenco];
  const out: (CompraLeilao | null)[] = slots.map(() => null);
  slots.forEach((sl, i) => {
    const k = livres.findIndex((c) => c.carta.pos === sl.pos);
    if (k >= 0) out[i] = livres.splice(k, 1)[0];
  });
  slots.forEach((sl, i) => {
    if (out[i]) return;
    const k = livres.findIndex((c) => setorDe(c.carta.pos) === setorDe(sl.pos));
    if (k >= 0) out[i] = livres.splice(k, 1)[0];
  });
  return out;
}

/** A formação cabe no que o técnico já tem (os comprados e o jogador que está levando agora)? Mesma regra do servidor. */
function cabeFormacao(elenco: CompraLeilao[], levando: SetorLeilao | null, f: Formacao): boolean {
  const c = cotasFormacao(f);
  const ja: Record<SetorLeilao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
  for (const x of elenco) ja[setorDe(x.carta.pos)]++;
  if (levando) ja[levando]++;
  return (Object.keys(c) as SetorLeilao[]).every((s) => ja[s] <= c[s]);
}

/** Escolha da formação durante o leilão: muda quantos jogadores faltam em cada setor. */
const SeletorFormacao = memo(function SeletorFormacao({ atual, elenco, levando, onMudar }: { atual: Formacao; elenco: CompraLeilao[]; levando: SetorLeilao | null; onMudar: (f: Formacao) => void }) {
  return (
    <label className="mb-2 flex items-center justify-center gap-2 text-sm">
      <span className="text-giz-2">Formação</span>
      <select className="campo w-auto py-1" value={atual} onChange={(ev) => onMudar(ev.target.value as Formacao)} aria-label="Formação do meu time">
        {(Object.keys(FORMACOES) as Formacao[]).map((f) => {
          const cabe = f === atual || cabeFormacao(elenco, levando, f);
          return (
            <option key={f} value={f} disabled={!cabe}>
              {NOMES_FORMACAO[f] ?? f}
              {cabe ? '' : ' (não cabe)'}
            </option>
          );
        })}
      </select>
    </label>
  );
});

/** O meu time em campo, na formação escolhida: quem já comprei, as vagas que faltam e, piscando, onde o jogador em leilão entraria. */
const Campinho = memo(function Campinho({ elenco, setor, formacao }: { elenco: CompraLeilao[]; setor: SetorLeilao | null; formacao: Formacao }) {
  const slots = FORMACOES[formacao] ?? FORMACOES[FORMACAO_LEILAO];
  const vagas = encaixar(elenco, slots);
  return (
    <div className="relative mx-auto aspect-[68/100] w-full max-w-[250px] overflow-hidden rounded-xl border border-white/15 bg-gradient-to-b from-[#14532d] to-[#15803d]" role="img" aria-label="Campo do meu time">
      <div className="absolute inset-x-[7%] bottom-[3%] top-[3%] rounded-sm border border-white/30" />
      <div className="absolute inset-x-[7%] top-1/2 border-t border-white/30" />
      <div className="absolute left-1/2 top-1/2 aspect-square w-[24%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/30" />
      <div className="absolute inset-x-[28%] bottom-[3%] h-[13%] border border-b-0 border-white/30" />
      <div className="absolute inset-x-[28%] top-[3%] h-[13%] border border-t-0 border-white/30" />
      {slots.map((sl, i) => {
        const c = vagas[i];
        const alvo = !c && setor !== null && setor === setorDe(sl.pos);
        return (
          <div key={i} className="absolute flex w-14 -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ left: `${(sl.y / 68) * 100}%`, top: `${100 - (sl.x / 90) * 100}%` }}>
            <span
              className={`num flex h-8 w-8 items-center justify-center rounded-full text-xs font-black ${c ? 'bg-canario text-lousa shadow' : alvo ? 'animate-pulse bg-white/30 text-white ring-2 ring-canario' : 'border border-dashed border-white/50 bg-black/20 text-white/70'}`}
              data-vaga={c ? 'cheia' : alvo ? 'alvo' : 'aberta'}
            >
              {c ? c.carta.ovr : sl.pos}
            </span>
            {c && <span className="mt-0.5 max-w-full truncate text-[9px] font-bold leading-none text-white drop-shadow">{c.carta.nome.split(' ').slice(-1)[0]}</span>}
          </div>
        );
      })}
    </div>
  );
});

/** Sons do leilão (ligados por padrão; o botão 🔊 desliga e o jogo lembra). */
const somLeilao = new SomLeilao('prancheta:som-leilao', true);

function TelaLeilao({ e, prazoAte, meuId, onLance, onPassar, onFormacao }: { e: EstadoLeilao; prazoAte: number; meuId: string; onLance: (valor: number) => void; onPassar: () => void; onFormacao: (f: Formacao) => void }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    // 5 vezes por segundo basta para o relógio e a barra (antes eram 10: a tela inteira redesenhava)
    const t = setInterval(() => setAgora(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  // "vendido!" por um instante a cada martelo
  const ultimo = e.historico[0];
  const [flash, setFlash] = useState<typeof ultimo | null>(null);
  // o estado chega de novo a cada lance e a cada 2 s: o aviso depende só de qual jogador saiu
  const ultimoId = ultimo?.carta.id;
  const visto = useRef<string | undefined>(ultimoId);
  useEffect(() => {
    if (!ultimoId || visto.current === ultimoId) return;
    visto.current = ultimoId;
    setFlash(ultimo);
    somLeilao.martelo(!!ultimo && ultimo.para === meuId);
    const t = setTimeout(() => setFlash(null), 1300);
    return () => clearTimeout(t);
  }, [ultimoId]);

  // se eu liderava e alguém cobriu, avisa por um instante
  const liderAtual = e.lote?.lider ?? null;
  const liderAntes = useRef<string | null>(null);
  const [cobriram, setCobriram] = useState(false);
  useEffect(() => {
    const antes = liderAntes.current;
    liderAntes.current = liderAtual;
    if (antes === meuId && liderAtual && liderAtual !== meuId) {
      setCobriram(true);
      const t = setTimeout(() => setCobriram(false), 1800);
      return () => clearTimeout(t);
    }
  }, [liderAtual, meuId]);
  // quando um lance soma tempo (perto do fim), mostra quanto
  const loteId = e.lote?.carta.id;
  const prazoVisto = useRef<{ lote?: string; prazo: number }>({ prazo: prazoAte });
  const [mais, setMais] = useState<number | null>(null);
  useEffect(() => {
    const v = prazoVisto.current;
    prazoVisto.current = { lote: loteId, prazo: prazoAte };
    // só mostra quando o lance somou tempo de verdade (lance nos 3 últimos segundos)
    if (v.lote !== loteId || prazoAte - v.prazo < 1500) return;
    setMais(Math.round((prazoAte - v.prazo) / 1000));
    const t = setTimeout(() => setMais(null), 1200);
    return () => clearTimeout(t);
  }, [prazoAte, loteId]);

  // sons: o navegador só libera o áudio depois de um toque na página
  const [somOn, setSomOn] = useState(somLeilao.ligado);
  useEffect(() => {
    const destravar = () => somLeilao.destravar();
    window.addEventListener('pointerdown', destravar);
    window.addEventListener('keydown', destravar);
    return () => {
      window.removeEventListener('pointerdown', destravar);
      window.removeEventListener('keydown', destravar);
    };
  }, []);
  // tique a cada segundo do relógio (mais agudo nos 3 últimos)
  const segSom = e.lote ? Math.ceil(Math.min(PRAZO_LANCE_MS, Math.max(0, prazoAte - agora)) / 1000) : 0;
  useEffect(() => {
    if (loteId && segSom > 0) somLeilao.tique(segSom <= 3);
  }, [segSom, loteId]);
  // lance novo no mesmo lote: o meu já tocou no clique; o dos outros toca o alerta
  const lanceAtual = e.lote?.lance ?? 0;
  const lanceVisto = useRef({ lote: loteId, lance: lanceAtual });
  const meuLance = useRef(false);
  useEffect(() => {
    const v = lanceVisto.current;
    lanceVisto.current = { lote: loteId, lance: lanceAtual };
    if (v.lote !== loteId || lanceAtual <= v.lance) return;
    if (liderAtual === meuId) {
      if (!meuLance.current) somLeilao.lanceMeu();
    } else somLeilao.lanceOutro();
    meuLance.current = false;
  }, [lanceAtual, loteId, liderAtual, meuId]);

  const euNaSala = e.tecnicos.find((t) => t.id === meuId);
  if (!euNaSala) return <p className="cartao p-6 text-center text-giz-2">Este leilão já começou sem você. Peça ao dono da sala para abrir outro.</p>;
  const eu = euNaSala;
  const l = e.lote;
  const formacao: Formacao = eu.formacao ?? FORMACAO_LEILAO;
  const vagas = cotasFormacao(formacao);
  for (const c of eu.elenco) vagas[setorDe(c.carta.pos)]--;
  const nomeDe = (id: string | null) => e.tecnicos.find((t) => t.id === id)?.nome ?? '';
  // nunca passa dos 10 s (o relógio daqui pode estar até 100 ms atrasado em relação à resposta do servidor)
  const ms = Math.min(PRAZO_LANCE_MS, Math.max(0, prazoAte - agora));
  const seg = Math.ceil(ms / 1000);
  const temVaga = !!l && vagas[setorDe(l.carta.pos)] > 0;
  const lider = l?.lider === meuId;
  const pode = !!l && temVaga && !lider && eu.saldo > l.lance;
  const passei = !!l?.passaram.includes(meuId);
  const valores = l ? [...new Set([l.lance + 1, l.lance + 5, l.lance + 10].filter((v) => v <= eu.saldo))] : [];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="pilula">🔨 Lote {e.n} · faltam {e.vagasRestam} de {e.vagasTotal} vagas</p>
        <div className="flex items-center gap-2">
          <p className="font-placar text-xl font-extrabold uppercase">Seu saldo: <span className="num text-canario" aria-label="Seu saldo">R$ {eu.saldo}</span></p>
          <button className="btn btn-fantasma px-2.5 py-1 text-lg" onClick={() => setSomOn(somLeilao.alternar())} aria-label={somOn ? 'Desligar o som' : 'Ligar o som'} aria-pressed={somOn} title={somOn ? 'Som ligado' : 'Som desligado'}>
            {somOn ? '🔊' : '🔇'}
          </button>
        </div>
      </div>
      <section className={`cartao cartao-neon relative overflow-hidden p-4 transition ${lider ? 'ring-4 ring-[#22c55e] shadow-[0_0_44px_#22c55e99]' : l?.lider ? 'ring-2 ring-[#f59e0b]/70' : ''}`} aria-label="Jogador em leilão" data-levando={lider ? 'eu' : l?.lider ? 'outro' : 'ninguem'}>
        {flash && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-[62%] flex-col items-center justify-center bg-black/80 text-center" role="status">
            <p className="titulo-hero text-5xl text-canario">{flash.para ? 'Vendido!' : 'Ninguém quis'}</p>
            <p className="mt-1 text-lg font-semibold">{flash.carta.nome}{flash.para ? ` para ${nomeDe(flash.para)} por R$ ${flash.preco}` : ''}</p>
          </div>
        )}
        {l ? (
          <>
            <div className="flex flex-wrap items-center justify-center gap-5">
              <div key={l.carta.id} className="carta-rapida"><Figurinha c={l.carta} r={l.carta.raridade} /></div>
              <div className="min-w-[180px] text-center">
                <p className="etiqueta">Maior lance</p>
                <p className="num text-6xl font-black text-canario" aria-label="Maior lance">R$ {l.lance}</p>
                {cobriram && !lider && <p className="mt-2 animate-pulse rounded-xl bg-tijolo px-3 py-2 font-placar text-xl font-extrabold uppercase text-white" role="alert">Cobriram o seu lance!</p>}
                {lider ? (
                  <p className="mt-2 animate-pulse rounded-xl bg-[#22c55e] px-3 py-2 font-placar text-2xl font-extrabold uppercase text-lousa">Você está levando!</p>
                ) : l.lider ? (
                  <p className="mt-2 rounded-xl bg-[#f59e0b]/20 px-3 py-1.5 font-semibold text-[#fbbf24]">{nomeDe(l.lider)} está levando</p>
                ) : (
                  <p className="mt-2 min-h-6 font-semibold text-giz-2">Ninguém deu lance</p>
                )}
              </div>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Tempo do lance" aria-valuemin={0} aria-valuemax={10} aria-valuenow={seg}>
                <div className={`h-full rounded-full transition-[width] duration-200 ease-linear ${seg <= 3 ? 'bg-tijolo' : 'bg-canario'}`} style={{ width: `${Math.min(100, (ms / PRAZO_LANCE_MS) * 100)}%` }} />
              </div>
              <span className={`num relative min-w-[3.4rem] text-right text-4xl font-black leading-none ${seg <= 3 ? 'animate-pulse text-tijolo' : 'text-canario'}`} aria-label="Segundos restantes">
                {seg}s
                {mais !== null && <span className="absolute -top-4 right-0 text-sm font-extrabold text-[#22c55e]">+{mais}s</span>}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {valores.map((v, i) => (
                <button key={v} className={`btn btn-grande ${i === 0 ? 'btn-primario' : 'btn-sec'}`} disabled={!pode} onClick={() => {
                    meuLance.current = true;
                    somLeilao.destravar();
                    somLeilao.lanceMeu();
                    onLance(v);
                  }} aria-label={`Dar lance de ${v} reais`}>R$ {v}</button>
              ))}
              <button className="btn btn-fantasma btn-grande" disabled={lider || passei} onClick={onPassar}>{passei ? 'Passou' : 'Passar'}</button>
            </div>
            {!temVaga && <p className="mt-2 text-center text-xs text-giz-3">Você já fechou as vagas de {NOME_SETOR[setorDe(l.carta.pos)].toLowerCase()}.</p>}
          </>
        ) : (
          <p className="p-6 text-center font-placar text-2xl font-extrabold uppercase">Leilão encerrado!</p>
        )}
      </section>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <section className="cartao p-3" aria-label="Meu time">
          <h3 className="titulo-placar mb-2 text-lg">Meu time ({eu.elenco.length}/{VAGAS_LEILAO})</h3>
          <SeletorFormacao atual={formacao} elenco={eu.elenco} levando={l && l.lider === meuId ? setorDe(l.carta.pos) : null} onMudar={onFormacao} />
          <Campinho elenco={eu.elenco} setor={l ? setorDe(l.carta.pos) : null} formacao={formacao} />
          {l && (
            <p className="mb-2 mt-1.5 text-center text-xs text-giz-2" data-testid="onde-entra">
              {temVaga ? (
                <>
                  <b className="text-canario">{l.carta.nome}</b> ({l.carta.pos}) entra em <b>{NOME_SETOR[setorDe(l.carta.pos)].toLowerCase()}</b>: faltam {vagas[setorDe(l.carta.pos)]} no seu time
                </>
              ) : (
                <>Você já fechou {NOME_SETOR[setorDe(l.carta.pos)].toLowerCase()}: este jogador não entra no seu time</>
              )}
            </p>
          )}
          <p className="mb-2 flex flex-wrap gap-1.5 text-xs">
            {(Object.keys(vagas) as SetorLeilao[]).map((s) => <span key={s} className="chip">{NOME_SETOR[s]}: faltam {vagas[s]}</span>)}
          </p>
          <ul className="grid grid-cols-1 gap-1 text-sm">
            {eu.elenco.map((c) => (
              <li key={c.carta.id} className="flex items-center gap-2 rounded-lg bg-white/[.06] px-2 py-1">
                <span className="w-9 shrink-0 font-placar text-xs font-bold text-giz-3">{c.carta.pos}</span>
                <Rosto id={c.carta.asset} nac={c.carta.nac} tamanho={24} />
                <span className="min-w-0 flex-1 truncate font-semibold">{c.carta.nome}</span>
                <span className="num font-bold text-canario">{c.carta.ovr}</span>
                <span className="num w-12 text-right text-xs text-giz-2">R$ {c.preco}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="cartao p-3" aria-label="Técnicos">
          <h3 className="titulo-placar mb-2 text-lg">Técnicos</h3>
          <ul className="grid grid-cols-1 gap-1 text-sm">
            {e.tecnicos.map((t) => (
              <li key={t.id} className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 ${l?.lider === t.id ? 'bg-neon-escuro ring-1 ring-neon-claro' : 'bg-white/[.06]'}`}>
                <span className="min-w-0 flex-1 truncate font-semibold">{t.nome}{t.id === meuId ? ' (você)' : ''}</span>
                <span className="text-xs text-giz-3">{t.elenco.length}/{VAGAS_LEILAO}</span>
                <span className="num w-14 text-right font-bold text-canario">R$ {t.saldo}</span>
              </li>
            ))}
          </ul>
          {e.historico.length > 0 && (
            <>
              <h3 className="titulo-placar mb-1 mt-3 text-lg">Últimos</h3>
              <ul className="space-y-0.5 text-xs text-giz-2">
                {e.historico.slice(0, 5).map((h) => (
                  <li key={h.carta.id} className="truncate">{h.carta.nome} ({h.carta.ovr}): {h.para ? `${nomeDe(h.para)} · R$ ${h.preco}` : 'ninguém quis'}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function LinhaJogo({ j, nomes, meu }: { j: JogoCamp; nomes: string[]; meu: number }) {
  const v = vencedorJogo(j);
  const eu = j.casa === meu || j.fora === meu;
  return (
    <li className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${eu ? 'bg-neon-escuro' : 'bg-white/[.06]'}`}>
      <span className={`min-w-0 flex-1 truncate text-right ${v === j.casa ? 'font-bold text-canario' : ''}`}>{nomes[j.casa]}</span>
      <span className="num shrink-0 rounded bg-black/40 px-2 font-bold">{j.res ? `${j.res.gc} – ${j.res.gf}${j.res.pc !== undefined ? ` (${j.res.pc}-${j.res.pf})` : ''}` : '×'}</span>
      <span className={`min-w-0 flex-1 truncate ${v === j.fora ? 'font-bold text-canario' : ''}`}>{nomes[j.fora]}</span>
    </li>
  );
}

function TelaCamp({ c, nomes, preAte, meuIndice, estado, ajuste, onTatica, onPronto, onSair }: { c: EstadoCamp; nomes: string[]; preAte: number | null; meuIndice: number; estado: EstadoLeilao | null; ajuste: AjusteSala | null; onTatica: (f: Formacao, m: Tatica['mentalidade']) => void; onPronto: () => void; onSair: () => void }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const rodada = c.rodadas[c.atual];
  const anterior = c.campeao === null ? c.rodadas[c.atual - 1] : rodada;
  const tem = c.formato !== 'mata';
  const restam = preAte ? Math.max(0, Math.ceil((preAte - agora) / 1000)) : 0;
  const gasto = (i: number) => (estado ? ORCAMENTO_LEILAO - estado.tecnicos[i].saldo : 0);
  const fim = c.campeao !== null;
  return (
    <div className="space-y-3">
      {fim ? (
        <section className="cartao cartao-neon p-6 text-center">
          <p className="text-6xl" aria-hidden>🏆</p>
          <h2 className="titulo-hero mt-2 text-5xl text-canario">{nomes[c.campeao!]}</h2>
          <p className="mt-1 font-placar text-xl font-extrabold uppercase">{c.campeao === meuIndice ? 'Você é o campeão!' : 'é o campeão do leilão'}</p>
          {c.vice !== null && <p className="mt-2 text-sm text-giz-2">Vice: {nomes[c.vice]}</p>}
          {estado && <p className="mt-1 text-sm text-giz-2">Gastou R$ {gasto(c.campeao!)} de R$ {ORCAMENTO_LEILAO} para montar o time.</p>}
          <button className="btn btn-primario btn-grande mt-4" onClick={onSair}>Sair</button>
        </section>
      ) : preAte ? (
        <section className="cartao cartao-neon space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="titulo-placar text-2xl">Próximo: {rodada.nome}</h2>
            <span className={`num text-2xl font-black ${restam <= 5 ? 'text-tijolo' : 'text-canario'}`}>{restam}s</span>
          </div>
          <ul className="space-y-1">{rodada.jogos.map((j) => <LinhaJogo key={j.id} j={j} nomes={nomes} meu={meuIndice} />)}</ul>
          {ajuste && (
            <>
              <Seletor rotulo="Formação" valor={ajuste.formacao} onChange={(f: Formacao) => onTatica(f, ajuste.mentalidade)} opcoes={OPCOES_FORMACAO} />
              <Seletor rotulo="Postura" valor={ajuste.mentalidade} onChange={(m: Tatica['mentalidade']) => onTatica(ajuste.formacao, m)} opcoes={MENTALIDADES} />
              <p className="text-xs text-giz-3">Quando a rodada abrir, as partidas de todos começam juntas e você assiste à sua ao vivo.</p>
              <button className="btn btn-primario btn-grande w-full" disabled={ajuste.pronto} onClick={onPronto}>{ajuste.pronto ? 'Pronto! Esperando…' : 'Pronto para a rodada'}</button>
            </>
          )}
        </section>
      ) : (
        <section className="cartao cartao-neon p-4">
          <h2 className="titulo-placar text-2xl">{rodada.nome} em andamento</h2>
          <p className="mb-2 text-sm text-giz-2">As partidas estão rolando. Os placares aparecem quando a rodada fechar.</p>
          <ul className="space-y-1">{rodada.jogos.map((j) => <LinhaJogo key={j.id} j={j} nomes={nomes} meu={meuIndice} />)}</ul>
        </section>
      )}
      {anterior && (preAte !== null || fim) && (
        <section className="cartao p-4" aria-label="Últimos resultados">
          <h3 className="titulo-placar mb-2 text-lg">{anterior.nome}: resultados</h3>
          <ul className="space-y-1">{anterior.jogos.map((j) => <LinhaJogo key={j.id} j={j} nomes={nomes} meu={meuIndice} />)}</ul>
        </section>
      )}
      {tem && (
        <section className="cartao overflow-x-auto p-4" aria-label="Classificação">
          <h3 className="titulo-placar mb-2 text-lg">Classificação</h3>
          <table className="w-full text-sm">
            <thead className="text-xs text-giz-3"><tr><th className="text-left">Técnico</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr></thead>
            <tbody>
              {tabelaCamp(c).map((l) => (
                <tr key={l.time} className={l.time === meuIndice ? 'text-canario' : ''}>
                  <td className="max-w-40 truncate py-0.5 font-semibold">{nomes[l.time]}</td>
                  <td className="num text-center font-bold">{l.pts}</td><td className="num text-center">{l.j}</td><td className="num text-center">{l.v}</td><td className="num text-center">{l.e}</td><td className="num text-center">{l.d}</td><td className="num text-center">{l.gp - l.gc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

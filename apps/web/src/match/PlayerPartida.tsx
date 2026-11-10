import { useCallback, useEffect, useRef, useState } from 'react';
import { FORMACOES, NOMES_FORMACAO, ratingAt, slotsDe, type AcaoAtleta, type Formacao, type LanceAtleta, type LockstepX1, type MatchCommand, type MomentoAtleta, type MatchEvent, type MatchInput, type MatchOutput, type MatchSim, type MatchStats, type Tatica, type TimedCommand } from '@prancheta/engine';
import { Coreografia, type Quadro } from './coreografia';
import { Narrador, minutoTexto, type InfoGol } from './narracao';
import { ASPECTO, animarEfeitos, desenharCampo, soltarConfete, type Efeitos } from './campo';
import { SomPartida, gravarVoz, vozLigada } from './som';
import { Modal } from '../ui/comp';
import { CartaoLance, ListaLances, EfeitoMudancas, novaMudanca, type Mudanca } from './feedback';

const VELOCIDADE_BASE = 22; // segundos de jogo por segundo real em 1x

interface Props {
  input: MatchInput;
  modo: 'aovivo' | 'replay';
  eventos?: MatchEvent[];
  sim?: MatchSim;
  meuTime?: 0 | 1 | null;
  statsFinais?: MatchStats;
  onFim?: (cmds: TimedCommand[], out: MatchOutput | null) => void;
  /** carreira de jogador: o atleta fica marcado em campo e na narração */
  foco?: string;
  /**
   * X1 (dois técnicos, dois aparelhos): o simulador só anda até a próxima fronteira combinada e os comandos
   * vão para o lockstep, que os aplica nos dois aparelhos no mesmo passo. Sem pausa, velocidade nem "ir para o fim".
   */
  lockstep?: LockstepX1;
  /** começa sozinho, em 2x (a rodada de outros técnicos depende desta partida acabar) */
  autoIniciar?: boolean;
  /** velocidade com que a partida começa (o leilão começa em 4x) */
  velInicial?: 1 | 2 | 4;
}

const ACOES: Record<Exclude<AcaoAtleta, 'auto'>, [string, string]> = {
  chutar: ['🎯', 'Chutar'],
  passar: ['↗️', 'Passar'],
  lancar: ['🚀', 'Lançar'],
  driblar: ['🌀', 'Driblar'],
  conduzir: ['🏃', 'Conduzir'],
  cruzar: ['⤴️', 'Cruzar'],
  canto_esq: ['↖️', 'Canto esquerdo'],
  meio: ['⬆️', 'No meio'],
  canto_dir: ['↗️', 'Canto direito'],
};

export function PlayerPartida({ input, modo, eventos, sim, meuTime = null, statsFinais, onFim, foco, lockstep, autoIniciar = false, velInicial }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const coreo = useRef<Coreografia>(new Coreografia(input));
  const relogio = useRef(0);
  const [vel, setVel] = useState<number>(velInicial ?? (lockstep || autoIniciar ? 2 : 1));
  const [pausado, setPausado] = useState(modo === 'aovivo' && !lockstep && !autoIniciar);
  // X1: a imagem alcançou a última fronteira e espera os comandos do adversário
  const [esperando, setEsperando] = useState(false);
  const [melhores, setMelhores] = useState(false);
  const [quadro, setQuadro] = useState<Quadro | null>(null);
  const [linhas, setLinhas] = useState<{ i: number; min: string; txt: string; destaque?: string; eu?: boolean }[]>([]);
  const [fim, setFim] = useState(false);
  const [painel, setPainel] = useState(false);
  // janela do intervalo (só ao vivo): para no fim do 1º tempo até o técnico mandar começar o 2º
  const [intervalo, setIntervalo] = useState(false);
  const intervaloVisto = useRef(false);
  const [statsVivo, setStatsVivo] = useState<MatchStats | null>(null);
  // narração com memória do jogo, efeitos do campo e som
  const narrador = useRef(new Narrador(input));
  const fx = useRef<Efeitos>({ confete: [], rede: null, rastro: [], foco });
  fx.current.foco = foco;
  const som = useRef<SomPartida | null>(null);
  const [comSom, setComSom] = useState(() => new SomPartida().ligado);
  const [comVoz, setComVoz] = useState(vozLigada);
  const [golTela, setGolTela] = useState<(InfoGol & { chave: number }) | null>(null);
  // depois do gol a imagem segura um pouco na comemoração
  const seguraAte = useRef(0);
  const pularComemoracao = useRef(false);
  // carreira de jogador: o lance espera a escolha do atleta
  const [momento, setMomento] = useState<MomentoAtleta | null>(null);
  // carreira de jogador: a sua nota e os seus números enquanto a bola rola
  const [eu, setEu] = useState<{ nota: number; g: number; a: number; emCampo: boolean } | null>(null);
  const ladoFoco: 0 | 1 = foco && input.fora.jogadores[foco] ? 1 : 0;
  useEffect(() => {
    if (sim && modo === 'aovivo' && foco) sim.interativo = true;
  }, [sim, modo, foco]);
  const [cheia, setCheia] = useState(false);
  const cmds = useRef<TimedCommand[]>([]);
  const esperandoRef = useRef(false);
  const narrado = useRef(-1);
  const largura = useRef(600);
  const ultimoQuadro = useRef<Quadro | null>(null);
  const ultimoStats = useRef(0);
  // retorno das decisões do atleta: aparece quando a imagem chega ao desfecho do lance
  const [lanceVisto, setLanceVisto] = useState<LanceAtleta | null>(null);
  const [meusLances, setMeusLances] = useState<LanceAtleta[]>([]);
  const lancesPend = useRef<{ l: LanceAtleta; t: number }[]>([]);
  const lancesLidos = useRef(0);
  const lanceAte = useRef(0);
  // efeito das mudanças táticas e substituições feitas durante o jogo
  const [mudancas, setMudancas] = useState<Mudanca[]>([]);

  useEffect(() => {
    if (modo === 'replay' && eventos) coreo.current.adicionar(eventos);
  }, [modo, eventos]);

  function decidir(acao: AcaoAtleta) {
    if (!sim) return;
    cmds.current.push(sim.comando({ tipo: 'decisao', time: ladoFoco, acao }));
    // o próximo passo aplica a escolha e joga o lance
    sim.momento = null;
    setMomento(null);
    setPausado(false);
  }

  const finalizar = useCallback(() => {
    if (fim) return;
    setFim(true);
    setPausado(true);
    if (modo === 'aovivo' && sim) {
      // lances que ainda não tinham aparecido entram no resumo
      const resto = [...lancesPend.current.map((x) => x.l), ...sim.lances.slice(lancesLidos.current).map((l) => ({ ...l }))];
      lancesPend.current = [];
      lancesLidos.current = sim.lances.length;
      if (resto.length) setMeusLances((x) => [...x, ...resto]);
      const out = sim.terminado ? sim.output() : null;
      onFim?.(cmds.current, out);
    } else onFim?.([], null);
  }, [fim, modo, sim, onFim]);

  useEffect(() => {
    let raf = 0;
    let ultimo = performance.now();
    const loop = (agora: number) => {
      const dt = Math.min(0.1, (agora - ultimo) / 1000);
      ultimo = agora;
      const c = coreo.current;
      animarEfeitos(fx.current, dt);
      if (!pausado && !fim && agora >= seguraAte.current) {
        // câmera lenta no chute que vira gol
        const k = c.indiceEm(relogio.current);
        const lento = !melhores && c.eventos[k]?.k === 'chute' && c.eventos[k + 1]?.k === 'gol' ? 0.38 : 1;
        relogio.current += dt * VELOCIDADE_BASE * vel * lento;
        if (modo === 'aovivo' && sim) {
          let guard = 0;
          // X1: na fronteira o lockstep aplica os comandos dos dois técnicos; sem os do adversário, para e espera
          const pode = () => !lockstep || sim.passo < lockstep.limite() || lockstep.avancar();
          while (!sim.terminado && !sim.momento && c.duracao() < relogio.current + 3 && guard++ < 50 && pode()) c.adicionar(sim.step());
          if (lockstep) {
            const parado = lockstep.esperando && relogio.current >= c.duracao();
            // segura a imagem no último lance pronto (senão ela pularia o que vier depois)
            if (parado) relogio.current = c.duracao();
            if (parado !== esperandoRef.current) {
              esperandoRef.current = parado;
              setEsperando(parado);
            }
          }
          // o atleta pegou a bola num lance importante: a imagem chega lá e espera a decisão
          while (lancesLidos.current < sim.lances.length && sim.lances[lancesLidos.current].encerrado) {
            lancesPend.current.push({ l: { ...sim.lances[lancesLidos.current] }, t: c.duracao() });
            lancesLidos.current++;
          }
          if (sim.momento && relogio.current >= c.duracao() - 0.2) {
            relogio.current = c.duracao();
            setMomento(sim.momento);
            setPausado(true);
          }
          if (guard && agora - ultimoStats.current > 1000) {
            ultimoStats.current = agora;
            setStatsVivo({ ...sim.stats });
            if (foco) {
              const evs = c.eventos;
              let g = 0;
              let a = 0;
              for (const e of evs) {
                if (e.k !== 'gol') continue;
                if (e.p === foco) g++;
                else if (e.r === foco) a++;
              }
              const emCampo = sim.teams[ladoFoco].campo.includes(foco);
              setEu({ nota: sim.notaDe(ladoFoco, foco), g, a, emCampo });
            }
          }
        }
        if (melhores) {
          const janelas = c.melhoresMomentos();
          const dentro = janelas.find(([a, b]) => relogio.current >= a && relogio.current <= b);
          if (!dentro) {
            const prox = janelas.find(([a]) => a > relogio.current);
            if (prox) relogio.current = prox[0];
            else if (modo === 'replay' || sim?.terminado) relogio.current = c.duracao() + 1;
          }
        }
        const pend = lancesPend.current[0];
        if (pend && relogio.current >= pend.t - 0.3) {
          lancesPend.current.shift();
          setLanceVisto(pend.l);
          setMeusLances((x) => [...x, pend.l]);
          lanceAte.current = agora + 7000;
        }
        const terminouSim = modo === 'replay' || !!sim?.terminado;
        if (terminouSim && relogio.current > c.duracao() + 1.5) finalizar();
      }
      if (lanceAte.current && agora > lanceAte.current) {
        lanceAte.current = 0;
        setLanceVisto(null);
      }
      if (c.eventos.length) {
        // em 2x e 4x os bonecos também correm mais rápido (antes andavam em 1x e pareciam parados)
        const q = c.quadro(Math.min(relogio.current, c.duracao() + 2), dt * Math.max(1, vel * 0.85));
        const ctx = canvas.current?.getContext('2d');
        // rastro da bola nos chutes, cruzamentos e lançamentos
        const rapido = q.evento && (q.evento.k === 'chute' || q.evento.k === 'cruzamento' || q.evento.k === 'passe_longo');
        const r = fx.current.rastro;
        if (rapido) {
          r.push([q.bola[0], q.bola[1] - q.bola[2] * 0.6]);
          if (r.length > 10) r.shift();
        } else if (r.length) r.shift();
        if (ctx) desenharCampo(ctx, q, largura.current, input, fx.current, window.devicePixelRatio || 1);
        const ant = ultimoQuadro.current;
        if (!ant || ant.minuto !== q.minuto || ant.placar[0] !== q.placar[0] || ant.placar[1] !== q.placar[1]) setQuadro(q);
        ultimoQuadro.current = q;
        if (q.idx > narrado.current) {
          const novas: { i: number; min: string; txt: string; destaque?: string; eu?: boolean }[] = [];
          for (let i = narrado.current + 1; i <= q.idx; i++) {
            const e = c.eventos[i];
            // no X1 o intervalo não para (um técnico parado travaria o outro): os ajustes ficam no painel
            if (e.k === 'intervalo' && modo === 'aovivo' && !lockstep && !autoIniciar && !intervaloVisto.current) {
              intervaloVisto.current = true;
              setPausado(true);
              setIntervalo(true);
            }
            const n = narrador.current.narrar(e, i);
            reagir(e);
            // em velocidade alta o relógio já passou do gol: volta a imagem para o lance e segura na comemoração
            if (e.k === 'gol' && !pularComemoracao.current) relogio.current = Math.min(relogio.current, (c.ts[i] ?? relogio.current) + 0.05);
            if (n) novas.push({ i, min: minutoTexto(e), txt: n.txt, destaque: n.destaque, eu: !!foco && (e.p === foco || e.r === foco) });
          }
          narrado.current = q.idx;
          if (novas.length) setLinhas((l) => [...novas.reverse(), ...l].slice(0, 120));
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [pausado, vel, melhores, fim, modo, sim, input, finalizar, foco, lockstep]);

  /** Som, confete e letreiro de gol conforme os lances passam na tela. */
  function reagir(e: MatchEvent) {
    const sp = som.current;
    if (e.k === 'gol') {
      const info = narrador.current.ultimoGol;
      const t = e.tm === 0 ? input.casa : input.fora;
      soltarConfete(fx.current, e.tm === 0 ? 1 : 0, t.cores);
      sp?.gol();
      if (!pularComemoracao.current) {
        // o narrador grita o gol e a torcida de quem marcou puxa o canto
        if (info) sp?.grito(`Gol! Gol! Gol de ${info.autor}! ${t.nome}, ${info.placar[0]} a ${info.placar[1]}!`);
        setTimeout(() => sp?.canto(e.tm), 2400);
      }
      if (info && !pularComemoracao.current) {
        setGolTela({ ...info, chave: performance.now() });
        seguraAte.current = performance.now() + 2600;
      }
    } else if (e.k === 'chute' && (e.v ?? 0) > 0.28) sp?.chance();
    else if (e.k === 'inicio' || e.k === 'reinicio') {
      sp?.apito();
      // na saída de bola, a marcha do mandante e depois o canto da torcida
      if (e.k === 'inicio') {
        sp?.hino(input.casa.id);
        setTimeout(() => sp?.canto(0), 9000);
      }
    }
    else if (e.k === 'intervalo' || e.k === 'fim') sp?.apito(true);
  }
  useEffect(() => {
    if (!golTela) return;
    const t = setTimeout(() => setGolTela(null), 2600);
    return () => clearTimeout(t);
  }, [golTela]);
  useEffect(() => () => som.current?.fechar(), []);
  useEffect(() => {
    som.current?.pausar(pausado || fim);
  }, [pausado, fim]);

  // dimensiona o canvas (em tela cheia ele também precisa caber na altura)
  useEffect(() => {
    const ajustar = () => {
      const cx = caixa.current;
      let w = cx?.clientWidth ?? 600;
      if (cheia && cx) w = Math.min(w, cx.clientHeight / ASPECTO);
      w = Math.floor(w);
      largura.current = w;
      const cv = canvas.current;
      if (!cv) return;
      const dpr = window.devicePixelRatio || 1;
      cv.width = w * dpr;
      cv.height = w * ASPECTO * dpr;
      cv.style.width = `${w}px`;
      cv.style.height = `${w * ASPECTO}px`;
      cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    if (caixa.current) obs.observe(caixa.current);
    window.addEventListener('resize', ajustar);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', ajustar);
    };
  }, [cheia]);

  // mantém a tela do celular acesa enquanto a bola rola
  useEffect(() => {
    if (pausado || fim || !('wakeLock' in navigator)) return;
    let trava: WakeLockSentinel | null = null;
    let ativo = true;
    const pedir = () =>
      navigator.wakeLock
        .request('screen')
        .then((t) => (ativo ? (trava = t) : void t.release()))
        .catch(() => {});
    void pedir();
    const aoVoltar = () => document.visibilityState === 'visible' && void pedir();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      ativo = false;
      document.removeEventListener('visibilitychange', aoVoltar);
      void trava?.release().catch(() => {});
    };
  }, [pausado, fim]);

  // tela cheia: usa a API do navegador quando existe (Android/desktop) e gira para deitado; no iPhone fica só o modo CSS
  const alternarCheia = async () => {
    if (!cheia) {
      setCheia(true);
      try {
        await document.documentElement.requestFullscreen?.();
        await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
      } catch {
        /* sem suporte: segue no modo CSS */
      }
    } else {
      setCheia(false);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    }
  };
  useEffect(() => {
    const sair = () => !document.fullscreenElement && setCheia(false);
    document.addEventListener('fullscreenchange', sair);
    return () => {
      document.removeEventListener('fullscreenchange', sair);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const placar = quadro?.placar ?? [0, 0];
  const stats = statsVivo ?? statsFinais;
  return (
    <div className="space-y-3">
      <div className={cheia ? 'fixed inset-0 z-[45] flex h-dvh flex-col overflow-hidden bg-black pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]' : 'cartao overflow-hidden p-0'}>
        <div className={`flex items-center justify-between gap-2 bg-black/30 px-3 ${cheia ? 'py-1' : 'py-2'}`}>
          <span className="min-w-0 flex-1 truncate text-right font-semibold">
            <span className="sm:hidden">{input.casa.sigla}</span>
            <span className="hidden sm:inline">{input.casa.nome}</span>
          </span>
          <span key={`${placar[0]}-${placar[1]}`} className={`num rounded-lg bg-black/50 px-3 py-0.5 text-2xl font-extrabold text-canario ${placar[0] + placar[1] > 0 ? 'placar-pisca' : ''}`}>
            {placar[0]} – {placar[1]}
          </span>
          <span className="min-w-0 flex-1 truncate font-semibold">
            <span className="sm:hidden">{input.fora.sigla}</span>
            <span className="hidden sm:inline">{input.fora.nome}</span>
          </span>
          <span className="num w-12 text-right text-sm text-giz-2">{quadro ? `${quadro.minuto}'` : "0'"}</span>
        </div>
        <div ref={caixa} className={cheia ? 'flex min-h-0 w-full flex-1 items-center justify-center' : 'w-full'}>
          <div className="relative">
            <canvas ref={canvas} aria-label="Partida em 2D" role="img" />
            {golTela && <LetreiroGol g={golTela} input={input} />}
          </div>
        </div>
        {/* em tela cheia os controles viram uma faixa só de ícones, para sobrar altura para o campo */}
        <div className={cheia ? 'flex flex-wrap items-center justify-center gap-1.5 bg-black/25 p-1.5' : 'flex flex-col gap-1.5 bg-black/25 p-2 sm:flex-row sm:flex-wrap sm:items-center'}>
          {lockstep ? (
            <div className="flex items-center gap-2 px-1 text-sm text-giz-2" aria-live="polite">
              {esperando ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-canario border-t-transparent" /> Esperando o adversário…
                </>
              ) : (
                <span>⚔ X1 ao vivo · suas mudanças entram em até 2 min de jogo</span>
              )}
            </div>
          ) : (
          <div className={cheia ? 'contents' : 'flex items-center gap-1.5'}>
            <button
              className="btn btn-primario min-w-24 px-3 py-1.5"
              onClick={() => {
                // o som só pode começar depois de um toque
                if (!som.current) {
                  som.current = new SomPartida();
                  som.current.iniciar();
                }
                setPausado((p) => !p);
              }}
              disabled={fim}
            >
              {pausado ? '▶ Jogar' : '❚❚ Pausar'}
            </button>
            {[1, 2, 4].map((v) => (
              <button key={v} className={`btn min-w-11 px-2.5 py-1.5 ${vel === v ? 'btn-primario' : 'btn-sec'}`} onClick={() => setVel(v)}>
                {v}x
              </button>
            ))}
            <button className={`btn ml-auto px-2.5 py-1.5 sm:ml-0 ${melhores ? 'btn-primario' : 'btn-sec'}`} onClick={() => setMelhores((m) => !m)} title="Pular para os lances importantes" aria-label="Melhores momentos" aria-pressed={melhores}>
              ★<span className={cheia ? 'hidden' : 'hidden sm:inline'}> Melhores momentos</span>
            </button>
          </div>
          )}
          <div className={cheia ? 'contents' : 'flex items-center gap-1.5 sm:contents'}>
            {modo === 'aovivo' && meuTime !== null && !fim && (
              <button
                className={`btn btn-sec px-2.5 py-1.5 ${cheia ? '' : 'flex-1 sm:flex-none'}`}
                aria-label="Tática e substituições"
                onClick={() => {
                  if (!lockstep) setPausado(true);
                  setPainel(true);
                }}
              >
                {cheia ? (
                  '⚙'
                ) : (
                  <span>
                    ⚙ Tática<span className="sm:hidden"> e trocas</span>
                    <span className="hidden sm:inline"> / substituições</span>
                  </span>
                )}
              </button>
            )}
            <button
              className="btn btn-sec px-2.5 py-1.5"
              aria-label={comSom ? 'Desligar o som da torcida' : 'Ligar o som da torcida'}
              aria-pressed={comSom}
              title={comSom ? 'Som ligado' : 'Som desligado'}
              onClick={() => {
                if (!som.current) {
                  som.current = new SomPartida();
                  som.current.iniciar();
                  if (som.current.ligado !== !comSom) som.current.alternar();
                  setComSom(som.current.ligado);
                } else setComSom(som.current.alternar());
              }}
            >
              {comSom ? '🔊' : '🔇'}
            </button>
            <button
              className="btn btn-sec px-2.5 py-1.5"
              aria-label={comVoz ? 'Desligar a voz do narrador' : 'Ligar a voz do narrador'}
              aria-pressed={comVoz}
              title={comVoz ? 'Narrador grita os gols' : 'Narrador mudo'}
              onClick={() => {
                gravarVoz(!comVoz);
                setComVoz(!comVoz);
              }}
            >
              {comVoz ? '🎙' : '🚫'}
            </button>
            <button className="btn btn-sec px-2.5 py-1.5" onClick={() => void alternarCheia()} aria-label={cheia ? 'Sair da tela cheia' : 'Tela cheia'} title={cheia ? 'Sair da tela cheia' : 'Tela cheia (gire o celular)'}>
              {cheia ? '✕' : '⛶'}
            </button>
            {!fim && !lockstep && (
              <button
                className={`btn btn-fantasma px-2.5 py-1.5 text-xs ${cheia ? '' : 'ml-auto'}`}
                aria-label="Ir para o fim"
                onClick={() => {
                  intervaloVisto.current = true;
                  if (modo === 'aovivo' && sim) {
                    // pulando para o fim, os lances do atleta seguem como a IA faria
                    sim.interativo = false;
                    pularComemoracao.current = true;
                    setMomento(null);
                    let guard = 0;
                    while (!sim.terminado && guard++ < 20000) coreo.current.adicionar(sim.step());
                  }
                  relogio.current = coreo.current.duracao() + 2;
                  setPausado(false);
                }}
              >
                <span className={cheia ? 'hidden' : 'hidden min-[380px]:inline'}>Ir para o fim</span> ⏭
              </button>
            )}
          </div>
        </div>
      </div>
      {lanceVisto && <CartaoLance l={lanceVisto} onFechar={() => setLanceVisto(null)} />}
      {sim && mudancas.length > 0 && meuTime !== null && <EfeitoMudancas sim={sim} tm={meuTime} mudancas={mudancas} />}
      {eu && (
        <div className="cartao flex flex-wrap items-center gap-x-4 gap-y-1 border-canario/40 px-4 py-2.5 text-sm" aria-live="polite">
          <span className="font-semibold text-canario">⚽ Você</span>
          <span className="text-giz-2">{eu.emCampo ? 'em campo' : 'no banco'}</span>
          {eu.emCampo && (
            <span>
              nota <b className={`num rounded px-1.5 py-0.5 ${eu.nota >= 7.5 ? 'bg-grama text-black' : eu.nota >= 6.8 ? 'bg-grama-suave text-grama' : eu.nota >= 6 ? 'bg-lousa-4 text-giz' : 'bg-tijolo-suave text-tijolo'}`}>{eu.nota.toFixed(1)}</b>
            </span>
          )}
          {eu.g > 0 && <span>⚽ {eu.g}</span>}
          {eu.a > 0 && <span>🅰️ {eu.a}</span>}
        </div>
      )}
      {meusLances.length > 0 && <ListaLances lances={meusLances} />}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="cartao p-3">
          <h3 className="titulo-placar mb-2 text-lg">Narração</h3>
          <ul className="rolagem-fina max-h-72 space-y-1 overflow-y-auto text-sm" aria-live="polite">
            {linhas.map((l) => (
              <li key={l.i} className={`flex gap-2 ${l.eu ? '-mx-1 rounded bg-canario-suave px-1' : ''} ${l.destaque === 'gol' ? 'font-bold text-canario' : l.destaque === 'cartao' ? 'text-tijolo' : l.destaque === 'chance' ? 'text-giz' : 'text-giz-2'}`}>
                <span className="num w-10 shrink-0 text-giz-3">{l.min}</span>
                <span>{l.txt}</span>
              </li>
            ))}
          </ul>
        </div>
        {stats && <PainelStats stats={stats} input={input} />}
      </div>
      {intervalo && !painel && (
        <Modal aberto onFechar={() => (setIntervalo(false), setPausado(false))} titulo="Intervalo" largo>
          <div className="mb-3 flex items-center justify-center gap-3 text-lg font-semibold">
            <span className="min-w-0 truncate text-right">{input.casa.nome}</span>
            <span className="num rounded-lg bg-black/50 px-3 py-0.5 text-3xl font-extrabold text-canario">
              {placar[0]} – {placar[1]}
            </span>
            <span className="min-w-0 truncate">{input.fora.nome}</span>
          </div>
          {stats && <PainelStats stats={stats} input={input} />}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {sim && meuTime !== null && (
              <button className="btn btn-sec" onClick={() => setPainel(true)}>
                ⚙ Substituições e tática
              </button>
            )}
            <button
              className="btn btn-primario"
              onClick={() => {
                setIntervalo(false);
                setPausado(false);
              }}
            >
              ▶ Começar o 2º tempo
            </button>
          </div>
        </Modal>
      )}
      {momento && sim && (
        <Modal aberto onFechar={() => decidir('auto')} titulo={`⚡ Momento de decisão · ${momento.minuto}'`}>
          {momento.zona === 'penalti' ? (
            <p className="mb-3 text-sm text-giz-2">
              <b className="text-canario">Pênalti!</b> Você pega a bola e vai para a marca. O goleiro também vai escolher um lado: onde você bate?
            </p>
          ) : (
            <p className="mb-3 text-sm text-giz-2">
              A bola está com você {momento.zona === 'ataque' ? 'perto da área' : momento.zona === 'meio' ? 'no meio-campo' : 'no seu campo'}
              {momento.pressao >= 0.6 ? ', com o marcador colado' : momento.pressao >= 0.3 ? ', com marcação por perto' : ', livre'}. O que você faz?
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            {momento.opcoes.map((o) => (
              <button key={o} className="btn btn-primario flex-col py-3" onClick={() => decidir(o)}>
                <span className="text-xl">{ACOES[o][0]}</span>
                <span>{ACOES[o][1]}</span>
              </button>
            ))}
          </div>
          <button className="btn btn-fantasma mt-2 w-full text-sm" onClick={() => decidir('auto')}>
            Deixar o lance fluir
          </button>
        </Modal>
      )}
      {painel && sim && meuTime !== null && (
        <PainelAoVivo
          sim={sim}
          tm={meuTime}
          onFechar={() => setPainel(false)}
          onComando={(c) => {
            cmds.current.push(c);
            setMudancas((m) => [...m, novaMudanca(sim, meuTime, c)]);
          }}
          agendar={
            lockstep
              ? (cmd) => {
                  lockstep.comando(cmd);
                  setMudancas((m) => [...m, novaMudanca(sim, meuTime, { passo: lockstep.limite() + 30, cmd })]);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

/** Letreiro do gol por cima do campo: grito, autor, minuto, como saiu e o placar. */
function LetreiroGol({ g, input }: { g: InfoGol & { chave: number }; input: MatchInput }) {
  const t = g.tm === 0 ? input.casa : input.fora;
  const grito = g.doAutor === 3 ? 'HAT-TRICK!' : g.jeito === 'de fora da área' ? 'GOLAÇO!' : g.contexto === 'vira o jogo' ? 'VIROU!' : 'GOOOL!';
  return (
    <div key={g.chave} className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/35 text-center" aria-live="assertive">
      <div className="gol-grito titulo-placar text-6xl leading-none sm:text-8xl" style={{ color: t.cores[0].toLowerCase() === '#ffffff' ? '#ffd400' : t.cores[0], WebkitTextStroke: '2px #fff', textShadow: '0 6px 24px rgba(0,0,0,.6)' }}>
        {grito}
      </div>
      <div className="gol-info rounded-xl bg-black/70 px-4 py-2">
        <div className="text-lg font-bold text-white sm:text-2xl">
          ⚽ {g.autor} <span className="text-canario">{g.minuto}'</span>
        </div>
        <div className="text-xs text-giz-2 sm:text-sm">
          {[g.jeito, g.contexto, g.assist ? `assistência de ${g.assist}` : null].filter(Boolean).join(' · ')}
        </div>
        <div className="num mt-1 text-xl font-extrabold text-canario sm:text-3xl">
          {input.casa.sigla} {g.placar[0]} × {g.placar[1]} {input.fora.sigla}
        </div>
      </div>
    </div>
  );
}

export function PainelStats({ stats, input }: { stats: MatchStats; input: MatchInput }) {
  const linhas: [string, number, number, boolean?][] = [
    ['Posse de bola', stats.posse[0], stats.posse[1], true],
    ['Finalizações', stats.chutes[0], stats.chutes[1]],
    ['No alvo', stats.noAlvo[0], stats.noAlvo[1]],
    ['Gols esperados (xG)', Math.round(stats.xg[0] * 100) / 100, Math.round(stats.xg[1] * 100) / 100],
    ['Passes', stats.passes[0], stats.passes[1]],
    ['Passes certos %', stats.passes[0] ? Math.round((stats.passesCertos[0] / stats.passes[0]) * 100) : 0, stats.passes[1] ? Math.round((stats.passesCertos[1] / stats.passes[1]) * 100) : 0, true],
    ['Desarmes', stats.desarmes[0], stats.desarmes[1]],
    ['Faltas', stats.faltas[0], stats.faltas[1]],
    ['Escanteios', stats.escanteios[0], stats.escanteios[1]],
    ['Impedimentos', stats.impedimentos[0], stats.impedimentos[1]],
    ['Defesas', stats.defesas[0], stats.defesas[1]],
  ];
  return (
    <div className="cartao p-3">
      <h3 className="titulo-placar mb-2 text-lg">Estatísticas</h3>
      <div className="mb-1 flex justify-between text-xs font-semibold text-giz-2">
        <span>{input.casa.sigla}</span>
        <span>{input.fora.sigla}</span>
      </div>
      <div className="space-y-1.5">
        {linhas.map(([n, a, b, pc]) => {
          const tot = a + b || 1;
          return (
            <div key={n} className="text-sm">
              <div className="flex justify-between">
                <span className="num font-bold">
                  {a}
                  {pc ? '%' : ''}
                </span>
                <span className="text-xs text-giz-3">{n}</span>
                <span className="num font-bold">
                  {b}
                  {pc ? '%' : ''}
                </span>
              </div>
              <div className="flex h-1.5 overflow-hidden rounded-full bg-black/30">
                <div style={{ width: `${(a / tot) * 100}%`, background: input.casa.cores[0] === '#ffffff' ? '#e8e8e8' : input.casa.cores[0] }} />
                <div style={{ width: `${(b / tot) * 100}%`, background: input.fora.cores[0] }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PainelAoVivo({ sim, tm, onFechar, onComando, agendar }: { sim: MatchSim; tm: 0 | 1; onFechar: () => void; onComando: (c: TimedCommand) => void; agendar?: (cmd: MatchCommand) => void }) {
  // X1: o comando vai para o lockstep (entra nos dois aparelhos na mesma hora); no jogo normal, direto no simulador
  const enviar = (cmd: MatchCommand) => (agendar ? agendar(cmd) : onComando(sim.comando(cmd)));
  const snap = sim.snapshotVisual();
  const sheet = tm === 0 ? sim.input.casa : sim.input.fora;
  // o comando de tática vale a partir do próximo lance: a escolha aparece marcada na hora
  const [ajuste, setAjuste] = useState<Partial<Tatica>>({});
  const tatSim = snap.tatica[tm] as Tatica;
  const tat = { ...tatSim, ...ajuste } as Tatica;
  const [sai, setSai] = useState<string | null>(null);
  // trocas marcadas: só valem ao confirmar (dá para desfazer cada uma ou desistir de todas)
  const [pend, setPend] = useState<{ sai: string; entra: string }[]>([]);
  const [, forcar] = useState(0);
  const campo = snap.campo[tm] as (string | null)[];
  // posições em campo seguem a formação que já está valendo na simulação
  const slots = slotsDe(tatSim);
  const banco = snap.banco[tm] as string[];
  const subsUsadas = snap.subs[tm] as number;
  const restam = sim.input.ctx.maxSubs - subsUsadas - pend.length;
  const nome = (id: string) => sheet.jogadores[id]?.nome ?? id;
  const cond = snap.cond[tm] as Record<string, number>;
  const notas = (snap.notas?.[tm] ?? {}) as Record<string, number>;
  const amarelos = (snap.amarelos?.[tm] ?? {}) as Record<string, number>;
  const posDoSlot = (id: string) => slots[campo.indexOf(id)]?.pos ?? sheet.jogadores[id]?.pos;
  const naPos = (id: string, pos: string) => {
    const mp = sheet.jogadores[id];
    return mp ? Math.round(ratingAt(mp.a, pos as never)) : 0;
  };
  // por que trocar: cansaço, cartão amarelo ou atuação ruim
  const alerta = (id: string): string | null => {
    if ((cond[id] ?? 100) < 62) return 'cansado';
    if ((amarelos[id] ?? 0) > 0) return 'pendurado';
    if ((notas[id] ?? 6.5) < 5.8) return 'mal no jogo';
    return null;
  };
  const emCampo = campo.map((id, i) => ({ id, i })).filter((x): x is { id: string; i: number } => !!x.id);
  const bancoLivre = banco.filter((id) => !pend.some((p) => p.entra === id));
  const saindo = (id: string) => pend.find((p) => p.sai === id);
  const candidatos = (saiId: string) => {
    const pos = posDoSlot(saiId);
    return [...bancoLivre].sort((a, b) => naPos(b, pos) + (cond[b] ?? 100) * 0.05 - (naPos(a, pos) + (cond[a] ?? 100) * 0.05));
  };
  const trocar = (s: string, e: string) => {
    setPend((ps) => [...ps, { sai: s, entra: e }]);
    setSai(null);
  };
  const confirmar = () => {
    for (const p of pend) enviar({ tipo: 'sub', time: tm, sai: p.sai, entra: p.entra });
    setPend([]);
    forcar((x) => x + 1);
  };
  // troca rápida: o mais desgastado sai para o melhor reserva da mesma posição
  const rapida = (() => {
    if (restam <= 0 || !bancoLivre.length) return null;
    const alvo = [...emCampo].filter((x) => slots[x.i]?.pos !== 'GOL' && alerta(x.id) && !saindo(x.id)).sort((a, b) => (cond[a.id] ?? 100) - (cond[b.id] ?? 100))[0];
    if (!alvo) return null;
    const entra = candidatos(alvo.id)[0];
    return entra ? { sai: alvo.id, entra } : null;
  })();
  const mudar = (p: Partial<Tatica>) => {
    enviar({ tipo: 'tatica', time: tm, tatica: p });
    setAjuste((a) => ({ ...a, ...p }));
  };
  return (
    <Modal aberto onFechar={onFechar} titulo="Ajustes durante o jogo" largo>
      {pend.length > 0 && (
        <div className="mb-3 rounded-xl border border-canario/40 bg-canario-suave p-2.5 text-sm" aria-live="polite">
          <div className="mb-1 flex items-center justify-between">
            <b className="text-canario">
              {pend.length} {pend.length === 1 ? 'troca marcada' : 'trocas marcadas'}
            </b>
            <button className="btn btn-fantasma px-2 py-0.5 text-xs" onClick={() => setPend([])}>
              desistir de todas
            </button>
          </div>
          <ul className="space-y-1">
            {pend.map((p) => (
              <li key={p.sai} className="flex items-center gap-2">
                <span className="text-tijolo">▼ {nome(p.sai)}</span>
                <span className="text-giz-3">→</span>
                <span className="min-w-0 flex-1 truncate text-grama">▲ {nome(p.entra)}</span>
                <button className="btn btn-fantasma px-2 py-0.5 text-xs" onClick={() => setPend((ps) => ps.filter((x) => x.sai !== p.sai))} aria-label={`Desfazer troca de ${nome(p.sai)}`}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="etiqueta">Substituições</span>
            <span className={`num rounded-full px-2.5 py-0.5 text-sm font-bold ${restam > 0 ? 'bg-grama-suave text-grama' : 'bg-tijolo-suave text-tijolo'}`}>{restam} restantes</span>
          </div>
          {rapida && (
            <button className="mb-3 flex w-full items-center gap-2 rounded-xl border border-canario/40 bg-canario-suave p-2.5 text-left text-sm" onClick={() => trocar(rapida.sai, rapida.entra)}>
              <span className="text-canario">⇄</span>
              <span className="min-w-0 flex-1">
                <b className="block text-canario">Troca sugerida</b>
                <span className="text-giz-2">
                  Sai {nome(rapida.sai)} ({cond[rapida.sai]}%) · entra {nome(rapida.entra)} ({naPos(rapida.entra, posDoSlot(rapida.sai))})
                </span>
              </span>
              <span className="btn btn-primario px-3 py-1 text-xs">Fazer</span>
            </button>
          )}
          {!sai ? (
            <>
              <p className="mb-2 text-xs text-giz-3">Toque em quem sai: os reservas aparecem ordenados para a posição dele.</p>
              <ul className="space-y-1 pr-1 text-sm sm:max-h-80 sm:overflow-y-auto">
                {emCampo.map(({ id, i }) => {
                  const c = cond[id] ?? 100;
                  const al = alerta(id);
                  const pt = saindo(id);
                  if (pt)
                    return (
                      <li key={id}>
                        <div className="linha-lista flex w-full items-center gap-2 px-2.5 py-2.5 text-left sm:py-1.5">
                          <span className="num w-9 text-xs font-bold text-giz-3">{slots[i]?.pos}</span>
                          <span className="min-w-0 flex-1 truncate">
                            <s className="text-tijolo">{nome(id)}</s> <span className="text-giz-3">→</span> <b className="text-grama">{nome(pt.entra)}</b>
                          </span>
                          <button className="btn btn-fantasma px-2 py-0.5 text-xs" onClick={() => setPend((ps) => ps.filter((x) => x.sai !== id))}>
                            desfazer
                          </button>
                        </div>
                      </li>
                    );
                  return (
                    <li key={id}>
                      <button className="linha-lista flex w-full items-center gap-2 px-2.5 py-2.5 text-left transition hover:bg-lousa-4 disabled:opacity-50 sm:py-1.5" onClick={() => setSai(id)} disabled={restam <= 0}>
                        <span className="num w-9 text-xs font-bold text-giz-3">{slots[i]?.pos}</span>
                        <span className="min-w-0 flex-1 truncate">
                          {nome(id)} {(amarelos[id] ?? 0) > 0 && <span className="ml-1 inline-block h-3 w-2 rounded-[2px] bg-canario align-middle" title="Cartão amarelo" />}
                        </span>
                        {al && <span className="rounded bg-tijolo-suave px-1.5 text-[10px] font-semibold text-tijolo">{al}</span>}
                        <span className="num w-8 text-right text-xs text-giz-2">{(notas[id] ?? 6).toFixed(1)}</span>
                        <span className="h-1.5 w-12 overflow-hidden rounded-full bg-fundo-inset">
                          <span className="block h-full rounded-full" style={{ width: `${c}%`, background: c >= 75 ? '#2bd576' : c >= 62 ? '#ffd400' : '#ff5a47' }} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <span>
                  Sai <b>{nome(sai)}</b> <span className="text-giz-3">({posDoSlot(sai)} · {cond[sai]}%)</span>
                </span>
                <button className="btn btn-fantasma px-2 py-1 text-xs" onClick={() => setSai(null)}>
                  ← voltar
                </button>
              </div>
              <ul className="space-y-1 pr-1 text-sm sm:max-h-80 sm:overflow-y-auto">
                {candidatos(sai).map((id, k) => (
                  <li key={id}>
                    <button className={`linha-lista flex w-full items-center gap-2 px-2.5 py-2.5 text-left transition hover:bg-lousa-4 sm:py-1.5 ${k === 0 ? 'ring-1 ring-canario/60' : ''}`} onClick={() => trocar(sai, id)}>
                      <span className="num w-9 text-xs font-bold text-giz-3">{sheet.jogadores[id]?.pos}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {nome(id)} {k === 0 && <span className="ml-1 text-[10px] font-semibold uppercase text-canario">melhor opção</span>}
                      </span>
                      <span className="num w-10 rounded bg-lousa-4 text-center font-bold">{naPos(id, posDoSlot(sai))}</span>
                    </button>
                  </li>
                ))}
                {!bancoLivre.length && <li className="text-xs text-giz-3">Banco vazio.</li>}
              </ul>
            </div>
          )}
        </div>
        <div className="space-y-3 text-sm">
          <div>
            <div className="etiqueta mb-1">Formação</div>
            <select className="campo-input" value={tat.formacao} onChange={(e) => mudar({ formacao: e.target.value as Formacao })}>
              {(Object.keys(FORMACOES) as Formacao[]).map((f) => (
                <option key={f} value={f}>
                  {NOMES_FORMACAO[f]}
                </option>
              ))}
            </select>
          </div>
          {(
            [
              ['mentalidade', 'Mentalidade', [1, 2, 3, 4, 5], ['Retranca', 'Defensiva', 'Equilibrada', 'Ofensiva', 'Ataque total']],
              ['pressao', 'Pressão', [1, 2, 3], ['Baixa', 'Média', 'Alta']],
              ['linha', 'Linha defensiva', [1, 2, 3], ['Baixa', 'Média', 'Alta']],
              ['ritmo', 'Ritmo', [1, 2, 3], ['Lento', 'Normal', 'Rápido']],
            ] as const
          ).map(([k, rot, vals, nomes]) => (
            <div key={k}>
              <div className="etiqueta mb-1">{rot}</div>
              <div className="flex flex-wrap gap-1">
                {vals.map((v, i) => (
                  <button key={v} className={`rounded-lg px-2 py-1 text-xs font-semibold pointer-coarse:min-h-10 pointer-coarse:px-3 pointer-coarse:text-sm ${tat[k] === v ? 'bg-canario text-black' : 'bg-lousa-3'}`} onClick={() => mudar({ [k]: v } as Partial<Tatica>)}>
                    {nomes[i]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {pend.length > 0 ? (
          <>
            <button className="btn btn-sec" onClick={() => setPend([])}>
              Desistir das trocas
            </button>
            <button
              className="btn btn-primario"
              onClick={() => {
                confirmar();
                onFechar();
              }}
            >
              Confirmar {pend.length === 1 ? 'a troca' : `as ${pend.length} trocas`} e voltar
            </button>
          </>
        ) : (
          <button className="btn btn-primario" onClick={onFechar}>
            Voltar ao jogo
          </button>
        )}
      </div>
    </Modal>
  );
}

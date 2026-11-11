import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SomLeilao } from '../ui/somLeilao';
import { Rosto } from '../ui/assets';
import { Icone } from '../ui/icones';
import meta from '@prancheta/data/seeds/meta.json';

/**
 * Parte de cima da tela inicial: o Leilão em destaque (um lote acontecendo, com as regras de verdade) e os modos
 * de jogo agrupados por situação. Não importa o motor do jogo (ele roda em outro processo): a tela abre leve.
 */

const milhar = (n: number) => n.toLocaleString('pt-BR');

// ───────────── o leilão ao vivo (exemplo) ─────────────

const LOTES = [
  { nome: 'Lucas Paquetá', pos: 'MEI', ovr: 84, nac: 'BRA', clube: 'Flamengo', idade: 29, asset: 'p-q30089624', raridade: 'lenda', rotulo: 'Lenda' },
  { nome: 'Vitor Roque', pos: 'ATA', ovr: 80, nac: 'BRA', clube: 'Palmeiras', idade: 21, asset: 'p-q111016177', raridade: 'ouro', rotulo: 'Ouro' },
  { nome: 'Neymar', pos: 'MEI', ovr: 80, nac: 'BRA', clube: 'Santos', idade: 34, asset: 'p-q142794', raridade: 'ouro', rotulo: 'Ouro' },
] as const;

/** Lances do exemplo (ms desde o início do lote). As regras do jogo: o relógio não para; lance nos 3 últimos segundos soma 3 s. */
const AGENDA = [
  { at: 800, valor: 2, quem: 'Dona Planilha' },
  { at: 1900, valor: 4, quem: 'eu' },
  { at: 3000, valor: 8, quem: 'Mister Robô' },
  { at: 8300, valor: 11, quem: 'eu' },
] as const;
const PRAZO = 10_000;
const EXTENSAO = 3000;
const VOLTA = 17_500;

function estadoEm(t: number) {
  let fim = PRAZO;
  let lance = 0;
  let lider: string | null = null;
  let mais: number | null = null;
  let cobriram = false;
  for (const b of AGENDA) {
    if (b.at > t) break;
    const resta = Math.max(0, fim - b.at);
    const novo = resta > EXTENSAO ? fim : b.at + resta + EXTENSAO;
    const delta = novo - fim;
    cobriram = lider === 'eu' && b.quem !== 'eu' && t - b.at < 1800;
    mais = t - b.at < 1200 && delta >= 1500 ? Math.round(delta / 1000) : null;
    fim = novo;
    lance = b.valor;
    lider = b.quem;
  }
  const vendido = t >= fim;
  return { lance, lider, mais, cobriram, vendido, restam: Math.max(0, Math.ceil((fim - t) / 1000)) };
}

function useReduzirMovimento(): boolean {
  const [r] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  return r;
}

/** Tela de celular (menos de 640 px): o cartão do exemplo usa a figurinha menor para caber inteiro. */
function useEstreito(): boolean {
  const [e, setE] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const f = () => setE(mq.matches);
    f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return e;
}

/** Sons do exemplo: começam desligados (a página abre em silêncio) e ligam no botão do cartão. */
const somExemplo = new SomLeilao(null, false);

function LeilaoAoVivo({ onEntrar }: { onEntrar?: () => void }) {
  const parado = useReduzirMovimento();
  const estreito = useEstreito();
  const [rel, setRel] = useState({ t: parado ? 13_000 : 0, volta: 0 });
  useEffect(() => {
    if (parado) return;
    const inicio = performance.now();
    const id = setInterval(() => {
      const dec = performance.now() - inicio;
      setRel({ t: dec % VOLTA, volta: Math.floor(dec / VOLTA) });
    }, 100);
    return () => clearInterval(id);
  }, [parado]);

  const lote = LOTES[rel.volta % LOTES.length];
  const e = estadoEm(rel.t);
  const levando = !e.vendido && e.lider === 'eu';
  const saldo = e.vendido && e.lider === 'eu' ? 100 - e.lance : 100;
  const perto = !e.vendido && e.restam <= 3;

  // sons do exemplo: tique do relógio, lance dos outros, o seu lance e o martelo
  const [somOn, setSomOn] = useState(false);
  const somVisto = useRef({ volta: rel.volta, lance: e.lance, restam: e.restam, vendido: e.vendido });
  useEffect(() => {
    const v = somVisto.current;
    somVisto.current = { volta: rel.volta, lance: e.lance, restam: e.restam, vendido: e.vendido };
    if (!somOn || v.volta !== rel.volta) return;
    if (e.vendido && !v.vendido) somExemplo.martelo(e.lider === 'eu');
    else if (e.lance > v.lance) (e.lider === 'eu' ? somExemplo.lanceMeu() : somExemplo.lanceOutro());
    else if (!e.vendido && e.restam !== v.restam && e.restam > 0) somExemplo.tique(e.restam <= 3);
  }, [somOn, rel.volta, e.lance, e.restam, e.vendido, e.lider]);
  return (
    <figure
      className={`m-0 ${onEntrar ? 'cursor-pointer group/leilao' : ''}`}
      onClick={onEntrar}
      role={onEntrar ? 'button' : undefined}
      tabIndex={onEntrar ? 0 : undefined}
      onKeyDown={onEntrar ? (ev) => ev.key === 'Enter' && onEntrar() : undefined}
      aria-label="Entrar no modo leilão"
    >
      <div
        className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border-2 bg-lousa-2/95 backdrop-blur p-3 sm:p-5 transition-all duration-300 ${levando ? 'border-[#22c55e] shadow-[0_0_36px_#22c55e66]' : 'border-neon-claro/70 shadow-[0_0_36px_rgb(124_58_237/0.45)] group-hover/leilao:border-neon-claro'}`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-giz">🔨 Lote {rel.volta + 1}</span>
          <button
            type="button"
            className="ml-auto mr-1 rounded-full bg-white/10 px-2 py-0.5 text-sm hover:bg-white/20"
            onClick={(ev) => {
              ev.stopPropagation();
              setSomOn(somExemplo.alternar());
            }}
            onKeyDown={(ev) => ev.stopPropagation()}
            aria-label={somOn ? 'Desligar o som do exemplo' : 'Ligar o som do exemplo'}
            aria-pressed={somOn}
            title={somOn ? 'Som ligado' : 'Ouvir o leilão'}
          >
            {somOn ? '🔊' : '🔇'}
          </button>
          <span className="text-giz-2">
            Seu saldo <b className="num text-base sm:text-lg font-bold text-canario">R$ {saldo}</b>
          </span>
        </div>
        <div className="flex items-center justify-center gap-3 sm:gap-5">
          <div className={`figurinha figurinha-${lote.raridade} shrink-0 ${estreito ? 'figurinha-menor' : ''}`}>
            {lote.raridade === 'lenda' && <span className="figurinha-foil" aria-hidden />}
            <div className="flex items-start justify-between px-2 pt-1.5 sm:px-2.5 sm:pt-2">
              <span className="leading-none">
                <span className={`num block font-black ${estreito ? 'text-2xl' : 'text-3xl'}`}>{lote.ovr}</span>
                <span className="block font-placar text-xs sm:text-sm font-extrabold uppercase">{lote.pos}</span>
              </span>
              <span className="font-placar text-[9px] sm:text-[10px] font-bold uppercase tracking-widest opacity-80">{lote.rotulo}</span>
            </div>
            <div className="flex justify-center">
              <Rosto id={lote.asset} nac={lote.nac} tamanho={estreito ? 54 : 72} />
            </div>
            <div className="mt-auto rounded-b-[14px] bg-black/40 px-1.5 py-1 text-center">
              <span className={`block truncate font-placar font-extrabold uppercase leading-tight ${estreito ? 'text-xs' : 'text-base'}`}>{lote.nome}</span>
              <span className={`truncate text-[9px] sm:text-[10px] opacity-80 ${estreito ? 'hidden' : 'block'}`}>
                {lote.nac}, {lote.clube}, {lote.idade}a
              </span>
            </div>
          </div>
          <div className="min-w-0 flex-1 text-center sm:min-w-[150px] sm:flex-none">
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-giz-3">Maior lance</p>
            <p className="num text-4xl sm:text-6xl font-black leading-none text-canario mt-0.5">R$ {e.lance}</p>
            <div className="mt-1.5 sm:mt-2 flex min-h-[2.4rem] sm:min-h-[3.6rem] flex-col items-center justify-center gap-1">
              {e.cobriram && <p className="animate-pulse rounded-lg bg-tijolo px-2 py-0.5 font-placar text-xs sm:text-base font-extrabold uppercase leading-tight text-white">Cobriram o seu lance!</p>}
              {levando ? (
                <p className="animate-pulse rounded-lg bg-[#22c55e] px-2 py-0.5 font-placar text-xs sm:text-lg font-extrabold uppercase leading-tight text-lousa">Você está levando!</p>
              ) : e.lider && !e.vendido ? (
                <p className="rounded-lg bg-[#f59e0b]/20 px-2 py-0.5 text-xs sm:text-sm font-semibold text-[#fbbf24]">{e.lider} está levando</p>
              ) : !e.lider ? (
                <p className="text-xs sm:text-sm text-giz-2">Ninguém deu lance</p>
              ) : null}
            </div>
          </div>
        </div>
        <div className="mt-2.5 sm:mt-3 flex items-center gap-2.5 sm:gap-3">
          <div className="h-2.5 sm:h-3 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full transition-[width] duration-100 ${perto ? 'bg-tijolo' : 'bg-canario'}`} style={{ width: `${Math.min(100, (e.restam / 10) * 100)}%` }} />
          </div>
          <span className={`num relative min-w-[3rem] text-right text-3xl sm:text-4xl font-black leading-none ${perto ? 'animate-pulse text-tijolo' : 'text-canario'}`}>
            {e.vendido ? '0s' : `${e.restam}s`}
            {e.mais !== null && <span className="absolute -top-3.5 right-0 text-xs sm:text-sm font-extrabold text-[#22c55e]">+{e.mais}s</span>}
          </span>
        </div>
        {e.vendido && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 text-center p-3">
            <p className="titulo-hero text-3xl sm:text-5xl text-canario">Vendido!</p>
            <p className="mt-1 text-sm sm:text-lg font-semibold text-white">
              {lote.nome} para {e.lider === 'eu' ? 'você' : e.lider} por R$ {e.lance}
            </p>
          </div>
        )}
      </div>
      <figcaption className="mt-1.5 text-center text-[11px] sm:text-xs text-giz-3">
        ⚡ Simulação com as regras reais: o relógio não para, e lance nos 3 últimos segundos dá +3s. Toque para entrar.
      </figcaption>
    </figure>
  );
}

// ───────────── destaque ─────────────

export function HeroLeilao({ onEntrar, onModos }: { onEntrar: () => void; onModos: () => void }) {
  return (
    <section className="relative w-full overflow-hidden rounded-3xl border-2 border-white/10 bg-lousa-2 shadow-[0_10px_30px_rgb(0_0_0/0.45)]" aria-labelledby="hero-titulo">
      <div className="absolute inset-0 pointer-events-none" aria-hidden style={{ background: 'radial-gradient(60% 80% at 88% 20%, rgb(168 85 247 / 0.42), transparent 62%), radial-gradient(40% 50% at 10% 100%, rgb(163 230 53 / 0.1), transparent 70%)' }} />
      <div className="relative flex flex-col gap-5 p-4 sm:p-6 md:p-8 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,25rem)] lg:gap-x-10 lg:gap-y-6 lg:p-10">
        
        {/* Cabeçalho, texto e botões */}
        <div className="flex flex-col gap-3 sm:gap-4 lg:self-center">
          <p className="pilula self-start">
            <span className="h-2 w-2 rounded-full bg-canario" />
            Novo modo · Ao vivo
          </p>
          <h1 id="hero-titulo" className="titulo-hero text-3xl sm:text-5xl lg:text-6xl text-white">
            Monte o time em um <span className="text-neon-claro">leilão</span>
          </h1>
          <p className="max-w-md text-sm sm:text-base text-white/85 leading-relaxed">
            Cada técnico tem R$ 100. Os jogadores vão a leilão um de cada vez, e quem dá mais, leva. Monte seu 11 e dispute o campeonato com amigos ou bots.
          </p>

          {/* Destaques em chips */}
          <ul className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-white/85" aria-label="Destaques do leilão">
            <li className="inline-flex items-center gap-1.5 rounded-full bg-white/[.07] px-2.5 py-1 ring-1 ring-white/10">
              <span>👥</span> <span>2 a 16 técnicos ou bots</span>
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full bg-white/[.07] px-2.5 py-1 ring-1 ring-white/10">
              <span>🇧🇷</span> <span>Brasileirão e Mundo</span>
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full bg-white/[.07] px-2.5 py-1 ring-1 ring-white/10">
              <span>🔗</span> <span>Salas públicas ou com link</span>
            </li>
          </ul>

          {/* Botões de Ação */}
          <div className="mt-1 sm:mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <button className="btn btn-limao btn-grande w-full sm:w-auto shadow-[0_0_24px_rgba(163,230,53,0.35)] active:scale-[0.98]" onClick={onEntrar}>
              🔨 Entrar no leilão
            </button>
            <button className="btn btn-fantasma text-xs sm:text-sm text-giz-2 hover:text-white" onClick={onModos}>
              Ver todos os modos ↓
            </button>
          </div>
        </div>

        {/* Leilão interativo animado */}
        <div className="lg:self-center">
          <LeilaoAoVivo onEntrar={onEntrar} />
        </div>

      </div>
    </section>
  );
}

// ───────────── modos de jogo ─────────────

function Modo({ onClick, icone, nome, selo, quem, texto, acao }: { onClick: () => void; icone: ReactNode; nome: string; selo?: string; quem: string; texto: string; acao: string }) {
  return (
    <li className="border-t border-white/10 first:border-t-0">
      <button
        className="group flex w-full items-start gap-3 sm:gap-4 rounded-2xl p-3 sm:p-4 text-left transition hover:bg-white/[.05] active:bg-white/[.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon-claro"
        onClick={onClick}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neon-suave text-xl text-neon-claro shadow-[0_0_14px_rgba(168,85,247,0.2)]">
          {icone}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="titulo-placar text-xl sm:text-2xl text-giz group-hover:text-canario transition-colors">{nome}</span>
            {selo && <span className="rounded bg-canario px-1.5 py-0.5 text-[10px] sm:text-xs font-bold text-lousa uppercase leading-none">{selo}</span>}
          </span>
          <span className="block text-xs font-semibold text-canario mt-0.5">{quem}</span>
          <span className="mt-1 block text-xs sm:text-sm leading-relaxed text-giz-2">{texto}</span>
        </span>
        <span className="hidden sm:inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 font-placar text-xs font-bold uppercase tracking-wider text-giz group-hover:bg-white/20 shrink-0 self-center transition-colors">
          {acao}
        </span>
        <span className="inline-flex sm:hidden text-giz-3 group-hover:text-canario text-2xl self-center shrink-0 pr-1 transition-transform group-hover:translate-x-1" aria-hidden>
          ›
        </span>
      </button>
    </li>
  );
}

export function ModosDeJogo({ nav }: { nav: (para: string) => void }) {
  return (
    <section id="modos" className="w-full scroll-mt-6" aria-labelledby="modos-titulo">
      <h2 id="modos-titulo" className="titulo-placar mb-3 px-1 text-2xl sm:text-3xl">
        Escolha como jogar
      </h2>
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-3xl border border-white/10 bg-lousa-2 p-2.5 sm:p-3">
          <h3 className="px-2 pt-1.5 pb-1 text-xs sm:text-sm font-semibold uppercase tracking-wider text-giz-3">Com a galera, ao vivo</h3>
          <ul>
            <Modo onClick={() => nav('/leilao')} icone="🔨" nome="Leilão" selo="Novo" quem="2 a 16 técnicos, em sala pública ou com link" texto="R$ 100 para montar o time. Cada lote tem 10s, feche 11 jogadores e dispute o campeonato. Dá para treinar com bots sem internet." acao="Jogar o leilão" />
            <Modo onClick={() => nav('/x1')} icone="⚔" nome="X1 online" quem="2 técnicos ao vivo" texto="Um contra um ao vivo: cada um escolhe um clube ou monta o time num draft, e muda o time durante o jogo. Também joga contra bots." acao="Jogar X1" />
            <Modo onClick={() => nav('/ligas')} icone={<Icone nome="liga" className="h-[22px] w-[22px]" />} nome="Jogar com amigos" quem="Até 8 técnicos" texto="No mesmo mundo, com convite por link. A rodada avança pela maioria ou pelo admin." acao="Entrar ou criar liga" />
          </ul>
        </div>
        <div className="rounded-3xl border border-white/10 bg-lousa-2 p-2.5 sm:p-3">
          <h3 className="px-2 pt-1.5 pb-1 text-xs sm:text-sm font-semibold uppercase tracking-wider text-giz-3">Sozinho</h3>
          <ul>
            <Modo onClick={() => nav('/novo')} icone={<Icone nome="tabelas" className="h-[22px] w-[22px]" />} nome="Novo jogo solo" quem="1 técnico · Carreira completa" texto="Escolha um clube e comece em janeiro de 2026. As seleções convidam pelo seu desempenho." acao="Começar" />
            <Modo onClick={() => nav('/novo-atleta')} icone="⚽" nome="Carreira de jogador" selo="Beta" quem="1 atleta profissional" texto="Crie seu jogador aos 17 anos, ganhe a confiança do técnico, brigue por posição, receba propostas e chegue à seleção." acao="Criar jogador" />
          </ul>
        </div>
      </div>
      <p className="mt-3 max-w-3xl px-1 text-xs sm:text-sm leading-relaxed text-giz-3">
        Temporada 2026 com elencos reais: {milhar(meta.contagem.brasileiros)} clubes brasileiros, {milhar(meta.contagem.jogadores)} atletas e {meta.contagem.estaduais} estaduais, além de Séries A a D, Copa do Brasil, Libertadores e Copa do Mundo.
      </p>
    </section>
  );
}

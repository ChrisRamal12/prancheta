import { useEffect, useState, type ReactNode } from 'react';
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
  { nome: 'Rafael Souza', pos: 'ATA', ovr: 81, nac: 'BRA', clube: 'Exemplo FC', idade: 24, asset: 'exemplo-ata', raridade: 'ouro', rotulo: 'Ouro' },
  { nome: 'Diego Moura', pos: 'MEI', ovr: 74, nac: 'BRA', clube: 'Exemplo FC', idade: 27, asset: 'exemplo-mei', raridade: 'prata', rotulo: 'Prata' },
  { nome: 'Caio Lemos', pos: 'GOL', ovr: 79, nac: 'BRA', clube: 'Exemplo FC', idade: 29, asset: 'exemplo-gol', raridade: 'ouro', rotulo: 'Ouro' },
] as const;

/** Lances do exemplo (ms desde o início do lote). Os mesmos tempos do jogo: cada lance soma até 3 s ao que resta, sem passar de 10 s. */
const AGENDA = [
  { at: 800, valor: 2, quem: 'Dona Planilha' },
  { at: 1900, valor: 4, quem: 'eu' },
  { at: 3000, valor: 8, quem: 'Mister Robô' },
  { at: 11000, valor: 11, quem: 'eu' },
] as const;
const PRAZO = 10_000;
const EXTENSAO = 3000;
const VOLTA = 18_500;

function estadoEm(t: number) {
  let fim = PRAZO;
  let lance = 0;
  let lider: string | null = null;
  let mais: number | null = null;
  let cobriram = false;
  for (const b of AGENDA) {
    if (b.at > t) break;
    const novo = b.at + Math.min(PRAZO, Math.max(0, fim - b.at) + EXTENSAO);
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

function LeilaoAoVivo() {
  const parado = useReduzirMovimento();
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
  return (
    <figure className="m-0">
      <div
        className={`relative overflow-hidden rounded-3xl border-2 bg-lousa-2 p-4 transition-shadow duration-300 sm:p-5 ${levando ? 'border-[#22c55e] shadow-[0_0_44px_#22c55e88]' : 'border-neon-claro/70 shadow-[0_0_44px_rgb(124_58_237/0.5)]'}`}
        aria-hidden
      >
        <div className="mb-3 flex items-center justify-between gap-2 text-sm">
          <span className="rounded-full bg-white/10 px-3 py-1">🔨 Lote {rel.volta + 1}</span>
          <span className="text-giz-2">
            Seu saldo <b className="num text-lg text-canario">R$ {saldo}</b>
          </span>
        </div>
        <div className="flex items-center justify-center gap-5">
          <div className={`figurinha figurinha-${lote.raridade}`}>
            <div className="flex items-start justify-between px-2.5 pt-2">
              <span className="leading-none">
                <span className="num block text-3xl font-black">{lote.ovr}</span>
                <span className="block font-placar text-sm font-extrabold uppercase">{lote.pos}</span>
              </span>
              <span className="font-placar text-[10px] font-bold uppercase tracking-widest opacity-80">{lote.rotulo}</span>
            </div>
            <div className="flex justify-center">
              <Rosto id={lote.asset} nac={lote.nac} tamanho={72} />
            </div>
            <div className="mt-auto rounded-b-[14px] bg-black/35 px-2 py-1.5 text-center">
              <span className="block truncate font-placar text-base font-extrabold uppercase leading-tight">{lote.nome}</span>
              <span className="block truncate text-[10px] opacity-80">
                {lote.nac}, {lote.clube}, {lote.idade}a
              </span>
            </div>
          </div>
          <div className="min-w-[150px] text-center">
            <p className="text-xs text-giz-3">Maior lance</p>
            <p className="num text-6xl font-black leading-none text-canario">R$ {e.lance}</p>
            <div className="mt-2 flex min-h-[4.25rem] flex-col items-center gap-1.5">
              {e.cobriram && <p className="animate-pulse rounded-lg bg-tijolo px-2.5 py-1 font-placar text-base font-extrabold uppercase text-white">Cobriram o seu lance!</p>}
              {levando ? (
                <p className="animate-pulse rounded-lg bg-[#22c55e] px-2.5 py-1 font-placar text-lg font-extrabold uppercase text-lousa">Você está levando!</p>
              ) : e.lider && !e.vendido ? (
                <p className="rounded-lg bg-[#f59e0b]/20 px-2.5 py-1 text-sm font-semibold text-[#fbbf24]">{e.lider} está levando</p>
              ) : !e.lider ? (
                <p className="text-sm text-giz-2">Ninguém deu lance</p>
              ) : null}
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full transition-[width] duration-100 ${perto ? 'bg-tijolo' : 'bg-canario'}`} style={{ width: `${Math.min(100, (e.restam / 10) * 100)}%` }} />
          </div>
          <span className={`num relative min-w-[3.2rem] text-right text-4xl font-black leading-none ${perto ? 'animate-pulse text-tijolo' : 'text-canario'}`}>
            {e.vendido ? '0s' : `${e.restam}s`}
            {e.mais !== null && <span className="absolute -top-4 right-0 text-sm font-extrabold text-[#22c55e]">+{e.mais}s</span>}
          </span>
        </div>
        {e.vendido && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-center">
            <p className="titulo-hero text-5xl text-canario">Vendido!</p>
            <p className="mt-1 text-lg font-semibold">
              {lote.nome} para {e.lider === 'eu' ? 'você' : e.lider} por R$ {e.lance}
            </p>
          </div>
        )}
      </div>
      <figcaption className="mt-2 text-xs leading-relaxed text-giz-3">Exemplo de um lote. O preço sobe a cada lance, e perto do fim cada lance soma só 3 segundos.</figcaption>
    </figure>
  );
}

// ───────────── destaque ─────────────

export function HeroLeilao({ onEntrar, onModos }: { onEntrar: () => void; onModos: () => void }) {
  return (
    <section className="relative w-full overflow-hidden rounded-3xl border-2 border-white/10 bg-lousa-2 shadow-[0_10px_30px_rgb(0_0_0/0.45)]" aria-labelledby="hero-titulo">
      <div className="absolute inset-0" aria-hidden style={{ background: 'radial-gradient(60% 80% at 88% 20%, rgb(168 85 247 / 0.42), transparent 62%), radial-gradient(40% 50% at 10% 100%, rgb(163 230 53 / 0.1), transparent 70%)' }} />
      <div className="relative grid items-center gap-7 px-5 py-8 sm:px-8 md:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-12 lg:px-12">
        <div>
          <p className="pilula">
            <span className="h-2 w-2 rounded-full bg-canario" />
            Novo modo
          </p>
          <h1 id="hero-titulo" className="titulo-hero mt-3 text-5xl sm:text-6xl lg:text-7xl">
            Monte o time em um leilão
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/85 sm:text-lg">Cada técnico tem R$ 100. Os jogadores vão a leilão um de cada vez, e quem dá mais, leva. Depois vem o campeonato.</p>
          <dl className="mt-5 max-w-md space-y-2 text-sm">
            {[
              ['Quem joga', 'De 2 a 16 técnicos, ou você sozinho contra bots'],
              ['Jogadores', 'Brasileirão (Séries A e B) ou Mundo'],
              ['Sala', 'Pública, para qualquer um entrar, ou só com o link'],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3 border-t border-white/10 pt-2">
                <dt className="w-24 shrink-0 text-giz-3">{k}</dt>
                <dd className="text-white/90">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button className="btn btn-limao btn-grande" onClick={onEntrar}>
              Entrar no leilão
            </button>
            <button className="btn btn-fantasma" onClick={onModos}>
              Ver os outros modos
            </button>
          </div>
        </div>
        <LeilaoAoVivo />
      </div>
    </section>
  );
}

// ───────────── modos de jogo ─────────────

function Modo({ onClick, icone, nome, selo, quem, texto, acao }: { onClick: () => void; icone: ReactNode; nome: string; selo?: string; quem: string; texto: string; acao: string }) {
  return (
    <li className="border-t border-white/10 first:border-t-0">
      <button className="group flex w-full items-start gap-4 rounded-2xl px-2 py-4 text-left transition hover:bg-white/[.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon-claro" onClick={onClick}>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neon-suave text-xl text-neon-claro">{icone}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="titulo-placar text-2xl text-giz">{nome}</span>
            {selo && <span className="rounded-md bg-canario px-2 py-0.5 text-xs font-bold text-lousa">{selo}</span>}
          </span>
          <span className="block text-sm text-canario">{quem}</span>
          <span className="mt-1 block text-sm leading-relaxed text-giz-2">{texto}</span>
        </span>
        <span className="btn btn-sec mt-1 hidden shrink-0 sm:inline-flex">{acao}</span>
      </button>
    </li>
  );
}

export function ModosDeJogo({ nav }: { nav: (para: string) => void }) {
  return (
    <section id="modos" className="w-full" aria-labelledby="modos-titulo">
      <h2 id="modos-titulo" className="titulo-placar mb-3 px-1 text-3xl">
        Escolha como jogar
      </h2>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-3xl border border-white/10 bg-lousa-2 px-3 py-2">
          <h3 className="px-2 pt-2 text-sm font-semibold text-giz-3">Com a galera, ao vivo</h3>
          <ul>
            <Modo onClick={() => nav('/leilao')} icone="🔨" nome="Leilão" selo="Novo" quem="2 a 16 técnicos, em sala pública ou só com o link" texto="R$ 100 para montar o time. Dê lances, feche 11 jogadores e dispute o campeonato. Dá para treinar com bots, sem internet." acao="Jogar o leilão" />
            <Modo onClick={() => nav('/x1')} icone="⚔" nome="X1 online" quem="2 técnicos" texto="Um contra um ao vivo: cada um escolhe um clube ou monta o time num draft, e muda o time durante o jogo. Também dá para jogar contra o computador, sem internet." acao="Jogar X1" />
            <Modo onClick={() => nav('/ligas')} icone={<Icone nome="liga" className="h-[22px] w-[22px]" />} nome="Jogar com amigos" quem="Até 8 técnicos" texto="No mesmo mundo, com convite por link. A rodada avança pela maioria ou pelo admin." acao="Entrar ou criar liga" />
          </ul>
        </div>
        <div className="rounded-3xl border border-white/10 bg-lousa-2 px-3 py-2">
          <h3 className="px-2 pt-2 text-sm font-semibold text-giz-3">Sozinho</h3>
          <ul>
            <Modo onClick={() => nav('/novo')} icone={<Icone nome="tabelas" className="h-[22px] w-[22px]" />} nome="Novo jogo solo" quem="1 técnico" texto="Escolha um clube e comece em janeiro de 2026. As seleções convidam pelo seu desempenho." acao="Começar" />
            <Modo onClick={() => nav('/novo-atleta')} icone="⚽" nome="Carreira de jogador" selo="Beta" quem="1 jogador" texto="Crie seu jogador aos 17 anos, ganhe a confiança do técnico, brigue por posição, receba propostas e chegue à seleção." acao="Criar jogador" />
          </ul>
        </div>
      </div>
      <p className="mt-3 max-w-3xl px-1 text-sm leading-relaxed text-giz-3">
        Temporada 2026 com elencos reais: {milhar(meta.contagem.brasileiros)} clubes brasileiros, {milhar(meta.contagem.jogadores)} atletas e {meta.contagem.estaduais} estaduais, além de Séries A a D, Copa do Brasil, Libertadores e Copa do Mundo.
      </p>
    </section>
  );
}

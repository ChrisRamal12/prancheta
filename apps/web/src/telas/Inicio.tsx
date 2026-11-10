import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apagarSave, baixarSave, carregarSaveNoMotor, importarSaveArquivo, listarSaves, type SlotInfo } from '../persist';
import { useJogo } from '../store';
import { Confirmar } from '../ui/comp';
import { Icone } from '../ui/icones';
import { InicioInfo } from './InicioInfo';
import { motor } from '../engine/client';
import { AvisoNovidade } from './Novidades';
import { SimboloLogo } from '../ui/Logo';
import { AvisoNavegadorDeApp } from '../ui/Salvamento';
import { ConviteComunidade, LinkComunidade, LinkInstagram } from '../ui/social';
import { RankingTecnicos } from '../ui/RankingTecnicos';
import { BotaoNuvem, CarreiraNaNuvem, useNuvem } from '../ui/Nuvem';
import { Avisos } from './Layout';
import { cabeNovaCarreira, pedirApoio, PLANOS, SAVES_GRATIS, TEMPORADAS_GRATIS, useApoio } from '../liga/apoio';
import { suporteDisponivel, useSuporte } from '../liga/suporte';
import meta from '@prancheta/data/seeds/meta.json';

const milhar = (n: number) => n.toLocaleString('pt-BR');

export function Inicio() {
  const nav = useNavigate();
  const [saves, setSaves] = useState<SlotInfo[]>([]);
  const [apagar, setApagar] = useState<string | null>(null);
  const [carregando, setCarregando] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const nuvem = useNuvem();
  const apoiador = useApoio((s) => s.apoiador);
  const respostas = useSuporte((s) => s.naoLidas);
  const atualizar = () => void listarSaves().then(setSaves);
  useEffect(atualizar, []);
  // com a tela já desenhada, adianta o "Novo jogo solo": dados dos jogadores e mundo de 2026 em segundo plano
  useEffect(() => {
    const t = setTimeout(() => void motor.preaquecer().catch(() => {}), 1200);
    return () => clearTimeout(t);
  }, []);

  async function continuar(slot: string) {
    setCarregando(slot);
    try {
      if (!(await carregarSaveNoMotor(slot))) throw new Error('Save não encontrado.');
      await useJogo.getState().setCarregado('solo', slot);
      nav('/jogo');
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setCarregando(null);
    }
  }

  return (
    <div className="relative flex min-h-full flex-col items-center overflow-hidden px-4 py-6 sm:py-10">
      <div className="relative z-10 flex w-full max-w-5xl flex-col items-center gap-6">
        {respostas > 0 && (
          <button className="flex w-full items-center gap-3 rounded-2xl border-2 border-canario bg-canario-suave p-3.5 text-left transition hover:-translate-y-0.5" onClick={() => nav('/suporte')} aria-label="Ler resposta do suporte">
            <span className="text-2xl" aria-hidden>
              💬
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-placar text-xl font-extrabold uppercase text-canario">
                {respostas === 1 ? 'Você tem 1 resposta nova' : `Você tem ${respostas} respostas novas`}
              </span>
              <span className="block text-sm text-giz-2">O suporte da Prancheta respondeu a sua mensagem.</span>
            </span>
            <span className="btn btn-limao">Ler</span>
          </button>
        )}
        <header className="flex w-full flex-wrap items-center gap-x-3 gap-y-2">
          <SimboloLogo tamanho={44} className="drop-shadow-[0_0_18px_rgb(124_58_237/0.6)]" />
          <span className="font-placar text-3xl font-black italic uppercase leading-none tracking-tight sm:text-4xl">
            Pranch<span className="text-neon-claro">eta</span>
          </span>
          <nav className="ml-auto flex items-center gap-1.5" aria-label="Atalhos">
            <button className="btn btn-sec px-3 py-1.5 text-sm" onClick={() => nav('/ranking')}>
              🏆 Ranking
            </button>
            {!apoiador && (
              <button className="btn btn-primario px-3 py-1.5 text-sm" onClick={() => nav('/apoie')}>
                💜 Apoie
              </button>
            )}
          </nav>
        </header>
        <section className="relative w-full overflow-hidden rounded-3xl border-2 border-white/10 bg-lousa-2 shadow-[0_10px_30px_rgb(0_0_0/0.45)]" aria-labelledby="hero-titulo">
          {/* campo tático em perspectiva + brilho neon, desenhados em SVG/CSS */}
          <div
            className="absolute inset-0"
            aria-hidden
            style={{
              background:
                'radial-gradient(70% 90% at 85% 15%, rgb(168 85 247 / 0.5), transparent 60%), radial-gradient(45% 55% at 75% 100%, rgb(163 230 53 / 0.16), transparent 70%)',
            }}
          />
          <svg className="pointer-events-none absolute -right-24 top-1/2 hidden w-[620px] -translate-y-1/2 opacity-[0.18] md:block" viewBox="0 0 1100 620" fill="none" stroke="#e9d5ff" strokeWidth="3" aria-hidden style={{ transform: 'translateY(-50%) perspective(900px) rotateX(48deg) rotateZ(-14deg)' }}>
            <rect x="1" y="1" width="1098" height="618" rx="8" />
            <path d="M550 1v618" />
            <circle cx="550" cy="310" r="90" />
            <rect x="1" y="160" width="170" height="300" />
            <rect x="929" y="160" width="170" height="300" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-lousa via-lousa/70 to-lousa/20 md:bg-[linear-gradient(100deg,rgb(11_6_20/0.97)_0%,rgb(11_6_20/0.88)_40%,rgb(76_29_149/0.3)_72%,rgb(11_6_20/0.1)_100%)]" aria-hidden />
          <div className="relative max-w-xl px-5 py-8 sm:px-8 md:py-12 lg:px-12">
            <p className="pilula">
              <span className="h-2 w-2 rounded-full bg-canario" />
              Temporada 2026 · elencos reais
            </p>
            <h1 id="hero-titulo" className="titulo-hero mt-3 text-5xl sm:text-6xl">
              Assuma a <span className="text-neon-claro">prancheta</span>
            </h1>
            <p className="mt-3 max-w-lg leading-relaxed text-white/85">
              A temporada 2026 do futebol brasileiro começa agora. Estaduais, Séries A a D, Copa do Brasil, Libertadores e Copa do Mundo, com elencos reais.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button className="btn btn-primario btn-grande" onClick={() => nav('/novo')}>
                Novo jogo
              </button>
              <button className="btn btn-claro btn-grande" onClick={() => nav('/ligas')}>
                Jogar com amigos
              </button>
            </div>
            <div className="mt-6">
              <p className="etiqueta">No jogo</p>
              <ul className="mt-2 flex flex-wrap gap-2 text-sm text-white/85">
                {[
                  [milhar(meta.contagem.brasileiros), 'clubes brasileiros'],
                  [milhar(meta.contagem.jogadores), 'atletas'],
                  [String(meta.contagem.estaduais), 'estaduais'],
                ].map(([n, t]) => (
                  <li key={t} className="inline-flex items-center gap-1.5 rounded-full bg-white/[.07] px-3 py-1.5 ring-1 ring-white/10">
                    <b className="font-semibold text-white">{n}</b> {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
        {!apoiador && (
          <section className="relative w-full overflow-hidden rounded-3xl border-2 border-neon-claro/60 bg-gradient-to-br from-neon-escuro/60 via-neon-suave to-lousa-2 p-5 shadow-[0_0_36px_rgb(124_58_237/0.4)] sm:p-6" aria-label="Apoie o jogo">
            <div className="relative max-w-2xl">
              <p className="pilula">💜 Jogo independente e brasileiro</p>
              <h2 className="titulo-hero mt-2 text-4xl sm:text-5xl">
                Ajude a Prancheta a <span className="text-canario">continuar no ar</span>
              </h2>
              <p className="mt-2 text-sm text-white/85 sm:text-base">
                O jogo é grátis, mas os servidores custam todo mês. No modo grátis a carreira vai até {TEMPORADAS_GRATIS} temporadas e cabe {SAVES_GRATIS} carreira neste aparelho. <b className="text-white">Apoiadores pagam a infraestrutura e jogam sem limites.</b>
              </p>
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="Valores do apoio">
                {PLANOS.map((p) => (
                  <li key={p.meses} className="rounded-full bg-black/30 px-3 py-1 text-sm ring-1 ring-white/15">
                    <b className="num text-canario">R$ {p.valor}</b> <span className="text-giz-2">· {p.nome}</span>
                  </li>
                ))}
              </ul>
              <button className="btn btn-limao btn-grande mt-4" onClick={() => nav('/apoie')}>
                💜 Quero apoiar
              </button>
            </div>
          </section>
        )}
        <CarreiraNaNuvem saves={saves} nuvem={nuvem} onContinuar={continuar} />
        {/* carreira mais recente em destaque: quem volta ao site acha o jogo salvo na hora */}
        {saves[0] && (
          <button
            className="cartao cartao-neon flex w-full items-center gap-4 p-4 text-left transition hover:-translate-y-0.5 sm:p-5"
            onClick={() => continuar(saves[0].id)}
            disabled={!!carregando}
            aria-label={`Continuar carreira: ${saves[0].clube ?? saves[0].selecao ?? 'sem time'}`}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-canario text-2xl text-lousa">{saves[0].atleta ? '⚽' : '▶'}</span>
            <span className="min-w-0 flex-1">
              <span className="titulo-placar block text-2xl text-white sm:text-3xl">{carregando === saves[0].id ? 'Abrindo…' : 'Continuar carreira'}</span>
              <span className="block truncate text-sm text-giz">
                {saves[0].clube ?? saves[0].selecao ?? 'Sem time'} · {saves[0].nome} · {saves[0].data}
              </span>
              <span className="block text-xs text-giz-3">salvo automaticamente em {new Date(saves[0].atualizado).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
            </span>
          </button>
        )}
        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button className="cartao group flex flex-col items-start gap-3 p-6 text-left transition hover:-translate-y-0.5 hover:border-neon-claro hover:shadow-[0_0_0_2px_#7c3aed,0_0_24px_rgb(124_58_237/0.55)]" onClick={() => nav('/novo')}>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-neon-suave text-neon-claro">
              <Icone nome="tabelas" className="h-[22px] w-[22px]" />
            </span>
            <span className="titulo-placar text-3xl text-giz">Novo jogo solo</span>
            <span className="text-sm leading-relaxed text-giz-2">Escolha um clube e comece em janeiro de 2026. As seleções convidam pelo seu desempenho.</span>
            <span className="btn btn-primario mt-auto">Começar</span>
          </button>
          <button className="cartao group flex flex-col items-start gap-3 p-6 text-left transition hover:-translate-y-0.5 hover:border-neon-claro hover:shadow-[0_0_0_2px_#7c3aed,0_0_24px_rgb(124_58_237/0.55)]" onClick={() => nav('/ligas')}>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ceu-suave text-ceu">
              <Icone nome="liga" className="h-[22px] w-[22px]" />
            </span>
            <span className="titulo-placar text-3xl text-giz">Jogar com amigos</span>
            <span className="text-sm leading-relaxed text-giz-2">Até 8 treinadores no mesmo mundo. Convite por link; a rodada avança pela maioria ou pelo admin.</span>
            <span className="btn btn-sec mt-auto">Entrar ou criar liga</span>
          </button>
          <button className="cartao group flex flex-col items-start gap-3 p-6 text-left transition hover:-translate-y-0.5 hover:border-neon-claro hover:shadow-[0_0_0_2px_#7c3aed,0_0_24px_rgb(124_58_237/0.55)]" onClick={() => nav('/novo-atleta')}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-grama-suave text-2xl">⚽</span>
            <span className="flex flex-wrap items-center gap-2">
              <span className="titulo-placar text-3xl text-giz">Carreira de jogador</span>
              <span className="rounded-md bg-canario px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-lousa">Beta</span>
            </span>
            <span className="text-sm leading-relaxed text-giz-2">Crie seu jogador aos 17 anos, ganhe a confiança do técnico, brigue por posição, receba propostas e chegue à seleção.</span>
            <span className="btn btn-sec mt-auto">Criar jogador</span>
          </button>
          <button className="cartao group flex flex-col items-start gap-3 p-6 text-left transition hover:-translate-y-0.5 hover:border-neon-claro hover:shadow-[0_0_0_2px_#7c3aed,0_0_24px_rgb(124_58_237/0.55)]" onClick={() => nav('/x1')}>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-neon-suave text-2xl">⚔</span>
            <span className="titulo-placar text-3xl text-giz">X1 online</span>
            <span className="text-sm leading-relaxed text-giz-2">Enfrente outro técnico ao vivo: cada um escolhe um clube e mexe no time durante o jogo, cada um no seu aparelho.</span>
            <span className="btn btn-sec mt-auto">Jogar X1</span>
          </button>
          <button className="cartao group flex flex-col items-start gap-3 p-6 text-left transition hover:-translate-y-0.5 hover:border-neon-claro hover:shadow-[0_0_0_2px_#7c3aed,0_0_24px_rgb(124_58_237/0.55)]" onClick={() => nav('/leilao')}>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-neon-suave text-2xl">🔨</span>
            <span className="flex flex-wrap items-center gap-2">
              <span className="titulo-placar text-3xl text-giz">Leilão</span>
              <span className="rounded-md bg-canario px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-lousa">Novo</span>
            </span>
            <span className="text-sm leading-relaxed text-giz-2">R$ 100 para cada técnico: dê lances nos jogadores, monte o elenco e dispute o campeonato com até 16 na sala.</span>
            <span className="btn btn-sec mt-auto">Entrar no leilão</span>
          </button>
        </div>
        <RankingTecnicos />
        <AvisoNavegadorDeApp />
        <AvisoNovidade />
        <ConviteComunidade destaque />
        {saves.length > 0 && (
          <section className="w-full space-y-2">
            <h2 className="etiqueta px-1">Seus jogos salvos</h2>
            {saves.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-borda bg-lousa-3 p-3 pl-4">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">
                    {s.atleta && <span title="Carreira de jogador">⚽ </span>}
                    {s.clube ?? s.selecao ?? 'Sem time'} <span className="font-normal text-giz-3">· {s.nome}</span>
                  </div>
                  <div className="text-xs text-giz-3">
                    {s.data} · salvo em {new Date(s.atualizado).toLocaleString('pt-BR')}
                  </div>
                </div>
                <button className="btn btn-primario" disabled={!!carregando} onClick={() => continuar(s.id)}>
                  {carregando === s.id ? 'Abrindo…' : 'Continuar'}
                </button>
                <BotaoNuvem slot={s.id} nuvem={nuvem} />
                <button className="btn btn-sec" onClick={() => baixarSave(s.id)} title="Baixar backup" aria-label="Baixar backup">
                  ⤓
                </button>
                <button className="btn btn-fantasma" onClick={() => setApagar(s.id)} aria-label="Apagar save" title="Apagar save">
                  🗑
                </button>
              </div>
            ))}
          </section>
        )}
        {/* quem troca de navegador/aparelho não acha a carreira: o save é local */}
        <p className="max-w-2xl px-2 text-center text-xs leading-relaxed text-giz-3">
          {saves.length ? 'Seus jogos ficam salvos neste navegador, neste aparelho.' : 'Nenhum jogo salvo neste navegador.'} Para jogar em outro aparelho, salve a carreira na sua conta (☁) ou baixe o backup (⤓) e use <strong className="text-giz-2">Importar save</strong> lá.
        </p>
      <div className="text-center">
        <button className="btn btn-fantasma text-sm" onClick={() => arquivo.current?.click()}>
          Importar save (.json.gz)
        </button>
        <button className="btn btn-fantasma text-sm" onClick={() => nav('/novidades')}>
          Novidades
        </button>
        <button className="btn btn-fantasma text-sm text-brilho" onClick={() => nav('/apoie')}>
          💜 Apoie o jogo
        </button>
        {suporteDisponivel && (
          <button className="btn btn-fantasma text-sm" onClick={() => nav('/suporte')}>
            💬 Fale com a gente
          </button>
        )}
        <LinkInstagram className="btn btn-fantasma text-sm" />
        <LinkComunidade className="btn btn-fantasma text-sm" />
        <input
          ref={arquivo}
          type="file"
          accept=".gz,application/gzip"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            // modo grátis: uma carreira por aparelho
            if (!cabeNovaCarreira(saves.length)) return pedirApoio('saves');
            try {
              await importarSaveArquivo(f);
              atualizar();
            } catch (err) {
              alert(err instanceof Error ? err.message : String(err));
            }
          }}
        />
      </div>
        <InicioInfo />
      </div>
      <Avisos />
      <Confirmar
        aberto={!!apagar}
        perigo
        texto="Apagar este jogo salvo? Esta ação não pode ser desfeita."
        onNao={() => setApagar(null)}
        onSim={async () => {
          if (apagar) await apagarSave(apagar);
          setApagar(null);
          atualizar();
        }}
      />
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apagarSave, baixarSave, carregarSaveNoMotor, importarSaveArquivo, listarSaves, type SlotInfo } from '../persist';
import { useJogo } from '../store';
import { Confirmar } from '../ui/comp';
import { InicioInfo } from './InicioInfo';
import { HeroLeilao, ModosDeJogo } from './InicioModos';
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

  const dataColeta = new Date(meta.coletadoEm + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

  return (
    <div className="relative flex min-h-full flex-col items-center overflow-x-hidden px-3.5 py-4 sm:px-6 sm:py-8">
      <div className="relative z-10 flex w-full max-w-5xl flex-col items-center gap-5 sm:gap-6">
        {/* Aviso de suporte não lido */}
        {respostas > 0 && (
          <button className="flex w-full items-center gap-3 rounded-2xl border-2 border-canario bg-canario-suave p-3 text-left transition hover:-translate-y-0.5 sm:p-3.5" onClick={() => nav('/suporte')} aria-label="Ler resposta do suporte">
            <span className="text-2xl shrink-0" aria-hidden>
              💬
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-placar text-lg sm:text-xl font-extrabold uppercase text-canario">
                {respostas === 1 ? 'Você tem 1 resposta nova' : `Você tem ${respostas} respostas novas`}
              </span>
              <span className="block text-xs sm:text-sm text-giz-2">O suporte da Prancheta respondeu a sua mensagem.</span>
            </span>
            <span className="btn btn-limao text-xs sm:text-sm py-1.5 px-3">Ler</span>
          </button>
        )}

        {/* Topo / Logo */}
        <header className="flex w-full items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <SimboloLogo tamanho={32} className="shrink-0 drop-shadow-[0_0_16px_rgb(124_58_237/0.6)]" />
            <span className="font-placar text-2xl sm:text-3xl lg:text-4xl font-black italic uppercase leading-none tracking-tight">
              Pranch<span className="text-neon-claro">eta</span>
            </span>
          </div>
          <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0" aria-label="Atalhos">
            <button className="btn btn-sec whitespace-nowrap px-2.5 py-1.5 text-xs sm:px-3 sm:text-sm" onClick={() => nav('/ranking')}>
              🏆 Ranking
            </button>
            {!apoiador && (
              <button className="btn btn-primario whitespace-nowrap px-2.5 py-1.5 text-xs sm:px-3 sm:text-sm" onClick={() => nav('/apoie')}>
                💜 Apoie
              </button>
            )}
          </nav>
        </header>

        {/* Carreira recente (se houver) */}
        {saves[0] && (
          <button
            className="cartao cartao-neon flex w-full items-center gap-3 sm:gap-4 p-3.5 sm:p-5 text-left transition hover:-translate-y-0.5"
            onClick={() => continuar(saves[0].id)}
            disabled={!!carregando}
            aria-label={`Continuar carreira: ${saves[0].clube ?? saves[0].selecao ?? 'sem time'}`}
          >
            <span className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-canario text-xl sm:text-2xl text-lousa">{saves[0].atleta ? '⚽' : '▶'}</span>
            <span className="min-w-0 flex-1">
              <span className="titulo-placar block text-xl sm:text-2xl text-white">{carregando === saves[0].id ? 'Abrindo…' : 'Continuar carreira'}</span>
              <span className="block truncate text-xs sm:text-sm text-giz">
                {saves[0].clube ?? saves[0].selecao ?? 'Sem time'} · {saves[0].nome} · {saves[0].data}
              </span>
              <span className="block text-[11px] text-giz-3">salvo automaticamente em {new Date(saves[0].atualizado).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
            </span>
            <span className="hidden sm:inline-flex btn btn-limao shrink-0 text-xs py-1.5 px-3">Jogar</span>
          </button>
        )}

        {/* Hero Leilão */}
        <HeroLeilao
          onEntrar={() => nav('/leilao')}
          onModos={() => document.getElementById('modos')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}
        />

        {/* Modos de Jogo */}
        <ModosDeJogo nav={nav} />

        {/* O que tem no jogo, números e regras */}
        <InicioInfo />

        {/* Prova Social: Comunidade WhatsApp e Ranking */}
        <ConviteComunidade destaque />
        <RankingTecnicos />

        {/* Carreira na Nuvem */}
        <CarreiraNaNuvem saves={saves} nuvem={nuvem} onContinuar={continuar} />

        {/* Apoie o jogo */}
        {!apoiador && (
          <section className="relative w-full overflow-hidden rounded-3xl border-2 border-neon-claro/60 bg-gradient-to-br from-neon-escuro/60 via-neon-suave to-lousa-2 p-4 sm:p-6 shadow-[0_0_36px_rgb(124_58_237/0.4)]" aria-label="Apoie o jogo">
            <div className="relative max-w-2xl">
              <p className="pilula">💜 Jogo independente e brasileiro</p>
              <h2 className="titulo-hero mt-2 text-2xl sm:text-4xl lg:text-5xl">
                Ajude a Prancheta a <span className="text-canario">continuar no ar</span>
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-white/85 leading-relaxed">
                O jogo é grátis, mas os servidores custam todo mês. No modo grátis a carreira vai até {TEMPORADAS_GRATIS} temporadas e cabe {SAVES_GRATIS} carreira neste aparelho. <b className="text-white">Apoiadores pagam a infraestrutura e jogam sem limites.</b>
              </p>
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="Valores do apoio">
                {PLANOS.map((p) => (
                  <li key={p.meses} className="rounded-full bg-black/30 px-3 py-1 text-xs sm:text-sm ring-1 ring-white/15">
                    <b className="num text-canario">R$ {p.valor}</b> <span className="text-giz-2">· {p.nome}</span>
                  </li>
                ))}
              </ul>
              <button className="btn btn-limao btn-grande mt-4 w-full sm:w-auto" onClick={() => nav('/apoie')}>
                💜 Quero apoiar
              </button>
            </div>
          </section>
        )}

        {/* Avisos de PWA e Novidades */}
        <AvisoNavegadorDeApp />
        <AvisoNovidade />

        {/* Lista completa de jogos salvos neste aparelho */}
        {saves.length > 0 && (
          <section className="w-full space-y-2">
            <h2 className="etiqueta px-1">Seus jogos salvos neste aparelho</h2>
            {saves.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-2.5 sm:gap-3 rounded-2xl border border-borda bg-lousa-3 p-3 pl-3.5 sm:pl-4">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-sm sm:text-base">
                    {s.atleta && <span title="Carreira de jogador">⚽ </span>}
                    {s.clube ?? s.selecao ?? 'Sem time'} <span className="font-normal text-giz-3">· {s.nome}</span>
                  </div>
                  <div className="text-xs text-giz-3">
                    {s.data} · salvo em {new Date(s.atualizado).toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button className="btn btn-primario text-xs sm:text-sm py-1.5 px-3" disabled={!!carregando} onClick={() => continuar(s.id)}>
                    {carregando === s.id ? 'Abrindo…' : 'Continuar'}
                  </button>
                  <BotaoNuvem slot={s.id} nuvem={nuvem} />
                  <button className="btn btn-sec px-2 py-1.5 text-xs sm:text-sm" onClick={() => baixarSave(s.id)} title="Baixar backup" aria-label="Baixar backup">
                    ⤓
                  </button>
                  <button className="btn btn-fantasma px-2 py-1.5 text-xs sm:text-sm" onClick={() => setApagar(s.id)} aria-label="Apagar save" title="Apagar save">
                    🗑
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Nota sobre save local */}
        <p className="max-w-2xl px-2 text-center text-xs leading-relaxed text-giz-3">
          {saves.length ? 'Seus jogos ficam salvos neste navegador, neste aparelho.' : 'Nenhum jogo salvo neste navegador.'} Para jogar em outro aparelho, salve a carreira na sua conta (☁) ou baixe o backup (⤓) e use <strong className="text-giz-2">Importar save</strong> lá.
        </p>

        {/* Ações e Links do rodapé */}
        <footer className="w-full flex flex-col items-center gap-3 pt-2 pb-6 border-t border-white/5">
          <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2 text-center">
            <button className="btn btn-fantasma text-xs sm:text-sm py-1 px-2.5" onClick={() => arquivo.current?.click()}>
              Importar save (.json.gz)
            </button>
            <button className="btn btn-fantasma text-xs sm:text-sm py-1 px-2.5" onClick={() => nav('/novidades')}>
              Novidades
            </button>
            <button className="btn btn-fantasma text-xs sm:text-sm py-1 px-2.5 text-brilho" onClick={() => nav('/apoie')}>
              💜 Apoie o jogo
            </button>
            {suporteDisponivel && (
              <button className="btn btn-fantasma text-xs sm:text-sm py-1 px-2.5" onClick={() => nav('/suporte')}>
                💬 Fale com a gente
              </button>
            )}
            <LinkInstagram className="btn btn-fantasma text-xs sm:text-sm py-1 px-2.5" />
            <LinkComunidade className="btn btn-fantasma text-xs sm:text-sm py-1 px-2.5" />
          </div>

          <p className="max-w-3xl text-center text-[11px] sm:text-xs leading-relaxed text-giz-3 px-2">
            Elencos coletados em {dataColeta} da Wikipedia (CC BY-SA) e Wikidata (CC0); escudos e fotos servidos pelo Wikimedia. Contratos e valores são estimados. Uso privado, sem fins comerciais.
          </p>

          <input
            ref={arquivo}
            type="file"
            accept=".gz,application/gzip"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (!cabeNovaCarreira(saves.length)) return pedirApoio('saves');
              try {
                await importarSaveArquivo(f);
                atualizar();
              } catch (err) {
                alert(err instanceof Error ? err.message : String(err));
              }
            }}
          />
        </footer>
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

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
        <HeroLeilao onEntrar={() => nav('/leilao')} onModos={() => document.getElementById('modos')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })} />
        <ModosDeJogo nav={nav} />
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

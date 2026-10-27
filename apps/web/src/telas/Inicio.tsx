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

export function Inicio() {
  const nav = useNavigate();
  const [saves, setSaves] = useState<SlotInfo[]>([]);
  const [apagar, setApagar] = useState<string | null>(null);
  const [carregando, setCarregando] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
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
    <div className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-4 py-12">
      {/* campo tático ao fundo (Figma: Início — desktop) */}
      <svg className="pointer-events-none absolute left-1/2 top-6 -z-0 w-[min(1100px,140vw)] -translate-x-1/2 opacity-[0.12]" viewBox="0 0 1100 620" fill="none" stroke="#e8f2ea" strokeWidth="2" aria-hidden>
        <rect x="1" y="1" width="1098" height="618" rx="8" />
        <path d="M550 1v618" />
        <circle cx="550" cy="310" r="90" />
        <rect x="1" y="160" width="170" height="300" />
        <rect x="929" y="160" width="170" height="300" />
      </svg>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[640px] bg-[radial-gradient(ellipse_at_50%_100%,rgb(29_110_64/0.3),transparent_65%)]" aria-hidden />
      <div className="relative z-10 flex w-full max-w-5xl flex-col items-center gap-7">
        <div className="text-center">
          <div className="mb-4 flex items-center justify-center gap-3.5">
            <SimboloLogo tamanho={72} className="drop-shadow-[0_10px_24px_rgb(255_212_0/0.25)]" />
            <h1 className="titulo-placar text-6xl tracking-wide text-giz sm:text-7xl">Prancheta</h1>
          </div>
          <p className="mx-auto max-w-xl text-base leading-relaxed text-giz-2 sm:text-lg">
            A temporada 2026 do futebol brasileiro começa agora. Estaduais, Séries A a D, Copa do Brasil, Libertadores e Copa do Mundo, com elencos reais.
          </p>
        </div>
        {/* carreira mais recente em destaque: quem volta ao site acha o jogo salvo na hora */}
        {saves[0] && (
          <button
            className="flex w-full max-w-3xl items-center gap-4 rounded-2xl border-2 border-canario bg-canario-suave p-4 text-left shadow-[0_16px_40px_-18px_rgb(255_212_0/0.45)] transition hover:-translate-y-0.5 sm:p-5"
            onClick={() => continuar(saves[0].id)}
            disabled={!!carregando}
            aria-label={`Continuar carreira: ${saves[0].clube ?? saves[0].selecao ?? 'sem time'}`}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-canario text-2xl text-[#1a1600]">{saves[0].atleta ? '⚽' : '▶'}</span>
            <span className="min-w-0 flex-1">
              <span className="titulo-placar block text-2xl text-canario sm:text-3xl">{carregando === saves[0].id ? 'Abrindo…' : 'Continuar carreira'}</span>
              <span className="block truncate text-sm text-giz">
                {saves[0].clube ?? saves[0].selecao ?? 'Sem time'} · {saves[0].nome} · {saves[0].data}
              </span>
              <span className="block text-xs text-giz-3">salvo automaticamente em {new Date(saves[0].atualizado).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
            </span>
          </button>
        )}
        <div className="grid w-full max-w-3xl gap-4 sm:grid-cols-2">
          <button className="cartao group flex flex-col items-start gap-3 border-2 border-canario/70 p-6 text-left shadow-[0_20px_40px_-20px_rgb(0_0_0/0.8)] transition hover:-translate-y-0.5 hover:border-canario" onClick={() => nav('/novo')}>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-canario-suave text-canario">
              <Icone nome="tabelas" className="h-[22px] w-[22px]" />
            </span>
            <span className="titulo-placar text-3xl text-giz">Novo jogo solo</span>
            <span className="text-sm leading-relaxed text-giz-2">Escolha um clube e comece em janeiro de 2026. As seleções convidam pelo seu desempenho.</span>
            <span className="btn btn-primario mt-1">Começar</span>
          </button>
          <button className="cartao group flex flex-col items-start gap-3 p-6 text-left shadow-[0_20px_40px_-20px_rgb(0_0_0/0.8)] transition hover:-translate-y-0.5 hover:border-linha" onClick={() => nav('/ligas')}>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ceu-suave text-ceu">
              <Icone nome="liga" className="h-[22px] w-[22px]" />
            </span>
            <span className="titulo-placar text-3xl text-giz">Jogar com amigos</span>
            <span className="text-sm leading-relaxed text-giz-2">Até 8 treinadores no mesmo mundo. Convite por link; a rodada avança pela maioria ou pelo admin.</span>
            <span className="btn btn-sec mt-1">Entrar ou criar liga</span>
          </button>
          <button className="cartao group flex flex-col items-start gap-3 p-6 text-left shadow-[0_20px_40px_-20px_rgb(0_0_0/0.8)] transition hover:-translate-y-0.5 hover:border-linha sm:col-span-2 sm:flex-row sm:items-center sm:gap-5" onClick={() => nav('/novo-atleta')}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-grama-suave text-2xl">⚽</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="titulo-placar text-3xl text-giz">Carreira de jogador</span>
                <span className="rounded-md bg-grama px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-black">Beta</span>
              </span>
              <span className="text-sm leading-relaxed text-giz-2">Crie seu jogador aos 17 anos, ganhe a confiança do técnico, brigue por posição, receba propostas e chegue à seleção.</span>
            </span>
            <span className="btn btn-sec mt-1 sm:mt-0">Criar jogador</span>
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
          {saves.length ? 'Seus jogos ficam salvos neste navegador, neste aparelho.' : 'Nenhum jogo salvo neste navegador.'} Os saves não passam sozinhos para outro navegador, aparelho ou aba anônima: baixe o backup (⤓) e use <strong className="text-giz-2">Importar save</strong> lá.
        </p>
      <div className="text-center">
        <button className="btn btn-fantasma text-sm" onClick={() => arquivo.current?.click()}>
          Importar save (.json.gz)
        </button>
        <button className="btn btn-fantasma text-sm" onClick={() => nav('/novidades')}>
          Novidades
        </button>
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

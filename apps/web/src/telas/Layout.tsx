import { useEffect, useRef, useState } from 'react';
import { SimboloLogo } from '../ui/Logo';
import { IndicadorSalvamento } from '../ui/Salvamento';
import { LinkComunidade, LinkInstagram } from '../ui/social';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useJogo } from '../store';
import { Escudo, Bandeira } from '../ui/assets';
import { dinheiro } from '../ui/format';
import { BarraAvanco } from './BarraAvanco';
import { ResultadoAguardado } from './ResultadoJogo';
import { Icone, type NomeIcone } from '../ui/icones';
import { SairCarreira } from '../ui/SairCarreira';
import { ConviteContaNoJogo } from '../ui/RankingTecnicos';
import { ANO_INICIAL, TEMPORADAS_GRATIS, useApoio } from '../liga/apoio';
import { suporteDisponivel, useSuporte } from '../liga/suporte';

interface ItemNav {
  to: string;
  nome: string;
  icone: NomeIcone;
}

const PRINCIPAIS: ItemNav[] = [
  { to: '/jogo', nome: 'Painel', icone: 'painel' },
  { to: '/elenco', nome: 'Elenco', icone: 'elenco' },
  { to: '/tatica', nome: 'Tática', icone: 'tatica' },
  { to: '/competicoes', nome: 'Tabelas', icone: 'tabelas' },
  { to: '/mercado', nome: 'Mercado', icone: 'mercado' },
];

/** Grupos da barra lateral (Figma: Painel — desktop). */
const GRUPOS: { nome: string; itens: ItemNav[] }[] = [
  { nome: 'Clube', itens: [PRINCIPAIS[0], PRINCIPAIS[1], PRINCIPAIS[2], { to: '/base', nome: 'Base', icone: 'base' }, { to: '/clube', nome: 'Clube, CT e finanças', icone: 'clube' }] },
  { nome: 'Competições', itens: [PRINCIPAIS[3], { to: '/calendario', nome: 'Calendário', icone: 'calendario' }] },
  { nome: 'Gestão', itens: [PRINCIPAIS[4], { to: '/selecao', nome: 'Seleção', icone: 'selecao' }, { to: '/carreira', nome: 'Carreira', icone: 'carreira' }, { to: '/noticias', nome: 'Jornal', icone: 'noticias' }] },
  { nome: 'Mundo', itens: [{ to: '/historico', nome: 'História do mundo', icone: 'historia' }, { to: '/editor', nome: 'Editor de elencos', icone: 'editor' }, { to: '/ajustes', nome: 'Jogo e salvamento', icone: 'salvar' }, { to: '/novidades', nome: 'Novidades', icone: 'noticias' }] },
];

const ITEM_LIGA: ItemNav = { to: '/liga', nome: 'Liga, chat e admin', icone: 'liga' };

/** Carreira de jogador (beta): o atleta não mexe em tática, mercado nem finanças do clube. */
const PRINCIPAIS_ATLETA: ItemNav[] = [
  { to: '/jogo', nome: 'Painel', icone: 'painel' },
  { to: '/atleta', nome: 'Jogador', icone: 'carreira' },
  { to: '/vida', nome: 'Vida', icone: 'clube' },
  { to: '/elenco', nome: 'Elenco', icone: 'elenco' },
  { to: '/competicoes', nome: 'Tabelas', icone: 'tabelas' },
];
const GRUPOS_ATLETA: { nome: string; itens: ItemNav[] }[] = [
  { nome: 'Carreira', itens: [PRINCIPAIS_ATLETA[0], PRINCIPAIS_ATLETA[1], PRINCIPAIS_ATLETA[2], PRINCIPAIS_ATLETA[3]] },
  { nome: 'Competições', itens: [PRINCIPAIS_ATLETA[4], { to: '/calendario', nome: 'Calendário', icone: 'calendario' }, { to: '/noticias', nome: 'Jornal', icone: 'noticias' }] },
  { nome: 'Mundo', itens: [{ to: '/historico', nome: 'História do mundo', icone: 'historia' }, { to: '/ajustes', nome: 'Jogo e salvamento', icone: 'salvar' }, { to: '/novidades', nome: 'Novidades', icone: 'noticias' }] },
];

function LinkNav({ i, onClick }: { i: ItemNav; onClick?: () => void }) {
  return (
    <NavLink
      to={i.to}
      onClick={onClick}
      className={({ isActive }) => `flex items-center gap-3 rounded-[10px] px-3 py-2.5 font-placar text-[15px] font-bold uppercase tracking-wide transition lg:py-2 ${isActive ? 'bg-neon-escuro text-white shadow-[0_0_18px_rgb(124_58_237/0.55)]' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
    >
      {({ isActive }) => (
        <>
          <span className={isActive ? 'text-canario' : 'text-white/45'}>
            <Icone nome={i.icone} />
          </span>
          {i.nome}
        </>
      )}
    </NavLink>
  );
}

export function Layout() {
  const r = useJogo((s) => s.resumo);
  const modo = useJogo((s) => s.modo);
  const foco = useJogo((s) => s.foco);
  const apoiador = useApoio((s) => s.apoiador);
  const respostas = useSuporte((s) => s.naoLidas);
  const [menu, setMenu] = useState(false);
  const faixa = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const { pathname } = useLocation();
  // o menu "Mais" fecha ao trocar de tela (inclusive pelo botão voltar) e com Esc
  useEffect(() => setMenu(false), [pathname]);
  // tela nova começa do topo (no celular a rolagem da tela anterior escondia o começo da próxima)
  useEffect(() => {
    window.scrollTo(0, 0);
    // a faixa de baixo mostra a tela atual (sem mexer na rolagem da página)
    const f = faixa.current;
    const ativo = f?.querySelector<HTMLElement>('[aria-current="page"]');
    if (f && ativo) f.scrollTo({ left: Math.max(0, ativo.offsetLeft - (f.clientWidth - ativo.clientWidth) / 2), behavior: 'smooth' });
  }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [menu]);
  // nas ligas o editor de elencos fica travado (o mundo é compartilhado)
  const atleta = !!r?.atleta;
  const principais = atleta ? PRINCIPAIS_ATLETA : PRINCIPAIS;
  const grupos = atleta ? GRUPOS_ATLETA : modo === 'liga' ? [{ nome: 'Liga', itens: [ITEM_LIGA] }, ...GRUPOS.map((g) => ({ ...g, itens: g.itens.filter((i) => i.to !== '/editor') }))] : GRUPOS;
  const secundarios = grupos.flatMap((g) => g.itens).filter((i) => !principais.includes(i));
  return (
    <div className="flex min-h-full">
      {/* barra lateral (desktop) */}
      <aside className={`sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-white/10 bg-lousa/70 px-4 py-5 backdrop-blur-md ${foco ? '' : 'lg:flex'}`} aria-label="Menu">
        <button className="mb-4 flex items-center gap-2.5 px-2 text-left" onClick={() => nav('/jogo')}>
          <SimboloLogo tamanho={38} className="drop-shadow-[0_0_14px_rgb(124_58_237/0.55)]" />
          <span className="font-placar text-[28px] font-black italic uppercase leading-none tracking-tight">
            Pranch<span className="text-neon-claro">eta</span>
          </span>
        </button>
        {(r?.clube || r?.selecao) && (
          <div className="mb-2 flex items-center gap-3 rounded-xl border border-borda bg-lousa-3 p-3">
            {r?.clube ? <Escudo id={r.clube.asset} cores={r.clube.cores} sigla={r.clube.sigla} tamanho={40} /> : r?.selecao && <Bandeira id={r.selecao.id} cores={r.selecao.cores} />}
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold">{r?.clube?.curto ?? r?.selecao?.nome}</div>
              <div className="truncate text-xs text-giz-3">{atleta ? `⚽ ${r?.atleta?.apelido} · carreira de jogador (beta)` : r?.clube && r?.selecao ? `e ${r.selecao.nome}` : modo === 'liga' ? 'Liga entre amigos' : 'Carreira solo'}</div>
            </div>
          </div>
        )}
        <nav className="flex flex-col gap-0.5">
          {grupos.map((g) => (
            <div key={g.nome} className="flex flex-col gap-0.5">
              <div className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-[0.25em] text-white/45">{g.nome}</div>
              {g.itens.map((i) => (
                <LinkNav key={i.to} i={i} />
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto space-y-0.5 pt-4">
          <Link to="/ranking" className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-semibold text-ouro transition hover:bg-lousa-3">
            🏆 Ranking de técnicos
          </Link>
          <Link to="/apoie" className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-semibold transition ${apoiador ? 'text-brilho hover:bg-lousa-3' : 'bg-neon-escuro text-white shadow-[0_0_18px_rgb(124_58_237/0.55)] hover:bg-neon'}`}>
            💜 {apoiador ? 'Você é apoiador' : 'Apoie o jogo'}
          </Link>
          {suporteDisponivel && (
            <Link to="/suporte" className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-sm text-giz-2 transition hover:bg-lousa-3 hover:text-giz">
              💬 Fale com a gente
              {respostas > 0 && <span className="num rounded-full bg-canario px-1.5 text-[11px] font-bold text-lousa">{respostas}</span>}
            </Link>
          )}
          <LinkComunidade className="w-full rounded-[10px] px-3 py-2 text-sm text-[#25d366] transition hover:bg-lousa-3" />
          <LinkInstagram className="w-full rounded-[10px] px-3 py-2 text-sm text-giz-3 transition hover:bg-lousa-3 hover:text-giz" />
          <SairCarreira className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-sm text-giz-3 transition hover:bg-lousa-3 hover:text-tijolo" rotulo="⏻  Sair da carreira" />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={`sticky top-0 z-30 border-b border-white/10 bg-lousa/85 backdrop-blur-md ${foco ? 'hidden' : ''}`}>
          <div className="mx-auto flex max-w-[1180px] items-center gap-2 px-4 py-3 sm:px-6">
            {pathname !== '/jogo' && (
              <button
                className="btn btn-sec h-11 w-11 shrink-0 p-0 text-lg"
                aria-label="Voltar"
                title="Voltar"
                onClick={() => ((window.history.state as { idx?: number } | null)?.idx ? nav(-1) : nav('/jogo'))}
              >
                ←
              </button>
            )}
            <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:hidden">
              {r?.clube && <Escudo id={r.clube.asset} cores={r.clube.cores} sigla={r.clube.sigla} tamanho={34} />}
              {!r?.clube && r?.selecao && <Bandeira id={r.selecao.id} cores={r.selecao.cores} />}
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-semibold">{r?.clube?.curto ?? r?.selecao?.nome ?? 'Sem time'}</div>
                <div className="truncate text-xs text-giz-3">
                  {r?.data}
                  {r?.clube && !atleta ? ` · ${dinheiro(r.clube.caixa)}` : ''}
                </div>
              </div>
            </div>
            <div className="hidden min-w-0 flex-1 items-center gap-2 lg:flex">
              {r?.data && (
                <Link to="/calendario" className="chip [@media(hover:hover)]:hover:border-linha">
                  {r.data}
                </Link>
              )}
              {r?.clube && !atleta && (
                <Link to="/clube" className="chip [@media(hover:hover)]:hover:border-linha">
                  Caixa {dinheiro(r.clube.caixa)}
                </Link>
              )}
              {r?.clube && !atleta && (
                <Link to="/clube" className="chip [@media(hover:hover)]:hover:border-linha" title="Verba de contratação liberada pela diretoria">
                  Verba <span className="font-semibold text-canario">{dinheiro(r.clube.verba)}</span>
                </Link>
              )}
              {modo === 'solo' && r?.ano && (
                <Link to="/apoie" className={`chip ${apoiador ? 'border-neon-claro/50 text-brilho' : r.ano >= ANO_INICIAL + TEMPORADAS_GRATIS - 1 ? 'border-ouro/60 text-ouro' : ''}`} title={apoiador ? 'Obrigado por apoiar a infraestrutura do jogo' : 'No modo grátis a carreira vai até 3 temporadas'}>
                  {apoiador ? '💜 Apoiador' : `Temporada ${Math.min(r.ano - ANO_INICIAL + 1, TEMPORADAS_GRATIS)} de ${TEMPORADAS_GRATIS} grátis`}
                </Link>
              )}
              {r?.janelaAberta && (
                <span className="chip border-transparent bg-grama-suave text-grama">
                  <span className="h-1.5 w-1.5 rounded-full bg-grama" /> Janela aberta
                </span>
              )}
            </div>
            <IndicadorSalvamento />
            <BarraAvanco />
          </div>
        </header>
        <main className={`mx-auto w-full max-w-[1180px] flex-1 px-4 sm:px-6 lg:pb-10 ${foco ? 'pb-6 pt-3' : 'pb-28 pt-5'}`}>
          <Outlet />
        </main>
        {/* convite para criar conta e entrar no ranking (fora da partida ao vivo) */}
        {!foco && <ConviteContaNoJogo />}
      </div>
      {/* barra inferior (mobile) */}
      <nav className={`fixed inset-x-0 bottom-0 z-40 border-t border-neon-claro/30 bg-lousa/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden ${foco ? 'hidden' : ''}`} aria-label="Navegação principal">
        <div className="mx-auto flex max-w-2xl items-stretch">
          {/* faixa que se arrasta com o dedo: as telas principais e as outras, todas a um toque */}
          <div ref={faixa} className="faixa-arrastavel flex min-w-0 flex-1 snap-x overflow-x-auto overscroll-x-contain" aria-label="Telas do jogo (arraste para ver mais)">
            {[...principais, ...secundarios].map((i) => (
              <NavLink key={i.to} to={i.to} className={({ isActive }) => `flex w-[4.6rem] shrink-0 snap-start flex-col items-center gap-1 pb-2 pt-2.5 text-center font-placar text-[12px] font-bold uppercase leading-tight tracking-wide ${isActive ? 'text-canario' : 'text-white/55'}`}>
                <Icone nome={i.icone} />
                <span className="w-full truncate px-0.5">{i.nome.split(',')[0].replace('História do mundo', 'História').replace('Jogo e salvamento', 'Jogo').replace('Editor de elencos', 'Editor')}</span>
              </NavLink>
            ))}
          </div>
          <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} className={`flex w-[4.2rem] shrink-0 flex-col items-center gap-1 border-l border-white/10 pb-2 pt-2.5 font-placar text-[12px] font-bold uppercase tracking-wide ${menu ? 'text-canario' : 'text-white/55'}`}>
            <span className="relative">
              <Icone nome="mais" />
              {respostas > 0 && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-canario ring-2 ring-lousa" aria-label="mensagem nova do suporte" />}
            </span>
            Mais
          </button>
        </div>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-50 bg-black/60 lg:hidden" onClick={() => setMenu(false)}>
          <div className="cartao surgir rolagem-fina absolute inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] grid max-h-[70dvh] grid-cols-1 gap-0.5 overflow-y-auto p-2" role="menu" onClick={(e) => e.stopPropagation()}>
            {secundarios.map((i) => (
              <LinkNav key={i.to} i={i} onClick={() => setMenu(false)} />
            ))}
            <Link to="/ranking" onClick={() => setMenu(false)} className="flex min-h-11 w-full items-center rounded-[10px] px-3 py-2 text-sm font-semibold text-ouro">
              🏆 Ranking de técnicos
            </Link>
            <Link to="/apoie" onClick={() => setMenu(false)} className={`flex min-h-11 w-full items-center rounded-[10px] px-3 py-2 text-sm font-semibold ${apoiador ? 'text-brilho' : 'bg-neon-escuro text-white'}`}>
              💜 {apoiador ? 'Você é apoiador' : 'Apoie o jogo'}
            </Link>
            {suporteDisponivel && (
              <Link to="/suporte" onClick={() => setMenu(false)} className="flex min-h-11 w-full items-center gap-2 rounded-[10px] px-3 py-2 text-sm text-giz-2">
                💬 Fale com a gente
                {respostas > 0 && <span className="num rounded-full bg-canario px-1.5 text-[11px] font-bold text-lousa">{respostas}</span>}
              </Link>
            )}
            <LinkComunidade className="min-h-11 w-full rounded-[10px] px-3 py-2 text-sm text-[#25d366]" />
            <LinkInstagram className="min-h-11 w-full rounded-[10px] px-3 py-2 text-sm text-giz-2" />
            <SairCarreira className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-sm text-tijolo" rotulo="⏻  Sair da carreira" onSair={() => setMenu(false)} />
          </div>
        </div>
      )}
      <ResultadoAguardado />
      <Avisos />
    </div>
  );
}

/** Avisos (toasts) — também usados nas telas fora do jogo (ligas, admin geral). */
export function Avisos() {
  const avisos = useJogo((s) => s.avisos);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-3" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`surgir pointer-events-auto max-w-md rounded-xl px-4 py-2 text-sm font-medium shadow-lg ${a.tipo === 'erro' ? 'bg-tijolo text-white' : a.tipo === 'ok' ? 'bg-grama text-black' : 'border border-linha bg-lousa-3 text-giz'}`}>
            {a.texto}
          </div>
        ))}
    </div>
  );
}

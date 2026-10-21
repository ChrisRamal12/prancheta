import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useJogo } from '../store';
import { Escudo, Bandeira } from '../ui/assets';
import { dinheiro } from '../ui/format';
import { BarraAvanco } from './BarraAvanco';

const ICONES: Record<string, string> = {
  jogo: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z',
  elenco: 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c0-4 4-6 8-6s8 2 8 6',
  tatica: 'M4 4h16v16H4zM12 4v16M4 12h16M8 8l1.5 1.5M16 15l1.5 1.5',
  competicoes: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM5 5H3v2a3 3 0 003 3M19 5h2v2a3 3 0 01-3 3',
  mercado: 'M4 7h16l-1.5 11a2 2 0 01-2 2h-9a2 2 0 01-2-2zM9 7V5a3 3 0 016 0v2',
  mais: 'M5 12h.01M12 12h.01M19 12h.01',
};

function Icone({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

const PRINCIPAIS = [
  { to: '/jogo', nome: 'Painel', icone: 'jogo' },
  { to: '/elenco', nome: 'Elenco', icone: 'elenco' },
  { to: '/tatica', nome: 'Tática', icone: 'tatica' },
  { to: '/competicoes', nome: 'Tabelas', icone: 'competicoes' },
  { to: '/mercado', nome: 'Mercado', icone: 'mercado' },
];

const SECUNDARIOS = [
  { to: '/calendario', nome: 'Calendário' },
  { to: '/base', nome: 'Base' },
  { to: '/clube', nome: 'Clube, CT e finanças' },
  { to: '/selecao', nome: 'Seleção' },
  { to: '/carreira', nome: 'Carreira' },
  { to: '/noticias', nome: 'Notícias' },
  { to: '/historico', nome: 'História do mundo' },
  { to: '/editor', nome: 'Editor de elencos' },
  { to: '/ajustes', nome: 'Jogo e salvamento' },
];

export function Layout() {
  const r = useJogo((s) => s.resumo);
  const modo = useJogo((s) => s.modo);
  const avisos = useJogo((s) => s.avisos);
  const [menu, setMenu] = useState(false);
  const nav = useNavigate();
  const secundarios = modo === 'liga' ? [{ to: '/liga', nome: 'Liga, chat e admin' }, ...SECUNDARIOS] : SECUNDARIOS;
  return (
    <div className="mx-auto flex min-h-full max-w-7xl">
      {/* barra lateral (desktop) */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-1 overflow-y-auto border-r border-white/5 p-3 lg:flex">
        <button className="mb-3 flex items-center gap-2 px-2 text-left" onClick={() => nav('/jogo')}>
          <img src="/favicon.svg" className="h-8 w-8" alt="" />
          <span className="titulo-placar text-2xl text-canario">Prancheta</span>
        </button>
        {[...PRINCIPAIS, ...secundarios].map((i) => (
          <NavLink key={i.to} to={i.to} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-lousa-3 text-canario' : 'text-giz-2 hover:bg-lousa-2'}`}>
            {i.nome}
          </NavLink>
        ))}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-white/5 bg-lousa/90 backdrop-blur">
          <div className="flex items-center gap-2 px-3 py-2 sm:px-4">
            {r?.clube && <Escudo id={r.clube.asset} cores={r.clube.cores} sigla={r.clube.sigla} tamanho={30} />}
            {!r?.clube && r?.selecao && <Bandeira id={r.selecao.id} cores={r.selecao.cores} />}
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-semibold">{r?.clube?.curto ?? r?.selecao?.nome ?? 'Sem time'}</div>
              <div className="truncate text-xs text-giz-3">
                {r?.data} · {r?.clube ? dinheiro(r.clube.caixa) : ''} {r?.janelaAberta ? '· janela aberta' : ''}
              </div>
            </div>
            <BarraAvanco />
          </div>
        </header>
        <main className="flex-1 px-3 pb-24 pt-3 sm:px-4 lg:pb-6">
          <Outlet />
        </main>
      </div>
      {/* barra inferior (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-lousa-2/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Navegação principal">
        <div className="mx-auto grid max-w-lg grid-cols-6">
          {PRINCIPAIS.map((i) => (
            <NavLink key={i.to} to={i.to} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold ${isActive ? 'text-canario' : 'text-giz-3'}`}>
              <Icone d={ICONES[i.icone]} />
              {i.nome}
            </NavLink>
          ))}
          <button onClick={() => setMenu(true)} className="flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold text-giz-3">
            <Icone d={ICONES.mais} />
            Mais
          </button>
        </div>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-50 bg-black/60 lg:hidden" onClick={() => setMenu(false)}>
          <div className="cartao surgir absolute inset-x-2 bottom-20 p-2" onClick={(e) => e.stopPropagation()}>
            {secundarios.map((i) => (
              <NavLink key={i.to} to={i.to} onClick={() => setMenu(false)} className="block rounded-lg px-3 py-3 text-sm font-medium text-giz hover:bg-lousa-3">
                {i.nome}
              </NavLink>
            ))}
          </div>
        </div>
      )}
      <div className="pointer-events-none fixed inset-x-0 top-14 z-[60] flex flex-col items-center gap-2 px-3" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`surgir pointer-events-auto max-w-md rounded-xl px-4 py-2 text-sm font-medium shadow-lg ${a.tipo === 'erro' ? 'bg-tijolo text-white' : a.tipo === 'ok' ? 'bg-grama text-black' : 'bg-lousa-4 text-giz'}`}>
            {a.texto}
          </div>
        ))}
      </div>
    </div>
  );
}

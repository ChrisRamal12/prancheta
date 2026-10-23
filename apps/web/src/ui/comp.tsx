import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COR_POS } from './format';

function lerRecolhido(chave: string, padrao: boolean): boolean {
  try {
    const v = localStorage.getItem('prancheta:recolhido:' + chave);
    return v === null ? padrao : v === '1';
  } catch {
    return padrao;
  }
}

/**
 * Cartão padrão. Com `recolhivel` (chave única), o título vira um botão que minimiza o conteúdo;
 * a escolha fica lembrada neste navegador. `fechado` define o estado inicial.
 */
export function Cartao({ titulo, acao, children, className = '', recolhivel, fechado = false }: { titulo?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string; recolhivel?: string; fechado?: boolean }) {
  const [recolhido, setRecolhido] = useState(() => (recolhivel ? lerRecolhido(recolhivel, fechado) : false));
  const alternar = () => {
    const v = !recolhido;
    setRecolhido(v);
    try {
      localStorage.setItem('prancheta:recolhido:' + recolhivel, v ? '1' : '0');
    } catch {
      /* armazenamento indisponível */
    }
  };
  return (
    <section className={`cartao p-4 sm:p-5 ${className}`}>
      {(titulo || acao) && (
        <header className={`flex items-center justify-between gap-2 ${recolhido ? '' : 'mb-3'}`}>
          {titulo &&
            (recolhivel ? (
              <button className="flex min-w-0 items-center gap-2 text-left" onClick={alternar} aria-expanded={!recolhido}>
                <h2 className="titulo-placar titulo-cartao text-xl text-giz">{titulo}</h2>
                <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 text-giz-3 transition-transform ${recolhido ? '-rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            ) : (
              <h2 className="titulo-placar titulo-cartao text-xl text-giz">{titulo}</h2>
            ))}
          {!recolhido && acao}
        </header>
      )}
      {!recolhido && children}
    </section>
  );
}

export function PosBadge({ pos }: { pos: string }) {
  return (
    <span className="num inline-flex min-w-9 justify-center rounded px-1 py-0.5 text-[11px] font-bold" style={{ background: COR_POS[pos] + '26', color: COR_POS[pos], border: `1px solid ${COR_POS[pos]}55` }}>
      {pos}
    </span>
  );
}

/** Selo de overall (Figma "Selo OVR"): ≥80 canário sólido, 72–79 verde, 62–71 neutro, abaixo apagado. */
export function Ovr({ v, grande = false }: { v: number; grande?: boolean }) {
  const faixa = v >= 80 ? 'bg-canario text-[#1a1600]' : v >= 72 ? 'bg-grama-suave text-grama' : v >= 62 ? 'bg-lousa-4 text-giz' : 'bg-fundo-inset text-giz-3';
  return (
    <span className={`num inline-flex items-center justify-center rounded-lg font-bold ${faixa} ${grande ? 'h-12 w-12 text-2xl' : 'h-7 w-10 text-lg'}`} title={`Overall ${v}`}>
      {v}
    </span>
  );
}

export function Barra({ v, max = 100, cor, alto = false }: { v: number; max?: number; cor?: string; alto?: boolean }) {
  const p = Math.max(0, Math.min(100, (v / max) * 100));
  const c = cor ?? (p >= 75 ? '#2bd576' : p >= 50 ? '#ffd400' : p >= 30 ? '#ffb37a' : '#ff5a47');
  return (
    <div className={`w-full overflow-hidden rounded-full bg-fundo-inset ${alto ? 'h-2.5' : 'h-1.5'}`} role="meter" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max}>
      <div className="h-full rounded-full transition-all" style={{ width: `${p}%`, background: c }} />
    </div>
  );
}

export function Abas<T extends string>({ abas, atual, onChange }: { abas: { id: T; nome: string; badge?: number }[]; atual: T; onChange: (t: T) => void }) {
  return (
    <div className="rolagem-fina -mx-1 mb-3 flex gap-1 overflow-x-auto px-1 [mask-image:linear-gradient(90deg,#000_calc(100%-24px),transparent)] sm:[mask-image:none]" role="tablist">
      {abas.map((a) => (
        <button
          key={a.id}
          role="tab"
          aria-selected={a.id === atual}
          onClick={() => onChange(a.id)}
          className={`relative shrink-0 rounded-full px-4 py-1.5 text-sm pointer-coarse:min-h-10 font-semibold transition ${a.id === atual ? 'bg-canario text-[#1a1600]' : 'border border-borda bg-lousa-2 text-giz-2 hover:bg-lousa-3 hover:text-giz'}`}
        >
          {a.nome}
          {!!a.badge && <span className="ml-1.5 rounded-full bg-tijolo px-1.5 text-[10px] text-white">{a.badge}</span>}
        </button>
      ))}
    </div>
  );
}

export function Modal({ aberto, onFechar, titulo, children, largo = false }: { aberto: boolean; onFechar: () => void; titulo?: ReactNode; children: ReactNode; largo?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', esc);
    ref.current?.focus();
    // trava a rolagem da página por trás enquanto a janela está aberta
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', esc);
      document.body.style.overflow = antes;
    };
  }, [aberto, onFechar]);
  if (!aberto) return null;
  // portal no body: aberto de dentro do cabeçalho (backdrop-blur), o "fixed" ficaria preso a ele
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onFechar}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className={`cartao surgir max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-b-none p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] outline-none sm:rounded-b-[14px] sm:pb-4 ${largo ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="titulo-placar text-xl">{titulo}</h2>
          <button className="btn btn-fantasma min-w-11 px-2 py-1" onClick={onFechar} aria-label="Fechar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 p-8 text-giz-2">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-canario border-t-transparent" />
      {texto}
    </div>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="p-4 text-center text-sm text-giz-3">{children}</p>;
}

export function Seletor<T extends string | number>({ valor, opcoes, onChange, rotulo }: { valor: T; opcoes: { v: T; nome: string }[]; onChange: (v: T) => void; rotulo?: string }) {
  // grupo (não <label>): um label em volta dos botões dava ao primeiro botão o nome do grupo inteiro
  return (
    <div className="block" role="group" aria-label={rotulo}>
      {rotulo && <span className="etiqueta mb-1 block">{rotulo}</span>}
      <div className="flex flex-wrap gap-1">
        {opcoes.map((o) => (
          <button key={String(o.v)} onClick={() => onChange(o.v)} aria-pressed={o.v === valor} className={`rounded-lg px-2.5 py-1.5 text-sm font-semibold pointer-coarse:min-h-10 pointer-coarse:px-3 ${o.v === valor ? 'bg-canario text-black' : 'bg-lousa-3 text-giz-2 hover:bg-lousa-4'}`}>
            {o.nome}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Stat({ rotulo, valor, sub }: { rotulo: string; valor: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl bg-lousa-3/60 px-3 py-2">
      <div className="etiqueta">{rotulo}</div>
      <div className="num text-xl font-bold text-giz">{valor}</div>
      {sub && <div className="text-xs text-giz-3">{sub}</div>}
    </div>
  );
}

export function useDebounce<T>(v: T, ms = 250): T {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

export function Confirmar({ aberto, texto, onSim, onNao, perigo = false }: { aberto: boolean; texto: ReactNode; onSim: () => void; onNao: () => void; perigo?: boolean }) {
  return (
    <Modal aberto={aberto} onFechar={onNao} titulo="Confirmar">
      <div className="mb-4 text-giz-2">{texto}</div>
      <div className="flex justify-end gap-2">
        <button className="btn btn-sec" onClick={onNao}>
          Cancelar
        </button>
        <button className={`btn ${perigo ? 'btn-perigo' : 'btn-primario'}`} onClick={onSim}>
          Confirmar
        </button>
      </div>
    </Modal>
  );
}

/** Marcador de referência numa régua (ex.: valor estimado, pedida). */
export interface MarcaRegua {
  v: number;
  rotulo: string;
  cor?: string;
}

/**
 * Régua de valor (slider) com marcadores de referência e botões −/+ para ajuste fino.
 * Substitui campos digitáveis em negociações.
 */
export function Regua({ rotulo, valor, onChange, min, max, passo, formatar = (v) => String(v), marcas = [], dica }: { rotulo: string; valor: number; onChange: (v: number) => void; min: number; max: number; passo: number; formatar?: (v: number) => string; marcas?: MarcaRegua[]; dica?: ReactNode }) {
  const lim = (v: number) => Math.max(min, Math.min(max, Math.round(v / passo) * passo));
  const pct = (v: number) => (max > min ? ((v - min) / (max - min)) * 100 : 0);
  return (
    <div className="rounded-xl border border-borda bg-lousa-3 p-3">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="etiqueta">{rotulo}</span>
        <span className="num text-2xl font-bold leading-none text-giz">{formatar(valor)}</span>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-sec h-11 w-11 shrink-0 p-0 text-lg" onClick={() => onChange(lim(valor - passo))} aria-label={`Diminuir ${rotulo}`}>
          −
        </button>
        <div className="relative min-w-0 flex-1 pb-5 pt-2">
          <input
            type="range"
            className="regua w-full"
            min={min}
            max={max}
            step={passo}
            value={valor}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-label={rotulo}
            style={{ ['--pct' as string]: `${pct(valor)}%` }}
          />
          {marcas
            .filter((m) => m.v >= min && m.v <= max)
            .map((m) => (
              <button
                type="button"
                key={m.rotulo}
                onClick={() => onChange(lim(m.v))}
                className="absolute top-[30px] -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold leading-none"
                style={{ left: `${pct(m.v)}%`, color: m.cor ?? 'var(--color-giz-3)' }}
                title={`${m.rotulo}: ${formatar(m.v)}`}
              >
                <span className="mx-auto mb-0.5 block h-2 w-0.5 rounded" style={{ background: m.cor ?? 'var(--color-giz-3)' }} />
                {m.rotulo}
              </button>
            ))}
        </div>
        <button type="button" className="btn btn-sec h-11 w-11 shrink-0 p-0 text-lg" onClick={() => onChange(lim(valor + passo))} aria-label={`Aumentar ${rotulo}`}>
          +
        </button>
      </div>
      {dica && <div className="mt-1 text-xs text-giz-3">{dica}</div>}
    </div>
  );
}

/** Passo redondo para réguas de dinheiro (≈1/100 da escala). */
export function passoDinheiro(max: number): number {
  const bruto = Math.max(1000, max / 100);
  const ordem = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 5, 10].map((m) => m * ordem).find((p) => p >= bruto) ?? ordem * 10;
}

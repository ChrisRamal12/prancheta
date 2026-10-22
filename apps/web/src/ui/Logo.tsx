/**
 * Logo do Prancheta (Figma: Fundamentos → Logo → "Logo/Símbolo"): prancheta de técnico com o pregador canário,
 * meio campo e uma jogada desenhada (X → O). O mesmo desenho gera o favicon e os ícones do app
 * (`npm run icones`, scripts/gerar-icones.ts) — o desenho em texto fica em logo-svg.ts.
 */
/** Símbolo da marca (só o desenho, sem o nome). */
export function SimboloLogo({ tamanho = 32, className = '' }: { tamanho?: number; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" width={tamanho} height={tamanho} fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="16" y="14" width="88" height="100" rx="16" fill="#0f2a1c" />
      <rect x="16" y="14" width="88" height="100" rx="16" stroke="#1d6b3a" strokeWidth="3" />
      <rect x="29" y="33" width="62" height="68" rx="5" stroke="#f4f1e8" strokeWidth="3.5" />
      <path d="M29 67H91" stroke="#f4f1e8" strokeWidth="3.5" />
      <circle cx="60" cy="67" r="10" stroke="#f4f1e8" strokeWidth="3.5" />
      <path d="M38 82L48 92M48 82L38 92" stroke="#ffd400" strokeWidth="5" strokeLinecap="round" />
      <circle cx="76" cy="46" r="6.5" stroke="#f4f1e8" strokeWidth="4" />
      <path d="M48 80C52 62 60 56 68 52" stroke="#ffd400" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M60 49L69.5 51.5L66 60" stroke="#ffd400" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="40" y="4" width="40" height="20" rx="7" fill="#ffd400" />
      <circle cx="60" cy="12" r="3.5" fill="#0f2a1c" />
    </svg>
  );
}

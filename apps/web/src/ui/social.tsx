/** Perfil oficial do jogo no Instagram. */
export const INSTAGRAM = { usuario: 'fcprancheta', url: 'https://www.instagram.com/fcprancheta' };

/** Ícone do Instagram (contorno). */
export function IconeInstagram({ tamanho = 18 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** Link "@fcprancheta" que abre o Instagram numa aba nova. */
export function LinkInstagram({ className = '' }: { className?: string }) {
  return (
    <a href={INSTAGRAM.url} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-2 ${className}`} aria-label={`Instagram do Prancheta: @${INSTAGRAM.usuario}`}>
      <IconeInstagram />
      <span>@{INSTAGRAM.usuario}</span>
    </a>
  );
}

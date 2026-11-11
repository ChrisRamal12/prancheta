import { useState } from 'react';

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

/** Comunidade oficial no WhatsApp (link de convite, sem parâmetros de rastreamento). */
export const COMUNIDADE = { nome: 'Comunidade Prancheta', url: 'https://chat.whatsapp.com/IqiEXeeko0a6TNT3NuLADe' };

/** Ícone do WhatsApp (contorno). */
export function IconeWhatsApp({ tamanho = 18 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 20.5l1.3-4.1A8.5 8.5 0 1 1 8 19.6z" />
      <path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1.2-1.6-2.2-1-1 .9a5 5 0 0 1-2.8-2.8l.9-1-1-2.2z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Link curto para a comunidade no WhatsApp (menus e rodapés). */
export function LinkComunidade({ className = '' }: { className?: string }) {
  return (
    <a href={COMUNIDADE.url} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-2 ${className}`} aria-label="Entrar na comunidade do Prancheta no WhatsApp">
      <IconeWhatsApp />
      <span>Comunidade no WhatsApp</span>
    </a>
  );
}

const CHAVE_CONVITE = 'prancheta:convite-comunidade-fechado';

/**
 * Convite para a comunidade no WhatsApp. `destaque` = cartão grande (tela inicial);
 * sem ele, faixa discreta que a pessoa pode fechar (painéis).
 */
export function ConviteComunidade({ destaque = false, texto }: { destaque?: boolean; texto?: string }) {
  const [fechado, setFechado] = useState(() => {
    if (destaque) return false;
    try {
      return localStorage.getItem(CHAVE_CONVITE) === '1';
    } catch {
      return false;
    }
  });
  if (fechado) return null;
  const corpo = texto ?? 'Ache gente para a sua liga, troque dicas de tática, mostre seus títulos e fique sabendo das novidades antes de todo mundo.';
  if (destaque)
    return (
      <a href={COMUNIDADE.url} target="_blank" rel="noopener noreferrer" className="cartao flex w-full max-w-3xl flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 border-[#25d366]/50 p-4 sm:p-5 text-left transition hover:-translate-y-0.5 hover:border-[#25d366]">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-[#25d366] text-white shadow-[0_0_16px_rgba(37,211,102,0.35)]">
            <IconeWhatsApp tamanho={24} />
          </span>
          <div className="min-w-0 flex-1">
            <span className="titulo-placar block text-xl sm:text-2xl text-giz">Comunidade no WhatsApp</span>
            <span className="block text-xs sm:text-sm text-giz-2">{corpo}</span>
          </div>
        </div>
        <span className="btn w-full sm:w-auto shrink-0 bg-[#25d366] font-bold text-black text-sm py-2 sm:py-2.5">
          Entrar no grupo →
        </span>
      </a>
    );
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#25d366]/40 bg-[#25d366]/10 px-4 py-3 text-sm">
      <span className="text-[#25d366]">
        <IconeWhatsApp tamanho={22} />
      </span>
      <span className="min-w-0 flex-1 text-giz-2">
        <b className="text-giz">Comunidade no WhatsApp:</b> {corpo}
      </span>
      <a href={COMUNIDADE.url} target="_blank" rel="noopener noreferrer" className="btn shrink-0 bg-[#25d366] px-3 py-1.5 text-sm font-bold text-black">
        Entrar
      </a>
      <button
        className="btn btn-fantasma shrink-0 px-2 text-giz-3"
        aria-label="Fechar o convite da comunidade"
        onClick={() => {
          setFechado(true);
          try {
            localStorage.setItem(CHAVE_CONVITE, '1');
          } catch {
            /* sem armazenamento */
          }
        }}
      >
        ✕
      </button>
    </div>
  );
}

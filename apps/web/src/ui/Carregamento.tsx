import { useEffect, useState } from 'react';
import { useJogo } from '../store';

const DICAS = [
  'Toque num jogador na Tática para ver os substitutos da mesma posição.',
  'Grave formações diferentes para clássicos, Copa e jogos fora de casa.',
  'As seleções observam o seu trabalho: aproveitamento e títulos rendem convites.',
  'Jogador pendurado? Na partida ao vivo ele aparece marcado nas substituições.',
  'Em Tabelas você vê sua posição em todas as competições de uma vez.',
  'Jovens evoluem mais com minutos em campo e um CT de nível alto.',
  'Mentalidade ofensiva cria chances, mas deixa espaço nas costas da defesa.',
];

/** Tela de carregamento sobreposta enquanto o motor simula (avanço de dias, rodadas da liga, abertura do mundo). */
export function Carregamento() {
  const ocupado = useJogo((s) => (s.ocupadoTela ? s.ocupado : null));
  const [dica, setDica] = useState(0);
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    if (!ocupado) {
      setVisivel(false);
      return;
    }
    // evita piscar em operações muito rápidas
    const t = setTimeout(() => setVisivel(true), 150);
    setDica(Math.floor(Math.random() * DICAS.length));
    const i = setInterval(() => setDica((d) => (d + 1) % DICAS.length), 4000);
    return () => {
      clearTimeout(t);
      clearInterval(i);
    };
  }, [ocupado]);
  if (!ocupado || !visivel) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" role="status" aria-live="polite">
      <div className="cartao surgir w-full max-w-sm overflow-hidden p-0 text-center">
        <div className="relative h-28 overflow-hidden bg-[repeating-linear-gradient(90deg,#1d6e40_0_12.5%,#1a6339_12.5%_25%)]">
          <svg viewBox="0 0 320 112" className="absolute inset-0 h-full w-full" fill="none" stroke="rgba(232,242,234,.55)" strokeWidth="1.5" aria-hidden>
            <rect x="4" y="4" width="312" height="104" rx="2" />
            <path d="M160 4v104" />
            <circle cx="160" cy="56" r="22" />
            <rect x="4" y="30" width="34" height="52" />
            <rect x="282" y="30" width="34" height="52" />
          </svg>
          <span className="bola-carregando absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,.5)]" />
        </div>
        <div className="space-y-2 p-5">
          <div className="titulo-placar text-2xl text-giz">{ocupado}</div>
          <div className="mx-auto h-1 w-40 overflow-hidden rounded-full bg-fundo-inset">
            <div className="barra-carregando h-full w-1/3 rounded-full bg-canario" />
          </div>
          <p className="min-h-10 text-sm text-giz-2">{DICAS[dica]}</p>
        </div>
      </div>
    </div>
  );
}

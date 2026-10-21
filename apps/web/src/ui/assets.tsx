import { useEffect, useState } from 'react';
import { escudoSVG, rostoSVG, svgDataUri, corTexto } from '@prancheta/data';

interface Manifest {
  clubes: Record<string, string>;
  jogadores: Record<string, string>;
}

let manifest: Manifest | null = null;
let carregando: Promise<Manifest> | null = null;

/** Manifesto de imagens reais (opcional, gerado por `npm run assets:local`). */
function carregarManifest(): Promise<Manifest> {
  if (manifest) return Promise.resolve(manifest);
  carregando ??= fetch('/assets-local/manifest.json')
    .then((r) => (r.ok ? r.json() : { clubes: {}, jogadores: {} }))
    .catch(() => ({ clubes: {}, jogadores: {} }))
    .then((m: Manifest) => (manifest = m));
  return carregando;
}

function useManifest(): Manifest | null {
  const [m, setM] = useState<Manifest | null>(manifest);
  useEffect(() => {
    if (!m) void carregarManifest().then(setM);
  }, [m]);
  return m;
}

const cacheEscudo = new Map<string, string>();

export function Escudo({ id, cores, sigla, tamanho = 32, className = '' }: { id: string; cores: string[]; sigla: string; tamanho?: number; className?: string }) {
  const m = useManifest();
  const real = m?.clubes[id];
  const [falhou, setFalhou] = useState(false);
  let src: string;
  if (real && !falhou) src = '/assets-local/' + real;
  else {
    const k = id + cores.join('') + sigla;
    src = cacheEscudo.get(k) ?? svgDataUri(escudoSVG(id, cores, sigla));
    cacheEscudo.set(k, src);
  }
  return <img src={src} alt="" width={tamanho} height={tamanho} className={`shrink-0 object-contain ${className}`} style={{ width: tamanho, height: tamanho }} onError={() => setFalhou(true)} loading="lazy" />;
}

export function Rosto({ id, cores = ['#1d6b3a', '#ffffff'], nac = 'BRA', tamanho = 40, className = '' }: { id: string; cores?: string[]; nac?: string; tamanho?: number; className?: string }) {
  const m = useManifest();
  const real = m?.jogadores[id];
  const [falhou, setFalhou] = useState(false);
  const src = real && !falhou ? '/assets-local/' + real : svgDataUri(rostoSVG(id, cores[0], cores[1] ?? '#ffffff', nac));
  return <img src={src} alt="" width={tamanho} height={tamanho} className={`shrink-0 rounded-full object-cover ${className}`} style={{ width: tamanho, height: tamanho }} onError={() => setFalhou(true)} loading="lazy" />;
}

export function Bandeira({ cores, id, tamanho = 22 }: { cores: [string, string]; id: string; tamanho?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[3px] text-[9px] font-bold leading-none"
      style={{ width: tamanho * 1.45, height: tamanho, background: `linear-gradient(180deg, ${cores[0]} 62%, ${cores[1]} 62%)`, color: corTexto(cores[0]), fontFamily: 'var(--font-placar)' }}
      title={id}
    >
      {id}
    </span>
  );
}

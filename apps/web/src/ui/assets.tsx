import { useEffect, useState } from 'react';
// só o desenho procedural (sem os schemas do zod, que pesariam no pacote principal)
import { escudoSVG, rostoSVG, svgDataUri, corTexto } from '@prancheta/data/assets';

interface Manifest {
  clubes: Record<string, string>;
  jogadores: Record<string, string>;
}

let manifest: Manifest | null = null;
let carregando: Promise<Manifest> | null = null;

/**
 * Imagens reais, em ordem de preferência:
 *  1. locais (`npm run assets:local`, pasta ignorada pelo git) — caminhos relativos a /assets-local/;
 *  2. remotas do Wikimedia (packages/data/seeds/assets-remotos.json, só URLs) — carregadas pelo navegador.
 * Sem nenhuma das duas, os componentes desenham escudo/rosto procedurais.
 */
function carregarManifest(): Promise<Manifest> {
  if (manifest) return Promise.resolve(manifest);
  const vazio: Manifest = { clubes: {}, jogadores: {} };
  const local = fetch('/assets-local/manifest.json')
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : vazio))
    .catch(() => vazio);
  const remoto = import('@prancheta/data/seeds/assets-remotos.json')
    .then((m) => {
      const r = m.default as { clubes: Record<string, string>; jogadores: Record<string, string> };
      // t:/u: = miniaturas do Wikimedia · a:<id> = foto da API-Football (scripts/import/fotos-apifootball.ts)
      // e:<id> = escudo da API-Football (scripts/import/escudos-apifootball.ts)
      // as da API passam pelo próprio domínio do jogo (/img/af → media.api-sports.io, vercel.json e vite.config.ts):
      // redes cujo DNS não resolve media.api-sports.io continuam vendo as imagens
      const host = (v: string) =>
        v.startsWith('t:') ? 'https://thumb.wikimedia.org/wikipedia/' + v.slice(2) : v.startsWith('u:') ? 'https://upload.wikimedia.org/wikipedia/' + v.slice(2) : v.startsWith('a:') ? `/img/af/players/${v.slice(2)}.png` : v.startsWith('e:') ? `/img/af/teams/${v.slice(2)}.png` : v;
      // várias fontes separadas por "|" (ex.: API-Football e Wikimedia): o rosto tenta na ordem
      const abs = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.split('|').map(host).join('|')]));
      return { clubes: abs(r.clubes), jogadores: abs(r.jogadores) };
    })
    .catch(() => vazio);
  carregando ??= Promise.all([local, remoto]).then(([l, r]) => {
    const pref = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, '/assets-local/' + v]));
    manifest = { clubes: { ...r.clubes, ...pref(l.clubes) }, jogadores: { ...r.jogadores, ...pref(l.jogadores) } };
    return manifest;
  });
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
  // várias fontes separadas por "|" (API-Football, Wikimedia): tenta na ordem; guarda as URLs que falharam
  // (e não um booleano) para não herdar a falha quando o mesmo componente recebe outro id
  const [falhas, setFalhas] = useState<string[]>([]);
  const real = (m?.clubes[id] ?? '').split('|').find((u) => u && !falhas.includes(u));
  let src: string;
  if (real) src = real;
  else {
    const k = id + cores.join('') + sigla;
    src = cacheEscudo.get(k) ?? svgDataUri(escudoSVG(id, cores, sigla));
    cacheEscudo.set(k, src);
  }
  return <img src={src} alt="" width={tamanho} height={tamanho} referrerPolicy="no-referrer" className={`shrink-0 object-contain ${className}`} style={{ width: tamanho, height: tamanho }} onError={() => real && setFalhas((f) => [...f, real])} loading="lazy" />;
}

export function Rosto({ id, cores = ['#1d6b3a', '#ffffff'], nac = 'BRA', tamanho = 40, className = '' }: { id: string; cores?: string[]; nac?: string; tamanho?: number; className?: string }) {
  const m = useManifest();
  // URLs que falharam (guardadas por URL para não herdar falhas quando o componente recebe outro id)
  const [falhas, setFalhas] = useState<string[]>([]);
  const real = (m?.jogadores[id] ?? '').split('|').find((u) => u && !falhas.includes(u));
  const foto = !!real;
  const src = foto ? real : svgDataUri(rostoSVG(id, cores[0], cores[1] ?? '#ffffff', nac));
  return (
    <img
      src={src}
      alt=""
      width={tamanho}
      height={tamanho}
      referrerPolicy="no-referrer"
      className={`shrink-0 rounded-full object-cover ${foto ? 'bg-lousa-4 object-[50%_20%]' : ''} ${className}`}
      style={{ width: tamanho, height: tamanho }}
      onError={() => real && setFalhas((f) => [...f, real])}
      loading="lazy"
    />
  );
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

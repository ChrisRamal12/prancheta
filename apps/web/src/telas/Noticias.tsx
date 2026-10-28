import { useState } from 'react';
import { useView } from '../ui/hooks';
import { Abas, Carregando, Vazio } from '../ui/comp';
import { Escudo, Rosto } from '../ui/assets';

const ICONE: Record<string, string> = { resultado: '⚽', mercado: '💼', lesao: '✚', carreira: '📋', selecao: '🌎', titulo: '🏆', torcida: '📣', diretoria: '🏛', base: '🌱', geral: '📰', imprensa: '🎙', polemica: '🌶️' };
const EDITORIA: Record<string, string> = { resultado: 'Resultado', mercado: 'Mercado', lesao: 'Departamento médico', carreira: 'Carreira', selecao: 'Seleções', titulo: 'Taça', torcida: 'Arquibancada', diretoria: 'Bastidores', base: 'Base', geral: 'Geral', imprensa: 'Coletiva', polemica: 'Resenha' };

type Aba = 'minhas' | 'polemicas' | 'todas';

/** Gradiente de fundo da imagem quando a notícia não tem foto: uma cor por editoria. */
const FUNDO: Record<string, string> = {
  resultado: 'from-emerald-700/70 to-emerald-950',
  mercado: 'from-sky-700/70 to-slate-950',
  lesao: 'from-rose-700/70 to-rose-950',
  titulo: 'from-amber-500/70 to-amber-950',
  polemica: 'from-orange-600/70 to-fuchsia-950',
  torcida: 'from-violet-600/70 to-violet-950',
  imprensa: 'from-indigo-600/70 to-indigo-950',
};

interface ItemNoticia {
  tipo: string;
  foto?: { id: string; nac: string } | null;
  clube?: { asset: string; cores: (string | undefined)[]; sigla: string; curto: string } | null;
}

/** Imagem da notícia: foto do jogador em destaque com o escudo do clube, ou só o escudo, ou a ilustração da editoria. */
function ImagemNoticia({ n, grande = false }: { n: ItemNoticia; grande?: boolean }) {
  const cor = n.clube?.cores?.[0] ?? '#4c1d95';
  const altura = grande ? 'h-44 sm:h-56' : 'h-24 w-24 sm:h-28 sm:w-28';
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl bg-gradient-to-br ${FUNDO[n.tipo] ?? 'from-violet-700/70 to-slate-950'} ${altura} ${grande ? 'w-full' : ''}`}
      style={n.clube ? { backgroundImage: `linear-gradient(135deg, ${cor}cc, #0b0614 85%)` } : undefined}
      role="img"
      aria-label={n.clube ? `Imagem: ${n.clube.curto}` : 'Imagem da notícia'}
    >
      {n.clube && <Escudo id={n.clube.asset} cores={n.clube.cores.filter((c): c is string => !!c)} sigla={n.clube.sigla} tamanho={grande ? 150 : 64} className={`absolute ${n.foto ? 'bottom-1 right-1 opacity-90' : 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2'}`} />}
      {n.foto && <Rosto id={n.foto.id} nac={n.foto.nac} tamanho={grande ? 160 : 72} className="absolute left-2 top-1/2 -translate-y-1/2 border-2 border-white/70 shadow-xl" />}
      {!n.clube && !n.foto && (
        <span className="absolute inset-0 grid place-items-center text-5xl opacity-90" aria-hidden>
          {ICONE[n.tipo] ?? '📰'}
        </span>
      )}
      <span className="absolute left-1.5 top-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/90" aria-hidden>
        {ICONE[n.tipo] ?? '📰'} {EDITORIA[n.tipo] ?? 'Geral'}
      </span>
    </div>
  );
}

/** Jornal da Prancheta: manchete do dia, editorias e a resenha (polêmicas e fofocas, com humor). */
export default function Noticias() {
  const [aba, setAba] = useState<Aba>('minhas');
  const { dados } = useView('noticias', { todas: aba === 'todas', polemicas: aba === 'polemicas', limite: 250 });
  if (!dados) return <Carregando />;
  const [manchete, ...resto] = dados;
  return (
    <div className="space-y-4">
      <header className="cartao p-4 text-center sm:p-5">
        <p className="etiqueta">Edição de hoje · {manchete?.data ?? ''}</p>
        <h1 className="font-placar text-5xl font-black italic uppercase leading-none tracking-tight sm:text-6xl">
          Jornal da <span className="text-neon-claro">Prancheta</span>
        </h1>
        <p className="mt-1 text-xs text-giz-3">Resultados, bastidores e a resenha do futebol. As polêmicas são ficção do jogo.</p>
      </header>
      <Abas
        abas={[
          { id: 'minhas', nome: 'Para mim' },
          { id: 'polemicas', nome: '🌶️ Resenha e polêmicas' },
          { id: 'todas', nome: 'Todo o mundo' },
        ]}
        atual={aba}
        onChange={setAba}
      />
      {!manchete && <Vazio>{aba === 'polemicas' ? 'Nenhuma polêmica ainda. O vestiário está calmo… por enquanto.' : 'Nenhuma notícia.'}</Vazio>}
      {manchete && (
        <article className={`cartao p-5 ${manchete.tipo === 'polemica' ? 'border-ouro/50' : 'cartao-neon'}`} aria-label="Manchete">
          <ImagemNoticia n={manchete} grande />
          <p className="etiqueta mt-3">
            {ICONE[manchete.tipo] ?? '📰'} {EDITORIA[manchete.tipo] ?? 'Geral'} · {manchete.data}
          </p>
          <h2 className="titulo-placar mt-1 text-3xl leading-tight sm:text-4xl">{manchete.titulo}</h2>
          <p className="mt-2 text-giz-2">{manchete.texto}</p>
        </article>
      )}
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {resto.map((n) => (
          <li key={n.id} className={`cartao flex gap-3 p-3 ${n.tipo === 'polemica' ? 'border-ouro/30' : ''}`}>
            <ImagemNoticia n={n} />
            <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-giz-3">
              {ICONE[n.tipo] ?? '📰'} {EDITORIA[n.tipo] ?? 'Geral'} · {n.data}
            </p>
            <h3 className={`mt-0.5 font-semibold leading-snug ${n.minha ? 'text-giz' : 'text-giz-2'}`}>{n.titulo}</h3>
            <p className="mt-1 text-sm text-giz-3">{n.texto}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

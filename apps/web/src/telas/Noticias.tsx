import { useState } from 'react';
import { useView } from '../ui/hooks';
import { Abas, Carregando, Vazio } from '../ui/comp';

const ICONE: Record<string, string> = { resultado: '⚽', mercado: '💼', lesao: '✚', carreira: '📋', selecao: '🌎', titulo: '🏆', torcida: '📣', diretoria: '🏛', base: '🌱', geral: '📰', imprensa: '🎙', polemica: '🌶️' };
const EDITORIA: Record<string, string> = { resultado: 'Resultado', mercado: 'Mercado', lesao: 'Departamento médico', carreira: 'Carreira', selecao: 'Seleções', titulo: 'Taça', torcida: 'Arquibancada', diretoria: 'Bastidores', base: 'Base', geral: 'Geral', imprensa: 'Coletiva', polemica: 'Resenha' };

type Aba = 'minhas' | 'polemicas' | 'todas';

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
          <p className="etiqueta">
            {ICONE[manchete.tipo] ?? '📰'} {EDITORIA[manchete.tipo] ?? 'Geral'} · {manchete.data}
          </p>
          <h2 className="titulo-placar mt-1 text-3xl leading-tight sm:text-4xl">{manchete.titulo}</h2>
          <p className="mt-2 text-giz-2">{manchete.texto}</p>
        </article>
      )}
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {resto.map((n) => (
          <li key={n.id} className={`cartao p-3.5 ${n.tipo === 'polemica' ? 'border-ouro/30' : ''}`}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-giz-3">
              {ICONE[n.tipo] ?? '📰'} {EDITORIA[n.tipo] ?? 'Geral'} · {n.data}
            </p>
            <h3 className={`mt-0.5 font-semibold leading-snug ${n.minha ? 'text-giz' : 'text-giz-2'}`}>{n.titulo}</h3>
            <p className="mt-1 text-sm text-giz-3">{n.texto}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

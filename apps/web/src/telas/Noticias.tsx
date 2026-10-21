import { useState } from 'react';
import { useView } from '../ui/hooks';
import { Abas, Cartao, Carregando, Vazio } from '../ui/comp';

const ICONE: Record<string, string> = { resultado: '⚽', mercado: '💼', lesao: '✚', carreira: '📋', selecao: '🌎', titulo: '🏆', torcida: '📣', diretoria: '🏛', base: '🌱', geral: '📰', imprensa: '🎙' };

export default function Noticias() {
  const [todas, setTodas] = useState<'minhas' | 'todas'>('minhas');
  const { dados } = useView('noticias', { todas: todas === 'todas', limite: 250 });
  if (!dados) return <Carregando />;
  return (
    <Cartao titulo="Notícias">
      <Abas abas={[{ id: 'minhas', nome: 'Para mim' }, { id: 'todas', nome: 'Todo o mundo' }]} atual={todas} onChange={setTodas} />
      {!dados.length && <Vazio>Nenhuma notícia.</Vazio>}
      <ul className="divide-y divide-white/5">
        {dados.map((n) => (
          <li key={n.id} className="flex gap-3 py-2.5">
            <span className="text-xl" aria-hidden>
              {ICONE[n.tipo] ?? '📰'}
            </span>
            <div className="min-w-0">
              <div className="text-xs text-giz-3">{n.data}</div>
              <div className={`font-semibold ${n.minha ? 'text-giz' : 'text-giz-2'}`}>{n.titulo}</div>
              <p className="text-sm text-giz-3">{n.texto}</p>
            </div>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

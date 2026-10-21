import { useNavigate } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Cartao, Carregando, Ovr, PosBadge, Vazio } from '../ui/comp';
import { dinheiro } from '../ui/format';

const NOME_CAT: Record<string, string> = { S15: 'Sub-15', S17: 'Sub-17', S20: 'Sub-20' };

export default function Base() {
  const { dados } = useView('base');
  const comando = useJogo((s) => s.comando);
  const nav = useNavigate();
  if (!dados) return <Carregando />;
  const cats = ['S20', 'S17', 'S15'];
  return (
    <div className="space-y-3">
      <Cartao
        titulo="Categorias de base"
        acao={
          <button className="btn btn-primario" disabled={!dados.podePeneira} onClick={() => comando({ tipo: 'peneira' })} title={dados.podePeneira ? '' : 'Aguarde 60 dias entre peneiras'}>
            Fazer peneira ({dinheiro(dados.custoPeneira)})
          </button>
        }
      >
        <p className="text-sm text-giz-2">
          Nível da base: <b>{dados.nivel}/10</b>. Todo janeiro chegam novos garotos de 15–16 anos; a qualidade depende do nível da estrutura. O potencial real é oculto: os números são estimativas da sua comissão. Aos 21 anos o jogador precisa subir ao profissional.
        </p>
      </Cartao>
      {cats.map((c) => {
        const js = dados.jogadores.filter((j) => j.base === c);
        return (
          <Cartao key={c} titulo={`${NOME_CAT[c]} (${js.length})`}>
            {!js.length && <Vazio>Nenhum jogador nesta categoria.</Vazio>}
            <ul className="divide-y divide-white/5">
              {js.map((j) => (
                <li key={j.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <PosBadge pos={j.pos} />
                  <button className="min-w-0 flex-1 truncate text-left font-semibold hover:text-canario" onClick={() => nav(`/jogador/${j.id}`)}>
                    {j.apelido} <span className="text-xs font-normal text-giz-3">{j.idade} anos</span>
                  </button>
                  <Ovr v={j.ovr} />
                  <span className="num w-16 text-center text-xs text-giz-2">{j.pot ? `pot ${j.pot[0]}–${j.pot[1]}` : ''}</span>
                  <button className="btn btn-sec px-2 py-1 text-xs" onClick={() => comando({ tipo: 'promover', jogador: j.id })}>
                    Promover
                  </button>
                  <button className="btn btn-fantasma px-2 py-1 text-xs" onClick={() => confirm(`Dispensar ${j.apelido}?`) && comando({ tipo: 'dispensar_base', jogador: j.id })}>
                    Dispensar
                  </button>
                </li>
              ))}
            </ul>
          </Cartao>
        );
      })}
    </div>
  );
}

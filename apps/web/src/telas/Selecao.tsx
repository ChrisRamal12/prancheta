import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Abas, Cartao, Carregando, Ovr, PosBadge, Vazio } from '../ui/comp';
import { Bandeira } from '../ui/assets';
import { LinhaJogo } from './Painel';

function Ranking() {
  const { dados } = useView('rankingFifa');
  if (!dados) return <Carregando />;
  return (
    <Cartao titulo="Ranking FIFA">
      <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {dados.map((n) => (
          <li key={n.id} className={`flex items-center gap-2 ${n.humano ? 'font-semibold text-canario' : ''}`}>
            <span className="num w-6 text-right text-giz-3">{n.pos}</span>
            <Bandeira id={n.id} cores={n.cores} tamanho={16} />
            <span className="flex-1 truncate">{n.nome}</span>
            <span className="num text-giz-2">{n.pontos}</span>
          </li>
        ))}
      </ol>
    </Cartao>
  );
}

export default function Selecao() {
  const { dados } = useView('selecao');
  const comando = useJogo((s) => s.comando);
  const nav = useNavigate();
  const [aba, setAba] = useState<'convocacao' | 'jogos' | 'ranking'>('convocacao');
  const [lista, setLista] = useState<string[]>([]);
  const [filtro, setFiltro] = useState('');
  useEffect(() => {
    if (dados) setLista(dados.convocados);
  }, [dados]);
  const porPos = useMemo(() => {
    const m: Record<string, number> = {};
    for (const id of lista) {
      const j = dados?.elegiveis.find((x) => x.id === id);
      if (j) {
        const g = j.pos === 'GOL' ? 'GOL' : ['ZAG', 'LD', 'LE'].includes(j.pos) ? 'DEF' : ['VOL', 'MC', 'MEI'].includes(j.pos) ? 'MEI' : 'ATA';
        m[g] = (m[g] ?? 0) + 1;
      }
    }
    return m;
  }, [lista, dados]);
  if (!dados) return <Ranking />;
  const t = filtro.toLowerCase();
  return (
    <div className="space-y-3">
      <Cartao>
        <div className="flex flex-wrap items-center gap-3">
          <Bandeira id={dados.time.id} cores={dados.time.cores} tamanho={30} />
          <div className="flex-1">
            <h1 className="titulo-placar text-2xl">{dados.time.nome}</h1>
            <div className="text-sm text-giz-3">
              Ranking FIFA: {dados.ranking}º ({dados.pontos} pts) · confiança da federação {dados.confianca}%
            </div>
          </div>
          <button className="btn btn-sec" onClick={() => nav('/tatica-selecao')}>
            Tática da seleção
          </button>
        </div>
      </Cartao>
      <Abas
        abas={[
          { id: 'convocacao', nome: `Convocação (${lista.length}/26)` },
          { id: 'jogos', nome: 'Jogos' },
          { id: 'ranking', nome: 'Ranking FIFA' },
        ]}
        atual={aba}
        onChange={setAba}
      />
      {aba === 'convocacao' && (
        <Cartao
          acao={
            <button className="btn btn-primario" onClick={() => comando({ tipo: 'convocacao', jogadores: lista })}>
              Confirmar convocação
            </button>
          }
          titulo="Convocação"
        >
          <p className="mb-2 text-sm text-giz-2">
            Escolha até 26 jogadores (Copa do Mundo) ou 23 (datas FIFA). A liberação pelos clubes é obrigatória — inclusive de clubes de outros treinadores humanos. Se você não convocar, a comissão técnica convoca automaticamente.
          </p>
          <div className="mb-2 flex flex-wrap gap-3 text-xs text-giz-2">
            <span>Goleiros: {porPos.GOL ?? 0}</span>
            <span>Defensores: {porPos.DEF ?? 0}</span>
            <span>Meias: {porPos.MEI ?? 0}</span>
            <span>Atacantes: {porPos.ATA ?? 0}</span>
          </div>
          <input className="campo-input mb-2 max-w-64" placeholder="Filtrar…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
          <ul className="max-h-[60vh] divide-y divide-white/5 overflow-y-auto">
            {dados.elegiveis
              .filter((j) => !t || j.apelido.toLowerCase().includes(t) || j.clubeNome.toLowerCase().includes(t))
              .map((j) => {
                const conv = lista.includes(j.id);
                return (
                  <li key={j.id} className={`flex items-center gap-2 py-1.5 text-sm ${j.lesao ? 'opacity-50' : ''}`}>
                    <input type="checkbox" checked={conv} onChange={() => setLista((l) => (conv ? l.filter((x) => x !== j.id) : l.length >= 26 ? l : [...l, j.id]))} aria-label={`Convocar ${j.apelido}`} />
                    <PosBadge pos={j.pos} />
                    <button className="min-w-0 flex-1 truncate text-left" onClick={() => nav(`/jogador/${j.id}`)}>
                      <b>{j.apelido}</b> <span className="text-xs text-giz-3">{j.clubeNome} · {j.idade}a · {j.caps} jogos</span> {j.lesao ? '✚' : ''}
                    </button>
                    <Ovr v={j.ovr} />
                  </li>
                );
              })}
          </ul>
        </Cartao>
      )}
      {aba === 'jogos' && (
        <Cartao titulo="Próximos e recentes">
          {!dados.proximos.length && <Vazio>Nenhum jogo agendado.</Vazio>}
          {dados.proximos.map((f) => (
            <LinhaJogo key={f.id} f={f} onClick={() => nav(`/partida/${f.id}`)} />
          ))}
        </Cartao>
      )}
      {aba === 'ranking' && <Ranking />}
    </div>
  );
}

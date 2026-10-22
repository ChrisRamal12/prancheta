import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { TreinoIndividual } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Barra, Cartao, Carregando, Modal, Ovr, PosBadge, Stat, Regua, passoDinheiro } from '../ui/comp';
import { Rosto } from '../ui/assets';
import { dinheiro, NOME_POS, corOvr } from '../ui/format';
import { Status } from './Elenco';
import { PropostaModal } from './Mercado';
import { Comparar } from './Comparar';

const TREINOS: { v: TreinoIndividual | ''; nome: string }[] = [
  { v: '', nome: 'Nenhum' },
  { v: 'finalizacao', nome: 'Finalização' },
  { v: 'passe', nome: 'Passe' },
  { v: 'tecnica', nome: 'Técnica' },
  { v: 'defesa', nome: 'Defesa' },
  { v: 'fisico', nome: 'Físico' },
  { v: 'mental', nome: 'Mental' },
  { v: 'goleiro', nome: 'Goleiro' },
];

export default function Jogador() {
  const { id } = useParams();
  const { dados } = useView('jogador', { id });
  const comando = useJogo((s) => s.comando);
  const nav = useNavigate();
  const [renovar, setRenovar] = useState(false);
  const [proposta, setProposta] = useState(false);
  const [comparar, setComparar] = useState(false);
  if (!dados) return <Carregando />;
  const j = dados.linha;
  const grupos = [
    { nome: 'Técnica', idx: [0, 1, 2, 3, 4, 5, 6, 7] },
    { nome: 'Mental', idx: [8, 9, 10, 11, 12, 13] },
    { nome: 'Física', idx: [14, 15, 16, 17] },
    { nome: 'Goleiro', idx: [18, 19, 20] },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 [&>*]:min-w-0">
      <Cartao className="lg:col-span-3">
        <div className="flex flex-wrap items-center gap-4">
          <Rosto id={j.asset} nac={j.nac} tamanho={84} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="titulo-placar text-3xl">{j.apelido}</h1>
              <PosBadge pos={j.pos} />
              {j.posSec.map((p) => (
                <span key={p} className="text-xs text-giz-3">
                  {p}
                </span>
              ))}
              <Status j={j} />
            </div>
            <div className="text-sm text-giz-2">
              {j.nome} · {j.idade} anos ({dados.nasc}) · {j.nac} · pé {j.pe === 'E' ? 'esquerdo' : j.pe === 'A' ? 'ambidestro' : 'direito'}
              {dados.alt ? ` · ${dados.alt} cm` : ''}
            </div>
            <div className="text-sm text-giz-2">
              {j.clubeNome}
              {dados.emprestimo ? ` (emprestado pelo ${dados.emprestimo.de} até ${dados.emprestimo.fim}${dados.emprestimo.opcao ? `, opção ${dinheiro(dados.emprestimo.opcao)}` : ''})` : ''} · empresário: {dados.agente}
              {dados.wd ? ' · dados reais' : j.gerado ? ' · jogador gerado' : ''}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-center">
              <Ovr v={j.ovr} grande />
              <div className="etiqueta mt-1">Geral</div>
            </div>
            {j.pot && (
              <div className="text-center">
                <span className="num text-2xl font-bold text-giz-2">
                  {j.pot[0]}–{j.pot[1]}
                </span>
                <div className="etiqueta mt-1">Potencial</div>
              </div>
            )}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat rotulo="Valor" valor={dinheiro(dados.valorAtual)} />
          <Stat rotulo="Salário" valor={dinheiro(j.salario)} sub={`até ${j.contratoFim}`} />
          <Stat rotulo="Multa" valor={dinheiro(dados.multa)} />
          <Stat rotulo="Temporada" valor={`${j.jogos} J · ${j.gols} G`} sub={j.notaMedia ? `nota ${j.notaMedia}` : undefined} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-sec" onClick={() => setComparar(true)}>
            ⇆ Comparar
          </button>
          {comparar && <Comparar key={j.id} inicial={j.id} aberto onFechar={() => setComparar(false)} />}
          {dados.proprio ? (
            <>
              <button className="btn btn-sec" onClick={() => setRenovar(true)} disabled={!dados.renovacao}>
                Renovar contrato
              </button>
              <button className="btn btn-sec" onClick={() => comando({ tipo: 'listar', jogador: j.id, lista: j.listado === 'venda' ? null : 'venda' })}>
                {j.listado === 'venda' ? 'Tirar da lista de venda' : 'Colocar à venda'}
              </button>
              <button className="btn btn-sec" onClick={() => comando({ tipo: 'listar', jogador: j.id, lista: j.listado === 'emprestimo' ? null : 'emprestimo' })}>
                {j.listado === 'emprestimo' ? 'Tirar da lista de empréstimo' : 'Disponível p/ empréstimo'}
              </button>
              {j.base && (
                <button className="btn btn-primario" onClick={() => comando({ tipo: 'promover', jogador: j.id })}>
                  Promover ao profissional
                </button>
              )}
              {dados.emprestimo?.opcao && (
                <button className="btn btn-primario" onClick={() => comando({ tipo: 'exercer_opcao', jogador: j.id })}>
                  Exercer opção de compra
                </button>
              )}
              <button className="btn btn-fantasma text-tijolo" onClick={() => confirm('Rescindir o contrato? Você paga 50% dos salários restantes.') && comando({ tipo: 'rescindir', jogador: j.id })}>
                Rescindir
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-primario" onClick={() => setProposta(true)}>
                {j.clube ? 'Fazer proposta' : 'Contratar (livre)'}
              </button>
              <button className="btn btn-sec" onClick={() => comando({ tipo: 'shortlist', jogador: j.id, adicionar: !dados.noMeuShortlist })}>
                {dados.noMeuShortlist ? '★ Na shortlist' : '☆ Shortlist'}
              </button>
              {j.clube && (
                <button className="btn btn-fantasma" onClick={() => nav(`/elenco/${j.clube}`)}>
                  Ver elenco do {j.clubeNome}
                </button>
              )}
            </>
          )}
        </div>
      </Cartao>

      <Cartao titulo="Atributos" className="lg:col-span-2" recolhivel="jogador-atributos">
        {dados.relatorio && (
          <p className="mb-2 rounded-lg bg-lousa-3/60 p-2 text-xs text-giz-2">
            Relatório de scouting ({dados.relatorio.conhecimento}% de conhecimento): {dados.relatorio.texto}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {grupos.map((g) => (
            <div key={g.nome}>
              <div className="etiqueta mb-1">{g.nome}</div>
              {g.idx.map((i) => {
                const a = dados.attrs[i];
                const v = a.v ?? (a.faixa ? Math.round((a.faixa[0] + a.faixa[1]) / 2) : 0);
                return (
                  <div key={i} className="flex items-center gap-2 py-0.5 text-sm">
                    <span className="w-28 shrink-0 text-giz-2">{a.nome}</span>
                    <Barra v={v} cor={corOvr(v)} />
                    <span className="num w-14 shrink-0 text-right font-bold" style={{ color: corOvr(v) }}>
                      {a.v ?? (a.faixa ? `${a.faixa[0]}-${a.faixa[1]}` : '?')}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </Cartao>

      <div className="space-y-3">
        <Cartao titulo="Por posição" recolhivel="jogador-posicoes" fechado>
          <div className="grid grid-cols-5 gap-1.5">
            {dados.posicoes.map((p) => (
              <div key={p.pos} className="rounded-lg bg-lousa-3/50 p-1 text-center" title={NOME_POS[p.pos]}>
                <div className="text-[10px] text-giz-3">{p.pos}</div>
                <div className="num font-bold" style={{ color: corOvr(p.v) }}>
                  {dados.proprio || dados.relatorio?.conhecimento ? p.v : '?'}
                </div>
              </div>
            ))}
          </div>
        </Cartao>
        {dados.proprio && (
          <Cartao titulo="Treino individual" recolhivel="jogador-treino" fechado>
            <select className="campo-input" value={dados.treino ?? ''} onChange={(e) => comando({ tipo: 'treino', individual: { jogador: j.id, foco: (e.target.value || null) as TreinoIndividual | null } })}>
              {TREINOS.map((t) => (
                <option key={t.v} value={t.v}>
                  {t.nome}
                </option>
              ))}
            </select>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <div className="etiqueta">Condição</div>
                <Barra v={j.cond} />
              </div>
              <div>
                <div className="etiqueta">Moral</div>
                <Barra v={j.moral} />
              </div>
              <div>
                <div className="etiqueta">Forma</div>
                <Barra v={j.forma} />
              </div>
            </div>
          </Cartao>
        )}
        {dados.pers && (
          <Cartao titulo="Personalidade" recolhivel="jogador-personalidade" fechado>
            <div className="grid grid-cols-2 gap-1 text-sm text-giz-2">
              <span>Profissionalismo</span>
              <b className="num text-right">{dados.pers.prof}/20</b>
              <span>Ambição</span>
              <b className="num text-right">{dados.pers.amb}/20</b>
              <span>Lealdade</span>
              <b className="num text-right">{dados.pers.leal}/20</b>
              <span>Temperamento</span>
              <b className="num text-right">{dados.pers.temp}/20</b>
              <span>Pressão</span>
              <b className="num text-right">{dados.pers.pres}/20</b>
            </div>
          </Cartao>
        )}
      </div>

      <Cartao titulo="Estatísticas" className="lg:col-span-3" recolhivel="jogador-estatisticas">
        <div className="grid gap-4 md:grid-cols-2">
          <table className="tabela">
            <thead>
              <tr>
                <th>Competição</th>
                <th className="text-center">J</th>
                <th className="text-center">G</th>
                <th className="text-center">A</th>
                <th className="text-center">Nota</th>
              </tr>
            </thead>
            <tbody>
              {dados.temporada.map((t) => (
                <tr key={t.comp}>
                  <td>{t.comp}</td>
                  <td className="num text-center">{t.j}</td>
                  <td className="num text-center">{t.g}</td>
                  <td className="num text-center">{t.a}</td>
                  <td className="num text-center">{t.media || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-sm">
            {dados.premios.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-1.5">
                {dados.premios.map((p, i) => (
                  <span key={i} className="rounded-full border border-canario/30 bg-canario-suave px-2.5 py-1 text-xs font-semibold text-canario">
                    🏅 {p.nome} {p.ano}
                  </span>
                ))}
              </div>
            )}
            <div className="mb-2 text-giz-2">
              Carreira no jogo: <b>{dados.carreira.j}</b> jogos, <b>{dados.carreira.g}</b> gols, <b>{dados.carreira.titulos}</b> títulos · Seleção: <b>{dados.selecao.j}</b> jogos, <b>{dados.selecao.g}</b> gols
            </div>
            <ul className="space-y-0.5 text-xs text-giz-3">
              {dados.hist
                .slice()
                .reverse()
                .map((h, i) => (
                  <li key={i}>
                    {h.ano} — {h.clubeNome} {h.j ? `(${h.j} J, ${h.g} G)` : ''}
                  </li>
                ))}
            </ul>
          </div>
        </div>
      </Cartao>
      {renovar && dados.renovacao && <RenovarModal jogador={j.id} nome={j.apelido} ex={dados.renovacao} onFechar={() => setRenovar(false)} />}
      {proposta && <PropostaModal jogadorId={j.id} onFechar={() => setProposta(false)} />}
    </div>
  );
}

function RenovarModal({ jogador, nome, ex, onFechar }: { jogador: string; nome: string; ex: { salario: number; anos: number; luvas: number }; onFechar: () => void }) {
  const comando = useJogo((s) => s.comando);
  const [salario, setSalario] = useState(ex.salario);
  const [anos, setAnos] = useState(ex.anos);
  const [luvas, setLuvas] = useState(ex.luvas);
  return (
    <Modal aberto onFechar={onFechar} titulo={`Renovar com ${nome}`}>
      <p className="mb-3 text-sm text-giz-2">
        Pedido do jogador: {dinheiro(ex.salario)}/mês, {ex.anos} anos, luvas de {dinheiro(ex.luvas)}.
      </p>
      <div className="space-y-3">
        <Regua rotulo="Salário mensal" valor={salario} onChange={setSalario} min={0} max={Math.max(ex.salario * 2.5, 20_000)} passo={passoDinheiro(Math.max(ex.salario * 2.5, 20_000))} formatar={dinheiro} marcas={[{ v: ex.salario, rotulo: 'pedido', cor: 'var(--color-canario)' }]} />
        <Regua rotulo="Contrato" valor={anos} onChange={setAnos} min={1} max={5} passo={1} formatar={(v) => `${v} ano${v > 1 ? 's' : ''}`} marcas={[{ v: ex.anos, rotulo: 'pedido', cor: 'var(--color-canario)' }]} />
        <Regua rotulo="Luvas" valor={luvas} onChange={setLuvas} min={0} max={Math.max(ex.luvas * 2.5, 100_000)} passo={passoDinheiro(Math.max(ex.luvas * 2.5, 100_000))} formatar={dinheiro} marcas={[{ v: ex.luvas, rotulo: 'pedido', cor: 'var(--color-canario)' }]} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn btn-sec" onClick={onFechar}>
          Cancelar
        </button>
        <button
          className="btn btn-primario"
          onClick={async () => {
            const r = await comando({ tipo: 'renovar', jogador, salario, anos, luvas });
            if (r.ok) onFechar();
          }}
        >
          Propor renovação
        </button>
      </div>
    </Modal>
  );
}

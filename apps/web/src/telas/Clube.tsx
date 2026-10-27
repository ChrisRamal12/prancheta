import { useState } from 'react';
import type { TreinoColetivo } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Abas, Barra, Cartao, Carregando, Seletor, Stat, Regua } from '../ui/comp';
import { dinheiro, inteiro } from '../ui/format';

function Estrutura() {
  const { dados } = useView('estrutura');
  const comando = useJogo((s) => s.comando);
  if (!dados) return <Carregando />;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {dados.itens.map((i) => (
        <Cartao key={i.tipo} titulo={i.nome}>
          <div className="mb-2 flex items-center gap-3">
            <div className="flex gap-0.5" aria-label={`Nível ${i.nivel} de 10`}>
              {Array.from({ length: 10 }, (_, k) => (
                <span key={k} className={`h-4 w-2.5 rounded-sm ${k < i.nivel ? 'bg-canario' : 'bg-white/10'}`} />
              ))}
            </div>
            <span className="num text-lg font-bold">{i.nivel}/10</span>
          </div>
          <p className="text-sm text-giz-2">{i.efeito}</p>
          <p className="mt-1 text-xs text-giz-3">Manutenção: {dinheiro(i.manutencao)}/mês</p>
          {i.obra ? (
            <p className="mt-2 rounded-lg bg-ceu/15 p-2 text-sm text-ceu">Obra em andamento — entrega prevista para {i.obra}.</p>
          ) : i.nivel < 10 ? (
            <button className="btn btn-sec mt-2" onClick={() => comando({ tipo: 'obra', estrutura: i.tipo })}>
              Ampliar para nível {i.nivel + 1} · {dinheiro(i.custo)} · {i.dias} dias
            </button>
          ) : (
            <p className="mt-2 text-sm text-grama">Nível máximo.</p>
          )}
          {i.tipo === 'estadio' && <p className="mt-2 text-xs text-giz-3">{dados.estadio.nome}: {inteiro(dados.estadio.cap)} lugares.</p>}
        </Cartao>
      ))}
    </div>
  );
}

function Grafico({ meses }: { meses: { mes: string; totalRec: number; totalDesp: number }[] }) {
  const max = Math.max(1, ...meses.flatMap((m) => [m.totalRec, m.totalDesp]));
  return (
    <div className="flex h-36 items-end gap-1" role="img" aria-label="Receitas e despesas por mês">
      {meses.map((m) => (
        <div key={m.mes} className="flex flex-1 flex-col items-center gap-0.5">
          <div className="flex h-28 w-full items-end justify-center gap-0.5">
            <div className="w-1/2 rounded-t bg-grama/80" style={{ height: `${(m.totalRec / max) * 100}%` }} title={`Receitas ${dinheiro(m.totalRec)}`} />
            <div className="w-1/2 rounded-t bg-tijolo/80" style={{ height: `${(m.totalDesp / max) * 100}%` }} title={`Despesas ${dinheiro(m.totalDesp)}`} />
          </div>
          <span className="text-[9px] text-giz-3">{m.mes.slice(5)}</span>
        </div>
      ))}
    </div>
  );
}

function Financas() {
  const { dados } = useView('financas');
  const comando = useJogo((s) => s.comando);
  const [ingresso, setIngresso] = useState<number | null>(null);
  const [socio, setSocio] = useState<number | null>(null);
  if (!dados) return <Carregando />;
  const ultimo = dados.meses[dados.meses.length - 2] ?? dados.meses[dados.meses.length - 1];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat rotulo="Caixa" valor={dinheiro(dados.caixa)} />
        <Stat rotulo="Dívida" valor={<span className="text-tijolo">{dinheiro(dados.divida)}</span>} />
        <Stat rotulo="Folha mensal" valor={dinheiro(dados.folha)} sub={`teto da diretoria ${dinheiro(dados.orcSalarial)}`} />
        <Stat rotulo="Receita anual est." valor={dinheiro(dados.receitaAnualEstimada)} />
      </div>
      <Cartao titulo="Verba de contratação">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="num text-4xl font-black text-canario">{dinheiro(dados.verba.disponivel)}</div>
            <div className="text-xs text-giz-3">disponível para compras nesta temporada</div>
          </div>
          <div className="grid grid-cols-3 gap-4 text-right text-sm">
            <div>
              <div className="etiqueta">Liberada</div>
              <div className="num font-bold">{dinheiro(dados.verba.liberada)}</div>
            </div>
            <div>
              <div className="etiqueta">Gasto</div>
              <div className="num font-bold text-tijolo">{dinheiro(dados.verba.gasto)}</div>
            </div>
            <div>
              <div className="etiqueta">Vendas</div>
              <div className="num font-bold text-grama">{dinheiro(dados.verba.vendas)}</div>
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-giz-3">
          A diretoria separa a verba no começo da temporada e a ajusta pela confiança no seu trabalho ({dados.confianca}% → ×{dados.verba.fator.toFixed(2)}). Metade do que você vende volta para a verba. Nunca passa do caixa.
        </p>
      </Cartao>
      <Cartao titulo="Receitas × despesas (12 meses)" recolhivel="clube-grafico">
        <Grafico meses={dados.meses} />
        <div className="mt-2 flex gap-4 text-xs text-giz-3">
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded bg-grama" /> Receitas
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded bg-tijolo" /> Despesas
          </span>
        </div>
      </Cartao>
      {ultimo && (
        <div className="grid gap-3 md:grid-cols-2">
          <Cartao titulo={`Receitas — ${ultimo.mes}`}>
            <ul className="space-y-1 text-sm">
              {Object.entries(ultimo.rec).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span className="text-giz-2">{dados.nomesRec[k as keyof typeof dados.nomesRec] ?? k}</span>
                  <b className="num">{dinheiro(v)}</b>
                </li>
              ))}
            </ul>
          </Cartao>
          <Cartao titulo={`Despesas — ${ultimo.mes}`}>
            <ul className="space-y-1 text-sm">
              {Object.entries(ultimo.desp).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span className="text-giz-2">{dados.nomesDesp[k as keyof typeof dados.nomesDesp] ?? k}</span>
                  <b className="num">{dinheiro(v)}</b>
                </li>
              ))}
            </ul>
          </Cartao>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Cartao titulo="Bilheteria" recolhivel="clube-bilheteria">
          <p className="mb-2 text-sm text-giz-2">Ingresso mais caro rende mais por torcedor, mas reduz o público (e a pressão sobre o adversário).</p>
          <div className="space-y-2">
            <Regua rotulo="Preço médio do ingresso" valor={ingresso ?? dados.ingresso} onChange={setIngresso} min={5} max={300} passo={5} formatar={(v) => `R$ ${v}`} marcas={[{ v: dados.ingresso, rotulo: 'atual' }]} />
            <button className="btn btn-primario" onClick={() => ingresso !== null && comando({ tipo: 'ingresso', valor: ingresso })}>
              Salvar
            </button>
          </div>
        </Cartao>
        <Cartao titulo="Sócio-torcedor" recolhivel="clube-socios">
          <p className="mb-2 text-sm text-giz-2">
            {inteiro(dados.socios)} sócios (tendência: {inteiro(dados.alvoSocios)}). A adesão depende do humor da torcida e do preço.
          </p>
          <div className="space-y-2">
            <Regua rotulo="Mensalidade do sócio" valor={socio ?? dados.precoSocio} onChange={setSocio} min={5} max={200} passo={5} formatar={(v) => `R$ ${v}`} marcas={[{ v: dados.precoSocio, rotulo: 'atual' }]} />
            <button className="btn btn-primario" onClick={() => socio !== null && comando({ tipo: 'preco_socio', valor: socio })}>
              Salvar
            </button>
          </div>
        </Cartao>
      </div>
      <Cartao titulo="Modelo de gestão" recolhivel="clube-gestao" fechado>
        <p className="text-sm text-giz-2">
          {dados.saf ? 'O clube é uma SAF (clube-empresa): orçamento maior, diretoria menos paciente.' : 'Associação civil tradicional. Propostas de investidores (SAF) podem aparecer na caixa de entrada.'} Dívidas acima de 2,5× a receita anual desgastam a diretoria (fair play financeiro simples).
        </p>
      </Cartao>
    </div>
  );
}

const TREINOS: { v: TreinoColetivo; nome: string; desc: string }[] = [
  { v: 'equilibrado', nome: 'Equilibrado', desc: 'Evolução geral, risco normal.' },
  { v: 'fisico', nome: 'Físico', desc: 'Velocidade/resistência/força; mais lesões.' },
  { v: 'tatico', nome: 'Tático', desc: 'Posicionamento e decisão; menos lesões.' },
  { v: 'ataque', nome: 'Ataque', desc: 'Finalização, drible e passe.' },
  { v: 'defesa', nome: 'Defesa', desc: 'Desarme, marcação e jogo aéreo.' },
  { v: 'bola_parada', nome: 'Bola parada', desc: 'Cruzamento, cabeceio e finalização.' },
  { v: 'recuperacao', nome: 'Recuperação', desc: 'Recupera o físico mais rápido; evolui menos.' },
];

function Diretoria() {
  const { dados } = useView('financas');
  const { dados: el } = useView('elenco', {});
  const comando = useJogo((s) => s.comando);
  const [treino, setTreino] = useState<TreinoColetivo | null>(null);
  if (!dados) return <Carregando />;
  void el;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Cartao titulo="Diretoria" recolhivel="clube-diretoria">
        <div className="mb-1 flex justify-between text-sm">
          <span>Confiança</span>
          <b className="num">{dados.diretoria.confianca}%</b>
        </div>
        <Barra v={dados.diretoria.confianca} alto />
        <div className="etiqueta mb-1 mt-3">Metas da temporada</div>
        <ul className="space-y-1 text-sm">
          {dados.diretoria.metas.map((m) => (
            <li key={m.comp} className="flex justify-between gap-2">
              <span className="text-giz-2">{m.comp.split('-')[0].replace('BRA_', 'Série ').replace('EST_', 'Estadual ').replace('CDB', 'Copa do Brasil').replace('LIB', 'Libertadores').replace('SUL', 'Sul-Americana')}</span>
              <b>{m.desc}</b>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-giz-3">Paciência da diretoria: {dados.diretoria.paciencia}/20. Abaixo de ~15% de confiança, o risco de demissão é alto.</p>
      </Cartao>
      <Cartao titulo="Torcida organizada" recolhivel="clube-organizada" fechado>
        <div className="mb-1 flex justify-between text-sm">
          <span>Humor</span>
          <b className="num">{Math.round(dados.organizada.humor)}%</b>
        </div>
        <Barra v={dados.organizada.humor} alto />
        <p className="mt-2 text-sm text-giz-2">
          Força da organizada: <b>{dados.organizada.forca}/100</b>. Derrotas em clássicos pesam o dobro. Humor baixo gera protestos, reduz público e sócios e pressiona a diretoria.
        </p>
      </Cartao>
      <Cartao titulo="Treino coletivo" className="md:col-span-2" recolhivel="clube-treino">
        <Seletor valor={treino ?? 'equilibrado'} onChange={(v) => setTreino(v)} opcoes={TREINOS.map((t) => ({ v: t.v, nome: t.nome }))} />
        <p className="mt-2 text-sm text-giz-3">{TREINOS.find((t) => t.v === (treino ?? 'equilibrado'))?.desc}</p>
        <button className="btn btn-primario mt-2" onClick={() => treino && comando({ tipo: 'treino', coletivo: treino })} disabled={!treino}>
          Aplicar treino
        </button>
      </Cartao>
    </div>
  );
}

export default function Clube() {
  const [aba, setAba] = useState<'estrutura' | 'financas' | 'diretoria'>('diretoria');
  return (
    <div>
      <h1 className="titulo-placar mb-2 text-2xl">Clube</h1>
      <Abas
        abas={[
          { id: 'diretoria', nome: 'Diretoria e treino' },
          { id: 'estrutura', nome: 'CT e estrutura' },
          { id: 'financas', nome: 'Finanças' },
        ]}
        atual={aba}
        onChange={setAba}
      />
      {aba === 'estrutura' && <Estrutura />}
      {aba === 'financas' && <Financas />}
      {aba === 'diretoria' && <Diretoria />}
    </div>
  );
}

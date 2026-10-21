import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Pos, TipoOferta } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Abas, Cartao, Carregando, Modal, Ovr, Seletor, useDebounce, Vazio } from '../ui/comp';
import { dinheiro } from '../ui/format';
import { Bandeira, Rosto } from '../ui/assets';
import type { LinhaJogador } from '../engine/views';
import type React from 'react';

type Aba = 'buscar' | 'shortlist' | 'negociacoes' | 'olheiros' | 'transferencias';

const STATUS: Record<string, string> = {
  pendente: 'Aguardando resposta do clube',
  contraproposta: 'Contraproposta',
  aceita_clube: 'Clube aceitou — negociando com o jogador',
  negociando: 'Negociando salário com o jogador',
  concluida: 'Concluída',
  recusada: 'Recusada pelo clube',
  recusada_jogador: 'Recusada pelo jogador',
  expirada: 'Expirada',
  cancelada: 'Cancelada',
  agendada: 'Acertada — conclui na abertura da janela',
};

export function PropostaModal({ jogadorId, onFechar }: { jogadorId: string; onFechar: () => void }) {
  const { dados } = useView('jogador', { id: jogadorId });
  const { dados: meu } = useView('elenco', {});
  const comando = useJogo((s) => s.comando);
  const [tipo, setTipo] = useState<TipoOferta>('compra');
  const [valor, setValor] = useState(0);
  const [revenda, setRevenda] = useState(0);
  const [opcao, setOpcao] = useState(0);
  const [meses, setMeses] = useState(12);
  const [pctSal, setPctSal] = useState(0);
  const [troca, setTroca] = useState('');
  const [salario, setSalario] = useState(0);
  const [luvas, setLuvas] = useState(0);
  const [anos, setAnos] = useState(3);
  useEffect(() => {
    if (dados) {
      setValor(dados.linha.clube ? Math.round((dados.precoPedido || dados.valorAtual) / 50_000) * 50_000 : 0);
      setSalario(Math.round((dados.linha.salario || 5_000) * 1.15 / 500) * 500);
      setLuvas(Math.round(((dados.linha.salario || 5_000) * 3) / 1000) * 1000);
      setOpcao(Math.round((dados.valorAtual * 1.1) / 50_000) * 50_000);
    }
  }, [dados]);
  if (!dados) return null;
  const livre = !dados.linha.clube;
  async function enviar() {
    const r = await comando({
      tipo: 'oferta',
      oferta: {
        jogador: jogadorId,
        tipo: livre ? 'compra' : tipo,
        valor,
        revendaPct: revenda || undefined,
        opcaoCompra: tipo === 'emprestimo' && opcao ? opcao : undefined,
        duracaoEmp: tipo === 'emprestimo' ? meses : undefined,
        salarioPctOrigem: tipo === 'emprestimo' ? pctSal : undefined,
        trocaJogador: tipo === 'troca' ? troca : undefined,
        salario,
        luvas,
        anos,
      },
    });
    if (r.ok) onFechar();
  }
  return (
    <Modal aberto onFechar={onFechar} titulo={`${livre ? 'Contratar' : 'Proposta por'} ${dados.linha.apelido}`} largo>
      <div className="mb-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div>
          <div className="etiqueta">Clube</div>
          {dados.linha.clubeNome}
        </div>
        <div>
          <div className="etiqueta">Valor estimado</div>
          {dinheiro(dados.valorAtual)}
        </div>
        <div>
          <div className="etiqueta">Pedida estimada</div>
          {livre ? '—' : dinheiro(dados.precoPedido)}
        </div>
        <div>
          <div className="etiqueta">Multa rescisória</div>
          {dinheiro(dados.multa)}
        </div>
      </div>
      {!livre && (
        <Seletor
          rotulo="Tipo de negócio"
          valor={tipo}
          onChange={setTipo}
          opcoes={[
            { v: 'compra', nome: 'Compra' },
            { v: 'emprestimo', nome: 'Empréstimo' },
            { v: 'troca', nome: 'Troca + dinheiro' },
            { v: 'multa', nome: 'Pagar a multa' },
          ]}
        />
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {!livre && tipo !== 'multa' && (
          <label>
            <span className="etiqueta">{tipo === 'emprestimo' ? 'Taxa de empréstimo' : 'Valor (R$)'}</span>
            <input type="number" className="campo-input" step={50000} value={valor} onChange={(e) => setValor(Number(e.target.value))} />
          </label>
        )}
        {!livre && (tipo === 'compra' || tipo === 'troca') && (
          <label>
            <span className="etiqueta">% de revenda ao vendedor</span>
            <input type="number" className="campo-input" min={0} max={50} value={revenda} onChange={(e) => setRevenda(Number(e.target.value))} />
          </label>
        )}
        {tipo === 'emprestimo' && (
          <>
            <label>
              <span className="etiqueta">Duração (meses)</span>
              <input type="number" className="campo-input" min={3} max={24} value={meses} onChange={(e) => setMeses(Number(e.target.value))} />
            </label>
            <label>
              <span className="etiqueta">Opção de compra (R$, 0 = sem)</span>
              <input type="number" className="campo-input" step={50000} value={opcao} onChange={(e) => setOpcao(Number(e.target.value))} />
            </label>
            <label>
              <span className="etiqueta">% do salário pago pelo dono</span>
              <input type="number" className="campo-input" min={0} max={100} value={pctSal} onChange={(e) => setPctSal(Number(e.target.value))} />
            </label>
          </>
        )}
        {tipo === 'troca' && (
          <label className="sm:col-span-2">
            <span className="etiqueta">Jogador oferecido em troca</span>
            <select className="campo-input" value={troca} onChange={(e) => setTroca(e.target.value)}>
              <option value="">Escolha…</option>
              {meu?.jogadores.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.apelido} ({j.pos}, {j.ovr}) — {dinheiro(j.valor)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {tipo !== 'emprestimo' && (
        <div className="mt-3 rounded-xl bg-lousa-3/50 p-3">
          <div className="etiqueta mb-2">Termos pessoais (opcional — se o jogador aceitar, fecha direto)</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              <span className="etiqueta">Salário mensal</span>
              <input type="number" className="campo-input" step={1000} value={salario} onChange={(e) => setSalario(Number(e.target.value))} />
            </label>
            <label>
              <span className="etiqueta">Luvas</span>
              <input type="number" className="campo-input" step={10000} value={luvas} onChange={(e) => setLuvas(Number(e.target.value))} />
            </label>
            <label>
              <span className="etiqueta">Anos de contrato</span>
              <input type="number" className="campo-input" min={1} max={5} value={anos} onChange={(e) => setAnos(Number(e.target.value))} />
            </label>
          </div>
          <p className="mt-1 text-xs text-giz-3">Salário atual: {dinheiro(dados.linha.salario)}/mês. Empresário: {dados.agente}.</p>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn btn-sec" onClick={onFechar}>
          Cancelar
        </button>
        <button className="btn btn-primario" onClick={enviar} disabled={tipo === 'troca' && !troca}>
          Enviar proposta
        </button>
      </div>
    </Modal>
  );
}

function Negociacoes() {
  const { dados } = useView('caixaEntrada');
  const comando = useJogo((s) => s.comando);
  const nav = useNavigate();
  const [contrato, setContrato] = useState<{ id: string; nome: string; ex?: { salario: number; luvas: number; anos: number } } | null>(null);
  const [contra, setContra] = useState<{ id: string; valor: number } | null>(null);
  if (!dados) return <Carregando />;
  const recebidas = dados.ofertas.filter((o) => o.recebida);
  const enviadas = dados.ofertas.filter((o) => !o.recebida);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Cartao titulo="Propostas recebidas">
        {!recebidas.length && <Vazio>Nenhuma proposta pelos seus jogadores.</Vazio>}
        <ul className="space-y-2">
          {recebidas.map((o) => (
            <li key={o.id} className="rounded-xl bg-lousa-3/50 p-3 text-sm">
              <div className="flex justify-between gap-2">
                <button className="font-semibold hover:text-canario" onClick={() => nav(`/jogador/${o.jogador}`)}>
                  {o.jogadorNome} ({o.jogadorPos}, {o.jogadorOvr})
                </button>
                <span className="text-xs text-giz-3">{STATUS[o.status] ?? o.status}</span>
              </div>
              <div className="text-giz-2">
                {o.deNome} oferece <b>{dinheiro(o.valor)}</b> ({o.tipo}){o.trocaNome ? ` + ${o.trocaNome}` : ''}
                {o.revendaPct ? ` · ${o.revendaPct}% de revenda` : ''}
                {o.opcaoCompra ? ` · opção ${dinheiro(o.opcaoCompra)}` : ''}
              </div>
              {o.status === 'pendente' && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button className="btn btn-primario px-3 py-1.5" onClick={() => comando({ tipo: 'responder_oferta', oferta: o.id, acao: 'aceitar' })}>
                    Aceitar
                  </button>
                  <button className="btn btn-sec px-3 py-1.5" onClick={() => setContra({ id: o.id, valor: Math.round((o.valor * 1.3) / 50000) * 50000 })}>
                    Contraproposta
                  </button>
                  <button className="btn btn-fantasma px-3 py-1.5" onClick={() => comando({ tipo: 'responder_oferta', oferta: o.id, acao: 'recusar' })}>
                    Recusar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Cartao>
      <Cartao titulo="Minhas negociações">
        {!enviadas.length && <Vazio>Nenhuma negociação em andamento.</Vazio>}
        <ul className="space-y-2">
          {enviadas.map((o) => (
            <li key={o.id} className="rounded-xl bg-lousa-3/50 p-3 text-sm">
              <div className="flex justify-between gap-2">
                <button className="font-semibold hover:text-canario" onClick={() => nav(`/jogador/${o.jogador}`)}>
                  {o.jogadorNome} ({o.jogadorPos}, {o.jogadorOvr})
                </button>
                <span className={`text-xs ${o.status === 'concluida' ? 'text-grama' : o.status.startsWith('recusada') ? 'text-tijolo' : 'text-giz-3'}`}>{STATUS[o.status] ?? o.status}</span>
              </div>
              <div className="text-giz-2">
                {o.paraNome} · {dinheiro(o.valor)} ({o.tipo})
              </div>
              {o.msg && <div className="mt-1 text-xs italic text-giz-3">{o.msg}</div>}
              {o.status === 'contraproposta' && o.contra && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="text-xs">Pedem {dinheiro(o.contra.valor)}</span>
                  <button className="btn btn-primario px-3 py-1.5" onClick={() => comando({ tipo: 'resposta_contraproposta', oferta: o.id, aceitar: true })}>
                    Aceitar
                  </button>
                  <button className="btn btn-fantasma px-3 py-1.5" onClick={() => comando({ tipo: 'resposta_contraproposta', oferta: o.id, aceitar: false })}>
                    Desistir
                  </button>
                </div>
              )}
              {(o.status === 'negociando' || o.status === 'aceita_clube') && o.aguardaHumano === 'comprador' && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {o.exigencia && (
                    <span className="text-xs text-giz-2">
                      Pede {dinheiro(o.exigencia.salario)}/mês, luvas {dinheiro(o.exigencia.luvas)}, {o.exigencia.anos} anos
                    </span>
                  )}
                  <button className="btn btn-primario px-3 py-1.5" onClick={() => setContrato({ id: o.id, nome: o.jogadorNome, ex: o.exigencia })}>
                    Propor contrato
                  </button>
                </div>
              )}
              {['pendente', 'contraproposta', 'negociando', 'aceita_clube'].includes(o.status) && (
                <button className="btn btn-fantasma mt-1 px-2 py-1 text-xs" onClick={() => comando({ tipo: 'cancelar_oferta', oferta: o.id })}>
                  Cancelar negociação
                </button>
              )}
            </li>
          ))}
        </ul>
      </Cartao>
      {contra && (
        <Modal aberto onFechar={() => setContra(null)} titulo="Contraproposta">
          <label>
            <span className="etiqueta">Quanto você pede (R$)</span>
            <input type="number" className="campo-input" step={50000} value={contra.valor} onChange={(e) => setContra({ ...contra, valor: Number(e.target.value) })} />
          </label>
          <div className="mt-3 flex justify-end">
            <button
              className="btn btn-primario"
              onClick={async () => {
                await comando({ tipo: 'responder_oferta', oferta: contra.id, acao: 'contraproposta', valor: contra.valor });
                setContra(null);
              }}
            >
              Enviar
            </button>
          </div>
        </Modal>
      )}
      {contrato && <ContratoModal {...contrato} onFechar={() => setContrato(null)} />}
    </div>
  );
}

function ContratoModal({ id, nome, ex, onFechar }: { id: string; nome: string; ex?: { salario: number; luvas: number; anos: number }; onFechar: () => void }) {
  const comando = useJogo((s) => s.comando);
  const [salario, setSalario] = useState(ex?.salario ?? 10000);
  const [luvas, setLuvas] = useState(ex?.luvas ?? 30000);
  const [anos, setAnos] = useState(ex?.anos ?? 3);
  return (
    <Modal aberto onFechar={onFechar} titulo={`Contrato de ${nome}`}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          <span className="etiqueta">Salário</span>
          <input type="number" className="campo-input" step={1000} value={salario} onChange={(e) => setSalario(Number(e.target.value))} />
        </label>
        <label>
          <span className="etiqueta">Luvas</span>
          <input type="number" className="campo-input" step={10000} value={luvas} onChange={(e) => setLuvas(Number(e.target.value))} />
        </label>
        <label>
          <span className="etiqueta">Anos</span>
          <input type="number" className="campo-input" min={1} max={5} value={anos} onChange={(e) => setAnos(Number(e.target.value))} />
        </label>
      </div>
      <div className="mt-3 flex justify-end">
        <button
          className="btn btn-primario"
          onClick={async () => {
            const r = await comando({ tipo: 'contrato', oferta: id, salario, luvas, anos });
            if (r.ok) onFechar();
          }}
        >
          Oferecer contrato
        </button>
      </div>
    </Modal>
  );
}

const COR_INTERESSE = { alto: 'text-grama', medio: 'text-canario', baixo: 'text-[#ff9a52]', nenhum: 'text-tijolo' } as const;
const NOME_INTERESSE = { alto: 'interesse alto', medio: 'interesse médio', baixo: 'interesse baixo', nenhum: 'não quer vir' } as const;

function Selo({ children, cor }: { children: React.ReactNode; cor: string }) {
  return <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none ${cor}`}>{children}</span>;
}

/** Lista do mercado (inspirada no print enviado): posição, rosto, bandeira, clube, idade, interesse, valor e overall. */
function ListaMercado({ jogadores, onClick }: { jogadores: LinhaJogador[]; onClick: (id: string) => void }) {
  return (
    <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-lousa-2">
      {jogadores.map((j) => (
        <li key={j.id}>
          <button onClick={() => onClick(j.id)} className="flex w-full items-center gap-2.5 px-3 py-3 text-left transition hover:bg-lousa-3 sm:gap-3 sm:px-4">
            <span className="num hidden w-9 shrink-0 text-sm font-bold text-giz-3 sm:block">{j.pos}</span>
            <Rosto id={j.asset} nac={j.nac} tamanho={44} />
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-1.5">
                {j.nacCores && <Bandeira id={j.nac} cores={j.nacCores} tamanho={13} />}
                <span className="truncate text-[15px] font-semibold">{j.apelido}</span>
                {j.suspenso && <Selo cor="bg-canario text-[#1a1600]">susp</Selo>}
                {j.lesao && <Selo cor="bg-tijolo-suave text-tijolo">lesão</Selo>}
                {j.emprestado && <Selo cor="bg-[#3a1d3b] text-[#ff9bf0]">emp</Selo>}
                {!j.clube && <Selo cor="bg-grama-suave text-grama">livre</Selo>}
                {j.listado && <Selo cor="bg-ceu-suave text-ceu">à venda</Selo>}
              </span>
              <span className="block truncate text-sm text-giz-2">
                {j.pos} · {j.clubeNome || 'sem clube'}
              </span>
              <span className="block truncate text-sm text-giz-3">
                {j.idade} anos{j.interesse && <span className={COR_INTERESSE[j.interesse]}> · {NOME_INTERESSE[j.interesse]}</span>}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="num block text-sm font-bold leading-none sm:text-lg">{dinheiro(j.valor)}</span>
              <span className="hidden text-xs text-giz-3 sm:inline">valor</span>
            </span>
            <span className="sm:hidden">
              <Ovr v={j.ovr} />
            </span>
            <span className="hidden sm:inline-flex">
              <Ovr v={j.ovr} grande />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Buscar({ shortlist = false }: { shortlist?: boolean }) {
  const [texto, setTexto] = useState('');
  const [pos, setPos] = useState<Pos | ''>('');
  const [idadeMax, setIdadeMax] = useState(0);
  const [ovrMin, setOvrMin] = useState(0);
  const [valorMax, setValorMax] = useState(0);
  const [regiao, setRegiao] = useState('');
  const [livres, setLivres] = useState(false);
  const [listados, setListados] = useState(false);
  const [filtros, setFiltros] = useState(false);
  const ativos = [regiao, idadeMax, ovrMin, valorMax, livres, listados].filter(Boolean).length;
  const t = useDebounce(texto, 300);
  const { dados, carregando } = useView('mercadoBusca', { texto: t, pos, idadeMax: idadeMax || undefined, ovrMin: ovrMin || undefined, valorMax: valorMax || undefined, regiao: regiao || undefined, livres, listados, shortlist });
  const nav = useNavigate();
  return (
    <Cartao>
      {!shortlist && (
        <>
        <div className="mb-3 flex flex-wrap gap-2">
          <input className="campo-input min-w-0 flex-1 basis-48" placeholder="Nome ou clube…" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Buscar jogador" />
          <select className="campo-input w-auto" value={pos} onChange={(e) => setPos(e.target.value as Pos | '')} aria-label="Posição">
            <option value="">Todas as posições</option>
            {['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <button className={`btn ${filtros || ativos ? 'btn-primario' : 'btn-sec'}`} onClick={() => setFiltros(!filtros)} aria-expanded={filtros}>
            Filtros{ativos ? ` (${ativos})` : ''} {filtros ? '▴' : '▾'}
          </button>
        </div>
        {filtros && (
        <div className="surgir mb-3 grid gap-2 rounded-xl border border-borda bg-lousa-3 p-3 sm:grid-cols-4">
          <select className="campo-input" value={regiao} onChange={(e) => setRegiao(e.target.value)}>
            <option value="">Qualquer região</option>
            <option value="BR">Brasil</option>
            <option value="AMS">América do Sul</option>
            <option value="EUR">Europa</option>
            <option value="OUT">Resto do mundo</option>
          </select>
          <label className="text-xs">
            <span className="etiqueta">Idade máx.</span>
            <input type="number" className="campo-input" value={idadeMax || ''} onChange={(e) => setIdadeMax(Number(e.target.value))} />
          </label>
          <label className="text-xs">
            <span className="etiqueta">Overall mín.</span>
            <input type="number" className="campo-input" value={ovrMin || ''} onChange={(e) => setOvrMin(Number(e.target.value))} />
          </label>
          <label className="text-xs">
            <span className="etiqueta">Valor máx. (R$ mi)</span>
            <input type="number" className="campo-input" value={valorMax ? valorMax / 1e6 : ''} onChange={(e) => setValorMax(Number(e.target.value) * 1e6)} />
          </label>
          <div className="flex flex-col justify-end gap-1 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={livres} onChange={(e) => setLivres(e.target.checked)} /> Só livres
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={listados} onChange={(e) => setListados(e.target.checked)} /> Só negociáveis
            </label>
          </div>
        </div>
        )}
        </>
      )}
      {carregando && !dados ? <Carregando /> : dados?.length ? <ListaMercado jogadores={dados} onClick={(id) => nav(`/jogador/${id}`)} /> : <Vazio>{shortlist ? 'Sua shortlist está vazia. Adicione jogadores pela ficha deles.' : 'Nenhum jogador encontrado.'}</Vazio>}
      <p className="mt-2 text-xs text-giz-3">Overall e potencial de jogadores de outros clubes são estimativas dos seus olheiros — quanto maior o conhecimento, mais precisas.</p>
    </Cartao>
  );
}

function Olheiros() {
  const { dados } = useView('estrutura');
  const comando = useJogo((s) => s.comando);
  const { dados: r } = useView('resumo');
  const [sel, setSel] = useState<string[]>([]);
  void r;
  if (!dados) return <Carregando />;
  const nivel = dados.itens.find((i) => i.tipo === 'scout')?.nivel ?? 1;
  const max = Math.max(1, Math.ceil(nivel / 3));
  const regs = [
    { v: 'BR', nome: 'Brasil' },
    { v: 'AMS', nome: 'América do Sul' },
    { v: 'EUR', nome: 'Europa' },
    { v: 'OUT', nome: 'Resto do mundo' },
  ];
  return (
    <Cartao titulo="Rede de olheiros">
      <p className="mb-3 text-sm text-giz-2">
        Nível do departamento de scouting: <b>{nivel}</b>. Você pode cobrir até <b>{max}</b> região(ões) ao mesmo tempo. Olheiros revelam atributos e potencial dos jogadores da região ao longo dos dias; jogadores da shortlist são observados com prioridade.
      </p>
      <div className="flex flex-wrap gap-2">
        {regs.map((g) => (
          <button key={g.v} className={`btn ${sel.includes(g.v) ? 'btn-primario' : 'btn-sec'}`} onClick={() => setSel((s) => (s.includes(g.v) ? s.filter((x) => x !== g.v) : [...s, g.v].slice(-max)))}>
            {g.nome}
          </button>
        ))}
      </div>
      <button className="btn btn-primario mt-3" onClick={() => comando({ tipo: 'olheiros', regioes: sel as never })}>
        Enviar olheiros
      </button>
    </Cartao>
  );
}

function Transferencias() {
  const { dados } = useView('transferencias');
  if (!dados) return <Carregando />;
  return (
    <Cartao titulo="Últimas transferências">
      <ul className="divide-y divide-white/5 text-sm">
        {dados.map((t, i) => (
          <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5">
            <span>
              <span className="mr-2 text-xs text-giz-3">{t.data}</span>
              <b>{t.nome}</b> {t.deNome} → {t.paraNome}
            </span>
            <span className="num text-giz-2">{t.valor ? dinheiro(t.valor) : t.tipo === 'emprestimo' ? 'empréstimo' : t.tipo === 'retorno' ? 'retorno' : 'livre'}</span>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

export default function Mercado() {
  const [params, setParams] = useSearchParams();
  const aba = (params.get('aba') as Aba) || 'buscar';
  const r = useJogo((s) => s.resumo);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h1 className="titulo-placar text-2xl">Mercado</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${r?.janelaAberta ? 'bg-grama/20 text-grama' : 'bg-tijolo/20 text-tijolo'}`}>{r?.janelaAberta ? 'Janela aberta' : 'Janela fechada — só jogadores livres'}</span>
      </div>
      <Abas
        abas={[
          { id: 'buscar', nome: 'Buscar' },
          { id: 'shortlist', nome: 'Shortlist' },
          { id: 'negociacoes', nome: 'Negociações', badge: (r?.pendencias.ofertasRecebidas ?? 0) + (r?.pendencias.negociacoes ?? 0) },
          { id: 'olheiros', nome: 'Olheiros' },
          { id: 'transferencias', nome: 'Transferências' },
        ]}
        atual={aba}
        onChange={(a) => setParams({ aba: a })}
      />
      {aba === 'buscar' && <Buscar />}
      {aba === 'shortlist' && <Buscar shortlist />}
      {aba === 'negociacoes' && <Negociacoes />}
      {aba === 'olheiros' && <Olheiros />}
      {aba === 'transferencias' && <Transferencias />}
    </div>
  );
}

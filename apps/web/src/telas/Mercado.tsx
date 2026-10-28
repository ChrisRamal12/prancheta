import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Pos, TipoOferta } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import type React from 'react';
import { Abas, Cartao, Carregando, Modal, Ovr, passoDinheiro, Regua, Seletor, useDebounce, Vazio } from '../ui/comp';
import { dinheiro } from '../ui/format';
import { Bandeira, Rosto } from '../ui/assets';
import type { LinhaJogador, OrdemMercado } from '../engine/views';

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
  leilao: 'Leilão aberto — fecha amanhã e o maior pacote leva',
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
  // compras saem da verba que a diretoria libera (confiança no técnico), não do caixa inteiro
  const verba = useJogo((s) => s.resumo?.clube?.verba ?? s.resumo?.clube?.caixa ?? 0);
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
      {(() => {
        const ref = Math.max(dados.valorAtual, dados.precoPedido || 0, 100_000);
        const maxValor = Math.max(ref * 2.2, dados.multa && dados.multa < ref * 4 ? dados.multa : 0, 200_000);
        const pv = passoDinheiro(maxValor);
        const marcasValor = [
          { v: dados.valorAtual, rotulo: 'valor', cor: 'var(--color-giz-2)' },
          ...(dados.precoPedido ? [{ v: dados.precoPedido, rotulo: 'pedida', cor: 'var(--color-canario)' }] : []),
          ...(verba > 0 && verba < maxValor ? [{ v: verba, rotulo: 'sua verba', cor: 'var(--color-tijolo)' }] : []),
        ];
        const salAtual = dados.linha.salario || 5_000;
        const maxSal = Math.max(salAtual * 3, 20_000);
        const maxLuvas = Math.max(salAtual * 24, 100_000);
        const acimaDaVerba = !livre && tipo !== 'emprestimo' && (tipo === 'multa' ? (dados.multa ?? 0) : valor) > verba;
        return (
          <div className="mt-3 space-y-3">
            {!livre && tipo !== 'multa' && (
              <Regua
                rotulo={tipo === 'emprestimo' ? 'Taxa de empréstimo' : 'Valor da proposta'}
                valor={valor}
                onChange={setValor}
                min={0}
                max={tipo === 'emprestimo' ? Math.max(ref * 0.5, 100_000) : maxValor}
                passo={tipo === 'emprestimo' ? passoDinheiro(Math.max(ref * 0.5, 100_000)) : pv}
                formatar={dinheiro}
                marcas={tipo === 'emprestimo' ? [] : marcasValor}
                dica={acimaDaVerba ? <span className="text-tijolo">Acima da verba liberada pela diretoria ({dinheiro(verba)}).</span> : dados.precoPedido && valor < dados.precoPedido * 0.85 ? 'Bem abaixo da pedida: o clube deve recusar ou contrapropor.' : undefined}
              />
            )}
            {!livre && (tipo === 'compra' || tipo === 'troca') && (
              <Regua rotulo="% de revenda ao vendedor" valor={revenda} onChange={setRevenda} min={0} max={50} passo={5} formatar={(v) => `${v}%`} dica="Parte de uma venda futura que fica com o clube vendedor (ajuda a baixar o preço)." />
            )}
            {tipo === 'emprestimo' && (
              <>
                <Regua rotulo="Duração do empréstimo" valor={meses} onChange={setMeses} min={3} max={24} passo={1} formatar={(v) => `${v} meses`} />
                <Regua rotulo="Opção de compra" valor={opcao} onChange={setOpcao} min={0} max={Math.max(ref * 2.5, 200_000)} passo={passoDinheiro(Math.max(ref * 2.5, 200_000))} formatar={(v) => (v ? dinheiro(v) : 'sem opção')} marcas={[{ v: dados.valorAtual, rotulo: 'valor' }]} />
                <Regua rotulo="Salário pago pelo clube dono" valor={pctSal} onChange={setPctSal} min={0} max={100} passo={10} formatar={(v) => `${v}%`} />
              </>
            )}
            {tipo === 'troca' && (
              <label className="block">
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
            {tipo !== 'emprestimo' && (
              <div className="space-y-3 rounded-xl border border-borda p-3">
                <div className="etiqueta">Termos pessoais — se o jogador aceitar, fecha direto</div>
                <Regua rotulo="Salário mensal" valor={salario} onChange={setSalario} min={Math.round(salAtual * 0.5 / 500) * 500} max={maxSal} passo={passoDinheiro(maxSal)} formatar={dinheiro} marcas={[{ v: salAtual, rotulo: 'atual', cor: 'var(--color-giz-2)' }]} />
                <Regua rotulo="Luvas" valor={luvas} onChange={setLuvas} min={0} max={maxLuvas} passo={passoDinheiro(maxLuvas)} formatar={dinheiro} />
                <Regua rotulo="Contrato" valor={anos} onChange={setAnos} min={1} max={5} passo={1} formatar={(v) => `${v} ano${v > 1 ? 's' : ''}`} />
                <p className="text-xs text-giz-3">Empresário: {dados.agente}.</p>
              </div>
            )}
          </div>
        );
      })()}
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
          <Regua
            rotulo="Quanto você pede"
            valor={contra.valor}
            onChange={(v) => setContra({ ...contra, valor: v })}
            min={0}
            max={Math.max(contra.valor * 3, 500_000)}
            passo={passoDinheiro(Math.max(contra.valor * 3, 500_000))}
            formatar={dinheiro}
          />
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
      <div className="space-y-3">
        <Regua rotulo="Salário mensal" valor={salario} onChange={setSalario} min={0} max={Math.max((ex?.salario ?? 10_000) * 2.5, 20_000)} passo={passoDinheiro(Math.max((ex?.salario ?? 10_000) * 2.5, 20_000))} formatar={dinheiro} marcas={ex ? [{ v: ex.salario, rotulo: 'pedido', cor: 'var(--color-canario)' }] : []} />
        <Regua rotulo="Luvas" valor={luvas} onChange={setLuvas} min={0} max={Math.max((ex?.luvas ?? 30_000) * 2.5, 100_000)} passo={passoDinheiro(Math.max((ex?.luvas ?? 30_000) * 2.5, 100_000))} formatar={dinheiro} marcas={ex ? [{ v: ex.luvas, rotulo: 'pedido', cor: 'var(--color-canario)' }] : []} />
        <Regua rotulo="Contrato" valor={anos} onChange={setAnos} min={1} max={5} passo={1} formatar={(v) => `${v} ano${v > 1 ? 's' : ''}`} />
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

const POR_PAGINA = 40;
const POSICOES: Pos[] = ['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'];
const SETORES: { nome: string; pos: Pos[] }[] = [
  { nome: 'Defesa', pos: ['ZAG', 'LD', 'LE'] },
  { nome: 'Meio', pos: ['VOL', 'MC', 'MEI'] },
  { nome: 'Ataque', pos: ['PD', 'PE', 'ATA'] },
];
const ORDENS: { v: OrdemMercado; nome: string }[] = [
  { v: 'ovr', nome: 'Maior overall' },
  { v: 'pot', nome: 'Maior potencial' },
  { v: 'valor', nome: 'Menor valor' },
  { v: 'salario', nome: 'Menor salário' },
  { v: 'idade', nome: 'Mais novos' },
];

interface Filtros {
  texto: string;
  posicoes: Pos[];
  posSecundaria: boolean;
  idadeMin: number;
  idadeMax: number;
  ovrMin: number;
  potMin: number;
  /** em R$ milhões */
  valorMax: number;
  /** em R$ mil por mês */
  salarioMax: number;
  nac: string;
  regiao: string;
  livres: boolean;
  listados: boolean;
  contratoAcabando: boolean;
  ordem: OrdemMercado;
}
const SEM_FILTROS: Filtros = { texto: '', posicoes: [], posSecundaria: false, idadeMin: 0, idadeMax: 0, ovrMin: 0, potMin: 0, valorMax: 0, salarioMax: 0, nac: '', regiao: '', livres: false, listados: false, contratoAcabando: false, ordem: 'ovr' };
const ATALHOS: { nome: string; f: Partial<Filtros> }[] = [
  { nome: 'Promessas (até 21)', f: { idadeMax: 21, potMin: 75, ordem: 'pot' } },
  { nome: 'Contrato acabando', f: { contratoAcabando: true } },
  { nome: 'Sem clube', f: { livres: true } },
  { nome: 'Negociáveis', f: { listados: true } },
  { nome: 'Baratos (até R$ 5 mi)', f: { valorMax: 5 } },
];

// os filtros sobrevivem à ida e volta da ficha do jogador (só nesta aba do navegador)
const CHAVE_FILTROS = 'prancheta:mercado:filtros';
function lerFiltros(): Filtros {
  try {
    return { ...SEM_FILTROS, ...(JSON.parse(sessionStorage.getItem(CHAVE_FILTROS) ?? '{}') as Partial<Filtros>) };
  } catch {
    return SEM_FILTROS;
  }
}

/** Quantos filtros (além do texto e da ordem) estão ligados. */
function contarFiltros(f: Filtros): number {
  return [f.posicoes.length > 0, f.idadeMin, f.idadeMax, f.ovrMin, f.potMin, f.valorMax, f.salarioMax, f.nac, f.regiao, f.livres, f.listados, f.contratoAcabando].filter(Boolean).length;
}

function CampoNum({ rotulo, valor, onChange, passo = 1 }: { rotulo: string; valor: number; onChange: (v: number) => void; passo?: number }) {
  return (
    <label className="block min-w-0">
      <span className="etiqueta mb-1 block truncate">{rotulo}</span>
      <input type="number" inputMode="decimal" min={0} step={passo} className="campo-input" value={valor || ''} onChange={(e) => onChange(Math.max(0, Number(e.target.value)))} />
    </label>
  );
}

const COR_INTERESSE = { alto: 'text-grama', medio: 'text-canario', baixo: 'text-[#ff9a52]', nenhum: 'text-tijolo' } as const;
const NOME_INTERESSE = { alto: 'interesse alto', medio: 'interesse médio', baixo: 'interesse baixo', nenhum: 'não quer vir' } as const;

function Selo({ children, cor }: { children: React.ReactNode; cor: string }) {
  return <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none ${cor}`}>{children}</span>;
}

/** Lista do mercado: posição, rosto, bandeira, clube, idade, interesse em vir, valor e overall. */
function ListaMercado({ jogadores, onClick }: { jogadores: LinhaJogador[]; onClick: (id: string) => void }) {
  return (
    <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-lousa-2">
      {jogadores.map((j) => (
        <li key={j.id}>
          <button onClick={() => onClick(j.id)} className="flex min-h-11 w-full items-center gap-2.5 px-3 py-3 text-left transition sm:gap-3 sm:px-4 [@media(hover:hover)]:hover:bg-lousa-3">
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
  const [f, setF] = useState<Filtros>(() => (shortlist ? SEM_FILTROS : lerFiltros()));
  // no celular os filtros começam recolhidos para os resultados aparecerem logo
  const [aberto, setAberto] = useState(() => window.matchMedia('(min-width: 640px)').matches);
  useEffect(() => {
    if (shortlist) return;
    try {
      sessionStorage.setItem(CHAVE_FILTROS, JSON.stringify(f));
    } catch {
      /* armazenamento indisponível */
    }
  }, [f, shortlist]);
  const upd = (p: Partial<Filtros>) => setF((x) => ({ ...x, ...p }));
  const alternarPos = (ps: Pos[]) => {
    const todas = ps.every((p) => f.posicoes.includes(p));
    upd({ posicoes: todas ? f.posicoes.filter((p) => !ps.includes(p)) : [...new Set([...f.posicoes, ...ps])] });
  };
  const t = useDebounce(f.texto, 300);
  const nac = useDebounce(f.nac, 300);
  const args = shortlist
    ? { shortlist: true, ordem: f.ordem }
    : {
        texto: t,
        posicoes: f.posicoes,
        posSecundaria: f.posSecundaria,
        idadeMin: f.idadeMin || undefined,
        idadeMax: f.idadeMax || undefined,
        ovrMin: f.ovrMin || undefined,
        potMin: f.potMin || undefined,
        valorMax: f.valorMax ? f.valorMax * 1e6 : undefined,
        salarioMax: f.salarioMax ? f.salarioMax * 1e3 : undefined,
        nac: nac.length === 3 ? nac : undefined,
        regiao: f.regiao || undefined,
        livres: f.livres,
        listados: f.listados,
        contratoAcabando: f.contratoAcabando,
        ordem: f.ordem,
      };
  const { dados, carregando } = useView('mercadoBusca', args);
  const nav = useNavigate();
  // mostra os resultados aos poucos: 150 linhas com foto de uma vez pesam no celular
  const [qtd, setQtd] = useState(POR_PAGINA);
  const chaveArgs = JSON.stringify(args);
  useEffect(() => setQtd(POR_PAGINA), [chaveArgs]);
  const n = contarFiltros(f);
  const chip = (ativo: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold transition pointer-coarse:min-h-10 ${ativo ? 'border-canario bg-canario text-[#1a1600]' : 'border-borda bg-lousa-3 text-giz-2'}`;
  return (
    <Cartao>
      {!shortlist && (
        <div className="mb-3 space-y-3">
          <div className="flex gap-2">
            <input className="campo-input" type="search" enterKeyHint="search" placeholder="Nome ou clube…" value={f.texto} onChange={(e) => upd({ texto: e.target.value })} aria-label="Buscar por nome ou clube" />
            <button className={`btn shrink-0 ${n ? 'btn-primario' : 'btn-sec'}`} onClick={() => setAberto((x) => !x)} aria-expanded={aberto}>
              Filtros{n ? ` (${n})` : ''} {aberto ? '▴' : '▾'}
            </button>
          </div>
          <div className="rolagem-fina -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {ATALHOS.map((a) => (
              <button key={a.nome} className={`${chip(false)} shrink-0 text-xs`} onClick={() => setF({ ...SEM_FILTROS, texto: f.texto, ...a.f })}>
                {a.nome}
              </button>
            ))}
          </div>
          {aberto && (
            <div className="surgir space-y-3 rounded-xl border border-borda bg-fundo-inset p-3">
              <div>
                <span className="etiqueta mb-1 block">Posições</span>
                <div className="flex flex-wrap gap-1.5">
                  <button className={chip(!f.posicoes.length)} onClick={() => upd({ posicoes: [] })}>
                    Todas
                  </button>
                  {SETORES.map((g) => (
                    <button key={g.nome} className={chip(g.pos.every((p) => f.posicoes.includes(p)))} onClick={() => alternarPos(g.pos)}>
                      {g.nome}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {POSICOES.map((p) => (
                    <button key={p} className={`${chip(f.posicoes.includes(p))} num min-w-12`} onClick={() => alternarPos([p])}>
                      {p}
                    </button>
                  ))}
                </div>
                <label className="mt-2 flex min-h-10 items-center gap-2 text-sm text-giz-2">
                  <input type="checkbox" checked={f.posSecundaria} onChange={(e) => upd({ posSecundaria: e.target.checked })} /> Incluir quem joga na posição como secundária
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <CampoNum rotulo="Idade mín." valor={f.idadeMin} onChange={(v) => upd({ idadeMin: v })} />
                <CampoNum rotulo="Idade máx." valor={f.idadeMax} onChange={(v) => upd({ idadeMax: v })} />
                <CampoNum rotulo="Overall mín." valor={f.ovrMin} onChange={(v) => upd({ ovrMin: v })} />
                <CampoNum rotulo="Potencial mín." valor={f.potMin} onChange={(v) => upd({ potMin: v })} />
                <CampoNum rotulo="Valor máx. (R$ mi)" valor={f.valorMax} passo={0.5} onChange={(v) => upd({ valorMax: v })} />
                <CampoNum rotulo="Salário máx. (R$ mil/mês)" valor={f.salarioMax} passo={10} onChange={(v) => upd({ salarioMax: v })} />
                <label className="block min-w-0">
                  <span className="etiqueta mb-1 block">Nacionalidade</span>
                  <input className="campo-input uppercase" maxLength={3} placeholder="Ex.: ARG" value={f.nac} onChange={(e) => upd({ nac: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} autoCapitalize="characters" />
                </label>
                <label className="block min-w-0">
                  <span className="etiqueta mb-1 block">Região</span>
                  <select className="campo-input" value={f.regiao} onChange={(e) => upd({ regiao: e.target.value })}>
                    <option value="">Qualquer</option>
                    <option value="BR">Brasil</option>
                    <option value="AMS">América do Sul</option>
                    <option value="EUR">Europa</option>
                    <option value="OUT">Resto do mundo</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-x-4 text-sm">
                <label className="flex min-h-10 items-center gap-2">
                  <input type="checkbox" checked={f.livres} onChange={(e) => upd({ livres: e.target.checked })} /> Só sem clube
                </label>
                <label className="flex min-h-10 items-center gap-2">
                  <input type="checkbox" checked={f.listados} onChange={(e) => upd({ listados: e.target.checked })} /> Só negociáveis
                </label>
                <label className="flex min-h-10 items-center gap-2">
                  <input type="checkbox" checked={f.contratoAcabando} onChange={(e) => upd({ contratoAcabando: e.target.checked })} /> Contrato acabando (até 6 meses)
                </label>
              </div>
              {n > 0 && (
                <button className="btn btn-fantasma w-full sm:w-auto" onClick={() => setF({ ...SEM_FILTROS, texto: f.texto, ordem: f.ordem })}>
                  Limpar filtros
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-giz-2">{dados ? (dados.total > dados.lista.length ? `${dados.total} jogadores · lista com os ${dados.lista.length} primeiros` : `${dados.total} jogador${dados.total === 1 ? '' : 'es'}`) : '…'}</span>
        <label className="flex items-center gap-2">
          <span className="etiqueta shrink-0">Ordenar</span>
          <select className="campo-input w-auto py-1.5" value={f.ordem} onChange={(e) => upd({ ordem: e.target.value as OrdemMercado })}>
            {ORDENS.map((o) => (
              <option key={o.v} value={o.v}>
                {o.nome}
              </option>
            ))}
          </select>
        </label>
      </div>
      {carregando && !dados ? <Carregando /> : dados?.lista.length ? (
        <>
          <ListaMercado jogadores={dados.lista.slice(0, qtd)} onClick={(id) => nav(`/jogador/${id}`)} />
          {dados.lista.length > qtd && (
            <button className="btn btn-sec mt-2 w-full" onClick={() => setQtd((q) => q + POR_PAGINA)}>
              Mostrar mais ({dados.lista.length - qtd})
            </button>
          )}
        </>
      ) : <Vazio>{shortlist ? 'Sua shortlist está vazia. Adicione jogadores pela ficha deles.' : 'Nenhum jogador encontrado com esses filtros.'}</Vazio>}
      <p className="mt-2 text-xs text-giz-3">Overall e potencial de jogadores de outros clubes são estimativas dos seus olheiros: do seu país você tem uma boa ideia; de fora, quase nada até pedir observação. O filtro e a ordem por potencial usam o meio da faixa estimada.</p>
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
        Nível do departamento de scouting: <b>{nivel}</b>. Você pode cobrir até <b>{max}</b> região(ões) ao mesmo tempo. Olheiros revelam atributos e potencial dos jogadores da região ao longo dos dias; jogadores da shortlist são observados com prioridade. Para um jogador específico, use “Pedir observação” na ficha dele: o relatório chega em 3 dias (mesmo país) ou 7 (de fora) e revela mais quanto mais estrelas tiver o departamento.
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

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motor } from '../engine/client';
import type { ViewData } from '../engine/views';
import { useJogo } from '../store';
import { listarSaves, salvarJogo } from '../persist';
import { cabeNovaCarreira, pedirApoio } from '../liga/apoio';
import { Escudo, Bandeira } from '../ui/assets';
import { Carregando, Ovr, PosBadge, Seletor } from '../ui/comp';
import { Rosto } from '../ui/assets';
import { dinheiro, NOME_DIV } from '../ui/format';
import { Icone } from '../ui/icones';

export type ListaClubes = ViewData<'clubes'>;
export type ListaSelecoes = ViewData<'selecoesLista'>;

/** Seletor de clube reutilizado (solo e liga). */
export function EscolhaClube({ clubes, valor, onChange, ocupados = [] }: { clubes: ListaClubes; valor: string | null; onChange: (id: string) => void; ocupados?: string[] }) {
  const [div, setDiv] = useState<string>('A');
  const [busca, setBusca] = useState('');
  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const l = clubes.filter((c) => (t ? c.nome.toLowerCase().includes(t) || c.curto.toLowerCase().includes(t) || (c.uf ?? '').toLowerCase() === t : div === 'EXT' ? !!c.liga : div === 'X' ? !c.divisao && !c.liga : c.divisao === div));
    return div === 'EXT' && !t ? [...l].sort((a, b) => (a.ligaNome ?? '').localeCompare(b.ligaNome ?? '') || b.rep - a.rep) : l;
  }, [clubes, div, busca]);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Seletor valor={div} onChange={setDiv} opcoes={[...['A', 'B', 'C', 'D'].map((d) => ({ v: d, nome: NOME_DIV[d] })), { v: 'X', nome: 'Estaduais' }, ...(clubes.some((c) => c.liga) ? [{ v: 'EXT', nome: 'Exterior' }] : [])]} />
        <input className="campo-input max-w-56" placeholder="Buscar clube ou UF…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      <div className="grid max-h-[50vh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {lista.map((c) => {
          const ocupado = ocupados.includes(c.id) || c.humano;
          return (
            <button
              key={c.id}
              disabled={ocupado}
              onClick={() => onChange(c.id)}
              className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${valor === c.id ? 'border-canario bg-canario/10' : 'border-white/5 bg-lousa-3/50 hover:bg-lousa-3'} disabled:opacity-40`}
            >
              <Escudo id={c.asset} cores={c.cores} sigla={c.sigla} tamanho={34} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{c.curto}</div>
                <div className="truncate text-xs text-giz-3">
                  {c.uf ?? c.pais} · {c.divisao ? NOME_DIV[c.divisao] : c.ligaNome ?? 'sem divisão'} · caixa {dinheiro(c.caixa)}
                </div>
              </div>
              <div className="text-right">
                <div className="num text-lg font-bold text-canario">{c.forca}</div>
                <div className="text-[10px] text-giz-3">{ocupado ? 'ocupado' : 'força'}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Elenco = NonNullable<ViewData<'elenco'>>;

/** Prévia do elenco antes de assumir: titulares prováveis, média, folha e destaques. */
export function PreviaElenco({ clube }: { clube: string }) {
  const [dados, setDados] = useState<Elenco | null>(null);
  const [todos, setTodos] = useState(false);
  useEffect(() => {
    let vivo = true;
    setDados(null);
    setTodos(false);
    void motor.view('elenco', { clube }).then((d) => vivo && setDados(d as Elenco));
    return () => {
      vivo = false;
    };
  }, [clube]);
  if (!dados) return <Carregando texto="Abrindo o vestiário…" />;
  const porOvr = [...dados.jogadores].sort((a, b) => b.ovr - a.ovr);
  const top11 = porOvr.slice(0, 11);
  const media = top11.length ? Math.round(top11.reduce((s, j) => s + j.ovr, 0) / top11.length) : 0;
  const idadeMedia = dados.jogadores.length ? (dados.jogadores.reduce((s, j) => s + j.idade, 0) / dados.jogadores.length).toFixed(1) : '-';
  const jovens = dados.jogadores.filter((j) => j.idade <= 21 && j.pot && j.pot[1] >= j.ovr + 8).length;
  const lista = todos ? dados.jogadores : porOvr.slice(0, 8);
  return (
    <section className="cartao cartao-neon p-4" aria-label={`Elenco do ${dados.clube.nome}`}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Escudo id={dados.clube.id} cores={dados.clube.cores} sigla={dados.clube.sigla} tamanho={44} />
        <div className="min-w-0 flex-1">
          <p className="etiqueta">Vestiário</p>
          <h2 className="titulo-placar truncate text-2xl">Elenco do {dados.clube.nome}</h2>
        </div>
      </div>
      <ul className="mb-3 flex flex-wrap gap-2 text-sm">
        {[
          [String(media), 'média do time titular'],
          [String(dados.jogadores.length), 'jogadores'],
          [idadeMedia, 'idade média'],
          [dinheiro(dados.folha), 'folha/mês'],
          ...(jovens ? [[String(jovens), jovens === 1 ? 'promessa' : 'promessas']] : []),
        ].map(([n, t]) => (
          <li key={t} className="inline-flex items-center gap-1.5 rounded-full bg-white/[.07] px-3 py-1.5 ring-1 ring-white/10">
            <b className="font-semibold text-white">{n}</b> <span className="text-giz-2">{t}</span>
          </li>
        ))}
      </ul>
      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {lista.map((j) => (
          <li key={j.id} className={`linha-lista flex items-center gap-2 px-2 py-1.5 text-sm ${top11.includes(j) ? '' : 'opacity-75'}`}>
            <Rosto id={j.asset} nac={j.nac} tamanho={30} />
            <PosBadge pos={j.pos} />
            <span className="min-w-0 flex-1 truncate font-medium">{j.apelido}</span>
            <span className="num text-xs text-giz-3">{j.idade}a</span>
            <Ovr v={j.ovr} />
          </li>
        ))}
      </ul>
      <button className="btn btn-fantasma mt-2 text-sm" onClick={() => setTodos((t) => !t)}>
        {todos ? 'Ver só os destaques' : `Ver o elenco todo (${dados.jogadores.length})`}
      </button>
    </section>
  );
}

export function EscolhaSelecao({ selecoes, valor, onChange }: { selecoes: ListaSelecoes; valor: string | null; onChange: (id: string | null) => void }) {
  const [busca, setBusca] = useState('');
  const t = busca.trim().toLowerCase();
  return (
    <div>
      <input className="campo-input mb-2 max-w-64" placeholder="Buscar seleção…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="grid max-h-[40vh] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
        <button onClick={() => onChange(null)} className={`rounded-xl border p-2 text-left text-sm ${valor === null ? 'border-canario bg-canario/10' : 'border-white/5 bg-lousa-3/50'}`}>
          Nenhuma
        </button>
        {selecoes
          .filter((s) => !t || s.nome.toLowerCase().includes(t))
          .map((s) => (
            <button key={s.id} disabled={s.humano} onClick={() => onChange(s.id)} className={`flex items-center gap-2 rounded-xl border p-2 text-left text-sm ${valor === s.id ? 'border-canario bg-canario/10' : 'border-white/5 bg-lousa-3/50 hover:bg-lousa-3'} disabled:opacity-40`}>
              <Bandeira id={s.id} cores={s.cores} />
              <span className="min-w-0 flex-1 truncate">{s.nome}</span>
              {s.naCopa && <span title="Na Copa 2026">🏆</span>}
            </button>
          ))}
      </div>
    </div>
  );
}

export function NovoJogo() {
  const nav = useNavigate();
  const [clubes, setClubes] = useState<ListaClubes | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [clube, setClube] = useState<string | null>(null);
  const [exclusivo, setExclusivo] = useState(false);
  const [criando, setCriando] = useState(false);

  useEffect(() => {
    // sem semente: usa o mundo que a tela inicial já deixou montando em segundo plano
    motor
      .criarBase({})
      .then(async () => {
        setClubes(await motor.view('clubes', { jogaveis: true, exterior: true }));
      })
      .catch((e) => setErro(String(e?.message ?? e)));
  }, []);

  async function comecar() {
    if (!clube) return;
    // modo grátis: uma carreira por aparelho
    if (!cabeNovaCarreira((await listarSaves()).length)) return pedirApoio('saves');
    setCriando(true);
    useJogo.getState().setOcupado('Montando sua carreira…');
    try {
      if (exclusivo) await motor.aplicarNaBase([{ seq: 0, humano: 'solo', cmd: { tipo: 'admin_config', modo: 'exclusivo' }, admin: true }]);
      const r = await motor.aplicarNaBase([{ seq: 1, humano: 'solo', cmd: { tipo: 'assumir', nome: nome.trim() || 'Professor', clube } }]);
      if (!r[r.length - 1].ok) throw new Error(r[r.length - 1].msg);
      await motor.definirHumano('solo');
      const slot = 's' + Date.now().toString(36);
      await useJogo.getState().setCarregado('solo', slot);
      await salvarJogo(slot);
      nav('/jogo');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setCriando(false);
    } finally {
      useJogo.getState().setOcupado(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <button className="btn btn-fantasma mb-2" onClick={() => nav('/')}>
        ← Voltar
      </button>
      <h1 className="titulo-placar mb-4 text-4xl text-canario">Novo jogo</h1>
      {erro && <p className="mb-3 rounded-lg bg-tijolo/20 p-3 text-tijolo">{erro}</p>}
      {!clubes ? (
        <Carregando texto="Montando o mundo de 2026 (clubes, elencos, calendário)…" />
      ) : (
        <div className="space-y-4">
          <section className="cartao p-4">
            <label className="etiqueta mb-1 block" htmlFor="nome">
              Nome do treinador
            </label>
            <input id="nome" className="campo-input max-w-sm" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Professor Pardal" maxLength={40} />
          </section>
          <section className="cartao p-4">
            <h2 className="titulo-placar mb-2 text-xl">Clube</h2>
            <EscolhaClube clubes={clubes} valor={clube} onChange={setClube} />
          </section>
          {clube && <PreviaElenco clube={clube} />}
          <section className="cartao flex gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ceu-suave text-ceu">
              <Icone nome="selecao" />
            </span>
            <div>
              <h2 className="titulo-placar text-xl">Seleções</h2>
              <p className="text-sm text-giz-2">Ninguém começa numa seleção: as federações observam o seu trabalho no clube (aproveitamento, títulos e reputação) e mandam convites para a caixa de entrada. Quanto mais forte a seleção, maior a exigência.</p>
              <label className="mt-3 flex items-center gap-2 text-sm text-giz-2">
                <input type="checkbox" checked={exclusivo} onChange={(e) => setExclusivo(e.target.checked)} /> Modo exclusivo: aceitar uma seleção significa deixar o clube
              </label>
            </div>
          </section>
          <div className="flex justify-end">
            <button className="btn btn-primario px-6 py-3 text-base" disabled={criando || !clube} onClick={comecar}>
              {criando ? 'Preparando…' : 'Começar carreira'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

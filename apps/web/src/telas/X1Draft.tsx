import { useEffect, useState, type ReactNode } from 'react';
import { FORMACOES, NOMES_FORMACAO, ovrNaPosicao, type CartaDraft, type EscolhaDraft, type EstadoDraft, type Formacao, type MatchInput, type MatchOutput, type Raridade, type TeamSheet } from '@prancheta/engine';
import { Escudo, Rosto } from '../ui/assets';

/** Animação completa (pacote tremendo e rasgando): o primeiro pacote de cada um e os que trazem uma Lenda. */
export function aberturaCompleta(e: EstadoDraft): boolean {
  return e.rodada < 2 || e.pacote.some((c) => c.raridade === 'lenda');
}

/** Tempo até as cartas do pacote poderem ser escolhidas (ms): completo ou rápido. */
export function aberturaMs(e: EstadoDraft): number {
  return aberturaCompleta(e) ? 2600 : 700;
}

const NOME_RARIDADE: Record<Raridade, string> = { lenda: 'Lenda', ouro: 'Ouro', prata: 'Prata', bronze: 'Bronze' };

/** Figurinha de um jogador (frente da carta). */
export function Figurinha({ c, r, menor = false }: { c: Pick<CartaDraft, 'nome' | 'pos' | 'ovr' | 'nac' | 'clube' | 'idade' | 'asset'>; r: Raridade; menor?: boolean }) {
  return (
    <div className={`figurinha figurinha-${r} ${menor ? 'figurinha-menor' : ''}`}>
      {r === 'lenda' && <span className="figurinha-foil" aria-hidden />}
      <div className="flex items-start justify-between px-2.5 pt-2">
        <span className="leading-none">
          <span className="num block text-3xl font-black">{c.ovr}</span>
          <span className="block font-placar text-sm font-extrabold uppercase">{c.pos}</span>
        </span>
        <span className="font-placar text-[10px] font-bold uppercase tracking-widest opacity-80">{NOME_RARIDADE[r]}</span>
      </div>
      <div className="flex justify-center">
        <Rosto id={c.asset} nac={c.nac} tamanho={menor ? 54 : 72} />
      </div>
      <div className="mt-auto rounded-b-[14px] bg-black/35 px-2 py-1.5 text-center">
        <span className="block truncate font-placar text-base font-extrabold uppercase leading-tight">{c.nome}</span>
        <span className="block truncate text-[10px] opacity-80">
          {c.nac} · {c.clube} · {c.idade}a
        </span>
      </div>
    </div>
  );
}

/** Pacote abrindo: treme, rasga e as cartas sobem e viram uma a uma. */
function Pacote({ estado, podeEscolher, onEscolher, rotulo }: { estado: EstadoDraft; podeEscolher: boolean; onEscolher: (id: string) => void; rotulo: string }) {
  const [aberto, setAberto] = useState(false);
  const completo = aberturaCompleta(estado);
  useEffect(() => {
    setAberto(false);
    const t = setTimeout(() => setAberto(true), aberturaMs(estado));
    return () => clearTimeout(t);
  }, [estado.rodada]);
  // pacotes comuns: as cartas só deslizam (o draft anda mais rápido); a animação completa fica para os especiais
  if (!completo)
    return (
      <div key={estado.rodada} className="flex min-h-[220px] items-center justify-center">
        <ul className="flex flex-wrap justify-center gap-2 sm:gap-3" aria-label="Cartas do pacote">
          {estado.pacote.map((c, i) => (
            <li key={c.id} className="carta-rapida" style={{ animationDelay: `${i * 80}ms` }}>
              <button className="carta-escolha block disabled:cursor-default" disabled={!aberto || !podeEscolher} onClick={() => onEscolher(c.id)} aria-label={`Escolher ${c.nome}, ${c.pos}, ${c.ovr}`}>
                <Figurinha c={c} r={c.raridade} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <div key={estado.rodada} className="relative flex min-h-[300px] flex-col items-center justify-center">
      {estado.pacote.some((c) => c.raridade === 'lenda') && estado.rodada >= 2 && <p className="pilula absolute top-0 z-10">✨ Pacote especial: tem Lenda!</p>}
      {!aberto && (
        <div className="pacote" aria-hidden>
          <div className="pacote-topo" />
          <div className="pacote-corpo">
            <span className="font-placar text-2xl font-black italic uppercase leading-none">
              Pranch<span className="text-canario">eta</span>
            </span>
            <span className="mt-1 font-placar text-xs font-bold uppercase tracking-[0.3em]">{rotulo}</span>
            <span className="mt-2 text-3xl">⚽</span>
          </div>
        </div>
      )}
      <ul className={`flex flex-wrap justify-center gap-2 sm:gap-3 ${aberto ? '' : 'absolute inset-0 items-center'}`} aria-label="Cartas do pacote">
        {estado.pacote.map((c, i) => (
          <li key={c.id} className="carta-sai" style={{ animationDelay: `${1300 + i * 220}ms` }}>
            <button className="carta-vira block disabled:cursor-default" style={{ animationDelay: `${1450 + i * 220}ms` }} disabled={!aberto || !podeEscolher} onClick={() => onEscolher(c.id)} aria-label={`Escolher ${c.nome}, ${c.pos}, ${c.ovr}`}>
              <Figurinha c={c} r={c.raridade} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Time sendo montado: vagas da formação (preenchidas ou não) e o banco. */
function TimeDraft({ estado, lado, nome, destaque }: { estado: EstadoDraft; lado: 0 | 1; nome: string; destaque: boolean }) {
  const slots = FORMACOES[estado.formacoes[lado]];
  const escolhas = estado.escolhas[lado];
  const media = escolhas.filter((x) => x.vaga >= 0);
  const ovrMedio = media.length ? Math.round(media.reduce((s, x) => s + x.carta.ovr, 0) / media.length) : 0;
  return (
    <section className={`cartao p-3 ${destaque ? 'cartao-neon' : ''}`} aria-label={`Time de ${nome}`}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="titulo-placar truncate text-lg">{nome}</h3>
        <span className="shrink-0 text-xs text-giz-3">
          {NOMES_FORMACAO[estado.formacoes[lado]]} · média <b className="num text-canario">{ovrMedio || '–'}</b>
        </span>
      </div>
      <ul className="grid grid-cols-1 gap-1 text-sm">
        {slots.map((s, i) => {
          const x = escolhas.find((e) => e.vaga === i);
          return (
            <li key={i} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${x ? 'bg-white/[.06]' : 'border border-dashed border-white/10'}`}>
              <span className="w-9 shrink-0 font-placar text-xs font-bold text-giz-3">{s.pos}</span>
              <span className={`min-w-0 flex-1 truncate ${x ? 'font-semibold' : 'text-giz-3'}`}>{x?.carta.nome ?? '—'}</span>
              {x && <span className="num font-bold text-canario">{x.carta.ovr}</span>}
            </li>
          );
        })}
        {escolhas
          .filter((x) => x.vaga < 0)
          .map((x) => (
            <li key={x.carta.id} className="flex items-center gap-2 rounded-lg bg-white/[.03] px-2 py-1 text-giz-2">
              <span className="w-9 shrink-0 font-placar text-xs font-bold text-giz-3">RES</span>
              <span className="min-w-0 flex-1 truncate">
                {x.carta.nome} <span className="text-giz-3">({x.carta.pos})</span>
              </span>
              <span className="num font-bold">{x.carta.ovr}</span>
            </li>
          ))}
      </ul>
    </section>
  );
}

/**
 * Tela do draft: pacote da vez (com a animação) e os dois times se formando.
 * `prazoAte`: hora local em que o tempo da escolha acaba (o anfitrião escolhe a melhor carta sozinho).
 */
export function TelaDraft({ estado, meuLado, nomes, prazoAte, onEscolher }: { estado: EstadoDraft; meuLado: 0 | 1; nomes: [string, string]; prazoAte: number; onEscolher: (id: string) => void }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const minhaVez = estado.vez === meuLado && !estado.fim;
  const restam = Math.max(0, Math.ceil((prazoAte - agora) / 1000));
  const titulares = estado.escolhas[estado.vez].filter((x) => x.vaga >= 0).length < 11;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="pilula">
          Escolha {Math.min(estado.rodada + 1, estado.total)} de {estado.total} · Draft {estado.modo === 'mundial' ? 'Mundial' : 'Brasileirão'}
        </p>
        {!estado.fim && (
          <p className={`font-placar text-xl font-extrabold uppercase ${minhaVez ? 'text-canario' : 'text-giz-2'}`} aria-live="polite">
            {minhaVez ? 'Sua vez' : `Vez de ${nomes[estado.vez]}`} · <span className={`num ${restam <= 5 ? 'text-tijolo' : ''}`}>{restam}s</span>
          </p>
        )}
      </div>
      {estado.fim ? (
        <p className="cartao cartao-neon p-4 text-center font-placar text-2xl font-extrabold uppercase">Times fechados! A partida já vai começar…</p>
      ) : (
        <section className="cartao overflow-hidden p-4">
          <p className="mb-2 text-center text-sm text-giz-2">
            {minhaVez ? (titulares ? 'Escolha um jogador para uma vaga aberta do seu time.' : 'Escolha um reserva.') : `${nomes[estado.vez]} está abrindo o pacote…`}
          </p>
          <Pacote estado={estado} podeEscolher={minhaVez} onEscolher={onEscolher} rotulo={estado.modo === 'mundial' ? 'Mundial' : 'Brasileirão'} />
          {!minhaVez && <p className="mt-2 text-center text-xs text-giz-3">Se o tempo acabar, a melhor carta do pacote vai sozinha para o time.</p>}
        </section>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TimeDraft estado={estado} lado={meuLado} nome={`${nomes[meuLado]} (você)`} destaque={minhaVez} />
        <TimeDraft estado={estado} lado={(1 - meuLado) as 0 | 1} nome={nomes[1 - meuLado]} destaque={!minhaVez && !estado.fim} />
      </div>
    </div>
  );
}

/**
 * Ajuste final antes do apito: toque em dois jogadores (titular ou reserva) para trocá-los de lugar.
 * O número é quanto cada um rende na vaga (fora de posição rende menos).
 */
export function AjusteFinal({
  escolhas,
  formacao,
  titulares,
  reservas,
  onMudar,
  pronto,
  onPronto,
  prazoAte,
  rodape,
}: {
  escolhas: EscolhaDraft[];
  formacao: Formacao;
  titulares: string[];
  reservas: string[];
  onMudar: (titulares: string[], reservas: string[]) => void;
  pronto: boolean;
  onPronto: () => void;
  prazoAte?: number;
  rodape?: ReactNode;
}) {
  const [sel, setSel] = useState<{ lista: 't' | 'r'; i: number } | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!prazoAte) return;
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, [prazoAte]);
  const carta = new Map(escolhas.map((x) => [x.carta.id, x.carta]));
  const slots = FORMACOES[formacao];
  const tocar = (lista: 't' | 'r', i: number) => {
    if (pronto) return;
    if (!sel) return setSel({ lista, i });
    if (sel.lista === lista && sel.i === i) return setSel(null);
    const t = [...titulares];
    const r = [...reservas];
    const pegar = (l: 't' | 'r', k: number) => (l === 't' ? t[k] : r[k]);
    const por = (l: 't' | 'r', k: number, id: string) => (l === 't' ? (t[k] = id) : (r[k] = id));
    const a = pegar(sel.lista, sel.i);
    const b = pegar(lista, i);
    por(sel.lista, sel.i, b);
    por(lista, i, a);
    setSel(null);
    onMudar(t, r);
  };
  const media = Math.round(titulares.reduce((s, id, i) => s + ovrNaPosicao(carta.get(id)!, slots[i].pos), 0) / titulares.length);
  const restam = prazoAte ? Math.max(0, Math.ceil((prazoAte - agora) / 1000)) : null;
  const linha = (lista: 't' | 'r', i: number, id: string, pos: string | null) => {
    const c = carta.get(id)!;
    const naVaga = pos ? ovrNaPosicao(c, pos as CartaDraft['pos']) : c.ovr;
    const fora = !!pos && naVaga < c.ovr - 1;
    const ativo = sel?.lista === lista && sel.i === i;
    return (
      <li key={`${lista}${i}`}>
        <button onClick={() => tocar(lista, i)} disabled={pronto} className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition ${ativo ? 'bg-neon-escuro ring-2 ring-neon-claro' : 'bg-white/[.06] hover:bg-white/10'}`}>
          <span className="w-9 shrink-0 font-placar text-xs font-bold text-giz-3">{pos ?? 'RES'}</span>
          <Rosto id={c.asset} nac={c.nac} tamanho={26} />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {c.nome} <span className="font-normal text-giz-3">({c.pos})</span>
          </span>
          {fora && <span className="rounded bg-tijolo/20 px-1 text-[10px] font-bold text-tijolo">fora de posição</span>}
          <span className={`num w-7 text-right font-bold ${fora ? 'text-tijolo' : 'text-canario'}`}>{naVaga}</span>
        </button>
      </li>
    );
  };
  return (
    <section className="cartao cartao-neon space-y-3 p-4" aria-label="Ajuste final">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="titulo-placar text-2xl">Ajuste final</h2>
        <span className="text-sm text-giz-2">
          {NOMES_FORMACAO[formacao]} · rende <b className="num text-canario">{media}</b>
          {restam !== null && (
            <>
              {' '}
              · <b className={`num ${restam <= 10 ? 'text-tijolo' : ''}`}>{restam}s</b>
            </>
          )}
        </span>
      </div>
      <p className="text-sm text-giz-2">{sel ? 'Agora toque em quem vai trocar de lugar com ele.' : 'Toque em dois jogadores para trocá-los de lugar (titular com titular ou titular com reserva).'}</p>
      <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">{titulares.map((id, i) => linha('t', i, id, slots[i].pos))}</ul>
      <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">{reservas.map((id, i) => linha('r', i, id, null))}</ul>
      <button className="btn btn-primario btn-grande w-full" disabled={pronto} onClick={onPronto}>
        {pronto ? 'Pronto! Esperando…' : 'Pronto para o apito'}
      </button>
      {rodape}
    </section>
  );
}

/** Titulares (na ordem das vagas) e reservas iniciais de um time do draft. */
export function ordemInicial(escolhas: EscolhaDraft[]): { titulares: string[]; reservas: string[] } {
  return {
    titulares: escolhas
      .filter((x) => x.vaga >= 0)
      .sort((a, b) => a.vaga - b.vaga)
      .map((x) => x.carta.id),
    reservas: escolhas.filter((x) => x.vaga < 0).map((x) => x.carta.id),
  };
}

function TimeResultado({ s, tecnico }: { s: TeamSheet; tecnico: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-left">
      <Escudo id={s.id} cores={s.cores} sigla={s.sigla} tamanho={36} />
      <span className="min-w-0">
        <span className="block truncate font-placar text-lg font-extrabold uppercase">{s.nome}</span>
        <span className="block truncate text-xs text-giz-3">{tecnico}</span>
      </span>
    </span>
  );
}

/** Resultado do X1 (online ou contra a IA): vitória/derrota, placar, pênaltis e gols. */
export function ResultadoX1({ input, out, meuLado, tecnicos, rotulo, acoes }: { input: MatchInput; out: MatchOutput; meuLado: 0 | 1; tecnicos: [string, string]; rotulo: string; acoes: ReactNode }) {
  const res = out.res;
  const pen = res.pc !== undefined ? ([res.pc, res.pf ?? 0] as const) : null;
  const venceu0 = res.gc > res.gf || (res.gc === res.gf && !!pen && pen[0] > pen[1]);
  const ganhei = venceu0 === (meuLado === 0);
  const nomeJog = (tm: 0 | 1, id: string) => (tm === 0 ? input.casa : input.fora).jogadores[id]?.nome ?? id;
  return (
    <section className="cartao cartao-neon p-5 text-center">
      <p className="pilula mx-auto">{rotulo}</p>
      <h2 className={`titulo-hero mt-3 text-5xl ${ganhei ? 'text-canario' : 'text-tijolo'}`}>{ganhei ? 'Vitória!' : 'Derrota'}</h2>
      <div className="mt-4 flex items-center justify-center gap-4">
        <TimeResultado s={input.casa} tecnico={tecnicos[0]} />
        <span className="num rounded-xl bg-black/50 px-4 py-1 text-4xl font-extrabold text-canario">
          {res.gc} – {res.gf}
        </span>
        <TimeResultado s={input.fora} tecnico={tecnicos[1]} />
      </div>
      {pen && (
        <p className="mt-2 text-sm text-giz-2">
          Pênaltis: {pen[0]} – {pen[1]}
        </p>
      )}
      <ul className="mx-auto mt-4 max-w-md space-y-1 text-left text-sm">
        {res.gols.map((g, i) => (
          <li key={i} className="flex gap-2">
            <span className="num w-10 text-giz-3">{g.min}'</span>
            <span>
              ⚽ {nomeJog(g.time, g.jogador)}
              {g.penalti ? ' (pênalti)' : ''}
              {g.contra ? ' (contra)' : ''} <span className="text-giz-3">· {(g.time === 0 ? input.casa : input.fora).sigla}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap justify-center gap-2">{acoes}</div>
    </section>
  );
}

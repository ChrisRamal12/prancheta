import { useEffect, useState } from 'react';
import { FORMACOES, NOMES_FORMACAO, type CartaDraft, type EstadoDraft, type Raridade } from '@prancheta/engine';
import { Rosto } from '../ui/assets';

/** Tempo da animação do pacote até as cartas poderem ser escolhidas (ms). */
export const ABERTURA_MS = 2600;

const NOME_RARIDADE: Record<Raridade, string> = { lenda: 'Lenda', ouro: 'Ouro', prata: 'Prata', bronze: 'Bronze' };

/** Figurinha de um jogador (frente da carta). */
export function Figurinha({ c, r, menor = false }: { c: CartaDraft; r: Raridade; menor?: boolean }) {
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
  useEffect(() => {
    setAberto(false);
    const t = setTimeout(() => setAberto(true), ABERTURA_MS);
    return () => clearTimeout(t);
  }, [estado.rodada]);
  return (
    <div key={estado.rodada} className="relative flex min-h-[300px] flex-col items-center justify-center">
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
